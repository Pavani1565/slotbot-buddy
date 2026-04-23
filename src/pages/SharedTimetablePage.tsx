import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import { CalendarClock } from 'lucide-react';

const SUBJECT_COLORS = [
  { bg: 'hsl(220, 72%, 50%, 0.12)', border: 'hsl(220, 72%, 50%, 0.35)', text: 'hsl(220, 72%, 40%)' },
  { bg: 'hsl(38, 92%, 55%, 0.12)', border: 'hsl(38, 92%, 55%, 0.35)', text: 'hsl(38, 70%, 35%)' },
  { bg: 'hsl(160, 60%, 45%, 0.12)', border: 'hsl(160, 60%, 45%, 0.35)', text: 'hsl(160, 60%, 30%)' },
  { bg: 'hsl(0, 72%, 55%, 0.12)', border: 'hsl(0, 72%, 55%, 0.35)', text: 'hsl(0, 60%, 40%)' },
  { bg: 'hsl(280, 60%, 55%, 0.12)', border: 'hsl(280, 60%, 55%, 0.35)', text: 'hsl(280, 50%, 40%)' },
  { bg: 'hsl(190, 70%, 45%, 0.12)', border: 'hsl(190, 70%, 45%, 0.35)', text: 'hsl(190, 60%, 30%)' },
];

const SharedTimetablePage = () => {
  const { sectionId } = useParams<{ sectionId: string }>();
  const [section, setSection] = useState<{ name: string; branches?: { code: string; name: string } | null } | null>(null);
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!sectionId) return;
    (async () => {
      const [{ data: sec }, { data: tt }] = await Promise.all([
        (supabase as any)
          .from('sections')
          .select('name, branches:branch_id(code, name)')
          .eq('id', sectionId)
          .maybeSingle(),
        supabase
          .from('timetable_entries')
          .select(`
            id, day, start_time, end_time,
            subjects:subject_id(code, name, color_index),
            faculty:faculty_id(name),
            rooms:room_id(name)
          `)
          .eq('section_id', sectionId),
      ]);
      setSection(sec);
      setEntries(tt || []);
      setLoading(false);
    })();
  }, [sectionId]);

  const config = getSchoolConfig();
  const DAYS = config.workingDays;
  const slotDefs = generateSlotsFromConfig(config);
  const getEntry = (day: string, start: string) =>
    entries.find((e: any) => e.day === day && e.start_time === start);
  const getColor = (idx: number) => SUBJECT_COLORS[idx % SUBJECT_COLORS.length];

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <header className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
            <CalendarClock className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-display font-bold text-xl text-foreground">
              {section ? `${section.branches?.code ? section.branches.code + ' • ' : ''}${section.name}` : 'Timetable'}
            </h1>
            <p className="text-xs text-muted-foreground">Public class schedule</p>
          </div>
        </header>

        {loading ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">Loading…</p>
          </div>
        ) : !section ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-4xl mb-4">❓</p>
            <p className="text-muted-foreground">This section link is invalid or has been removed.</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-4xl mb-4">🗓️</p>
            <p className="text-muted-foreground">No timetable has been generated for this section yet.</p>
          </div>
        ) : (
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
                    <td className="p-3 text-sm font-semibold text-foreground whitespace-nowrap">{day}</td>
                    {slotDefs.map((slot, i) => {
                      const entry = getEntry(day, slot.start);
                      if (!entry) return <td key={i} className="p-2"><div className="h-16" /></td>;
                      const color = getColor(entry.subjects?.color_index ?? 0);
                      return (
                        <td key={i} className="p-2">
                          <div
                            className="rounded-lg border p-2 h-16 flex flex-col justify-center"
                            style={{ backgroundColor: color.bg, borderColor: color.border, color: color.text }}
                          >
                            <p className="font-semibold text-xs truncate">{entry.subjects?.code || '?'}</p>
                            <p className="text-[10px] opacity-75 truncate">{entry.faculty?.name || '?'}</p>
                            <p className="text-[10px] opacity-60 truncate">{entry.rooms?.name || '?'}</p>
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

export default SharedTimetablePage;