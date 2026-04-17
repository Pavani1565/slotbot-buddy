import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { BarChart3 } from 'lucide-react';

interface Section { id: string; name: string; branch_id: string; }
interface Branch { id: string; code: string; }
interface Student { id: string; roll_no: string; name: string; section_id: string; }
interface Subject { id: string; code: string; name: string; }
interface ExamType { id: string; name: string; max_marks: number; }

const ReportsPage = () => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [examTypes, setExamTypes] = useState<ExamType[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [marks, setMarks] = useState<any[]>([]);

  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() - 30);
    return d.toISOString().split('T')[0];
  });
  const [toDate, setToDate] = useState(new Date().toISOString().split('T')[0]);
  const [filterStudent, setFilterStudent] = useState('all');
  const [filterSubject, setFilterSubject] = useState('all');

  useEffect(() => {
    Promise.all([
      supabase.from('branches').select('id, code').order('code'),
      supabase.from('sections').select('*').order('name'),
      supabase.from('subjects').select('id, code, name').order('code'),
      supabase.from('exam_types').select('*').order('display_order'),
    ]).then(([b, s, sub, ex]) => {
      if (b.data) setBranches(b.data);
      if (s.data) setSections(s.data);
      if (sub.data) setSubjects(sub.data);
      if (ex.data) setExamTypes(ex.data);
    });
  }, []);

  useEffect(() => {
    if (!selectedSection) { setStudents([]); return; }
    supabase.from('students').select('*').eq('section_id', selectedSection).order('roll_no')
      .then(({ data }) => { if (data) setStudents(data); });
  }, [selectedSection]);

  useEffect(() => {
    if (students.length === 0) { setAttendance([]); setMarks([]); return; }
    const ids = students.map(s => s.id);
    supabase.from('attendance').select('*')
      .in('student_id', ids)
      .gte('attendance_date', fromDate)
      .lte('attendance_date', toDate)
      .then(({ data }) => { if (data) setAttendance(data); });
    supabase.from('marks').select('*').in('student_id', ids)
      .then(({ data }) => { if (data) setMarks(data); });
  }, [students, fromDate, toDate]);

  const filteredSections = sections.filter(s => !selectedBranch || s.branch_id === selectedBranch);

  // Attendance %  per student (optionally per subject)
  const attendanceReport = useMemo(() => {
    return students
      .filter(s => filterStudent === 'all' || s.id === filterStudent)
      .map(s => {
        const recs = attendance.filter(a =>
          a.student_id === s.id &&
          (filterSubject === 'all' || a.subject_id === filterSubject)
        );
        const total = recs.length;
        const present = recs.filter(r => r.status === 'present').length;
        const pct = total ? (present / total) * 100 : 0;
        return { ...s, total, present, absent: total - present, pct };
      });
  }, [students, attendance, filterStudent, filterSubject]);

  // Marks report: rows per student, columns per exam type, for selected subject
  const marksReport = useMemo(() => {
    return students
      .filter(s => filterStudent === 'all' || s.id === filterStudent)
      .map(s => {
        const row: any = { ...s, scores: {} as Record<string, { obtained: number; max: number }> };
        examTypes.forEach(et => {
          const m = marks.find(x =>
            x.student_id === s.id &&
            x.exam_type_id === et.id &&
            (filterSubject === 'all' ? true : x.subject_id === filterSubject)
          );
          if (m) row.scores[et.id] = { obtained: Number(m.marks_obtained), max: m.max_marks };
        });
        const all = Object.values(row.scores) as { obtained: number; max: number }[];
        const total = all.reduce((sum, x) => sum + x.obtained, 0);
        const max = all.reduce((sum, x) => sum + x.max, 0);
        row.total = total; row.maxTotal = max;
        row.pct = max ? (total / max) * 100 : 0;
        return row;
      });
  }, [students, marks, examTypes, filterStudent, filterSubject]);

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <PageHeader title="Reports" subtitle="Attendance & Marks analytics" backTo="/teacher" />

        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <Select value={selectedBranch} onValueChange={v => { setSelectedBranch(v); setSelectedSection(''); }}>
              <SelectTrigger><SelectValue placeholder="Branch" /></SelectTrigger>
              <SelectContent>{branches.map(b => <SelectItem key={b.id} value={b.id}>{b.code}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={selectedSection} onValueChange={setSelectedSection} disabled={!selectedBranch}>
              <SelectTrigger><SelectValue placeholder="Section" /></SelectTrigger>
              <SelectContent>{filteredSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
            <Input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} />
            <Input type="date" value={toDate} onChange={e => setToDate(e.target.value)} />
            <Select value={filterStudent} onValueChange={setFilterStudent}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All students</SelectItem>
                {students.map(s => <SelectItem key={s.id} value={s.id}>{s.roll_no} – {s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterSubject} onValueChange={setFilterSubject}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All subjects</SelectItem>
                {subjects.map(s => <SelectItem key={s.id} value={s.id}>{s.code}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {students.length === 0 ? (
          <div className="bg-card rounded-xl p-12 text-center card-shadow">
            <BarChart3 className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">Pick a section to view reports.</p>
          </div>
        ) : (
          <Tabs defaultValue="attendance">
            <TabsList>
              <TabsTrigger value="attendance">Attendance</TabsTrigger>
              <TabsTrigger value="marks">Marks</TabsTrigger>
            </TabsList>

            <TabsContent value="attendance">
              <div className="bg-card rounded-xl card-shadow overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="p-3 text-left text-sm font-display text-muted-foreground">Roll</th>
                      <th className="p-3 text-left text-sm font-display text-muted-foreground">Name</th>
                      <th className="p-3 text-center text-sm font-display text-muted-foreground">Total</th>
                      <th className="p-3 text-center text-sm font-display text-muted-foreground">Present</th>
                      <th className="p-3 text-center text-sm font-display text-muted-foreground">Absent</th>
                      <th className="p-3 text-center text-sm font-display text-muted-foreground">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendanceReport.map(s => (
                      <tr key={s.id} className="border-b border-border last:border-0">
                        <td className="p-3 text-sm">{s.roll_no}</td>
                        <td className="p-3 text-sm">{s.name}</td>
                        <td className="p-3 text-sm text-center">{s.total}</td>
                        <td className="p-3 text-sm text-center text-primary">{s.present}</td>
                        <td className="p-3 text-sm text-center text-destructive">{s.absent}</td>
                        <td className="p-3 text-sm text-center font-semibold">{s.pct.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </TabsContent>

            <TabsContent value="marks">
              <div className="bg-card rounded-xl card-shadow overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="p-3 text-left text-sm font-display text-muted-foreground">Roll</th>
                      <th className="p-3 text-left text-sm font-display text-muted-foreground">Name</th>
                      {examTypes.map(et => (
                        <th key={et.id} className="p-3 text-center text-sm font-display text-muted-foreground">
                          {et.name}<br /><span className="text-xs">/{et.max_marks}</span>
                        </th>
                      ))}
                      <th className="p-3 text-center text-sm font-display text-muted-foreground">Total</th>
                      <th className="p-3 text-center text-sm font-display text-muted-foreground">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {marksReport.map(s => (
                      <tr key={s.id} className="border-b border-border last:border-0">
                        <td className="p-3 text-sm">{s.roll_no}</td>
                        <td className="p-3 text-sm">{s.name}</td>
                        {examTypes.map(et => (
                          <td key={et.id} className="p-3 text-sm text-center">
                            {s.scores[et.id] ? s.scores[et.id].obtained : '—'}
                          </td>
                        ))}
                        <td className="p-3 text-sm text-center">{s.total}/{s.maxTotal || '—'}</td>
                        <td className="p-3 text-sm text-center font-semibold">{s.maxTotal ? s.pct.toFixed(1) + '%' : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
};

export default ReportsPage;
