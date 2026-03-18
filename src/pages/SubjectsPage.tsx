import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, Plus, Link2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface Subject {
  id: string;
  name: string;
  code: string;
  type: string;
  hours_per_week: number;
  linked_subject_id: string | null;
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

  const fetchSubjects = async () => {
    const { data } = await supabase.from('subjects').select('*').order('name');
    if (data) setSubjects(data as any);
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

  const theorySubjects = subjects.filter(s => s.type === 'theory');
  const getLinkedName = (id: string | null) => {
    if (!id) return null;
    const s = subjects.find(x => x.id === id);
    return s ? `${s.code} - ${s.name}` : null;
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

        <div className="space-y-3">
          {subjects.map(s => (
            <div key={s.id} className="bg-card rounded-xl p-4 card-shadow flex items-center justify-between">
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
              <button onClick={() => handleDelete(s.id)} className="text-destructive hover:text-destructive/80">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {subjects.length === 0 && <p className="text-muted-foreground text-center py-8">No subjects added yet.</p>}
        </div>
      </div>
    </div>
  );
};

export default SubjectsPage;
