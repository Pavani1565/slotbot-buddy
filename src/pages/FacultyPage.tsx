import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, Plus, Edit2, Check, X, Layers } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface FacultyRow { id: string; name: string; department: string; available_days: string[]; }
interface SubjectRow { id: string; name: string; code: string; type?: string; }
interface BranchRow { id: string; name: string; code: string; }
interface SectionRow { id: string; name: string; branch_id: string; }
interface AssignmentRow { subjectId: string; sectionIds: string[]; }
interface LabWindowRow { id: string; lab_group_id: string | null; subject_id: string | null; day: string; start_time: string; end_time: string; }
interface LabSession {
  id: string;
  name: string;
  section_id: string;
  subjectIds: string[];
  facultyIds: string[];
}

const FacultyPage = () => {
  const config = getSchoolConfig();
  const DAYS = config.workingDays;
  const slotDefs = generateSlotsFromConfig(config);

  const [faculty, setFaculty] = useState<FacultyRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [sections, setSections] = useState<SectionRow[]>([]);
  // Per-faculty list of "subject taught to which sections"
  const [facultyAssignments, setFacultyAssignments] = useState<Record<string, AssignmentRow[]>>({});
  const [facultyAvailability, setFacultyAvailability] = useState<Record<string, Record<string, string[]>>>({});

  // Lab sessions (co-teaching + combined labs) — stored in lab_groups tables
  const [labSessions, setLabSessions] = useState<LabSession[]>([]);
  const [lsName, setLsName] = useState('');
  const [lsSection, setLsSection] = useState('');
  const [lsSubjects, setLsSubjects] = useState<string[]>([]);
  const [lsFaculty, setLsFaculty] = useState<string[]>([]);

  // Lab preferred time windows — the generator fills these slots first
  const [labWindows, setLabWindows] = useState<LabWindowRow[]>([]);
  const [lwTarget, setLwTarget] = useState('');
  const [lwDay, setLwDay] = useState('');
  const [lwStart, setLwStart] = useState('');
  const [lwEnd, setLwEnd] = useState('');

  // Add form
  const [name, setName] = useState('');
  const [dept, setDept] = useState('');
  const [selectedDays, setSelectedDays] = useState<string[]>([...DAYS]);
  const [newAssignments, setNewAssignments] = useState<AssignmentRow[]>([]);
  const [selectedSlots, setSelectedSlots] = useState<Record<string, string[]>>({});

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDays, setEditDays] = useState<string[]>([]);
  const [editAssignments, setEditAssignments] = useState<AssignmentRow[]>([]);
  const [editSlots, setEditSlots] = useState<Record<string, string[]>>({});

  const fetchData = async () => {
    const [facRes, subRes, brRes, secRes, faRes, assignRes, lgRes, lgsRes, lgfRes, ltwRes] = await Promise.all([
      supabase.from('faculty').select('*').order('name'),
      supabase.from('subjects').select('id, name, code, type').order('name'),
      supabase.from('branches').select('*').order('name'),
      supabase.from('sections').select('*').order('name'),
      supabase.from('faculty_availability').select('*'),
      supabase.from('faculty_assignments' as any).select('*'),
      supabase.from('lab_groups' as any).select('*').order('name'),
      supabase.from('lab_group_subjects' as any).select('*'),
      supabase.from('lab_group_faculty' as any).select('*'),
      supabase.from('lab_time_windows' as any).select('*'),
    ]);
    if (facRes.data) setFaculty(facRes.data);
    if (subRes.data) setSubjects(subRes.data);
    if (brRes.data) setBranches(brRes.data);
    if (secRes.data) setSections(secRes.data);

    if (lgRes.data) {
      const sessions: LabSession[] = (lgRes.data as any[]).map(g => ({
        id: g.id, name: g.name, section_id: g.section_id, subjectIds: [], facultyIds: [],
      }));
      (lgsRes.data as any[] || []).forEach(r => {
        const s = sessions.find(x => x.id === r.lab_group_id);
        if (s) s.subjectIds.push(r.subject_id);
      });
      (lgfRes.data as any[] || []).forEach(r => {
        const s = sessions.find(x => x.id === r.lab_group_id);
        if (s) s.facultyIds.push(r.faculty_id);
      });
      setLabSessions(sessions);
    }

    if (ltwRes.data) setLabWindows(ltwRes.data as any);

    if (assignRes.data) {
      // Group rows into per-faculty list of {subjectId, sectionIds[]}
      const map: Record<string, AssignmentRow[]> = {};
      (assignRes.data as any[]).forEach((row: any) => {
        if (!map[row.faculty_id]) map[row.faculty_id] = [];
        let entry = map[row.faculty_id].find(a => a.subjectId === row.subject_id);
        if (!entry) {
          entry = { subjectId: row.subject_id, sectionIds: [] };
          map[row.faculty_id].push(entry);
        }
        if (!entry.sectionIds.includes(row.section_id)) entry.sectionIds.push(row.section_id);
      });
      setFacultyAssignments(map);
    }

    if (faRes.data) {
      const map: Record<string, Record<string, string[]>> = {};
      (faRes.data as any[]).forEach((fa: any) => {
        if (!map[fa.faculty_id]) map[fa.faculty_id] = {};
        if (!map[fa.faculty_id][fa.day]) map[fa.faculty_id][fa.day] = [];
        map[fa.faculty_id][fa.day].push(fa.start_time);
      });
      setFacultyAvailability(map);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // Write assignments + keep legacy faculty_subjects / faculty_sections in sync
  const syncAssignments = async (facultyId: string, assignments: AssignmentRow[]) => {
    // Clear existing rows
    await Promise.all([
      supabase.from('faculty_assignments' as any).delete().eq('faculty_id', facultyId),
      supabase.from('faculty_subjects').delete().eq('faculty_id', facultyId),
      supabase.from('faculty_sections').delete().eq('faculty_id', facultyId),
    ]);

    const assignRows: any[] = [];
    const subjectIds = new Set<string>();
    const sectionIds = new Set<string>();
    assignments.forEach(a => {
      if (!a.subjectId) return;
      subjectIds.add(a.subjectId);
      a.sectionIds.forEach(secId => {
        sectionIds.add(secId);
        assignRows.push({ faculty_id: facultyId, subject_id: a.subjectId, section_id: secId });
      });
    });

    if (assignRows.length > 0) {
      await supabase.from('faculty_assignments' as any).insert(assignRows);
    }
    if (subjectIds.size > 0) {
      await supabase.from('faculty_subjects').insert(
        Array.from(subjectIds).map(sid => ({ faculty_id: facultyId, subject_id: sid }))
      );
    }
    if (sectionIds.size > 0) {
      await supabase.from('faculty_sections').insert(
        Array.from(sectionIds).map(sid => ({ faculty_id: facultyId, section_id: sid })) as any
      );
    }
  };

  const handleAdd = async () => {
    if (!name.trim()) return;
    const { data, error } = await supabase.from('faculty').insert({
      name: name.trim(), department: dept.trim(), available_days: selectedDays,
    }).select().single();
    if (error || !data) { toast({ title: 'Error', description: error?.message, variant: 'destructive' }); return; }

    // Subject→Section assignments (+ syncs legacy tables)
    await syncAssignments(data.id, newAssignments);

    // Time-slot availability
    const availRows: any[] = [];
    Object.entries(selectedSlots).forEach(([day, times]) => {
      times.forEach(t => availRows.push({ faculty_id: data.id, day, start_time: t }));
    });
    if (availRows.length > 0) {
      await supabase.from('faculty_availability').insert(availRows);
    }

    setName(''); setDept(''); setSelectedDays([...DAYS]);
    setNewAssignments([]); setSelectedSlots({});
    fetchData();
  };

  const handleDelete = async (id: string) => {
    await Promise.all([
      supabase.from('faculty_assignments' as any).delete().eq('faculty_id', id),
      supabase.from('faculty_subjects').delete().eq('faculty_id', id),
      supabase.from('faculty_sections').delete().eq('faculty_id', id),
      supabase.from('faculty_availability').delete().eq('faculty_id', id),
    ]);
    const { error } = await supabase.from('faculty').delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    if (editingId === id) setEditingId(null);
    fetchData();
  };

  const startEdit = (f: FacultyRow) => {
    setEditingId(f.id);
    setEditDays([...f.available_days]);
    setEditAssignments((facultyAssignments[f.id] || []).map(a => ({ subjectId: a.subjectId, sectionIds: [...a.sectionIds] })));
    setEditSlots({ ...(facultyAvailability[f.id] || {}) });
  };

  const saveEdit = async (f: FacultyRow) => {
    await supabase.from('faculty').update({ available_days: editDays }).eq('id', f.id);

    await syncAssignments(f.id, editAssignments);

    // Sync availability
    await supabase.from('faculty_availability').delete().eq('faculty_id', f.id);
    const availRows: any[] = [];
    Object.entries(editSlots).forEach(([day, times]) => {
      times.forEach(t => availRows.push({ faculty_id: f.id, day, start_time: t }));
    });
    if (availRows.length > 0) {
      await supabase.from('faculty_availability').insert(availRows);
    }

    setEditingId(null);
    fetchData();
  };

  const toggleSlot = (slotsState: Record<string, string[]>, day: string, time: string): Record<string, string[]> => {
    const updated = { ...slotsState };
    if (!updated[day]) updated[day] = [];
    if (updated[day].includes(time)) {
      updated[day] = updated[day].filter(t => t !== time);
      if (updated[day].length === 0) delete updated[day];
    } else {
      updated[day] = [...updated[day], time];
    }
    return updated;
  };

  const getSectionLabel = (sectionId: string) => {
    const sec = sections.find(s => s.id === sectionId);
    if (!sec) return '?';
    const br = branches.find(b => b.id === sec.branch_id);
    return br ? `${br.code} - ${sec.name}` : sec.name;
  };

  const addLabSession = async () => {
    if (!lsName.trim() || !lsSection || lsSubjects.length < 1 || lsFaculty.length < 1) {
      toast({ title: 'Missing fields', description: 'Name, section, at least 1 subject and 1 faculty are required.', variant: 'destructive' });
      return;
    }
    const { data, error } = await supabase.from('lab_groups' as any)
      .insert({ name: lsName.trim(), section_id: lsSection })
      .select().single();
    if (error || !data) { toast({ title: 'Error', description: error?.message, variant: 'destructive' }); return; }
    const groupId = (data as any).id;
    await supabase.from('lab_group_subjects' as any).insert(
      lsSubjects.map(sid => ({ lab_group_id: groupId, subject_id: sid }))
    );
    await supabase.from('lab_group_faculty' as any).insert(
      lsFaculty.map(fid => ({ lab_group_id: groupId, faculty_id: fid }))
    );
    setLsName(''); setLsSection(''); setLsSubjects([]); setLsFaculty([]);
    fetchData();
    toast({ title: 'Lab session saved' });
  };

  const deleteLabSession = async (id: string) => {
    const { error } = await supabase.from('lab_groups' as any).delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    fetchData();
  };

  // Save a preferred window for either a single lab subject or a lab session group.
  const addLabWindow = async () => {
    if (!lwTarget || !lwDay || !lwStart || !lwEnd || lwStart >= lwEnd) {
      toast({ title: 'Invalid window', description: 'Pick a lab, day and a valid start/end time.', variant: 'destructive' });
      return;
    }
    const [kind, id] = lwTarget.split(':');
    const row: any = { day: lwDay, start_time: lwStart, end_time: lwEnd };
    if (kind === 'group') row.lab_group_id = id; else row.subject_id = id;
    const { error } = await supabase.from('lab_time_windows' as any).insert(row);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    setLwTarget(''); setLwDay(''); setLwStart(''); setLwEnd('');
    fetchData();
    toast({ title: 'Preferred timing saved' });
  };

  const deleteLabWindow = async (id: string) => {
    const { error } = await supabase.from('lab_time_windows' as any).delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    fetchData();
  };

  const getWindowTargetLabel = (w: LabWindowRow) => {
    if (w.lab_group_id) {
      const g = labSessions.find(x => x.id === w.lab_group_id);
      return g ? `${g.name} (session)` : 'Lab session';
    }
    const s = subjects.find(x => x.id === w.subject_id);
    return s ? `${s.name} (lab)` : 'Lab';
  };

  const ToggleChips = ({ items, selected, onToggle, labelFn }: {
    items: { id: string }[]; selected: string[]; onToggle: (id: string) => void; labelFn: (item: any) => string;
  }) => (
    <div className="flex flex-wrap gap-2">
      {items.map(item => (
        <button key={item.id} onClick={() => onToggle(item.id)}
          className={`px-3 py-1.5 rounded-lg text-sm transition-colors border ${
            selected.includes(item.id)
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-muted text-muted-foreground border-border hover:bg-muted/80'
          }`}>
          {labelFn(item)}
        </button>
      ))}
    </div>
  );

  // Editor for "subject → which sections" pairs
  const AssignmentsEditor = ({ value, onChange }: {
    value: AssignmentRow[]; onChange: (next: AssignmentRow[]) => void;
  }) => {
    const addRow = () => onChange([...value, { subjectId: '', sectionIds: [] }]);
    const updateRow = (idx: number, patch: Partial<AssignmentRow>) =>
      onChange(value.map((r, i) => i === idx ? { ...r, ...patch } : r));
    const removeRow = (idx: number) => onChange(value.filter((_, i) => i !== idx));
    const toggleSection = (idx: number, secId: string) => {
      const row = value[idx];
      const next = row.sectionIds.includes(secId)
        ? row.sectionIds.filter(s => s !== secId)
        : [...row.sectionIds, secId];
      updateRow(idx, { sectionIds: next });
    };

    return (
      <div className="space-y-3">
        {value.length === 0 && (
          <p className="text-xs text-muted-foreground italic">No subject assignments yet. Click below to add one.</p>
        )}
        {value.map((row, idx) => (
          <div key={idx} className="border border-border rounded-lg p-3 space-y-2 bg-muted/30">
            <div className="flex items-center gap-2">
              <select
                value={row.subjectId}
                onChange={e => updateRow(idx, { subjectId: e.target.value })}
                className="flex-1 rounded-md border border-input bg-background px-2 py-1.5 text-sm"
              >
                <option value="">— Select subject —</option>
                {subjects.map(s => (
                  <option key={s.id} value={s.id}>{s.code} - {s.name}</option>
                ))}
              </select>
              <button onClick={() => removeRow(idx)} className="text-destructive hover:text-destructive/80">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            {row.subjectId && (
              <div className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">Taught to sections:</p>
                {branches.map(branch => {
                  const branchSections = sections.filter(s => s.branch_id === branch.id);
                  if (branchSections.length === 0) return null;
                  return (
                    <div key={branch.id}>
                      <p className="text-[10px] font-semibold text-muted-foreground">{branch.code}</p>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {branchSections.map(sec => {
                          const active = row.sectionIds.includes(sec.id);
                          return (
                            <button key={sec.id} onClick={() => toggleSection(idx, sec.id)}
                              className={`px-2 py-0.5 rounded text-xs border transition-colors ${
                                active ? 'bg-primary text-primary-foreground border-primary' : 'bg-background text-muted-foreground border-border'
                              }`}>
                              {sec.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={addRow} className="gap-1">
          <Plus className="w-3.5 h-3.5" /> Add Subject → Section assignment
        </Button>
      </div>
    );
  };

  const TimeSlotGrid = ({ days, slots, onToggle }: {
    days: string[]; slots: Record<string, string[]>; onToggle: (day: string, time: string) => void;
  }) => (
    <div className="overflow-x-auto">
      <table className="text-xs">
        <thead>
          <tr>
            <th className="p-1 text-left text-muted-foreground">Day</th>
            {slotDefs.map((s, i) => (
              <th key={i} className="p-1 text-center text-muted-foreground whitespace-nowrap">{s.start}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map(day => (
            <tr key={day}>
              <td className="p-1 font-medium text-foreground">{day.slice(0, 3)}</td>
              {slotDefs.map((s, i) => {
                const active = (slots[day] || []).includes(s.start);
                return (
                  <td key={i} className="p-0.5">
                    <button onClick={() => onToggle(day, s.start)}
                      className={`w-8 h-6 rounded text-[10px] transition-colors ${
                        active ? 'bg-accent text-accent-foreground' : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                      }`}>
                      {active ? '✓' : ''}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[10px] text-muted-foreground mt-1">Click slots to mark available times. Empty = available all day.</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-4xl mx-auto">
        <PageHeader title="Faculty Management" subtitle="Add and manage faculty with assignments" backTo="/dashboard" />

        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-4">Add Faculty</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <Input placeholder="Faculty Name" value={name} onChange={e => setName(e.target.value)} />
            <Input placeholder="Department" value={dept} onChange={e => setDept(e.target.value)} />
          </div>

          {subjects.length > 0 && sections.length > 0 && (
            <div className="mb-3">
              <p className="text-sm font-medium text-foreground mb-2">Subject → Section assignments:</p>
              <p className="text-xs text-muted-foreground mb-2">Pick each subject this teacher handles and the section(s) they teach it to.</p>
              <AssignmentsEditor value={newAssignments} onChange={setNewAssignments} />
            </div>
          )}

          <div className="mb-3">
            <p className="text-sm font-medium text-foreground mb-2">Available Days:</p>
            <div className="flex flex-wrap gap-2">
              {DAYS.map(day => (
                <button key={day} onClick={() => setSelectedDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day])}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors border ${
                    selectedDays.includes(day) ? 'bg-accent text-accent-foreground border-accent' : 'bg-muted text-muted-foreground border-border hover:bg-muted/80'
                  }`}>
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-4">
            <p className="text-sm font-medium text-foreground mb-2">Available Time Slots (optional):</p>
            <TimeSlotGrid days={selectedDays} slots={selectedSlots}
              onToggle={(day, time) => setSelectedSlots(prev => toggleSlot(prev, day, time))} />
          </div>

          <Button onClick={handleAdd} className="gap-2"><Plus className="w-4 h-4" /> Add Faculty</Button>
        </div>

        {/* Lab Sessions: assign 1+ subjects and 1+ faculty to one shared lab block.
            Supports co-teaching (1 subject, 2 teachers) and combined labs (2 subjects, 1 shared room). */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="flex items-center gap-2 mb-2">
            <Layers className="w-5 h-5 text-primary" />
            <h3 className="font-display font-semibold text-foreground">Lab Sessions (Co-teaching & Combined Labs)</h3>
          </div>
          <p className="text-xs text-muted-foreground mb-4">
            Use this to assign <b>two teachers to a single lab</b>, or to mark <b>two subjects sharing the same lab slot</b>. All selected faculty must be free at the same time for the scheduler to place this block.
          </p>

          {subjects.length === 0 || sections.length === 0 || faculty.length === 0 ? (
            <p className="text-sm text-muted-foreground italic">Add subjects, sections and faculty first.</p>
          ) : (
            <div className="space-y-3 mb-4">
              <Input placeholder="Session name (e.g. CSE-A Physics Lab)" value={lsName} onChange={e => setLsName(e.target.value)} />

              <div>
                <p className="text-sm font-medium text-foreground mb-1">Section:</p>
                <select value={lsSection} onChange={e => setLsSection(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="">— Select section —</option>
                  {sections.map(s => (
                    <option key={s.id} value={s.id}>{getSectionLabel(s.id)}</option>
                  ))}
                </select>
              </div>

              <div>
                <p className="text-sm font-medium text-foreground mb-1">Lab Subject(s) — pick 1 (normal lab) or 2+ (combined lab):</p>
                <div className="flex flex-wrap gap-2">
                  {subjects.map(s => {
                    const active = lsSubjects.includes(s.id);
                    return (
                      <button key={s.id} type="button"
                        onClick={() => setLsSubjects(prev => active ? prev.filter(x => x !== s.id) : [...prev, s.id])}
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
                <p className="text-sm font-medium text-foreground mb-1">Faculty in-charge — pick 1 or 2+ (co-teaching):</p>
                <div className="flex flex-wrap gap-2">
                  {faculty.map(f => {
                    const active = lsFaculty.includes(f.id);
                    return (
                      <button key={f.id} type="button"
                        onClick={() => setLsFaculty(prev => active ? prev.filter(x => x !== f.id) : [...prev, f.id])}
                        className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${
                          active ? 'bg-accent text-accent-foreground border-accent' : 'bg-muted text-muted-foreground border-border'
                        }`}>
                        {f.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Button onClick={addLabSession} className="gap-2"><Plus className="w-4 h-4" /> Save Lab Session</Button>
            </div>
          )}

          <div className="space-y-2">
            {labSessions.map(g => (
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
                <button onClick={() => deleteLabSession(g.id)} className="text-destructive hover:text-destructive/80">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {labSessions.length === 0 && <p className="text-xs text-muted-foreground italic">No lab sessions yet.</p>}
          </div>
        </div>

        {/* Lab Preferred Timings: optional day/time windows the generator fills first */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-1">Lab Preferred Timings</h3>
          <p className="text-xs text-muted-foreground mb-4">
            Optionally pin a lab subject or lab session to preferred day/time windows. The generator places the
            lab inside these windows first and only uses other slots when the windows cannot fit the required hours.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <select value={lwTarget} onChange={e => setLwTarget(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">— Select lab / lab session —</option>
              {subjects.filter(s => s.type === 'lab').map(s => (
                <option key={s.id} value={`subject:${s.id}`}>{s.name} (lab)</option>
              ))}
              {labSessions.map(g => (
                <option key={g.id} value={`group:${g.id}`}>{g.name} (session)</option>
              ))}
            </select>
            <select value={lwDay} onChange={e => setLwDay(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">— Day —</option>
              {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={lwStart} onChange={e => setLwStart(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">— From —</option>
              {slotDefs.map(s => <option key={s.start} value={s.start}>{s.start}</option>)}
            </select>
            <select value={lwEnd} onChange={e => setLwEnd(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">— Until —</option>
              {slotDefs.map(s => <option key={s.start} value={s.start}>{s.start}</option>)}
            </select>
          </div>
          <Button onClick={addLabWindow} variant="outline" className="gap-2 mb-4">
            <Plus className="w-4 h-4" /> Add Preferred Window
          </Button>

          <div className="space-y-2">
            {labWindows.map(w => (
              <div key={w.id} className="flex items-center justify-between border border-border rounded-lg px-3 py-2">
                <p className="text-sm text-card-foreground">
                  <span className="font-medium">{getWindowTargetLabel(w)}</span>
                  <span className="text-muted-foreground"> — {w.day}, {w.start_time} to {w.end_time}</span>
                </p>
                <button onClick={() => deleteLabWindow(w.id)} className="text-destructive hover:text-destructive/80">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {labWindows.length === 0 && (
              <p className="text-xs text-muted-foreground italic">No preferred timings — labs can be placed in any free slot.</p>
            )}
          </div>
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
                  <div className="text-xs text-muted-foreground">
                    <span className="font-medium">Teaches:</span>{' '}
                    {(facultyAssignments[f.id] || []).length > 0 ? (
                      <ul className="list-disc list-inside mt-0.5 space-y-0.5">
                        {(facultyAssignments[f.id] || []).map((a, i) => {
                          const subj = subjects.find(s => s.id === a.subjectId);
                          return (
                            <li key={i}>
                              <span className="text-foreground">{subj?.code || '?'}</span>
                              {' → '}
                              {a.sectionIds.map(sid => getSectionLabel(sid)).join(', ') || 'no sections'}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <span>None</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium">Available:</span>{' '}
                    {f.available_days.map(d => d.slice(0, 3)).join(', ')}
                    {facultyAvailability[f.id] && Object.keys(facultyAvailability[f.id]).length > 0 && ' (+ time slots)'}
                  </p>
                </div>
              )}

              {editingId === f.id && (
                <div className="mt-3 space-y-3 border-t border-border pt-3">
                  <div>
                    <p className="text-sm font-medium text-foreground mb-2">Subject → Section assignments:</p>
                    <AssignmentsEditor value={editAssignments} onChange={setEditAssignments} />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground mb-2">Available Days:</p>
                    <div className="flex flex-wrap gap-2">
                      {DAYS.map(day => (
                        <button key={day}
                          onClick={() => setEditDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day])}
                          className={`px-2 py-0.5 rounded text-xs transition-colors border ${
                            editDays.includes(day) ? 'bg-accent text-accent-foreground border-accent' : 'bg-muted text-muted-foreground border-border'
                          }`}>
                          {day.slice(0, 3)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground mb-2">Time Slots:</p>
                    <TimeSlotGrid days={editDays} slots={editSlots}
                      onToggle={(day, time) => setEditSlots(prev => toggleSlot(prev, day, time))} />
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
