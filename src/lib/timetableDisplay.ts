export interface TimetableSlotDef {
  start: string;
  end: string;
}

export interface TimetableSlotEntry {
  start_time: string;
  end_time: string;
}

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours || 0) * 60 + (minutes || 0);
};

export const formatTime = (minutes: number) => {
  const normalized = ((minutes % (24 * 60)) + (24 * 60)) % (24 * 60);
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
};

export const addMinutesToTime = (time: string, minutes: number) => formatTime(toMinutes(time) + minutes);

export function buildDisplaySlots(baseSlots: TimetableSlotDef[], entries: TimetableSlotEntry[]): TimetableSlotDef[] {
  const slotMap = new Map<string, TimetableSlotDef>();
  baseSlots.forEach(slot => slotMap.set(slot.start, slot));
  entries.forEach(entry => {
    if (!slotMap.has(entry.start_time)) {
      slotMap.set(entry.start_time, { start: entry.start_time, end: entry.end_time });
    }
  });
  return Array.from(slotMap.values()).sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
}

export function buildDisplayDays(baseDays: string[], entries: { day: string }[]): string[] {
  const daySet = new Set(baseDays);
  entries.forEach(entry => {
    if (entry.day) daySet.add(entry.day);
  });
  const preferredOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return Array.from(daySet).sort((a, b) => {
    const ai = preferredOrder.indexOf(a);
    const bi = preferredOrder.indexOf(b);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    return a.localeCompare(b);
  });
}