import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import { Save, Settings2, Pencil, Plus, Trash2 } from 'lucide-react';

interface Branch { id: string; code: string; name: string; }
interface Section { id: string; name: string; branch_id: string; }
interface Subject { id: string; code: string; name: string; }
interface ExamType { id: string; name: string; max_marks: number; display_order: number; }
interface Student { id: string; roll_no: string; name: string; }

const MarksPage = () => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [examTypes, setExamTypes] = useState<ExamType[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedExam, setSelectedExam] = useState('');
  const [editingExam, setEditingExam] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editMax, setEditMax] = useState('');
  const [newExamName, setNewExamName] = useState('');
  const [newExamMax, setNewExamMax] = useState('100');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      supabase.from('branches').select('*').order('code'),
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
    supabase.from('students').select('id, roll_no, name')
      .eq('section_id', selectedSection).order('roll_no')
      .then(({ data }) => { if (data) setStudents(data); });
  }, [selectedSection]);

  // Load existing marks
  useEffect(() => {
    if (!selectedSubject || !selectedExam || students.length === 0) {
      setMarks({});
      return;
    }
    supabase.from('marks').select('*')
      .eq('subject_id', selectedSubject)
      .eq('exam_type_id', selectedExam)
      .in('student_id', students.map(s => s.id))
      .then(({ data }) => {
        const map: Record<string, string> = {};
        (data || []).forEach((r: any) => { map[r.student_id] = String(r.marks_obtained); });
        setMarks(map);
      });
  }, [selectedSubject, selectedExam, students]);

  const examType = examTypes.find(e => e.id === selectedExam);
  const filteredSections = sections.filter(s => !selectedBranch || s.branch_id === selectedBranch);

  const handleSave = async () => {
    if (!selectedSubject || !selectedExam) {
      toast({ title: 'Missing fields', description: 'Pick subject and exam type.', variant: 'destructive' });
      return;
    }
    if (!examType) return;
    setSaving(true);
    const rows: any[] = [];
    for (const s of students) {
      const raw = marks[s.id];
      if (raw === undefined || raw === '') continue;
      const num = Number(raw);
      if (isNaN(num) || num < 0 || num > examType.max_marks) {
        toast({ title: 'Invalid marks', description: `${s.roll_no}: must be 0–${examType.max_marks}`, variant: 'destructive' });
        setSaving(false); return;
      }
      rows.push({
        student_id: s.id,
        subject_id: selectedSubject,
        exam_type_id: selectedExam,
        marks_obtained: num,
        max_marks: examType.max_marks,
      });
    }
    if (rows.length === 0) {
      toast({ title: 'Nothing to save', description: 'Enter marks for at least one student.' });
      setSaving(false); return;
    }
    const { error } = await supabase.from('marks').upsert(rows, {
      onConflict: 'student_id,subject_id,exam_type_id',
    });
    setSaving(false);
    if (error) {
      toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Marks saved', description: `${rows.length} entries recorded.` });
  };

  const handleSaveExam = async (et: ExamType) => {
    const newMax = parseInt(editMax, 10);
    if (!editName.trim()) {
      toast({ title: 'Name required', variant: 'destructive' }); return;
    }
    if (isNaN(newMax) || newMax < 1 || newMax > 1000) {
      toast({ title: 'Invalid max', description: 'Max marks must be 1–1000.', variant: 'destructive' });
      return;
    }
    const { error } = await supabase.from('exam_types')
      .update({ name: editName.trim(), max_marks: newMax }).eq('id', et.id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    setExamTypes(prev => prev.map(e => e.id === et.id ? { ...e, name: editName.trim(), max_marks: newMax } : e));
    setEditingExam(null);
    toast({ title: 'Exam updated' });
  };

  const handleAddExam = async () => {
    if (!newExamName.trim()) {
      toast({ title: 'Name required', variant: 'destructive' }); return;
    }
    const max = parseInt(newExamMax, 10);
    if (isNaN(max) || max < 1 || max > 1000) {
      toast({ title: 'Invalid max', description: 'Max marks must be 1–1000.', variant: 'destructive' });
      return;
    }
    const nextOrder = (examTypes.reduce((m, e) => Math.max(m, e.display_order), 0) || 0) + 1;
    const { data, error } = await supabase.from('exam_types')
      .insert({ name: newExamName.trim(), max_marks: max, display_order: nextOrder })
      .select().single();
    if (error || !data) { toast({ title: 'Error', description: error?.message, variant: 'destructive' }); return; }
    setExamTypes(prev => [...prev, data as any]);
    setNewExamName(''); setNewExamMax('100');
    toast({ title: 'Exam type added' });
  };

  const handleDeleteExam = async (et: ExamType) => {
    if (!confirm(`Delete exam type "${et.name}"? Existing marks under it will also be deleted.`)) return;
    const { error } = await supabase.from('exam_types').delete().eq('id', et.id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    setExamTypes(prev => prev.filter(e => e.id !== et.id));
    if (selectedExam === et.id) setSelectedExam('');
    toast({ title: 'Exam deleted' });
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-5xl mx-auto">
        <PageHeader title="Enter Marks" subtitle="Record student marks per subject and exam type" backTo="/teacher" />

        {/* Exam config */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold mb-3 text-foreground flex items-center gap-2">
            <Settings2 className="w-4 h-4" /> Exam Types
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mb-4">
            {examTypes.map(et => (
              <div key={et.id} className="p-3 rounded-lg bg-muted/40 border border-border">
                {editingExam === et.id ? (
                  <div className="space-y-2">
                    <Input value={editName} onChange={e => setEditName(e.target.value)} placeholder="Exam name" className="h-8" />
                    <div className="flex gap-1">
                      <Input type="number" value={editMax} onChange={e => setEditMax(e.target.value)} min={1} max={1000} className="h-8" placeholder="Max" />
                      <Button size="sm" className="h-8" onClick={() => handleSaveExam(et)}>Save</Button>
                      <Button size="sm" variant="outline" className="h-8" onClick={() => setEditingExam(null)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-foreground">{et.name}</p>
                      <p className="text-xs text-muted-foreground">Max: {et.max_marks}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" className="h-7 px-2"
                        onClick={() => { setEditingExam(et.id); setEditName(et.name); setEditMax(String(et.max_marks)); }}>
                        <Pencil className="w-3 h-3" />
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-destructive hover:text-destructive"
                        onClick={() => handleDeleteExam(et)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Add new exam type */}
          <div className="border-t border-border pt-4">
            <p className="text-sm font-medium text-foreground mb-2">Add new exam type</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input placeholder="Exam name (e.g. Mid-2)" value={newExamName} onChange={e => setNewExamName(e.target.value)} />
              <Input type="number" placeholder="Max marks" value={newExamMax} onChange={e => setNewExamMax(e.target.value)} className="sm:w-32" min={1} max={1000} />
              <Button onClick={handleAddExam} className="gap-1"><Plus className="w-4 h-4" /> Add</Button>
            </div>
          </div>
        </div>

        {/* Selectors */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Select value={selectedBranch} onValueChange={v => { setSelectedBranch(v); setSelectedSection(''); }}>
              <SelectTrigger><SelectValue placeholder="Branch" /></SelectTrigger>
              <SelectContent>{branches.map(b => <SelectItem key={b.id} value={b.id}>{b.code}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={selectedSection} onValueChange={setSelectedSection} disabled={!selectedBranch}>
              <SelectTrigger><SelectValue placeholder="Section" /></SelectTrigger>
              <SelectContent>{filteredSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={selectedSubject} onValueChange={setSelectedSubject}>
              <SelectTrigger><SelectValue placeholder="Subject" /></SelectTrigger>
              <SelectContent>{subjects.map(s => <SelectItem key={s.id} value={s.id}>{s.code} – {s.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={selectedExam} onValueChange={setSelectedExam}>
              <SelectTrigger><SelectValue placeholder="Exam Type" /></SelectTrigger>
              <SelectContent>{examTypes.map(et => <SelectItem key={et.id} value={et.id}>{et.name} (/{et.max_marks})</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>

        {students.length > 0 && selectedSubject && selectedExam && examType && (
          <div className="bg-card rounded-xl p-6 card-shadow">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-semibold text-foreground">
                {students.length} students — Max {examType.max_marks}
              </h3>
              <Button onClick={handleSave} disabled={saving} className="gap-1">
                <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save All'}
              </Button>
            </div>
            <div className="space-y-2">
              {students.map(s => (
                <div key={s.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/30">
                  <span className="text-sm text-foreground">{s.roll_no} — {s.name}</span>
                  <Input
                    type="number"
                    min={0}
                    max={examType.max_marks}
                    value={marks[s.id] ?? ''}
                    onChange={e => setMarks(prev => ({ ...prev, [s.id]: e.target.value }))}
                    placeholder={`/ ${examType.max_marks}`}
                    className="w-28"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MarksPage;
