import { useState, useEffect } from 'react';
import { getTimetable, getSubjects, getFaculty, getRooms, getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import { TimetableEntry, Subject, Faculty, Room } from '@/lib/types';
import PageHeader from '@/components/PageHeader';

// 12 distinct HSL-based color palettes for subjects (using CSS-compatible values)
const SUBJECT_COLORS = [
  { bg: 'hsl(220, 72%, 50%, 0.12)', border: 'hsl(220, 72%, 50%, 0.35)', text: 'hsl(220, 72%, 40%)' },
  { bg: 'hsl(38, 92%, 55%, 0.12)', border: 'hsl(38, 92%, 55%, 0.35)', text: 'hsl(38, 70%, 35%)' },
  { bg: 'hsl(160, 60%, 45%, 0.12)', border: 'hsl(160, 60%, 45%, 0.35)', text: 'hsl(160, 60%, 30%)' },
  { bg: 'hsl(0, 72%, 55%, 0.12)', border: 'hsl(0, 72%, 55%, 0.35)', text: 'hsl(0, 60%, 40%)' },
  { bg: 'hsl(280, 60%, 55%, 0.12)', border: 'hsl(280, 60%, 55%, 0.35)', text: 'hsl(280, 50%, 40%)' },
  { bg: 'hsl(190, 70%, 45%, 0.12)', border: 'hsl(190, 70%, 45%, 0.35)', text: 'hsl(190, 60%, 30%)' },
  { bg: 'hsl(340, 65%, 50%, 0.12)', border: 'hsl(340, 65%, 50%, 0.35)', text: 'hsl(340, 55%, 38%)' },
  { bg: 'hsl(80, 55%, 45%, 0.12)', border: 'hsl(80, 55%, 45%, 0.35)', text: 'hsl(80, 50%, 30%)' },
  { bg: 'hsl(30, 80%, 50%, 0.12)', border: 'hsl(30, 80%, 50%, 0.35)', text: 'hsl(30, 65%, 35%)' },
  { bg: 'hsl(260, 50%, 60%, 0.12)', border: 'hsl(260, 50%, 60%, 0.35)', text: 'hsl(260, 45%, 40%)' },
  { bg: 'hsl(120, 40%, 45%, 0.12)', border: 'hsl(120, 40%, 45%, 0.35)', text: 'hsl(120, 40%, 30%)' },
  { bg: 'hsl(200, 75%, 50%, 0.12)', border: 'hsl(200, 75%, 50%, 0.35)', text: 'hsl(200, 65%, 35%)' },
];

const TimetablePage = () => {
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [subjects, setSubjects] = useState<Map<string, Subject>>(new Map());
  const [facultyMap, setFacultyMap] = useState<Map<string, Faculty>>(new Map());
  const [roomMap, setRoomMap] = useState<Map<string, Room>>(new Map());
  const [subjectColorMap, setSubjectColorMap] = useState<Map<string, number>>(new Map());

  const config = getSchoolConfig();
  const DAYS = config.workingDays;
  const slotDefs = generateSlotsFromConfig(config);

  useEffect(() => {
    const timetableEntries = getTimetable();
    const allSubjects = getSubjects();
    const allFaculty = getFaculty();
    const allRooms = getRooms();

    setSubjects(new Map(allSubjects.map(s => [s.id, s])));
    setFacultyMap(new Map(allFaculty.map(f => [f.id, f])));
    setRoomMap(new Map(allRooms.map(r => [r.id, r])));

    // Filter out entries that reference deleted entities
    const validEntries = timetableEntries.filter(e =>
      allSubjects.some(s => s.id === e.subjectId) &&
      allFaculty.some(f => f.id === e.facultyId) &&
      allRooms.some(r => r.id === e.roomId)
    );
    setEntries(validEntries);

    // Build a stable color map: sort subject IDs to ensure consistent assignment
    const sortedIds = allSubjects.map(s => s.id).sort();
    const colorMap = new Map<string, number>();
    sortedIds.forEach((id, idx) => colorMap.set(id, idx % SUBJECT_COLORS.length));
    setSubjectColorMap(colorMap);
  }, []);

  const getEntry = (day: string, slotStart: string) => {
    return entries.find(e => e.day === day && e.startTime === slotStart);
  };

  const getColor = (subjectId: string) => {
    const idx = subjectColorMap.get(subjectId) ?? 0;
    return SUBJECT_COLORS[idx];
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <PageHeader title="Weekly Timetable" subtitle={`${entries.length} classes scheduled`} />

        {entries.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">No timetable generated yet. Go to Generate Timetable first.</p>
          </div>
        ) : (
          <>
            {/* Legend */}
            <div className="bg-card rounded-xl p-4 card-shadow mb-4 flex flex-wrap gap-3">
              {Array.from(subjects.entries()).map(([id, sub]) => {
                const color = getColor(id);
                return (
                  <div key={id} className="flex items-center gap-2 text-sm">
                    <span
                      className="w-4 h-4 rounded border"
                      style={{ backgroundColor: color.bg, borderColor: color.border }}
                    />
                    <span className="text-foreground font-medium">{sub.code}</span>
                    <span className="text-muted-foreground">– {sub.name}</span>
                  </div>
                );
              })}
            </div>

            {/* Timetable: Days vertical, Time horizontal */}
            <div className="bg-card rounded-xl card-shadow overflow-x-auto">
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
                  {DAYS.map(day => (
                    <tr key={day} className="border-b border-border last:border-0">
                      <td className="p-3 text-sm font-semibold text-foreground whitespace-nowrap">
                        {day}
                      </td>
                      {slotDefs.map((slot, i) => {
                        const entry = getEntry(day, slot.start);
                        if (!entry) return <td key={i} className="p-2"><div className="h-16" /></td>;

                        const sub = subjects.get(entry.subjectId);
                        const fac = facultyMap.get(entry.facultyId);
                        const room = roomMap.get(entry.roomId);
                        const color = getColor(entry.subjectId);

                        return (
                          <td key={i} className="p-2">
                            <div
                              className="rounded-lg border p-2 h-16 flex flex-col justify-center"
                              style={{
                                backgroundColor: color.bg,
                                borderColor: color.border,
                                color: color.text,
                              }}
                            >
                              <p className="font-semibold text-xs truncate">{sub?.code || '?'}</p>
                              <p className="text-[10px] opacity-75 truncate">{fac?.name || '?'}</p>
                              <p className="text-[10px] opacity-60 truncate">{room?.name || '?'}</p>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default TimetablePage;
