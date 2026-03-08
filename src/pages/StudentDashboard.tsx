import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';

const SUBJECT_COLORS = [
  { bg: 'hsl(220, 72%, 50%, 0.12)', border: 'hsl(220, 72%, 50%, 0.35)', text: 'hsl(220, 72%, 40%)' },
  { bg: 'hsl(38, 92%, 55%, 0.12)', border: 'hsl(38, 92%, 55%, 0.35)', text: 'hsl(38, 70%, 35%)' },
  { bg: 'hsl(160, 60%, 45%, 0.12)', border: 'hsl(160, 60%, 45%, 0.35)', text: 'hsl(160, 60%, 30%)' },
  { bg: 'hsl(0, 72%, 55%, 0.12)', border: 'hsl(0, 72%, 55%, 0.35)', text: 'hsl(0, 60%, 40%)' },
  { bg: 'hsl(280, 60%, 55%, 0.12)', border: 'hsl(280, 60%, 55%, 0.35)', text: 'hsl(280, 50%, 40%)' },
  { bg: 'hsl(190, 70%, 45%, 0.12)', border: 'hsl(190, 70%, 45%, 0.35)', text: 'hsl(190, 60%, 30%)' },
];

const StudentDashboard = () => {
  const { signOut, setUserRole } = useAuth();
  const navigate = useNavigate();

  const handleSwitchRole = () => {
    setUserRole(null);
    navigate('/role-select');
  };
  const [branches, setBranches] = useState<{ id: string; name: string; code: string }[]>([]);
  const [sections, setSections] = useState<{ id: string; name: string }[]>([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const config = getSchoolConfig();
  const DAYS = config.workingDays;
  const slotDefs = generateSlotsFromConfig(config);

  useEffect(() => {
    supabase.from('branches').select('id, name, code').then(({ data }) => {
      if (data) setBranches(data);
    });
  }, []);

  useEffect(() => {
    if (!selectedBranch) { setSections([]); return; }
    supabase.from('sections').select('id, name').eq('branch_id', selectedBranch).then(({ data }) => {
      if (data) setSections(data);
    });
  }, [selectedBranch]);

  useEffect(() => {
    if (!selectedSection) { setEntries([]); return; }
    setLoading(true);
    supabase
      .from('timetable_entries')
      .select(`
        id, day, start_time, end_time,
        subjects:subject_id(code, name, color_index),
        faculty:faculty_id(name),
        rooms:room_id(name)
      `)
      .eq('section_id', selectedSection)
      .then(({ data }) => {
        setEntries(data || []);
        setLoading(false);
      });
  }, [selectedSection]);

  const getEntry = (day: string, slotStart: string) =>
    entries.find((e: any) => e.day === day && e.start_time === slotStart);

  const getColor = (idx: number) => SUBJECT_COLORS[idx % SUBJECT_COLORS.length];

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <PageHeader title="My Class Timetable" subtitle="Select your branch and section" />
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleSwitchRole}>Switch Role</Button>
            <Button variant="outline" onClick={signOut}>Sign Out</Button>
          </div>
        </div>

        <div className="bg-card rounded-xl p-4 card-shadow mb-4 flex flex-wrap gap-4 items-end">
          <div className="min-w-[180px]">
            <label className="text-sm font-medium text-foreground mb-1 block">Branch</label>
            <Select value={selectedBranch} onValueChange={v => { setSelectedBranch(v); setSelectedSection(''); }}>
              <SelectTrigger><SelectValue placeholder="Select branch" /></SelectTrigger>
              <SelectContent>
                {branches.map(b => (
                  <SelectItem key={b.id} value={b.id}>{b.code} – {b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-[140px]">
            <label className="text-sm font-medium text-foreground mb-1 block">Section</label>
            <Select value={selectedSection} onValueChange={setSelectedSection} disabled={!selectedBranch}>
              <SelectTrigger><SelectValue placeholder="Select section" /></SelectTrigger>
              <SelectContent>
                {sections.map(s => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {loading ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">Loading timetable...</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-4xl mb-4">🎓</p>
            <p className="text-muted-foreground">
              {selectedSection ? 'No timetable generated for this section yet.' : 'Select your branch and section to view timetable.'}
            </p>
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

export default StudentDashboard;
