import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { FileImage, FileText } from 'lucide-react';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import { buildDisplayDays, buildDisplaySlots } from '@/lib/timetableDisplay';
import { downloadElementAsPDF, downloadElementAsPNG } from '@/lib/downloadTimetable';

const SUBJECT_COLORS = [
  { bg: 'hsl(220, 72%, 50%, 0.12)', border: 'hsl(220, 72%, 50%, 0.35)', text: 'hsl(220, 72%, 40%)' },
  { bg: 'hsl(38, 92%, 55%, 0.12)', border: 'hsl(38, 92%, 55%, 0.35)', text: 'hsl(38, 70%, 35%)' },
  { bg: 'hsl(160, 60%, 45%, 0.12)', border: 'hsl(160, 60%, 45%, 0.35)', text: 'hsl(160, 60%, 30%)' },
  { bg: 'hsl(0, 72%, 55%, 0.12)', border: 'hsl(0, 72%, 55%, 0.35)', text: 'hsl(0, 60%, 40%)' },
  { bg: 'hsl(280, 60%, 55%, 0.12)', border: 'hsl(280, 60%, 55%, 0.35)', text: 'hsl(280, 50%, 40%)' },
  { bg: 'hsl(190, 70%, 45%, 0.12)', border: 'hsl(190, 70%, 45%, 0.35)', text: 'hsl(190, 60%, 30%)' },
];

interface Faculty { id: string; name: string; department: string | null; }
interface Entry {
  id: string; day: string; start_time: string; end_time: string;
  subject: { code: string; name: string; color_index: number } | null;
  room: { name: string } | null;
  section: { name: string; branch: { code: string } | null } | null;
}

const FacultySchedulesPage = () => {
  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [selected, setSelected] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const scheduleRef = useRef<HTMLDivElement>(null);

  const config = getSchoolConfig();
  const DAYS = buildDisplayDays(config.workingDays, entries);
  const slotDefs = buildDisplaySlots(
    generateSlotsFromConfig(config),
    entries.map(e => ({ start_time: e.start_time, end_time: e.end_time })),
  );

  useEffect(() => {
    supabase.from('faculty').select('id, name, department').order('name')
      .then(({ data }) => setFaculty(data || []));
  }, []);

  useEffect(() => {
    if (!selected) { setEntries([]); return; }
    supabase
      .from('timetable_entries')
      .select(`
        id, day, start_time, end_time,
        subjects:subject_id(code, name, color_index),
        rooms:room_id(name),
        sections:section_id(name, branches:branch_id(code))
      `)
      .eq('faculty_id', selected)
      .order('day').order('start_time')
      .then(({ data }) => {
        const mapped = (data || []).map((e: any) => ({
          id: e.id, day: e.day, start_time: e.start_time, end_time: e.end_time,
          subject: e.subjects, room: e.rooms,
          section: e.sections ? { name: e.sections.name, branch: e.sections.branches } : null,
        }));
        setEntries(mapped);
      });
  }, [selected]);

  const selectedFaculty = useMemo(() => faculty.find(f => f.id === selected), [faculty, selected]);
  const getEntry = (day: string, slotStart: string) =>
    entries.find(e => e.day === day && e.start_time === slotStart);
  const getColor = (i: number) => SUBJECT_COLORS[i % SUBJECT_COLORS.length];

  const downloadName = `schedule-${(selectedFaculty?.name || 'faculty').replace(/\s+/g, '_')}`;
  const handlePDF = () => scheduleRef.current && downloadElementAsPDF(scheduleRef.current, downloadName);
  const handlePNG = () => scheduleRef.current && downloadElementAsPNG(scheduleRef.current, downloadName);

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-start justify-between gap-3 mb-4">
          <PageHeader
            title="Faculty Schedules"
            subtitle="View & download any faculty member's timetable"
            backTo="/dashboard"
          />
          {selected && entries.length > 0 && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={handlePDF}>
                <FileText className="w-4 h-4 mr-1.5" /> PDF
              </Button>
              <Button variant="outline" size="sm" onClick={handlePNG}>
                <FileImage className="w-4 h-4 mr-1.5" /> Image
              </Button>
            </div>
          )}
        </div>

        <div className="bg-card rounded-xl p-4 card-shadow mb-4">
          <label className="text-sm text-muted-foreground mb-1 block">Faculty</label>
          <select
            value={selected}
            onChange={e => setSelected(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">Select faculty...</option>
            {faculty.map(f => (
              <option key={f.id} value={f.id}>
                {f.name}{f.department ? ` — ${f.department}` : ''}
              </option>
            ))}
          </select>
        </div>

        {!selected ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">Select a faculty member to view their schedule.</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">No classes scheduled for this faculty yet.</p>
          </div>
        ) : (
          <div ref={scheduleRef} className="bg-card rounded-xl card-shadow overflow-x-auto">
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
                    <td className="p-3 text-sm font-semibold text-foreground whitespace-nowrap">{day}</td>
                    {slotDefs.map((slot, i) => {
                      const entry = getEntry(day, slot.start);
                      if (!entry) return <td key={i} className="p-2"><div className="h-16" /></td>;
                      const color = getColor(entry.subject?.color_index ?? 0);
                      return (
                        <td key={i} className="p-2">
                          <div
                            className="rounded-lg border p-2 h-16 flex flex-col justify-center"
                            style={{ backgroundColor: color.bg, borderColor: color.border, color: color.text }}
                          >
                            <p className="font-semibold text-xs truncate">{entry.subject?.name || '?'}</p>
                            <p className="text-[10px] opacity-75 truncate">
                              {entry.section?.branch?.code}-{entry.section?.name}
                            </p>
                            <p className="text-[10px] opacity-60 truncate">{entry.room?.name || '?'}</p>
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

export default FacultySchedulesPage;