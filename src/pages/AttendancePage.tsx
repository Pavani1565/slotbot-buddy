import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/hooks/use-toast';
import { Calendar, Save, CheckCircle2, XCircle, History } from 'lucide-react';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';

interface Section { id: string; name: string; branch_id: string; }
interface Branch { id: string; code: string; name: string; }
interface Student { id: string; roll_no: string; name: string; section_id: string; }
interface TTEntry {
  id: string; day: string; start_time: string; end_time: string;
  subject_id: string; faculty_id: string; section_id: string;
  subjects?: { code: string; name: string };
  faculty?: { name: string };
}

const dayName = (d: Date) => ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d.getDay()];

const AttendancePage = () => {
  const config = getSchoolConfig();
  const slots = useMemo(() => generateSlotsFromConfig(config), [config]);

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [entries, setEntries] = useState<TTEntry[]>([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [statuses, setStatuses] = useState<Record<string, 'present' | 'absent'>>({});
  const [saving, setSaving] = useState(false);

  // History view: all attendance ever recorded for the selected section
  const [historyRows, setHistoryRows] = useState<any[]>([]);
  const [subjectsMap, setSubjectsMap] = useState<Record<string, { code: string; name: string }>>({});
  const [studentsMap, setStudentsMap] = useState<Record<string, { roll_no: string; name: string }>>({});

  const day = dayName(new Date(date + 'T00:00:00'));
  const filteredSections = sections.filter(s => !selectedBranch || s.branch_id === selectedBranch);

  // Find timetable entry for selected day/section/slot
  const matchedEntry = entries.find(e =>
    e.section_id === selectedSection && e.day === day && e.start_time === selectedSlot
  );

  useEffect(() => {
    Promise.all([
      supabase.from('branches').select('*').order('code'),
      supabase.from('sections').select('*').order('name'),
    ]).then(([b, s]) => {
      if (b.data) setBranches(b.data);
      if (s.data) setSections(s.data);
    });
  }, []);

  // Fetch students + timetable when section changes
  useEffect(() => {
    if (!selectedSection) { setStudents([]); setEntries([]); return; }
    Promise.all([
      supabase.from('students').select('*').eq('section_id', selectedSection).order('roll_no'),
      supabase.from('timetable_entries').select(`
        id, day, start_time, end_time, subject_id, faculty_id, section_id,
        subjects:subject_id(code, name),
        faculty:faculty_id(name)
      `).eq('section_id', selectedSection),
    ]).then(([st, tt]) => {
      if (st.data) {
        setStudents(st.data);
        setStudentsMap(Object.fromEntries(st.data.map((s: any) => [s.id, { roll_no: s.roll_no, name: s.name }])));
        // default present
        const init: Record<string, 'present' | 'absent'> = {};
        st.data.forEach(s => { init[s.id] = 'present'; });
        setStatuses(init);
      }
      if (tt.data) {
        setEntries(tt.data as any);
        const sm: Record<string, { code: string; name: string }> = {};
        (tt.data as any[]).forEach((e: any) => {
          if (e.subjects) sm[e.subject_id] = e.subjects;
        });
        setSubjectsMap(sm);
      }
    });
  }, [selectedSection]);

  // Load full attendance history for the selected section (all dates, all periods)
  useEffect(() => {
    if (!selectedSection) { setHistoryRows([]); return; }
    supabase.from('attendance').select('*')
      .eq('section_id', selectedSection)
      .order('attendance_date', { ascending: false })
      .order('start_time', { ascending: true })
      .then(({ data }) => { if (data) setHistoryRows(data); });
  }, [selectedSection, saving]);

  // Load existing attendance if any
  useEffect(() => {
    if (!matchedEntry || students.length === 0) return;
    supabase.from('attendance').select('*')
      .eq('attendance_date', date)
      .eq('start_time', selectedSlot)
      .eq('section_id', selectedSection)
      .eq('subject_id', matchedEntry.subject_id)
      .then(({ data }) => {
        if (data && data.length > 0) {
          const map: Record<string, 'present' | 'absent'> = {};
          students.forEach(s => { map[s.id] = 'present'; });
          data.forEach((r: any) => { map[r.student_id] = r.status as any; });
          setStatuses(map);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchedEntry?.id, date, students.length]);

  const toggle = (id: string) => {
    setStatuses(prev => ({ ...prev, [id]: prev[id] === 'present' ? 'absent' : 'present' }));
  };

  const markAll = (status: 'present' | 'absent') => {
    const map: Record<string, 'present' | 'absent'> = {};
    students.forEach(s => { map[s.id] = status; });
    setStatuses(map);
  };

  const handleSave = async () => {
    if (!matchedEntry) {
      toast({ title: 'No class scheduled', description: 'No timetable entry for this section, day & period.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const rows = students.map(s => ({
      attendance_date: date,
      day,
      start_time: matchedEntry.start_time,
      end_time: matchedEntry.end_time,
      section_id: selectedSection,
      subject_id: matchedEntry.subject_id,
      faculty_id: matchedEntry.faculty_id,
      student_id: s.id,
      status: statuses[s.id] || 'present',
    }));
    // upsert by unique constraint
    const { error } = await supabase.from('attendance').upsert(rows, {
      onConflict: 'attendance_date,start_time,section_id,subject_id,student_id',
    });
    setSaving(false);
    if (error) {
      toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Attendance saved', description: `${rows.length} students recorded.` });
  };

  const presentCount = Object.values(statuses).filter(s => s === 'present').length;
  const absentCount = students.length - presentCount;

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-5xl mx-auto">
        <PageHeader title="Mark Attendance" subtitle="Per-period attendance linked to the timetable" backTo="/teacher" />
        <Tabs defaultValue="mark" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="mark"><CheckCircle2 className="w-4 h-4 mr-1.5" />Mark</TabsTrigger>
            <TabsTrigger value="history"><History className="w-4 h-4 mr-1.5" />History</TabsTrigger>
          </TabsList>
          <TabsContent value="mark">
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Date</label>
              <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Day</label>
              <Input value={day} disabled />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Branch</label>
              <Select value={selectedBranch} onValueChange={v => { setSelectedBranch(v); setSelectedSection(''); }}>
                <SelectTrigger><SelectValue placeholder="Branch" /></SelectTrigger>
                <SelectContent>
                  {branches.map(b => <SelectItem key={b.id} value={b.id}>{b.code}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Section</label>
              <Select value={selectedSection} onValueChange={setSelectedSection} disabled={!selectedBranch}>
                <SelectTrigger><SelectValue placeholder="Section" /></SelectTrigger>
                <SelectContent>
                  {filteredSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Period</label>
              <Select value={selectedSlot} onValueChange={setSelectedSlot}>
                <SelectTrigger><SelectValue placeholder="Period" /></SelectTrigger>
                <SelectContent>
                  {slots.map(s => <SelectItem key={s.start} value={s.start}>{s.start}–{s.end}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {selectedSection && selectedSlot && (
            <div className="mt-4 p-3 rounded-lg bg-muted/40 text-sm">
              {matchedEntry ? (
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-foreground">
                  <span><Calendar className="inline w-4 h-4 mr-1 text-primary" /> {date} ({day})</span>
                  <span><strong>Subject:</strong> {matchedEntry.subjects?.code} – {matchedEntry.subjects?.name}</span>
                  <span><strong>Faculty:</strong> {matchedEntry.faculty?.name}</span>
                </div>
              ) : (
                <p className="text-muted-foreground">No class scheduled for this section at this period on {day}.</p>
              )}
            </div>
          )}
        </div>

        {students.length > 0 && matchedEntry && (
          <div className="bg-card rounded-xl p-6 card-shadow">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="font-display font-semibold text-foreground">
                Students ({students.length}) — Present: {presentCount}, Absent: {absentCount}
              </h3>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => markAll('present')}>All Present</Button>
                <Button variant="outline" size="sm" onClick={() => markAll('absent')}>All Absent</Button>
                <Button size="sm" onClick={handleSave} disabled={saving} className="gap-1">
                  <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save'}
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {students.map(s => {
                const isPresent = statuses[s.id] === 'present';
                return (
                  <button
                    key={s.id}
                    onClick={() => toggle(s.id)}
                    className={`flex items-center justify-between p-3 rounded-lg border transition-colors text-left ${
                      isPresent
                        ? 'bg-primary/10 border-primary/30 text-foreground'
                        : 'bg-destructive/10 border-destructive/40 text-foreground'
                    }`}
                  >
                    <span className="text-sm font-medium">{s.roll_no} — {s.name}</span>
                    {isPresent
                      ? <CheckCircle2 className="w-4 h-4 text-primary" />
                      : <XCircle className="w-4 h-4 text-destructive" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
          </TabsContent>

          <TabsContent value="history">
            {!selectedSection ? (
              <div className="bg-card rounded-xl p-12 card-shadow text-center">
                <p className="text-muted-foreground">Pick a branch & section above (in the Mark tab) to view history.</p>
              </div>
            ) : historyRows.length === 0 ? (
              <div className="bg-card rounded-xl p-12 card-shadow text-center">
                <p className="text-muted-foreground">No attendance has been recorded for this section yet.</p>
              </div>
            ) : (
              <div className="bg-card rounded-xl card-shadow overflow-x-auto">
                <div className="p-4 border-b border-border">
                  <p className="text-sm text-muted-foreground">
                    Showing all <strong className="text-foreground">{historyRows.length}</strong> attendance records for this section (most recent first).
                  </p>
                </div>
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="p-3 text-left text-xs font-display text-muted-foreground">Date</th>
                      <th className="p-3 text-left text-xs font-display text-muted-foreground">Day</th>
                      <th className="p-3 text-left text-xs font-display text-muted-foreground">Period</th>
                      <th className="p-3 text-left text-xs font-display text-muted-foreground">Subject</th>
                      <th className="p-3 text-left text-xs font-display text-muted-foreground">Roll</th>
                      <th className="p-3 text-left text-xs font-display text-muted-foreground">Student</th>
                      <th className="p-3 text-center text-xs font-display text-muted-foreground">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyRows.map(r => {
                      const sub = subjectsMap[r.subject_id];
                      const stu = studentsMap[r.student_id];
                      return (
                        <tr key={r.id} className="border-b border-border last:border-0">
                          <td className="p-3 text-sm">{r.attendance_date}</td>
                          <td className="p-3 text-sm text-muted-foreground">{r.day}</td>
                          <td className="p-3 text-sm">{r.start_time}–{r.end_time}</td>
                          <td className="p-3 text-sm">{sub ? `${sub.code}` : '—'}</td>
                          <td className="p-3 text-sm">{stu?.roll_no || '—'}</td>
                          <td className="p-3 text-sm">{stu?.name || '—'}</td>
                          <td className="p-3 text-sm text-center">
                            {r.status === 'present'
                              ? <span className="inline-flex items-center gap-1 text-primary font-medium"><CheckCircle2 className="w-3.5 h-3.5" /> Present</span>
                              : <span className="inline-flex items-center gap-1 text-destructive font-medium"><XCircle className="w-3.5 h-3.5" /> Absent</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default AttendancePage;
