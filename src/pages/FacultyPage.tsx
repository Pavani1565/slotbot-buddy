import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, Plus, Edit2, Check, X } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface FacultyRow {
  id: string;
  name: string;
  department: string;
  available_days: string[];
}

interface SubjectRow {
  id: string;
  name: string;
  code: string;
}

const FacultyPage = () => {
  const config = getSchoolConfig();
  const DAYS = config.workingDays;

  const [faculty, setFaculty] = useState<FacultyRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [facultySubjects, setFacultySubjects] = useState<Record<string, string[]>>({});
  const [name, setName] = useState('');
  const [dept, setDept] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedDays, setSelectedDays] = useState<string[]>([...DAYS]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSubjects, setEditSubjects] = useState<string[]>([]);
  const [editDays, setEditDays] = useState<string[]>([]);

  const fetchData = async () => {
    const [facRes, subRes, fsRes] = await Promise.all([
      supabase.from('faculty').select('*').order('name'),
      supabase.from('subjects').select('id, name, code').order('name'),
      supabase.from('faculty_subjects').select('*'),
    ]);
    if (facRes.data) setFaculty(facRes.data);
    if (subRes.data) setSubjects(subRes.data);
    if (fsRes.data) {
      const map: Record<string, string[]> = {};
      fsRes.data.forEach((fs: any) => {
        if (!map[fs.faculty_id]) map[fs.faculty_id] = [];
        map[fs.faculty_id].push(fs.subject_id);
      });
      setFacultySubjects(map);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleAdd = async () => {
    if (!name.trim()) return;
    const { data, error } = await supabase.from('faculty').insert({
      name: name.trim(),
      department: dept.trim(),
      available_days: selectedDays,
    }).select().single();
    if (error || !data) { toast({ title: 'Error', description: error?.message, variant: 'destructive' }); return; }

    // Insert subject assignments
    if (selectedSubjects.length > 0) {
      await supabase.from('faculty_subjects').insert(
        selectedSubjects.map(sid => ({ faculty_id: data.id, subject_id: sid }))
      );
    }

    setName(''); setDept(''); setSelectedSubjects([]); setSelectedDays([...DAYS]);
    fetchData();
  };

  const handleDelete = async (id: string) => {
    await supabase.from('faculty_subjects').delete().eq('faculty_id', id);
    const { error } = await supabase.from('faculty').delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    if (editingId === id) setEditingId(null);
    fetchData();
  };

  const startEdit = (f: FacultyRow) => {
    setEditingId(f.id);
    setEditSubjects([...(facultySubjects[f.id] || [])]);
    setEditDays([...f.available_days]);
  };

  const saveEdit = async (f: FacultyRow) => {
    await supabase.from('faculty').update({ available_days: editDays }).eq('id', f.id);
    // Sync subject assignments
    await supabase.from('faculty_subjects').delete().eq('faculty_id', f.id);
    if (editSubjects.length > 0) {
      await supabase.from('faculty_subjects').insert(
        editSubjects.map(sid => ({ faculty_id: f.id, subject_id: sid }))
      );
    }
    setEditingId(null);
    fetchData();
  };

  const toggleSubject = (sid: string) => {
    setSelectedSubjects(prev => prev.includes(sid) ? prev.filter(s => s !== sid) : [...prev, sid]);
  };

  const toggleDay = (day: string) => {
    setSelectedDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]);
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="Faculty Management" subtitle="Add and manage faculty members" backTo="/dashboard" />

        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-4">Add Faculty</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <Input placeholder="Faculty Name" value={name} onChange={e => setName(e.target.value)} />
            <Input placeholder="Department" value={dept} onChange={e => setDept(e.target.value)} />
          </div>

          {subjects.length > 0 && (
            <div className="mb-3">
              <p className="text-sm font-medium text-foreground mb-2">Assign Subjects:</p>
              <div className="flex flex-wrap gap-2">
                {subjects.map(s => (
                  <button key={s.id} onClick={() => toggleSubject(s.id)}
                    className={`px-3 py-1.5 rounded-lg text-sm transition-colors border ${
                      selectedSubjects.includes(s.id)
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-muted text-muted-foreground border-border hover:bg-muted/80'
                    }`}>
                    {s.code} - {s.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mb-4">
            <p className="text-sm font-medium text-foreground mb-2">Available Days:</p>
            <div className="flex flex-wrap gap-2">
              {DAYS.map(day => (
                <button key={day} onClick={() => toggleDay(day)}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors border ${
                    selectedDays.includes(day)
                      ? 'bg-accent text-accent-foreground border-accent'
                      : 'bg-muted text-muted-foreground border-border hover:bg-muted/80'
                  }`}>
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          <Button onClick={handleAdd} className="gap-2"><Plus className="w-4 h-4" /> Add Faculty</Button>
        </div>

        <div className="space-y-3">
          {faculty.map(f => (
            <div key={f.id} className="bg-card rounded-xl p-4 card-shadow">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <p className="font-semibold text-card-foreground">{f.name}</p>
                  <p className="text-sm text-muted-foreground">{f.department}</p>
                </div>
                <div className="flex gap-2">
                  {editingId === f.id ? (
                    <>
                      <button onClick={() => saveEdit(f)} className="text-accent hover:text-accent/80"><Check className="w-4 h-4" /></button>
                      <button onClick={() => setEditingId(null)} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
                    </>
                  ) : (
                    <button onClick={() => startEdit(f)} className="text-muted-foreground hover:text-foreground"><Edit2 className="w-4 h-4" /></button>
                  )}
                  <button onClick={() => handleDelete(f.id)} className="text-destructive hover:text-destructive/80"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>

              {editingId !== f.id && (
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium">Subjects:</span>{' '}
                    {(facultySubjects[f.id] || []).length > 0
                      ? (facultySubjects[f.id] || []).map(sid => subjects.find(s => s.id === sid)?.code).filter(Boolean).join(', ')
                      : 'None assigned'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium">Available:</span>{' '}
                    {f.available_days.map(d => d.slice(0, 3)).join(', ')}
                  </p>
                </div>
              )}

              {editingId === f.id && (
                <div className="mt-3 space-y-3 border-t border-border pt-3">
                  <div>
                    <p className="text-sm font-medium text-foreground mb-2">Subjects:</p>
                    <div className="flex flex-wrap gap-2">
                      {subjects.map(s => (
                        <button key={s.id}
                          onClick={() => setEditSubjects(prev => prev.includes(s.id) ? prev.filter(x => x !== s.id) : [...prev, s.id])}
                          className={`px-3 py-1 rounded-lg text-xs transition-colors border ${
                            editSubjects.includes(s.id)
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-muted text-muted-foreground border-border'
                          }`}>
                          {s.code} - {s.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground mb-2">Available Days:</p>
                    <div className="flex flex-wrap gap-2">
                      {DAYS.map(day => (
                        <button key={day}
                          onClick={() => setEditDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day])}
                          className={`px-2 py-0.5 rounded text-xs transition-colors border ${
                            editDays.includes(day)
                              ? 'bg-accent text-accent-foreground border-accent'
                              : 'bg-muted text-muted-foreground border-border'
                          }`}>
                          {day.slice(0, 3)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
          {faculty.length === 0 && <p className="text-muted-foreground text-center py-8">No faculty added yet.</p>}
        </div>
      </div>
    </div>
  );
};

export default FacultyPage;
