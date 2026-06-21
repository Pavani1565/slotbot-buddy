// =============================================
// GREEDY TIMETABLE SCHEDULING ALGORITHM
// Uses first-fit approach with proximity awareness
// and first-slot guarantee per subject
// =============================================

import { TimetableEntry, Room } from './types';
import { getFaculty, getSubjects, getRooms, getSlots, uid, getTimetable, setTimetable, setPrevTimetable, getAbsences, getSchoolConfig, regenerateSlots } from './store';

/**
 * Calculate proximity score between two rooms.
 * Lower = closer. Same building+floor = 0, same building diff floor = 1, diff building = 3
 */
function roomDistance(a: Room, b: Room): number {
  if (a.building === b.building && a.floor === b.floor) return 0;
  if (a.building === b.building) return Math.abs(a.floor - b.floor);
  return 3 + Math.abs(a.floor - b.floor); // different building penalty
}

/**
 * Find the best room considering proximity to the faculty's previous class
 */
function pickBestRoom(
  suitableRooms: Room[],
  occupiedRoomIds: Set<string>,
  prevRoomId: string | null,
  allRooms: Room[]
): Room | undefined {
  const freeRooms = suitableRooms.filter(r => !occupiedRoomIds.has(r.id));
  if (freeRooms.length === 0) return undefined;
  if (!prevRoomId) return freeRooms[0];

  const prevRoom = allRooms.find(r => r.id === prevRoomId);
  if (!prevRoom) return freeRooms[0];

  // Sort by distance to previous room
  freeRooms.sort((a, b) => roomDistance(a, prevRoom) - roomDistance(b, prevRoom));
  return freeRooms[0];
}

/**
 * Greedy Timetable Generator
 * 
 * Algorithm:
 * 1. For each subject, find assigned faculty
 * 2. PHASE 1: Try to schedule one first-slot class per subject
 * 3. PHASE 2: Schedule remaining hours with proximity awareness
 * 4. Check no faculty clash (faculty not already teaching)
 * 5. Check no room clash (room not already in use)
 * 6. For labs, ensure room type = 'lab'
 * 7. Theory classes: max 1 per day per subject
 * 8. Labs: can have multiple slots on the same day
 * 9. Respect faculty available days AND time slots
 * 10. Prefer rooms near faculty's previous class
 */
export function generateTimetable(): { entries: TimetableEntry[]; conflicts: string[] } {
  // Always regenerate slots from config to ensure consistency
  regenerateSlots();
  
  const faculty = getFaculty();
  const subjects = getSubjects();
  const rooms = getRooms();
  const slots = getSlots();
  const config = getSchoolConfig();
  const workingDays = config.workingDays;
  const conflicts: string[] = [];

  // Save current timetable as previous (for change detection)
  const currentTT = getTimetable();
  if (currentTT.length > 0) {
    setPrevTimetable(currentTT);
  }

  const entries: TimetableEntry[] = [];

  // Track occupied: slotId → { facultyIds, roomIds }
  const occupied: Record<string, { facultyIds: Set<string>; roomIds: Set<string> }> = {};

  const getOccupied = (slotId: string) => {
    if (!occupied[slotId]) occupied[slotId] = { facultyIds: new Set(), roomIds: new Set() };
    return occupied[slotId];
  };

  // Track which days a theory subject has already been scheduled on
  const subjectDayUsed: Record<string, Set<string>> = {};

  // Track last room used by each faculty (for proximity)
  const facultyLastRoom: Record<string, string> = {};

  // Find the earliest time slot for each day
  const firstSlotByDay: Record<string, string> = {};
  for (const slot of slots) {
    if (!firstSlotByDay[slot.day] || slot.startTime < firstSlotByDay[slot.day]) {
      firstSlotByDay[slot.day] = slot.startTime;
    }
  }

  // Find the latest time slot for each day (last period)
  const lastSlotByDay: Record<string, string> = {};
  for (const slot of slots) {
    if (!lastSlotByDay[slot.day] || slot.startTime > lastSlotByDay[slot.day]) {
      lastSlotByDay[slot.day] = slot.startTime;
    }
  }

  // Track which subjects have already taken a last-period slot
  const subjectsGotLastSlot = new Set<string>();

  // Helper to attempt scheduling a subject in a specific slot
  const trySchedule = (subject: typeof subjects[0], chosenFaculty: typeof faculty[0], slot: typeof slots[0], suitableRooms: Room[]): boolean => {
    const occ = getOccupied(slot.id);
    if (occ.facultyIds.has(chosenFaculty.id)) return false;

    // No subject should be repeated in the last period across multiple days
    const isLastSlot = lastSlotByDay[slot.day] === slot.startTime;
    if (isLastSlot && subjectsGotLastSlot.has(subject.id)) return false;

    const freeRoom = pickBestRoom(suitableRooms, occ.roomIds, facultyLastRoom[chosenFaculty.id] || null, rooms);
    if (!freeRoom) return false;

    entries.push({
      id: uid(),
      slotId: slot.id,
      subjectId: subject.id,
      facultyId: chosenFaculty.id,
      roomId: freeRoom.id,
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
    });

    occ.facultyIds.add(chosenFaculty.id);
    occ.roomIds.add(freeRoom.id);
    facultyLastRoom[chosenFaculty.id] = freeRoom.id;
    subjectDayUsed[subject.id].add(slot.day);
    if (isLastSlot) subjectsGotLastSlot.add(subject.id);
    return true;
  };

  // PHASE 1: Guarantee each subject gets at least one first-slot class
  // Distribute one first-period slot per day to DIFFERENT subjects so as many
  // subjects as possible appear in the first column at least once.
  const subjectsGotFirstSlot = new Set<string>();
  for (const subject of subjects) {
    if (!subjectDayUsed[subject.id]) subjectDayUsed[subject.id] = new Set();
  }
  for (const day of workingDays) {
    const firstTime = firstSlotByDay[day];
    if (!firstTime) continue;
    const firstSlot = slots.find(s => s.day === day && s.startTime === firstTime);
    if (!firstSlot) continue;

    // Pick a subject that hasn't yet received a first-period slot
    const candidates = subjects.filter(s => !subjectsGotFirstSlot.has(s.id));
    const pool = candidates.length > 0 ? candidates : subjects;

    for (const subject of pool) {
      const assignedFaculty = faculty.filter(f => f.subjects.includes(subject.id));
      if (assignedFaculty.length === 0) continue;
      const chosenFaculty = assignedFaculty[0];

      const suitableRooms = rooms.filter(r =>
        subject.type === 'lab' ? r.type === 'lab' : r.type === 'classroom'
      );
      if (suitableRooms.length === 0) continue;

      const facultyDays = chosenFaculty.availableDays?.length > 0 ? chosenFaculty.availableDays : workingDays;
      if (!facultyDays.includes(day)) continue;
      const dayAvailableTimes = chosenFaculty.availableSlots?.[day];
      if (dayAvailableTimes && dayAvailableTimes.length > 0 && !dayAvailableTimes.includes(firstTime)) continue;

      // Theory: skip if already scheduled today
      if (subject.type === 'theory' && subjectDayUsed[subject.id].has(day)) continue;

      if (trySchedule(subject, chosenFaculty, firstSlot, suitableRooms)) {
        subjectsGotFirstSlot.add(subject.id);
        break;
      }
    }
  }

  // PHASE 2: Schedule remaining hours
  for (const subject of subjects) {
    const assignedFaculty = faculty.filter(f => f.subjects.includes(subject.id));
    if (assignedFaculty.length === 0) {
      conflicts.push(`No faculty assigned for ${subject.name} (${subject.code})`);
      continue;
    }

    const chosenFaculty = assignedFaculty[0];
    if (!subjectDayUsed[subject.id]) subjectDayUsed[subject.id] = new Set();

    // Count already scheduled hours from phase 1
    let hoursScheduled = entries.filter(e => e.subjectId === subject.id).length;

    const suitableRooms = rooms.filter(r =>
      subject.type === 'lab' ? r.type === 'lab' : r.type === 'classroom'
    );

    if (suitableRooms.length === 0) {
      conflicts.push(`No suitable ${subject.type === 'lab' ? 'lab' : 'classroom'} for ${subject.name}`);
      continue;
    }

    const facultyDays = chosenFaculty.availableDays?.length > 0 ? chosenFaculty.availableDays : workingDays;
    const facultySlots = chosenFaculty.availableSlots || {};

    // Continuous lab: try to schedule consecutive slots on the same day
    const isContinuousLab = subject.type === 'lab' && config.continuousLab;

    for (const day of facultyDays) {
      if (hoursScheduled >= subject.hoursPerWeek) break;

      // For theory subjects: only 1 class per day
      if (subject.type === 'theory' && subjectDayUsed[subject.id].has(day)) continue;

      const daySlots = slots.filter(s => s.day === day);

      if (isContinuousLab) {
        // Try to find consecutive free slots for the remaining hours
        const remaining = subject.hoursPerWeek - hoursScheduled;
        for (let startIdx = 0; startIdx <= daySlots.length - remaining; startIdx++) {
          const consecutive = daySlots.slice(startIdx, startIdx + remaining);
          // Check all slots are available
          const allFree = consecutive.every(slot => {
            const dayAvailableTimes = facultySlots[day];
            if (dayAvailableTimes && dayAvailableTimes.length > 0 && !dayAvailableTimes.includes(slot.startTime)) return false;
            const occ = getOccupied(slot.id);
            if (occ.facultyIds.has(chosenFaculty.id)) return false;
            if (entries.some(e => e.slotId === slot.id && e.subjectId === subject.id)) return false;
            return suitableRooms.some(r => !occ.roomIds.has(r.id));
          });

          if (allFree) {
            for (const slot of consecutive) {
              if (trySchedule(subject, chosenFaculty, slot, suitableRooms)) {
                hoursScheduled++;
              }
            }
            break; // scheduled all consecutive, move to next day/subject
          }
        }
      } else {
        for (const slot of daySlots) {
          if (hoursScheduled >= subject.hoursPerWeek) break;

          // For theory: skip if already scheduled on this day
          if (subject.type === 'theory' && subjectDayUsed[subject.id].has(day)) break;

          // Check if this slot already has this subject scheduled (from phase 1)
          if (entries.some(e => e.slotId === slot.id && e.subjectId === subject.id)) continue;

          // Check if faculty is available at this specific time slot
          const dayAvailableTimes = facultySlots[day];
          if (dayAvailableTimes && dayAvailableTimes.length > 0) {
            if (!dayAvailableTimes.includes(slot.startTime)) continue;
          }

          if (trySchedule(subject, chosenFaculty, slot, suitableRooms)) {
            hoursScheduled++;
          }
        }
      }
    }

    if (hoursScheduled < subject.hoursPerWeek) {
      conflicts.push(`Could only schedule ${hoursScheduled}/${subject.hoursPerWeek} hours for ${subject.name}`);
    }
  }

  // PHASE 3: Fill any remaining empty slots so the timetable fully covers the working week.
  // Iterates over every slot; if no entry exists, finds any subject+faculty+room that fits.
  // Theory subjects still respect "max 1 per day" rule; labs may repeat.
  const theorySubjects = subjects.filter(s => s.type === 'theory');
  for (const slot of slots) {
    const occ = getOccupied(slot.id);
    // already has entries? skip — slots can only host one class per section in this simple model
    if (occ.facultyIds.size > 0) continue;

    // Try theory subjects first (more common)
    let placed = false;
    for (const subject of theorySubjects) {
      if (placed) break;
      if (subjectDayUsed[subject.id]?.has(slot.day)) continue;
      const assignedFaculty = faculty.filter(f => f.subjects.includes(subject.id));
      for (const fac of assignedFaculty) {
        const facDays = fac.availableDays?.length > 0 ? fac.availableDays : workingDays;
        if (!facDays.includes(slot.day)) continue;
        const facSlots = fac.availableSlots?.[slot.day];
        if (facSlots && facSlots.length > 0 && !facSlots.includes(slot.startTime)) continue;
        if (occ.facultyIds.has(fac.id)) continue;
        const suitable = rooms.filter(r => r.type === 'classroom');
        if (trySchedule(subject, fac, slot, suitable)) { placed = true; break; }
      }
    }
  }

  setTimetable(entries);
  return { entries, conflicts };
}

/**
 * Handle faculty absence
 * Finds affected entries and tries to substitute or shift
 */
export function handleAbsence(facultyId: string, day: string): {
  action: 'substituted' | 'shifted' | 'free_hour';
  details: string;
  substituteFacultyId?: string;
} {
  const timetable = getTimetable();
  const faculty = getFaculty();
  const slots = getSlots();

  // Find entries for this faculty on this day
  const affected = timetable.filter(e => e.facultyId === facultyId && e.day === day);

  if (affected.length === 0) {
    return { action: 'free_hour', details: 'Faculty has no classes on this day.' };
  }

  // Try to find a substitute faculty
  for (const entry of affected) {
    const subject = getSubjects().find(s => s.id === entry.subjectId);
    if (!subject) continue;

    // Find another faculty who can teach this subject and is free at this slot
    const substitute = faculty.find(f => {
      if (f.id === facultyId) return false;
      if (!f.subjects.includes(entry.subjectId)) return false;
      // Check if they're free at this slot
      const busy = timetable.some(e2 => e2.facultyId === f.id && e2.slotId === entry.slotId);
      return !busy;
    });

    if (substitute) {
      // Update timetable with substitute
      const updated = timetable.map(e => 
        e.id === entry.id ? { ...e, facultyId: substitute.id } : e
      );
      setTimetable(updated);
      return {
        action: 'substituted',
        details: `${substitute.name} will substitute for ${subject.name}`,
        substituteFacultyId: substitute.id,
      };
    }
  }

  // If no substitute, mark as free hour (remove entries)
  const updatedTT = timetable.filter(e => !(e.facultyId === facultyId && e.day === day));
  setTimetable(updatedTT);

  return {
    action: 'free_hour',
    details: `Classes cancelled. Marked as free hour for students.`,
  };
}

/**
 * Change Detection
 * Compares current and previous timetable to detect changes
 */
export function detectChanges(prev: TimetableEntry[], current: TimetableEntry[]): string[] {
  const changes: string[] = [];
  const prevMap = new Map(prev.map(e => [e.slotId + e.subjectId, e]));
  const currMap = new Map(current.map(e => [e.slotId + e.subjectId, e]));

  // Check for removed entries
  for (const [key] of prevMap) {
    if (!currMap.has(key)) changes.push(`Removed: slot ${key}`);
  }

  // Check for new entries
  for (const [key] of currMap) {
    if (!prevMap.has(key)) changes.push(`Added: slot ${key}`);
  }

  // Check for changed faculty/room
  for (const [key, curr] of currMap) {
    const p = prevMap.get(key);
    if (p && (p.facultyId !== curr.facultyId || p.roomId !== curr.roomId)) {
      changes.push(`Modified: slot ${key}`);
    }
  }

  return changes;
}
