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

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
export const DEFAULT_SLOTS = [
  { start: '09:00', end: '10:00' },
  { start: '10:00', end: '11:00' },
  { start: '11:15', end: '12:15' },
  { start: '12:15', end: '01:15' },
  { start: '02:00', end: '03:00' },
  { start: '03:00', end: '04:00' },
];
