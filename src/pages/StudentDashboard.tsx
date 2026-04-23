import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import { LogOut, CalendarDays, ClipboardCheck, FileSpreadsheet, Link2 } from 'lucide-react';

const SUBJECT_COLORS = [
  { bg: 'hsl(220, 72%, 50%, 0.12)', border: 'hsl(220, 72%, 50%, 0.35)', text: 'hsl(220, 72%, 40%)' },
  { bg: 'hsl(38, 92%, 55%, 0.12)', border: 'hsl(38, 92%, 55%, 0.35)', text: 'hsl(38, 70%, 35%)' },
  { bg: 'hsl(160, 60%, 45%, 0.12)', border: 'hsl(160, 60%, 45%, 0.35)', text: 'hsl(160, 60%, 30%)' },
  { bg: 'hsl(0, 72%, 55%, 0.12)', border: 'hsl(0, 72%, 55%, 0.35)', text: 'hsl(0, 60%, 40%)' },
  { bg: 'hsl(280, 60%, 55%, 0.12)', border: 'hsl(280, 60%, 55%, 0.35)', text: 'hsl(280, 50%, 40%)' },
  { bg: 'hsl(190, 70%, 45%, 0.12)', border: 'hsl(190, 70%, 45%, 0.35)', text: 'hsl(190, 60%, 30%)' },
];

// Extracted OUTSIDE the parent component so React doesn't remount it on every
// render of StudentDashboard — that remount was stealing focus from the inputs
// after every keystroke.
interface SelfLinkCardProps {
  branches: { id: string; code: string; name: string }[];
  linkSections: { id: string; name: string; branch_id: string }[];
  linkBranch: string;
  setLinkBranch: (v: string) => void;
  linkSection: string;
  setLinkSection: (v: string) => void;
  linkRoll: string;
  setLinkRoll: (v: string) => void;
  linking: boolean;
  onLink: () => void;
}
const SelfLinkCard = ({
  branches, linkSections, linkBranch, setLinkBranch,
  linkSection, setLinkSection, linkRoll, setLinkRoll, linking, onLink,
}: SelfLinkCardProps) => (
  <div className="bg-card rounded-xl p-5 card-shadow mb-4 border border-primary/20">
    <div className="flex items-center gap-2 mb-1">
      <Link2 className="w-4 h-4 text-primary" />
      <p className="text-sm font-semibold text-foreground">Link your account to your roll number</p>
    </div>
    <p className="text-xs text-muted-foreground mb-3">
      Pick your branch & section, then enter your roll number. This unlocks your personal attendance & marks.
    </p>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
      <Select value={linkBranch} onValueChange={v => { setLinkBranch(v); setLinkSection(''); }}>
        <SelectTrigger><SelectValue placeholder="Branch" /></SelectTrigger>
        <SelectContent>
          {branches.map(b => <SelectItem key={b.id} value={b.id}>{b.code} — {b.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={linkSection} onValueChange={setLinkSection} disabled={!linkBranch}>
        <SelectTrigger><SelectValue placeholder="Section" /></SelectTrigger>
        <SelectContent>
          {linkSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Input placeholder="Your Roll No" value={linkRoll} onChange={e => setLinkRoll(e.target.value)} maxLength={20} />
    </div>
    <Button size="sm" onClick={onLink} disabled={linking} className="gap-1.5">
      <Link2 className="w-4 h-4" /> {linking ? 'Linking…' : 'Link my account'}
    </Button>
  </div>
);

const StudentDashboard = () => {
  const { user, signOut } = useAuth();
  const [linkedSection, setLinkedSection] = useState<{
    id: string;
    name: string;
    show_attendance: boolean;
    show_marks: boolean;
    branches?: { code: string; name: string } | null;
  } | null>(null);
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Student record (linked via user_id) for attendance & marks
  const [studentRow, setStudentRow] = useState<{
    id: string; name: string; roll_no: string; section_id: string;
  } | null>(null);
  const [sectionPerms, setSectionPerms] = useState<{ show_attendance: boolean; show_marks: boolean }>({
    show_attendance: false, show_marks: false,
  });
  const [attendance, setAttendance] = useState<any[]>([]);
  const [marks, setMarks] = useState<any[]>([]);
  const [examTypes, setExamTypes] = useState<{ id: string; name: string; max_marks: number }[]>([]);
  const [allSubjects, setAllSubjects] = useState<{ id: string; code: string; name: string }[]>([]);

  // Browseable section list for timetable (works even without linking)
  const [branches, setBranches] = useState<{ id: string; code: string; name: string }[]>([]);
  const [allSections, setAllSections] = useState<{ id: string; name: string; branch_id: string }[]>([]);
  const [browseBranch, setBrowseBranch] = useState('');
  const [browseSection, setBrowseSection] = useState('');
  const [browseEntries, setBrowseEntries] = useState<any[]>([]);

  // Self-link form state — student claims their own roster row by roll no
  const [linkBranch, setLinkBranch] = useState('');
  const [linkSection, setLinkSection] = useState('');
  const [linkRoll, setLinkRoll] = useState('');
  const [linking, setLinking] = useState(false);

  // Load student row + their attendance / marks (RLS ensures only own data)
  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      // Always load branches + sections so unlinked students can still view a timetable
      const [{ data: br }, { data: secs }] = await Promise.all([
        supabase.from('branches').select('id, code, name').order('code'),
        supabase.from('sections').select('id, name, branch_id').order('name'),
      ]);
      setBranches(br || []);
      setAllSections(secs || []);

      const { data: stu } = await supabase
        .from('students').select('id, name, roll_no, section_id').eq('user_id', user.id).maybeSingle();
      if (!stu) {
        setStudentRow(null);
        setLinkedSection(null);
        setEntries([]);
        setLoading(false);
        return;
      }
      setStudentRow(stu);
      const [{ data: att }, { data: mk }, { data: ex }, { data: subs }, { data: sec }, { data: timetable }] = await Promise.all([
        supabase.from('attendance').select('id, attendance_date, status, subject_id').eq('student_id', stu.id),
        supabase.from('marks').select('id, marks_obtained, max_marks, subject_id, exam_type_id').eq('student_id', stu.id),
        supabase.from('exam_types').select('id, name, max_marks').order('display_order'),
        supabase.from('subjects').select('id, code, name'),
        (supabase as any)
          .from('sections')
          .select('id, name, show_attendance, show_marks, branches:branch_id(code, name)')
          .eq('id', stu.section_id)
          .maybeSingle(),
        supabase
          .from('timetable_entries')
          .select(`
            id, day, start_time, end_time,
            subjects:subject_id(code, name, color_index),
            faculty:faculty_id(name),
            rooms:room_id(name)
          `)
          .eq('section_id', stu.section_id),
      ]);
      setAttendance(att || []);
      setMarks(mk || []);
      setExamTypes(ex || []);
      setAllSubjects(subs || []);
      setEntries(timetable || []);
      if (sec) {
        setLinkedSection(sec);
        setSectionPerms({ show_attendance: !!sec.show_attendance, show_marks: !!sec.show_marks });
      }
      setLoading(false);
    })();
  }, [user]);

  // Load timetable for browsed section (when student isn't linked)
  useEffect(() => {
    if (!browseSection) { setBrowseEntries([]); return; }
    (async () => {
      const { data } = await supabase
        .from('timetable_entries')
        .select(`
          id, day, start_time, end_time,
          subjects:subject_id(code, name, color_index),
          faculty:faculty_id(name),
          rooms:room_id(name)
        `)
        .eq('section_id', browseSection);
      setBrowseEntries(data || []);
    })();
  }, [browseSection]);

  const subjectMap = Object.fromEntries(allSubjects.map(s => [s.id, s]));

  // Group attendance by subject for percentage calculation
  const attendanceBySubject = attendance.reduce((acc: Record<string, { total: number; present: number }>, a) => {
    const sid = a.subject_id;
    if (!acc[sid]) acc[sid] = { total: 0, present: 0 };
    acc[sid].total += 1;
    if (a.status === 'present') acc[sid].present += 1;
    return acc;
  }, {});

  const config = getSchoolConfig();
  const DAYS = config.workingDays;
  const slotDefs = generateSlotsFromConfig(config);

  const getEntry = (day: string, slotStart: string) =>
    entries.find((e: any) => e.day === day && e.start_time === slotStart);

  const getBrowseEntry = (day: string, slotStart: string) =>
    browseEntries.find((e: any) => e.day === day && e.start_time === slotStart);

  const filteredBrowseSections = allSections.filter(s => !browseBranch || s.branch_id === browseBranch);
  const linkSections = allSections.filter(s => !linkBranch || s.branch_id === linkBranch);

  const getColor = (idx: number) => SUBJECT_COLORS[idx % SUBJECT_COLORS.length];

  const handleSelfLink = async () => {
    if (!user) return;
    if (!linkSection || !linkRoll.trim()) {
      toast({ title: 'Missing info', description: 'Pick your branch & section and enter your roll number.', variant: 'destructive' });
      return;
    }
    setLinking(true);
    // Find the unlinked roster row that matches section + roll no
    const { data: row, error: findErr } = await supabase
      .from('students')
      .select('id, user_id, name')
      .eq('section_id', linkSection)
      .eq('roll_no', linkRoll.trim())
      .maybeSingle();
    if (findErr || !row) {
      setLinking(false);
      toast({ title: 'No matching roll number', description: 'Ask your teacher to add your roll number to the roster.', variant: 'destructive' });
      return;
    }
    if (row.user_id && row.user_id !== user.id) {
      setLinking(false);
      toast({ title: 'Already claimed', description: 'This roll number is already linked to another account.', variant: 'destructive' });
      return;
    }
    const { error: updErr } = await supabase
      .from('students')
      .update({ user_id: user.id })
      .eq('id', row.id);
    setLinking(false);
    if (updErr) {
      toast({ title: 'Could not link', description: updErr.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Linked!', description: `Welcome, ${row.name}. Reloading…` });
    setTimeout(() => window.location.reload(), 800);
  };

  const SelfLinkCard = () => (
    <div className="bg-card rounded-xl p-5 card-shadow mb-4 border border-primary/20">
      <div className="flex items-center gap-2 mb-1">
        <Link2 className="w-4 h-4 text-primary" />
        <p className="text-sm font-semibold text-foreground">Link your account to your roll number</p>
      </div>
      <p className="text-xs text-muted-foreground mb-3">
        Pick your branch & section, then enter your roll number. This unlocks your personal attendance & marks.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
        <Select value={linkBranch} onValueChange={v => { setLinkBranch(v); setLinkSection(''); }}>
          <SelectTrigger><SelectValue placeholder="Branch" /></SelectTrigger>
          <SelectContent>
            {branches.map(b => <SelectItem key={b.id} value={b.id}>{b.code} — {b.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={linkSection} onValueChange={setLinkSection} disabled={!linkBranch}>
          <SelectTrigger><SelectValue placeholder="Section" /></SelectTrigger>
          <SelectContent>
            {linkSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input placeholder="Your Roll No" value={linkRoll} onChange={e => setLinkRoll(e.target.value)} maxLength={20} />
      </div>
      <Button size="sm" onClick={handleSelfLink} disabled={linking} className="gap-1.5">
        <Link2 className="w-4 h-4" /> {linking ? 'Linking…' : 'Link my account'}
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <PageHeader
            title="Student Dashboard"
            subtitle={studentRow ? `${studentRow.name} • Roll ${studentRow.roll_no}` : 'View your timetable, attendance & marks'}
          />
          <Button variant="outline" size="sm" onClick={signOut}>
            <LogOut className="w-4 h-4 mr-1.5" /> Sign Out
          </Button>
        </div>

        <Tabs defaultValue="timetable" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="timetable"><CalendarDays className="w-4 h-4 mr-1.5" />Timetable</TabsTrigger>
            <TabsTrigger value="attendance"><ClipboardCheck className="w-4 h-4 mr-1.5" />My Attendance</TabsTrigger>
            <TabsTrigger value="marks"><FileSpreadsheet className="w-4 h-4 mr-1.5" />My Marks</TabsTrigger>
          </TabsList>

          <TabsContent value="timetable">
        {studentRow && linkedSection && (
          <div className="bg-card rounded-xl p-4 card-shadow mb-4">
            <p className="text-sm font-medium text-foreground">
              Section: {linkedSection.branches?.code ? `${linkedSection.branches.code} • ` : ''}{linkedSection.name}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Your timetable is shown automatically from the section linked by your teacher.
            </p>
          </div>
        )}

        {!studentRow ? (
          <>
            <SelfLinkCard />
            <div className="bg-card rounded-xl p-4 card-shadow mb-4">
              <p className="text-sm font-medium text-foreground mb-1">Browse any class timetable</p>
              <p className="text-xs text-muted-foreground mb-3">
                Or just browse any section's timetable below — no link needed.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Select value={browseBranch} onValueChange={v => { setBrowseBranch(v); setBrowseSection(''); }}>
                  <SelectTrigger><SelectValue placeholder="Branch" /></SelectTrigger>
                  <SelectContent>
                    {branches.map(b => <SelectItem key={b.id} value={b.id}>{b.code} — {b.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={browseSection} onValueChange={setBrowseSection} disabled={!browseBranch}>
                  <SelectTrigger><SelectValue placeholder="Section" /></SelectTrigger>
                  <SelectContent>
                    {filteredBrowseSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {!browseSection ? (
              <div className="bg-card rounded-xl p-12 card-shadow text-center">
                <p className="text-4xl mb-4">📅</p>
                <p className="text-muted-foreground">Select a branch and section to view its timetable.</p>
              </div>
            ) : browseEntries.length === 0 ? (
              <div className="bg-card rounded-xl p-12 card-shadow text-center">
                <p className="text-4xl mb-4">🎓</p>
                <p className="text-muted-foreground">No timetable generated for this section yet.</p>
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
                          const entry = getBrowseEntry(day, slot.start);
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
          </>
        ) : loading ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">Loading timetable...</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-4xl mb-4">🎓</p>
            <p className="text-muted-foreground">No timetable generated for your linked section yet.</p>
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
          </TabsContent>

          <TabsContent value="attendance">
            {!studentRow ? (
              <SelfLinkCard />
            ) : !sectionPerms.show_attendance ? (
              <div className="bg-card rounded-xl p-12 card-shadow text-center">
                <p className="text-4xl mb-4">🔒</p>
                <p className="text-muted-foreground">Your teacher hasn't released attendance for viewing yet.</p>
              </div>
            ) : Object.keys(attendanceBySubject).length === 0 ? (
              <div className="bg-card rounded-xl p-12 card-shadow text-center">
                <p className="text-4xl mb-4">📋</p>
                <p className="text-muted-foreground">No attendance has been recorded for you yet.</p>
              </div>
            ) : (
              <div className="bg-card rounded-xl card-shadow overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="p-3 text-left font-display text-sm text-muted-foreground">Subject</th>
                      <th className="p-3 text-center font-display text-sm text-muted-foreground">Classes Held</th>
                      <th className="p-3 text-center font-display text-sm text-muted-foreground">Attended</th>
                      <th className="p-3 text-right font-display text-sm text-muted-foreground">Percentage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Object.entries(attendanceBySubject) as [string, { total: number; present: number }][]).map(([sid, v]) => {
                      const pct = v.total ? (v.present / v.total) * 100 : 0;
                      const sub = subjectMap[sid];
                      return (
                        <tr key={sid} className="border-b border-border last:border-0">
                          <td className="p-3 text-sm text-foreground">{sub ? `${sub.code} – ${sub.name}` : 'Unknown'}</td>
                          <td className="p-3 text-center text-sm">{v.total}</td>
                          <td className="p-3 text-center text-sm">{v.present}</td>
                          <td className={`p-3 text-right text-sm font-semibold ${pct < 75 ? 'text-destructive' : 'text-foreground'}`}>
                            {pct.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="marks">
            {!studentRow ? (
              <SelfLinkCard />
            ) : !sectionPerms.show_marks ? (
              <div className="bg-card rounded-xl p-12 card-shadow text-center">
                <p className="text-4xl mb-4">🔒</p>
                <p className="text-muted-foreground">Your teacher hasn't released marks for viewing yet.</p>
              </div>
            ) : marks.length === 0 ? (
              <div className="bg-card rounded-xl p-12 card-shadow text-center">
                <p className="text-4xl mb-4">📝</p>
                <p className="text-muted-foreground">Your teacher hasn't published any marks yet.</p>
              </div>
            ) : (
              <div className="bg-card rounded-xl card-shadow overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="p-3 text-left font-display text-sm text-muted-foreground">Subject</th>
                      <th className="p-3 text-left font-display text-sm text-muted-foreground">Exam</th>
                      <th className="p-3 text-right font-display text-sm text-muted-foreground">Marks</th>
                      <th className="p-3 text-right font-display text-sm text-muted-foreground">Percentage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {marks.map(m => {
                      const sub = subjectMap[m.subject_id];
                      const ex = examTypes.find(e => e.id === m.exam_type_id);
                      const pct = m.max_marks ? (Number(m.marks_obtained) / m.max_marks) * 100 : 0;
                      return (
                        <tr key={m.id} className="border-b border-border last:border-0">
                          <td className="p-3 text-sm text-foreground">{sub ? `${sub.code} – ${sub.name}` : 'Unknown'}</td>
                          <td className="p-3 text-sm text-muted-foreground">{ex?.name || '—'}</td>
                          <td className="p-3 text-right text-sm font-semibold text-foreground">{m.marks_obtained} / {m.max_marks}</td>
                          <td className={`p-3 text-right text-sm font-semibold ${pct < 40 ? 'text-destructive' : 'text-foreground'}`}>
                            {pct.toFixed(1)}%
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

export default StudentDashboard;
