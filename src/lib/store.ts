// =============================================
// LOCAL STORAGE based data store
// Handles CRUD operations for all entities
// =============================================

import { Faculty, Subject, Room, TimeSlot, TimetableEntry, AbsenceRecord, DAYS, DEFAULT_SLOTS } from './types';

const KEYS = {
  faculty: 'tms_faculty',
  subjects: 'tms_subjects',
  rooms: 'tms_rooms',
  slots: 'tms_slots',
  timetable: 'tms_timetable',
  prevTimetable: 'tms_prev_timetable',
  absences: 'tms_absences',
  initialized: 'tms_initialized',
};

function get<T>(key: string, fallback: T[] = []): T[] {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch { return fallback; }
}

function set<T>(key: string, data: T[]): void {
  localStorage.setItem(key, JSON.stringify(data));
}

// Generate a simple unique ID
export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---- Faculty ----
export const getFaculty = (): Faculty[] => get<Faculty>(KEYS.faculty);
export const addFaculty = (f: Faculty) => { const all = getFaculty(); all.push(f); set(KEYS.faculty, all); };
export const updateFaculty = (f: Faculty) => { const all = getFaculty().map(x => x.id === f.id ? f : x); set(KEYS.faculty, all); };
export const deleteFaculty = (id: string) => set(KEYS.faculty, getFaculty().filter(x => x.id !== id));

// ---- Subjects ----
export const getSubjects = (): Subject[] => get<Subject>(KEYS.subjects);
export const addSubject = (s: Subject) => { const all = getSubjects(); all.push(s); set(KEYS.subjects, all); };
export const updateSubject = (s: Subject) => { const all = getSubjects().map(x => x.id === s.id ? s : x); set(KEYS.subjects, all); };
export const deleteSubject = (id: string) => set(KEYS.subjects, getSubjects().filter(x => x.id !== id));

// ---- Rooms ----
export const getRooms = (): Room[] => get<Room>(KEYS.rooms);
export const addRoom = (r: Room) => { const all = getRooms(); all.push(r); set(KEYS.rooms, all); };
export const updateRoom = (r: Room) => { const all = getRooms().map(x => x.id === r.id ? r : x); set(KEYS.rooms, all); };
export const deleteRoom = (id: string) => set(KEYS.rooms, getRooms().filter(x => x.id !== id));

// ---- Time Slots ----
export const getSlots = (): TimeSlot[] => get<TimeSlot>(KEYS.slots);
export const setSlots = (s: TimeSlot[]) => set(KEYS.slots, s);

// ---- Timetable ----
export const getTimetable = (): TimetableEntry[] => get<TimetableEntry>(KEYS.timetable);
export const setTimetable = (t: TimetableEntry[]) => set(KEYS.timetable, t);
export const getPrevTimetable = (): TimetableEntry[] => get<TimetableEntry>(KEYS.prevTimetable);
export const setPrevTimetable = (t: TimetableEntry[]) => set(KEYS.prevTimetable, t);

// ---- Absences ----
export const getAbsences = (): AbsenceRecord[] => get<AbsenceRecord>(KEYS.absences);
export const addAbsence = (a: AbsenceRecord) => { const all = getAbsences(); all.push(a); set(KEYS.absences, all); };

// ---- Initialize default slots if first run ----
export function initializeDefaults() {
  if (localStorage.getItem(KEYS.initialized)) return;
  const slots: TimeSlot[] = [];
  DAYS.forEach(day => {
    DEFAULT_SLOTS.forEach(s => {
      slots.push({
        id: uid(),
        day,
        startTime: s.start,
        endTime: s.end,
        label: `${day.slice(0, 3)} ${s.start}-${s.end}`,
      });
    });
  });
  setSlots(slots);

  // Add sample data for quick demo
  const sampleFaculty: Faculty[] = [
    { id: uid(), name: 'Dr. Sharma', department: 'CSE', subjects: [], availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
    { id: uid(), name: 'Prof. Gupta', department: 'CSE', subjects: [], availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
    { id: uid(), name: 'Dr. Patel', department: 'CSE', subjects: [], availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
  ];
  set(KEYS.faculty, sampleFaculty);

  const sampleSubjects: Subject[] = [
    { id: uid(), name: 'Data Structures', code: 'CS201', type: 'theory', hoursPerWeek: 4 },
    { id: uid(), name: 'DBMS', code: 'CS301', type: 'theory', hoursPerWeek: 3 },
    { id: uid(), name: 'OS Lab', code: 'CS302L', type: 'lab', hoursPerWeek: 2 },
  ];
  set(KEYS.subjects, sampleSubjects);

  // Link faculty to subjects
  sampleFaculty[0].subjects = [sampleSubjects[0].id];
  sampleFaculty[1].subjects = [sampleSubjects[1].id];
  sampleFaculty[2].subjects = [sampleSubjects[2].id];
  set(KEYS.faculty, sampleFaculty);

  const sampleRooms: Room[] = [
    { id: uid(), name: 'Room 101', capacity: 60, type: 'classroom' },
    { id: uid(), name: 'Room 102', capacity: 60, type: 'classroom' },
    { id: uid(), name: 'Lab A', capacity: 30, type: 'lab' },
  ];
  set(KEYS.rooms, sampleRooms);

  localStorage.setItem(KEYS.initialized, 'true');
}
