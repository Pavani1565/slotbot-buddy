import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, Plus, Link2, Edit2, Check, X, Layers } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface Subject {
  id: string;
  name: string;
  code: string;
  type: string;
  hours_per_week: number;
  linked_subject_id: string | null;
}
interface BranchRow { id: string; name: string; code: string; }
interface SectionRow { id: string; name: string; branch_id: string; }
interface FacultyRow { id: string; name: string; }
interface LabGroup {
  id: string;
  name: string;
  section_id: string;
  subjectIds: string[];
  facultyIds: string[];
}

const SUBJECT_TYPES = [
  { value: 'theory', label: 'Theory' },
  { value: 'lab', label: 'Lab' },
  { value: 'games', label: 'Games/Sports' },
];

const SubjectsPage = () => {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState<string>('theory');
  const [hours, setHours] = useState('3');
  const [linkedSubjectId, setLinkedSubjectId] = useState('');

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eName, setEName] = useState('');
  const [eCode, setECode] = useState('');
  const [eType, setEType] = useState('theory');
  const [eHours, setEHours] = useState('3');
  const [eLinked, setELinked] = useState('');

  // Lab groups
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [faculty, setFaculty] = useState<FacultyRow[]>([]);
  const [labGroups, setLabGroups] = useState<LabGroup[]>([]);
  const [lgName, setLgName] = useState('');
  const [lgSection, setLgSection] = useState('');
  const [lgSubjects, setLgSubjects] = useState<string[]>([]);
  const [lgFaculty, setLgFaculty] = useState<string[]>([]);

  const fetchSubjects = async () => {
    const { data } = await supabase.from('subjects').select('*').order('name');
    if (data) setSubjects(data as any);
  };

  const fetchExtras = async () => {
    const [brRes, secRes, facRes, lgRes, lgsRes, lgfRes] = await Promise.all([
      supabase.from('branches').select('*').order('name'),
      supabase.from('sections').select('*').order('name'),
      supabase.from('faculty').select('id, name').order('name'),
      supabase.from('lab_groups' as any).select('*').order('name'),
      supabase.from('lab_group_subjects' as any).select('*'),
      supabase.from('lab_group_faculty' as any).select('*'),
    ]);
    if (brRes.data) setBranches(brRes.data as any);
    if (secRes.data) setSections(secRes.data as any);
    if (facRes.data) setFaculty(facRes.data as any);
    if (lgRes.data) {
      const groups: LabGroup[] = (lgRes.data as any[]).map(g => ({
        id: g.id, name: g.name, section_id: g.section_id, subjectIds: [], facultyIds: [],
      }));
      (lgsRes.data as any[] || []).forEach(r => {
        const g = groups.find(x => x.id === r.lab_group_id);
        if (g) g.subjectIds.push(r.subject_id);
      });
      (lgfRes.data as any[] || []).forEach(r => {
        const g = groups.find(x => x.id === r.lab_group_id);
        if (g) g.facultyIds.push(r.faculty_id);
      });
      setLabGroups(groups);
    }
  };

  useEffect(() => { fetchSubjects(); fetchExtras(); }, []);

  const handleAdd = async () => {
    if (!name.trim() || !code.trim()) return;
    const insertData: any = {
      name: name.trim(),
      code: code.trim(),
      type,
      hours_per_week: parseInt(hours) || 3,
    };
    if (type === 'lab' && linkedSubjectId) {
      insertData.linked_subject_id = linkedSubjectId;
    }
    const { error } = await supabase.from('subjects').insert(insertData);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    setName(''); setCode(''); setType('theory'); setHours('3'); setLinkedSubjectId('');
    fetchSubjects();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('subjects').delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    fetchSubjects();
  };

  const startEdit = (s: Subject) => {
    setEditingId(s.id);
    setEName(s.name);
    setECode(s.code);
    setEType(s.type);
    setEHours(String(s.hours_per_week));
    setELinked(s.linked_subject_id || '');
  };

  const saveEdit = async (id: string) => {
    if (!eName.trim() || !eCode.trim()) {
      toast({ title: 'Missing fields', description: 'Name and code required', variant: 'destructive' });
      return;
    }
    const updateData: any = {
      name: eName.trim(),
      code: eCode.trim(),
      type: eType,
      hours_per_week: parseInt(eHours) || 3,
      linked_subject_id: eType === 'lab' && eLinked ? eLinked : null,
    };
    const { error } = await supabase.from('subjects').update(updateData).eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    setEditingId(null);
    fetchSubjects();
    toast({ title: 'Subject updated' });
  };

  const theorySubjects = subjects.filter(s => s.type === 'theory');
  const labSubjects = subjects.filter(s => s.type === 'lab');
  const getLinkedName = (id: string | null) => {
    if (!id) return null;
    const s = subjects.find(x => x.id === id);
    return s ? `${s.code} - ${s.name}` : null;
  };

  const getSectionLabel = (sectionId: string) => {
    const sec = sections.find(s => s.id === sectionId);
    if (!sec) return '?';
    const br = branches.find(b => b.id === sec.branch_id);
    return br ? `${br.code} - ${sec.name}` : sec.name;
  };

  const addLabGroup = async () => {
    if (!lgName.trim() || !lgSection || lgSubjects.length < 2) {
      toast({ title: 'Need at least 2 subjects', description: 'A lab group combines 2+ subjects in one session.', variant: 'destructive' });
      return;
    }
    const { data, error } = await supabase.from('lab_groups' as any)
      .insert({ name: lgName.trim(), section_id: lgSection })
      .select().single();
    if (error || !data) { toast({ title: 'Error', description: error?.message, variant: 'destructive' }); return; }
    const groupId = (data as any).id;
    if (lgSubjects.length > 0) {
      await supabase.from('lab_group_subjects' as any).insert(
        lgSubjects.map(sid => ({ lab_group_id: groupId, subject_id: sid }))
      );
    }
    if (lgFaculty.length > 0) {
      await supabase.from('lab_group_faculty' as any).insert(
        lgFaculty.map(fid => ({ lab_group_id: groupId, faculty_id: fid }))
      );
    }
    setLgName(''); setLgSection(''); setLgSubjects([]); setLgFaculty([]);
    fetchExtras();
    toast({ title: 'Lab group created' });
  };

  const deleteLabGroup = async (id: string) => {
    const { error } = await supabase.from('lab_groups' as any).delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    fetchExtras();
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="Subject Management" subtitle="Define courses, labs & sports" backTo="/dashboard" />

        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-4">Add Subject</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <Input placeholder="Subject Name" value={name} onChange={e => setName(e.target.value)} />
            <Input placeholder="Subject Code" value={code} onChange={e => setCode(e.target.value)} />
            <div className="flex gap-2">
              {SUBJECT_TYPES.map(t => (
                <button key={t.value} onClick={() => { setType(t.value); if (t.value !== 'lab') setLinkedSubjectId(''); }}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                    type === t.value ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}>
                  {t.label}
                </button>
              ))}
            </div>
            <Input placeholder="Hours/Week" type="number" value={hours} onChange={e => setHours(e.target.value)} />
          </div>

          {type === 'lab' && theorySubjects.length > 0 && (
            <div className="mb-3">
              <label className="text-sm font-medium text-foreground mb-1 block">
                <Link2 className="w-3.5 h-3.5 inline mr-1" />
                Link to Theory Subject (for pre-lab theory requirement)
              </label>
              <select value={linkedSubjectId} onChange={e => setLinkedSubjectId(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">No linked theory subject</option>
                {theorySubjects.map(s => (
                  <option key={s.id} value={s.id}>{s.code} - {s.name}</option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground mt-1">
                The linked theory subject will be auto-scheduled immediately before this lab session.
              </p>
            </div>
          )}

          <Button onClick={handleAdd} className="gap-2"><Plus className="w-4 h-4" /> Add Subject</Button>
        </div>

        {/* Lab Groups: combine 2+ subjects into one shared lab session.
            Placed right after the Add Subject box per UX request. */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="flex items-center gap-2 mb-2">
            <Layers className="w-5 h-5 text-primary" />
            <h3 className="font-display font-semibold text-foreground">Combined Lab Groups</h3>
          </div>
          <p className="text-xs text-muted-foreground mb-4">
            Group 2+ lab subjects that run together in one room with one or more faculty (e.g. one physics lab covering two combined subjects). All selected faculty must be available at the same time.
          </p>

          {labSubjects.length < 2 ? (
            <p className="text-sm text-muted-foreground italic">Add at least 2 lab subjects above to create a combined lab group.</p>
          ) : (
            <div className="space-y-3 mb-4">
              <Input placeholder="Group name (e.g. Physics + Chemistry Lab)" value={lgName} onChange={e => setLgName(e.target.value)} />

              <div>
                <p className="text-sm font-medium text-foreground mb-1">Section:</p>
                <select value={lgSection} onChange={e => setLgSection(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="">— Select section —</option>
                  {sections.map(s => (
                    <option key={s.id} value={s.id}>{getSectionLabel(s.id)}</option>
                  ))}
                </select>
              </div>

              <div>
                <p className="text-sm font-medium text-foreground mb-1">Combined Subjects (pick 2 or more):</p>
                <div className="flex flex-wrap gap-2">
                  {labSubjects.map(s => {
                    const active = lgSubjects.includes(s.id);
                    return (
                      <button key={s.id} type="button"
                        onClick={() => setLgSubjects(prev => active ? prev.filter(x => x !== s.id) : [...prev, s.id])}
                        className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${
                          active ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted text-muted-foreground border-border'
                        }`}>
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-foreground mb-1">Faculty (all must be free at the same slot):</p>
                <div className="flex flex-wrap gap-2">
                  {faculty.map(f => {
                    const active = lgFaculty.includes(f.id);
                    return (
                      <button key={f.id} type="button"
                        onClick={() => setLgFaculty(prev => active ? prev.filter(x => x !== f.id) : [...prev, f.id])}
                        className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${
                          active ? 'bg-accent text-accent-foreground border-accent' : 'bg-muted text-muted-foreground border-border'
                        }`}>
                        {f.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Button onClick={addLabGroup} className="gap-2"><Plus className="w-4 h-4" /> Create Lab Group</Button>
            </div>
          )}

          <div className="space-y-2">
            {labGroups.map(g => (
              <div key={g.id} className="border border-border rounded-lg p-3 flex items-start justify-between">
                <div className="text-sm">
                  <p className="font-semibold text-card-foreground">{g.name}</p>
                  <p className="text-xs text-muted-foreground">Section: {getSectionLabel(g.section_id)}</p>
                  <p className="text-xs text-muted-foreground">
                    Subjects: {g.subjectIds.map(sid => subjects.find(s => s.id === sid)?.name).filter(Boolean).join(' + ') || '—'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Faculty: {g.facultyIds.map(fid => faculty.find(f => f.id === fid)?.name).filter(Boolean).join(', ') || '—'}
                  </p>
                </div>
                <button onClick={() => deleteLabGroup(g.id)} className="text-destructive hover:text-destructive/80">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {labGroups.length === 0 && <p className="text-xs text-muted-foreground italic">No lab groups yet.</p>}
          </div>
        </div>

        <div className="space-y-3">
          {subjects.map(s => (
            <div key={s.id} className="bg-card rounded-xl p-4 card-shadow">
              {editingId === s.id ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input placeholder="Name" value={eName} onChange={e => setEName(e.target.value)} />
                    <Input placeholder="Code" value={eCode} onChange={e => setECode(e.target.value)} />
                    <div className="flex gap-2">
                      {SUBJECT_TYPES.map(t => (
                        <button key={t.value} onClick={() => { setEType(t.value); if (t.value !== 'lab') setELinked(''); }}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            eType === t.value ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                          }`}>
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <Input type="number" placeholder="Hours/Week" value={eHours} onChange={e => setEHours(e.target.value)} />
                  </div>
                  {eType === 'lab' && theorySubjects.length > 0 && (
                    <select value={eLinked} onChange={e => setELinked(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                      <option value="">No linked theory subject</option>
                      {theorySubjects.filter(x => x.id !== s.id).map(t => (
                        <option key={t.id} value={t.id}>{t.code} - {t.name}</option>
                      ))}
                    </select>
                  )}
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="outline" onClick={() => setEditingId(null)} className="gap-1"><X className="w-3 h-3" /> Cancel</Button>
                    <Button size="sm" onClick={() => saveEdit(s.id)} className="gap-1"><Check className="w-3 h-3" /> Save</Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-card-foreground">
                      {s.name} <span className="text-muted-foreground text-sm">({s.code})</span>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {s.type === 'games' ? '🏅 Games/Sports' : s.type} • {s.hours_per_week} hrs/week
                      {s.linked_subject_id && (
                        <span className="ml-2 text-primary">
                          🔗 Linked: {getLinkedName(s.linked_subject_id)}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => startEdit(s)} className="text-muted-foreground hover:text-foreground">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(s.id)} className="text-destructive hover:text-destructive/80">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {subjects.length === 0 && <p className="text-muted-foreground text-center py-8">No subjects added yet.</p>}
        </div>

      </div>
    </div>
  );
};

export default SubjectsPage;
