// =============================================
// DATA TYPES for the Timetable Management System
// =============================================

export interface Faculty {
  id: string;
  name: string;
  department: string;
  subjects: string[]; // subject IDs this faculty can teach
  availableDays: string[]; // days the faculty is available
  availableSlots?: Record<string, string[]>; // day → list of start times available (e.g. { "Monday": ["09:00","10:00"] })
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  type: 'theory' | 'lab';
  hoursPerWeek: number;
}

export interface Room {
  id: string;
  name: string;
  capacity: number;
  type: 'classroom' | 'lab';
  building: string;
  floor: number;
}

export interface TimeSlot {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  label: string; // e.g. "Mon 9:00-10:00"
}

export interface TimetableEntry {
  id: string;
  slotId: string;
  subjectId: string;
  facultyId: string;
  roomId: string;
  day: string;
  startTime: string;
  endTime: string;
}

export interface AbsenceRecord {
  id: string;
  facultyId: string;
  date: string;
  resolved: boolean;
  action: 'substituted' | 'shifted' | 'free_hour';
  substituteFacultyId?: string;
}

export interface Break {
  name: string;
  afterSlot: number; // insert break after this many slots (1-indexed)
  durationMinutes: number;
}

export interface SchoolConfig {
  workingDays: string[];
  startTime: string; // e.g. "09:00"
  endTime: string;   // e.g. "04:00" or "16:00"
  slotDurationMinutes: number;
  lunchAfterSlot: number; // insert lunch after this many slots
  lunchDurationMinutes: number;
  otherBreaks: Break[];
  continuousLab: boolean; // whether lab subjects get consecutive periods
}

export const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const DEFAULT_CONFIG: SchoolConfig = {
  workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  startTime: '09:00',
  endTime: '16:00',
  slotDurationMinutes: 60,
  lunchAfterSlot: 4,
  lunchDurationMinutes: 45,
  otherBreaks: [
    { name: 'Short Break', afterSlot: 2, durationMinutes: 15 },
  ],
  continuousLab: true,
};

// DAYS and DEFAULT_SLOTS are now computed from config — use getSchoolConfig() + generateSlotsFromConfig()
export const DAYS = DEFAULT_CONFIG.workingDays;
export const DEFAULT_SLOTS = [
  { start: '09:00', end: '10:00' },
  { start: '10:00', end: '11:00' },
  { start: '11:15', end: '12:15' },
  { start: '12:15', end: '01:15' },
  { start: '02:00', end: '03:00' },
  { start: '03:00', end: '04:00' },
];
