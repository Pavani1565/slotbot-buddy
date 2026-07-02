import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import { buildDisplayDays, buildDisplaySlots } from '@/lib/timetableDisplay';
import { downloadElementAsPDF, downloadElementAsPNG } from '@/lib/downloadTimetable';
import { FileImage, FileText, History } from 'lucide-react';

const SUBJECT_COLORS = [
  { bg: 'hsl(220, 72%, 50%, 0.12)', border: 'hsl(220, 72%, 50%, 0.35)', text: 'hsl(220, 72%, 40%)' },
  { bg: 'hsl(38, 92%, 55%, 0.12)', border: 'hsl(38, 92%, 55%, 0.35)', text: 'hsl(38, 70%, 35%)' },
  { bg: 'hsl(160, 60%, 45%, 0.12)', border: 'hsl(160, 60%, 45%, 0.35)', text: 'hsl(160, 60%, 30%)' },
  { bg: 'hsl(0, 72%, 55%, 0.12)', border: 'hsl(0, 72%, 55%, 0.35)', text: 'hsl(0, 60%, 40%)' },
  { bg: 'hsl(280, 60%, 55%, 0.12)', border: 'hsl(280, 60%, 55%, 0.35)', text: 'hsl(280, 50%, 40%)' },
  { bg: 'hsl(190, 70%, 45%, 0.12)', border: 'hsl(190, 70%, 45%, 0.35)', text: 'hsl(190, 60%, 30%)' },
];

interface VersionRow {
  id: string;
  name: string;
  generation_type: string;
  notes: string;
  total_classes: number;
  created_at: string;
  sections?: { name: string; branches?: { code: string } | null } | null;
}

const TimetableHistoryPage = () => {
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const gridRef = useRef<HTMLDivElement>(null);

  const config = getSchoolConfig();
  const days = buildDisplayDays(config.workingDays, entries);
  const slots = buildDisplaySlots(generateSlotsFromConfig(config), entries);

  useEffect(() => {
    (async () => {
      const { data } = await (supabase as any)
        .from('timetable_versions')
        .select('id, name, generation_type, notes, total_classes, created_at, sections:section_id(name, branches:branch_id(code))')
        .order('created_at', { ascending: false })
        .limit(50);
      const rows = (data || []) as VersionRow[];
      setVersions(rows);
      setSelectedVersionId(rows[0]?.id || '');
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (!selectedVersionId) { setEntries([]); return; }
    (async () => {
      const { data } = await (supabase as any)
        .from('timetable_version_entries')
        .select(`
          id, day, start_time, end_time, adjustment_label,
          subjects:subject_id(code, name, color_index),
          faculty:faculty_id(name),
          rooms:room_id(name)
        `)
        .eq('version_id', selectedVersionId);
      setEntries(data || []);
    })();
  }, [selectedVersionId]);

  const selectedVersion = versions.find(version => version.id === selectedVersionId);
  const getEntry = (day: string, start: string) => entries.find(entry => entry.day === day && entry.start_time === start);
  const getColor = (idx: number) => SUBJECT_COLORS[idx % SUBJECT_COLORS.length];
  const filename = `timetable-history-${selectedVersion?.sections?.branches?.code || 'section'}-${selectedVersion?.sections?.name || 'version'}`;

  const subjectLegend = useMemo(() => {
    const map = new Map<string, any>();
    entries.forEach(entry => {
      if (entry.subjects?.code) map.set(entry.subjects.code, entry.subjects);
    });
    return Array.from(map.values());
  }, [entries]);

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-start justify-between gap-3 mb-4">
          <PageHeader title="Timetable History" subtitle={`${versions.length} saved version(s)`} backTo="/dashboard" />
          {entries.length > 0 && (
            <div className="flex flex-wrap gap-2 justify-end">
              <Button variant="outline" size="sm" onClick={() => gridRef.current && downloadElementAsPDF(gridRef.current, filename)}>
                <FileText className="w-4 h-4 mr-1.5" /> PDF
              </Button>
              <Button variant="outline" size="sm" onClick={() => gridRef.current && downloadElementAsPNG(gridRef.current, filename)}>
                <FileImage className="w-4 h-4 mr-1.5" /> Image
              </Button>
            </div>
          )}
        </div>

        <div className="bg-card rounded-xl p-4 card-shadow mb-4">
          <label className="text-sm text-muted-foreground mb-1 block">Saved version</label>
          <select
            value={selectedVersionId}
            onChange={event => setSelectedVersionId(event.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            {versions.map(version => (
              <option key={version.id} value={version.id}>
                {version.sections?.branches?.code}-{version.sections?.name} • {new Date(version.created_at).toLocaleString()} • {version.total_classes} classes
              </option>
            ))}
          </select>
          {selectedVersion && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1">
                <History className="w-3 h-3" /> {selectedVersion.generation_type.replace('_', ' ')}
              </span>
              {selectedVersion.notes && <span>{selectedVersion.notes}</span>}
            </div>
          )}
        </div>

        {loading ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center"><p className="text-muted-foreground">Loading…</p></div>
        ) : versions.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center"><p className="text-muted-foreground">No saved timetables yet. Generate a timetable to create the first version.</p></div>
        ) : entries.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center"><p className="text-muted-foreground">This version has no classes saved.</p></div>
        ) : (
          <>
            <div className="bg-card rounded-xl p-4 card-shadow mb-4 flex flex-wrap gap-3">
              {subjectLegend.map(subject => {
                const color = getColor(subject.color_index || 0);
                return (
                  <div key={subject.code} className="flex items-center gap-2 text-sm">
                    <span className="w-4 h-4 rounded border" style={{ backgroundColor: color.bg, borderColor: color.border }} />
                    <span className="text-foreground font-medium">{subject.code}</span>
                    <span className="text-muted-foreground">– {subject.name}</span>
                  </div>
                );
              })}
            </div>

            <div ref={gridRef} className="bg-card rounded-xl card-shadow overflow-x-auto">
              <table className="w-full min-w-[700px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className="p-3 text-left font-display text-sm text-muted-foreground w-28">Day</th>
                    {slots.map(slot => (
                      <th key={slot.start} className="p-3 text-center font-display text-xs text-foreground">
                        {slot.start}<br />{slot.end}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {days.map(day => (
                    <tr key={day} className="border-b border-border last:border-0">
                      <td className="p-3 text-sm font-semibold text-foreground whitespace-nowrap">{day}</td>
                      {slots.map(slot => {
                        const entry = getEntry(day, slot.start);
                        if (!entry) return <td key={slot.start} className="p-2"><div className="h-16" /></td>;
                        const color = getColor(entry.subjects?.color_index || 0);
                        return (
                          <td key={slot.start} className="p-2">
                            <div className="rounded-lg border p-2 h-16 flex flex-col justify-center" style={{ backgroundColor: color.bg, borderColor: color.border, color: color.text }}>
                              <p className="font-semibold text-xs truncate">{entry.subjects?.name || '?'}</p>
                              <p className="text-[10px] opacity-75 truncate">{entry.faculty?.name || '?'}</p>
                              <p className="text-[10px] opacity-60 truncate">{entry.adjustment_label || entry.rooms?.name || '?'}</p>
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

export default TimetableHistoryPage;