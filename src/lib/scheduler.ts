// =============================================
// GREEDY TIMETABLE SCHEDULING ALGORITHM
// Uses first-fit approach to assign subjects
// to faculty, rooms, and time slots
// =============================================

import { TimetableEntry } from './types';
import { getFaculty, getSubjects, getRooms, getSlots, uid, getTimetable, setTimetable, setPrevTimetable, getAbsences, getSchoolConfig } from './store';

/**
 * Greedy Timetable Generator
 * 
 * Algorithm:
 * 1. For each subject, find assigned faculty
 * 2. For each required hour, find first available slot
 * 3. Check no faculty clash (faculty not already teaching)
 * 4. Check no room clash (room not already in use)
 * 5. For labs, ensure room type = 'lab'
 * 6. Theory classes: max 1 per day per subject
 * 7. Labs: can have multiple slots on the same day
 * 8. Respect faculty available days AND time slots
 */
export function generateTimetable(): { entries: TimetableEntry[]; conflicts: string[] } {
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

  // For each subject, try to schedule required hours
  for (const subject of subjects) {
    // Find faculty who can teach this subject
    const assignedFaculty = faculty.filter(f => f.subjects.includes(subject.id));
    if (assignedFaculty.length === 0) {
      conflicts.push(`No faculty assigned for ${subject.name} (${subject.code})`);
      continue;
    }

    const chosenFaculty = assignedFaculty[0]; // pick first available
    let hoursScheduled = 0;

    // Find suitable rooms
    const suitableRooms = rooms.filter(r => 
      subject.type === 'lab' ? r.type === 'lab' : r.type === 'classroom'
    );

    if (suitableRooms.length === 0) {
      conflicts.push(`No suitable ${subject.type === 'lab' ? 'lab' : 'classroom'} for ${subject.name}`);
      continue;
    }

    // Initialize day tracking for this subject
    if (!subjectDayUsed[subject.id]) {
      subjectDayUsed[subject.id] = new Set();
    }

    // Try to spread across days (only days the faculty is available)
    const facultyDays = chosenFaculty.availableDays && chosenFaculty.availableDays.length > 0 ? chosenFaculty.availableDays : workingDays;
    
    // Get faculty available time slots per day
    const facultySlots = chosenFaculty.availableSlots || {};

    for (const day of facultyDays) {
      if (hoursScheduled >= subject.hoursPerWeek) break;

      // For theory subjects: only 1 class per day
      if (subject.type === 'theory' && subjectDayUsed[subject.id].has(day)) continue;

      const daySlots = slots.filter(s => s.day === day);

      for (const slot of daySlots) {
        if (hoursScheduled >= subject.hoursPerWeek) break;

        // For theory: skip if already scheduled on this day
        if (subject.type === 'theory' && subjectDayUsed[subject.id].has(day)) break;

        // Check if faculty is available at this specific time slot
        const dayAvailableTimes = facultySlots[day];
        if (dayAvailableTimes && dayAvailableTimes.length > 0) {
          // Faculty has specific time preferences for this day
          if (!dayAvailableTimes.includes(slot.startTime)) continue;
        }

        const occ = getOccupied(slot.id);

        // Check faculty clash
        if (occ.facultyIds.has(chosenFaculty.id)) continue;

        // Find a free room
        const freeRoom = suitableRooms.find(r => !occ.roomIds.has(r.id));
        if (!freeRoom) continue;

        // Schedule it!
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
        hoursScheduled++;

        // Mark this day as used for this subject
        subjectDayUsed[subject.id].add(day);
      }
    }

    if (hoursScheduled < subject.hoursPerWeek) {
      conflicts.push(`Could only schedule ${hoursScheduled}/${subject.hoursPerWeek} hours for ${subject.name}`);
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
