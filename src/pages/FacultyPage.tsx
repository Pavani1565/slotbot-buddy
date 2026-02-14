import { useState, useEffect } from 'react';
import { getFaculty, addFaculty, deleteFaculty, uid, getSubjects } from '@/lib/store';
import { Faculty, Subject } from '@/lib/types';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, Plus } from 'lucide-react';

const FacultyPage = () => {
  const [faculty, setFacultyList] = useState<Faculty[]>([]);
  const [subjects, setSubjectsList] = useState<Subject[]>([]);
  const [name, setName] = useState('');
  const [dept, setDept] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);

  const reload = () => {
    setFacultyList(getFaculty());
    setSubjectsList(getSubjects());
  };

  useEffect(reload, []);

  const handleAdd = () => {
    if (!name.trim()) return;
    addFaculty({ id: uid(), name: name.trim(), department: dept.trim(), subjects: selectedSubjects });
    setName(''); setDept(''); setSelectedSubjects([]);
    reload();
  };

  const handleDelete = (id: string) => {
    deleteFaculty(id);
    reload();
  };

  const toggleSubject = (sid: string) => {
    setSelectedSubjects(prev => prev.includes(sid) ? prev.filter(s => s !== sid) : [...prev, sid]);
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="Faculty Management" subtitle="Add and manage faculty members" />

        {/* Add Form */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-4">Add Faculty</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <Input placeholder="Faculty Name" value={name} onChange={e => setName(e.target.value)} />
            <Input placeholder="Department" value={dept} onChange={e => setDept(e.target.value)} />
          </div>
          {subjects.length > 0 && (
            <div className="mb-3">
              <p className="text-sm text-muted-foreground mb-2">Assign Subjects:</p>
              <div className="flex flex-wrap gap-2">
                {subjects.map(s => (
                  <button
                    key={s.id}
                    onClick={() => toggleSubject(s.id)}
                    className={`px-3 py-1 rounded-full text-sm transition-colors ${
                      selectedSubjects.includes(s.id)
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    {s.code}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Button onClick={handleAdd} className="gap-2"><Plus className="w-4 h-4" /> Add Faculty</Button>
        </div>

        {/* List */}
        <div className="space-y-3">
          {faculty.map(f => (
            <div key={f.id} className="bg-card rounded-xl p-4 card-shadow flex items-center justify-between">
              <div>
                <p className="font-semibold text-card-foreground">{f.name}</p>
                <p className="text-sm text-muted-foreground">{f.department} • {f.subjects.length} subject(s)</p>
              </div>
              <button onClick={() => handleDelete(f.id)} className="text-destructive hover:text-destructive/80 transition-colors">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {faculty.length === 0 && <p className="text-muted-foreground text-center py-8">No faculty added yet.</p>}
        </div>
      </div>
    </div>
  );
};

export default FacultyPage;
