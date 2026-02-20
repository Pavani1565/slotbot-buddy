import { useState, useEffect } from 'react';
import { getFaculty, addFaculty, deleteFaculty, updateFaculty, uid, getSubjects, getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import { Faculty, Subject } from '@/lib/types';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, Plus, Edit2, Check, X } from 'lucide-react';

const FacultyPage = () => {
  const config = getSchoolConfig();
  const DAYS = config.workingDays;
  const TIME_OPTIONS = generateSlotsFromConfig(config).map(s => s.start);

  const [faculty, setFacultyList] = useState<Faculty[]>([]);
  const [subjects, setSubjectsList] = useState<Subject[]>([]);
  const [name, setName] = useState('');
  const [dept, setDept] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedDays, setSelectedDays] = useState<string[]>([...DAYS]);
  const [selectedSlots, setSelectedSlots] = useState<Record<string, string[]>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSubjects, setEditSubjects] = useState<string[]>([]);
  const [editDays, setEditDays] = useState<string[]>([]);
  const [editSlots, setEditSlots] = useState<Record<string, string[]>>({});

  const reload = () => {
    setFacultyList(getFaculty());
    setSubjectsList(getSubjects());
  };

  useEffect(reload, []);

  const handleAdd = () => {
    if (!name.trim()) return;
    addFaculty({
      id: uid(),
      name: name.trim(),
      department: dept.trim(),
      subjects: selectedSubjects,
      availableDays: selectedDays,
      availableSlots: selectedSlots,
    });
    setName(''); setDept(''); setSelectedSubjects([]); setSelectedDays([...DAYS]); setSelectedSlots({});
    reload();
  };

  const handleDelete = (id: string) => {
    deleteFaculty(id);
    if (editingId === id) setEditingId(null);
    reload();
  };

  const toggleSubject = (sid: string) => {
    setSelectedSubjects(prev => prev.includes(sid) ? prev.filter(s => s !== sid) : [...prev, sid]);
  };

  const toggleDay = (day: string) => {
    setSelectedDays(prev => {
      const next = prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day];
      // Remove slots for deselected days
      if (!next.includes(day)) {
        setSelectedSlots(s => { const copy = { ...s }; delete copy[day]; return copy; });
      }
      return next;
    });
  };

  const toggleSlot = (day: string, time: string) => {
    setSelectedSlots(prev => {
      const daySlots = prev[day] || [];
      const updated = daySlots.includes(time) ? daySlots.filter(t => t !== time) : [...daySlots, time];
      return { ...prev, [day]: updated };
    });
  };

  const toggleEditSlot = (day: string, time: string) => {
    setEditSlots(prev => {
      const daySlots = prev[day] || [];
      const updated = daySlots.includes(time) ? daySlots.filter(t => t !== time) : [...daySlots, time];
      return { ...prev, [day]: updated };
    });
  };

  const startEdit = (f: Faculty) => {
    setEditingId(f.id);
    setEditSubjects([...f.subjects]);
    setEditDays([...(f.availableDays || DAYS)]);
    setEditSlots(f.availableSlots ? JSON.parse(JSON.stringify(f.availableSlots)) : {});
  };

  const saveEdit = (f: Faculty) => {
    updateFaculty({ ...f, subjects: editSubjects, availableDays: editDays, availableSlots: editSlots });
    setEditingId(null);
    reload();
  };

  const formatSlots = (slots?: Record<string, string[]>) => {
    if (!slots) return null;
    const entries = Object.entries(slots).filter(([, times]) => times.length > 0);
    if (entries.length === 0) return null;
    return entries.map(([day, times]) => `${day.slice(0, 3)}: ${times.sort().join(', ')}`).join(' | ');
  };

  const DayTimeSelector = ({
    days,
    slots,
    onToggleDay,
    onToggleSlot,
    chipSize = 'sm',
  }: {
    days: string[];
    slots: Record<string, string[]>;
    onToggleDay: (day: string) => void;
    onToggleSlot: (day: string, time: string) => void;
    chipSize?: 'sm' | 'xs';
  }) => {
    const textClass = chipSize === 'xs' ? 'text-xs' : 'text-sm';
    const padClass = chipSize === 'xs' ? 'px-2 py-0.5' : 'px-3 py-1.5';

    return (
      <div className="space-y-3">
        <div>
          <p className={`${textClass} font-medium text-foreground mb-2`}>Available Days:</p>
          <div className="flex flex-wrap gap-2">
            {DAYS.map(day => (
              <button
                key={day}
                onClick={() => onToggleDay(day)}
                className={`${padClass} rounded-lg ${textClass} transition-colors border ${
                  days.includes(day)
                    ? 'bg-accent text-accent-foreground border-accent'
                    : 'bg-muted text-muted-foreground border-border hover:bg-muted/80'
                }`}
              >
                {day.slice(0, 3)}
              </button>
            ))}
          </div>
        </div>

        {days.length > 0 && (
          <div>
            <p className={`${textClass} font-medium text-foreground mb-2`}>Available Times <span className="text-muted-foreground font-normal">(leave empty = all times)</span>:</p>
            <div className="space-y-2">
              {days.map(day => (
                <div key={day} className="flex flex-wrap items-center gap-2">
                  <span className={`${textClass} font-medium text-foreground w-10`}>{day.slice(0, 3)}</span>
                  {TIME_OPTIONS.map(time => {
                    const isSelected = (slots[day] || []).includes(time);
                    return (
                      <button
                        key={time}
                        onClick={() => onToggleSlot(day, time)}
                        className={`px-2 py-0.5 rounded text-xs transition-colors border ${
                          isSelected
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-muted text-muted-foreground border-border hover:bg-muted/80'
                        }`}
                      >
                        {time}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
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

          {/* Subject Assignment */}
          {subjects.length > 0 && (
            <div className="mb-3">
              <p className="text-sm font-medium text-foreground mb-2">Assign Subjects:</p>
              <div className="flex flex-wrap gap-2">
                {subjects.map(s => (
                  <button
                    key={s.id}
                    onClick={() => toggleSubject(s.id)}
                    className={`px-3 py-1.5 rounded-lg text-sm transition-colors border ${
                      selectedSubjects.includes(s.id)
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-muted text-muted-foreground border-border hover:bg-muted/80'
                    }`}
                  >
                    {s.code} - {s.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {subjects.length === 0 && (
            <p className="text-sm text-muted-foreground mb-3 italic">Add subjects first to assign them to faculty.</p>
          )}

          {/* Available Days & Times */}
          <div className="mb-4">
            <DayTimeSelector days={selectedDays} slots={selectedSlots} onToggleDay={toggleDay} onToggleSlot={toggleSlot} />
          </div>

          <Button onClick={handleAdd} className="gap-2"><Plus className="w-4 h-4" /> Add Faculty</Button>
        </div>

        {/* List */}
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
                      <button onClick={() => saveEdit(f)} className="text-accent hover:text-accent/80 transition-colors"><Check className="w-4 h-4" /></button>
                      <button onClick={() => setEditingId(null)} className="text-muted-foreground hover:text-foreground transition-colors"><X className="w-4 h-4" /></button>
                    </>
                  ) : (
                    <button onClick={() => startEdit(f)} className="text-muted-foreground hover:text-foreground transition-colors"><Edit2 className="w-4 h-4" /></button>
                  )}
                  <button onClick={() => handleDelete(f.id)} className="text-destructive hover:text-destructive/80 transition-colors"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>

              {/* Show assigned info */}
              {editingId !== f.id && (
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium">Subjects:</span>{' '}
                    {f.subjects.length > 0 ? f.subjects.map(sid => {
                      const s = subjects.find(x => x.id === sid);
                      return s ? s.code : '';
                    }).filter(Boolean).join(', ') : 'None assigned'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium">Available Days:</span>{' '}
                    {(f.availableDays || DAYS).map(d => d.slice(0, 3)).join(', ')}
                  </p>
                  {formatSlots(f.availableSlots) && (
                    <p className="text-xs text-muted-foreground">
                      <span className="font-medium">Available Times:</span>{' '}
                      {formatSlots(f.availableSlots)}
                    </p>
                  )}
                </div>
              )}

              {/* Edit mode */}
              {editingId === f.id && (
                <div className="mt-3 space-y-3 border-t border-border pt-3">
                  <div>
                    <p className="text-sm font-medium text-foreground mb-2">Subjects:</p>
                    <div className="flex flex-wrap gap-2">
                      {subjects.map(s => (
                        <button
                          key={s.id}
                          onClick={() => setEditSubjects(prev => prev.includes(s.id) ? prev.filter(x => x !== s.id) : [...prev, s.id])}
                          className={`px-3 py-1 rounded-lg text-xs transition-colors border ${
                            editSubjects.includes(s.id)
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-muted text-muted-foreground border-border'
                          }`}
                        >
                          {s.code} - {s.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <DayTimeSelector
                    days={editDays}
                    slots={editSlots}
                    onToggleDay={(day) => {
                      setEditDays(prev => {
                        const next = prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day];
                        if (!next.includes(day)) {
                          setEditSlots(s => { const copy = { ...s }; delete copy[day]; return copy; });
                        }
                        return next;
                      });
                    }}
                    onToggleSlot={toggleEditSlot}
                    chipSize="xs"
                  />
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
