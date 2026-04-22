import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import { LogOut, CalendarDays, ClipboardCheck, FileSpreadsheet } from 'lucide-react';

const SUBJECT_COLORS = [
  { bg: 'hsl(220, 72%, 50%, 0.12)', border: 'hsl(220, 72%, 50%, 0.35)', text: 'hsl(220, 72%, 40%)' },
  { bg: 'hsl(38, 92%, 55%, 0.12)', border: 'hsl(38, 92%, 55%, 0.35)', text: 'hsl(38, 70%, 35%)' },
  { bg: 'hsl(160, 60%, 45%, 0.12)', border: 'hsl(160, 60%, 45%, 0.35)', text: 'hsl(160, 60%, 30%)' },
  { bg: 'hsl(0, 72%, 55%, 0.12)', border: 'hsl(0, 72%, 55%, 0.35)', text: 'hsl(0, 60%, 40%)' },
  { bg: 'hsl(280, 60%, 55%, 0.12)', border: 'hsl(280, 60%, 55%, 0.35)', text: 'hsl(280, 50%, 40%)' },
  { bg: 'hsl(190, 70%, 45%, 0.12)', border: 'hsl(190, 70%, 45%, 0.35)', text: 'hsl(190, 60%, 30%)' },
];

const StudentDashboard = () => {
  const { user, signOut } = useAuth();
  const [branches, setBranches] = useState<{ id: string; name: string; code: string }[]>([]);
  const [sections, setSections] = useState<{ id: string; name: string }[]>([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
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

  // Load student row + their attendance / marks (RLS ensures only own data)
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: stu } = await supabase
        .from('students').select('id, name, roll_no, section_id').eq('user_id', user.id).maybeSingle();
      if (!stu) return;
      setStudentRow(stu);
      const [{ data: att }, { data: mk }, { data: ex }, { data: subs }, { data: sec }] = await Promise.all([
        supabase.from('attendance').select('id, attendance_date, status, subject_id').eq('student_id', stu.id),
        supabase.from('marks').select('id, marks_obtained, max_marks, subject_id, exam_type_id').eq('student_id', stu.id),
        supabase.from('exam_types').select('id, name, max_marks').order('display_order'),
        supabase.from('subjects').select('id, code, name'),
        (supabase as any).from('sections').select('show_attendance, show_marks').eq('id', stu.section_id).maybeSingle(),
      ]);
      setAttendance(att || []);
      setMarks(mk || []);
      setExamTypes(ex || []);
      setAllSubjects(subs || []);
      if (sec) setSectionPerms({ show_attendance: !!sec.show_attendance, show_marks: !!sec.show_marks });
    })();
  }, [user]);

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
          </TabsContent>

          <TabsContent value="attendance">
            {!studentRow ? (
              <div className="bg-card rounded-xl p-12 card-shadow text-center">
                <p className="text-4xl mb-4">🔗</p>
                <p className="text-muted-foreground">Your account isn't linked to a student record yet. Ask your teacher to link your roll number.</p>
              </div>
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
              <div className="bg-card rounded-xl p-12 card-shadow text-center">
                <p className="text-4xl mb-4">🔗</p>
                <p className="text-muted-foreground">Your account isn't linked to a student record yet.</p>
              </div>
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
