// =============================================
// Shared read-only timetable grid for one section.
// Used by the All Timetables overview page.
// =============================================

import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import { buildDisplayDays, buildDisplaySlots } from '@/lib/timetableDisplay';

export interface GridEntry {
  id: string;
  day: string;
  start_time: string;
  end_time: string;
  subject_id: string;
  faculty_id: string;
  room_id: string;
}

export interface GridColor { bg: string; border: string; text: string }

interface Props {
  entries: GridEntry[];
  subjects: Map<string, { name: string; code: string }>;
  facultyMap: Map<string, { name: string }>;
  roomMap: Map<string, { name: string }>;
  colorFor: (subjectId: string) => GridColor;
  isClash?: (entry: GridEntry) => boolean;
  innerRef?: (el: HTMLDivElement | null) => void;
}

const CLASH_COLOR: GridColor = {
  bg: 'hsl(0, 72%, 55%, 0.15)',
  border: 'hsl(0, 72%, 55%, 0.55)',
  text: 'hsl(0, 60%, 40%)',
};

const SectionTimetableGrid = ({ entries, subjects, facultyMap, roomMap, colorFor, isClash, innerRef }: Props) => {
  const config = getSchoolConfig();
  const days = buildDisplayDays(config.workingDays, entries);
  const slotDefs = buildDisplaySlots(generateSlotsFromConfig(config), entries);
  const getEntry = (day: string, slotStart: string) =>
    entries.find(e => e.day === day && e.start_time === slotStart);

  return (
    <div ref={innerRef} className="bg-card rounded-xl card-shadow overflow-x-auto">
      <table className="w-full min-w-[700px]">
        <thead>
          <tr className="border-b border-border">
            <th className="p-3 text-left font-display text-sm text-muted-foreground w-28">Day</th>
            {slotDefs.map((slot, i) => (
              <th key={i} className="p-3 text-center font-display text-xs text-foreground">
                {slot.start}<br />{slot.end}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map(day => (
            <tr key={day} className="border-b border-border last:border-0">
              <td className="p-3 text-sm font-semibold text-foreground whitespace-nowrap">{day}</td>
              {slotDefs.map((slot, i) => {
                const entry = getEntry(day, slot.start);
                if (!entry) return <td key={i} className="p-2"><div className="h-16" /></td>;

                const sub = subjects.get(entry.subject_id);
                const fac = facultyMap.get(entry.faculty_id);
                const room = roomMap.get(entry.room_id);
                const clash = isClash?.(entry) ?? false;
                const color = clash ? CLASH_COLOR : colorFor(entry.subject_id);

                return (
                  <td key={i} className="p-2">
                    <div className="rounded-lg border p-2 h-16 flex flex-col justify-center"
                      style={{ backgroundColor: color.bg, borderColor: color.border, color: color.text }}>
                      <p className="font-semibold text-xs truncate">{sub?.name || '?'}</p>
                      <p className="text-[10px] opacity-75 truncate">{fac?.name || '?'}</p>
                      <p className="text-[10px] opacity-60 truncate">
                        {room?.name || '?'}{clash ? ' • clash' : ''}
                      </p>
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default SectionTimetableGrid;