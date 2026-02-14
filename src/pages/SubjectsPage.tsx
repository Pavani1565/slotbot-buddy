import { useState, useEffect } from 'react';
import { getSubjects, addSubject, deleteSubject, uid } from '@/lib/store';
import { Subject } from '@/lib/types';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, Plus } from 'lucide-react';

const SubjectsPage = () => {
  const [subjects, setList] = useState<Subject[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState<'theory' | 'lab'>('theory');
  const [hours, setHours] = useState('3');

  const reload = () => setList(getSubjects());
  useEffect(reload, []);

  const handleAdd = () => {
    if (!name.trim() || !code.trim()) return;
    addSubject({ id: uid(), name: name.trim(), code: code.trim(), type, hoursPerWeek: parseInt(hours) || 3 });
    setName(''); setCode(''); setType('theory'); setHours('3');
    reload();
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="Subject Management" subtitle="Define courses and lab subjects" />

        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-4">Add Subject</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <Input placeholder="Subject Name" value={name} onChange={e => setName(e.target.value)} />
            <Input placeholder="Subject Code" value={code} onChange={e => setCode(e.target.value)} />
            <div className="flex gap-2">
              <button onClick={() => setType('theory')} className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${type === 'theory' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>Theory</button>
              <button onClick={() => setType('lab')} className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${type === 'lab' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>Lab</button>
            </div>
            <Input placeholder="Hours/Week" type="number" value={hours} onChange={e => setHours(e.target.value)} />
          </div>
          <Button onClick={handleAdd} className="gap-2"><Plus className="w-4 h-4" /> Add Subject</Button>
        </div>

        <div className="space-y-3">
          {subjects.map(s => (
            <div key={s.id} className="bg-card rounded-xl p-4 card-shadow flex items-center justify-between">
              <div>
                <p className="font-semibold text-card-foreground">{s.name} <span className="text-muted-foreground text-sm">({s.code})</span></p>
                <p className="text-sm text-muted-foreground">{s.type} • {s.hoursPerWeek} hrs/week</p>
              </div>
              <button onClick={() => { deleteSubject(s.id); reload(); }} className="text-destructive hover:text-destructive/80"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          {subjects.length === 0 && <p className="text-muted-foreground text-center py-8">No subjects added yet.</p>}
        </div>
      </div>
    </div>
  );
};

export default SubjectsPage;
