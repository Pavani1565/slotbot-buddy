import { useState, useEffect } from 'react';
import { getTimetable, getSubjects, getFaculty, getRooms, getSlots, getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import { TimetableEntry, Subject, Faculty, Room, TimeSlot } from '@/lib/types';
import PageHeader from '@/components/PageHeader';

/**
 * Weekly Timetable View
 * Displays the generated schedule in a grid format
 */
const TimetablePage = () => {
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [subjects, setSubjects] = useState<Map<string, Subject>>(new Map());
  const [facultyMap, setFacultyMap] = useState<Map<string, Faculty>>(new Map());
  const [roomMap, setRoomMap] = useState<Map<string, Room>>(new Map());

  const config = getSchoolConfig();
  const DAYS = config.workingDays;
  const slotDefs = generateSlotsFromConfig(config);

  useEffect(() => {
    // Re-fetch all data to ensure consistency with latest generated timetable
    const timetableEntries = getTimetable();
    setEntries(timetableEntries);
    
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
    
    if (validEntries.length !== timetableEntries.length) {
      setEntries(validEntries);
    }
  }, []);

  const getEntry = (day: string, slotStart: string) => {
    return entries.find(e => e.day === day && e.startTime === slotStart);
  };

  const colors = [
    'bg-primary/10 border-primary/30 text-primary',
    'bg-secondary/10 border-secondary/30 text-secondary',
    'bg-accent/10 border-accent/30 text-accent',
    'bg-destructive/10 border-destructive/30 text-destructive',
  ];

  const subjectColorMap = new Map<string, string>();
  let colorIdx = 0;
  const getSubjectColor = (sid: string) => {
    if (!subjectColorMap.has(sid)) {
      subjectColorMap.set(sid, colors[colorIdx % colors.length]);
      colorIdx++;
    }
    return subjectColorMap.get(sid)!;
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
          <div className="bg-card rounded-xl card-shadow overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="border-b border-border">
                  <th className="p-3 text-left font-display text-sm text-muted-foreground w-24">Time</th>
                  {DAYS.map(day => (
                    <th key={day} className="p-3 text-center font-display text-sm text-foreground">{day}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slotDefs.map(slot => (
                  <tr key={slot.start} className="border-b border-border last:border-0">
                    <td className="p-3 text-xs text-muted-foreground font-medium whitespace-nowrap">
                      {slot.start}<br />{slot.end}
                    </td>
                    {DAYS.map(day => {
                      const entry = getEntry(day, slot.start);
                      if (!entry) return <td key={day} className="p-2"><div className="h-16" /></td>;

                      const sub = subjects.get(entry.subjectId);
                      const fac = facultyMap.get(entry.facultyId);
                      const room = roomMap.get(entry.roomId);
                      const clr = getSubjectColor(entry.subjectId);

                      return (
                        <td key={day} className="p-2">
                          <div className={`rounded-lg border p-2 h-16 flex flex-col justify-center ${clr}`}>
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
        )}
      </div>
    </div>
  );
};

export default TimetablePage;
