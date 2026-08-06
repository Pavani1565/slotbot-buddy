import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, Plus, Link2, Edit2, Check, X } from 'lucide-react';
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
interface BranchHoursRow { id: string; subject_id: string; branch_id: string; hours_per_week: number; }

const SUBJECT_TYPES = [
  { value: 'theory', label: 'Theory' },
  { value: 'lab', label: 'Lab' },
  { value: 'games', label: 'Games/Sports' },
];

const SubjectsPage = () => {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [branchHours, setBranchHours] = useState<BranchHoursRow[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState<string>('theory');
  const [hours, setHours] = useState('3');
  const [linkedSubjectId, setLinkedSubjectId] = useState('');

  // Branch-specific hours override form
  const [bhSubjectId, setBhSubjectId] = useState('');
  const [bhBranchId, setBhBranchId] = useState('');
  const [bhHours, setBhHours] = useState('3');

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eName, setEName] = useState('');
  const [eCode, setECode] = useState('');
  const [eType, setEType] = useState('theory');
  const [eHours, setEHours] = useState('3');
  const [eLinked, setELinked] = useState('');

  const fetchSubjects = async () => {
    const [subRes, brRes, bhRes] = await Promise.all([
      supabase.from('subjects').select('*').order('name'),
      supabase.from('branches').select('id, name, code').order('name'),
      supabase.from('subject_branch_hours' as any).select('*'),
    ]);
    if (subRes.data) setSubjects(subRes.data as any);
    if (brRes.data) setBranches(brRes.data as any);
    if (bhRes.data) setBranchHours(bhRes.data as any);
  };

  useEffect(() => { fetchSubjects(); }, []);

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
  const getLinkedName = (id: string | null) => {
    if (!id) return null;
    const s = subjects.find(x => x.id === id);
    return s ? `${s.code} - ${s.name}` : null;
  };

  // Save (or replace) a branch-specific hours override for a subject.
  // The generator uses this instead of the default hours_per_week when
  // scheduling a section that belongs to that branch.
  const handleAddBranchHours = async () => {
    const parsed = parseInt(bhHours);
    if (!bhSubjectId || !bhBranchId || !(parsed > 0)) {
      toast({ title: 'Missing fields', description: 'Pick a subject, branch and valid hours', variant: 'destructive' });
      return;
    }
    await supabase.from('subject_branch_hours' as any).delete().eq('subject_id', bhSubjectId).eq('branch_id', bhBranchId);
    const { error } = await supabase.from('subject_branch_hours' as any)
      .insert({ subject_id: bhSubjectId, branch_id: bhBranchId, hours_per_week: parsed });
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    setBhSubjectId(''); setBhBranchId(''); setBhHours('3');
    fetchSubjects();
    toast({ title: 'Branch hours saved' });
  };

  const handleDeleteBranchHours = async (id: string) => {
    const { error } = await supabase.from('subject_branch_hours' as any).delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    fetchSubjects();
  };

  const getSubjectLabel = (id: string) => {
    const s = subjects.find(x => x.id === id);
    return s ? `${s.name} (${s.code})` : '?';
  };
  const getBranchLabel = (id: string) => {
    const b = branches.find(x => x.id === id);
    return b ? `${b.name} (${b.code})` : '?';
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

        {/* Branch-specific hours overrides — right below the Add Subject box */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-1">Branch-specific Hours (optional)</h3>
          <p className="text-xs text-muted-foreground mb-4">
            By default every branch uses the subject's standard hours/week. Add an override here when a
            department needs a different amount — the generator will follow it for that branch's sections.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
            <select value={bhSubjectId} onChange={e => setBhSubjectId(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">— Select subject —</option>
              {subjects.map(s => (
                <option key={s.id} value={s.id}>{s.name} ({s.code}) — default {s.hours_per_week}h</option>
              ))}
            </select>
            <select value={bhBranchId} onChange={e => setBhBranchId(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">— Select branch —</option>
              {branches.map(b => (
                <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
              ))}
            </select>
            <Input placeholder="Hours/Week" type="number" value={bhHours} onChange={e => setBhHours(e.target.value)} />
          </div>
          <Button onClick={handleAddBranchHours} variant="outline" className="gap-2 mb-4">
            <Plus className="w-4 h-4" /> Save Branch Hours
          </Button>

          <div className="space-y-2">
            {branchHours.map(row => (
              <div key={row.id} className="flex items-center justify-between border border-border rounded-lg px-3 py-2">
                <p className="text-sm text-card-foreground">
                  <span className="font-medium">{getSubjectLabel(row.subject_id)}</span>
                  <span className="text-muted-foreground"> → {getBranchLabel(row.branch_id)}: </span>
                  <span className="font-semibold text-primary">{row.hours_per_week} hrs/week</span>
                </p>
                <button onClick={() => handleDeleteBranchHours(row.id)} className="text-destructive hover:text-destructive/80">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {branchHours.length === 0 && (
              <p className="text-xs text-muted-foreground italic">No overrides — all branches use the default hours.</p>
            )}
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
