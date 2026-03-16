import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { CalendarClock, AlertTriangle, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/hooks/use-toast';

interface Branch { id: string; name: string; code: string; }
interface Section { id: string; name: string; branch_id: string; }

const GeneratePage = () => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>('');
  const [selectedSection, setSelectedSection] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<{ entries: number; conflicts: string[] } | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      const [bRes, sRes] = await Promise.all([
        supabase.from('branches').select('*').order('name'),
        supabase.from('sections').select('*').order('name'),
      ]);
      if (bRes.data) setBranches(bRes.data);
      if (sRes.data) setSections(sRes.data);
    };
    fetchData();
  }, []);

  const filteredSections = sections.filter(s => s.branch_id === selectedBranch);

  const handleGenerate = async () => {
    if (!selectedSection) {
      toast({ title: 'Select a section', description: 'Please choose a branch and section first', variant: 'destructive' });
      return;
    }

    setGenerating(true);
    setResult(null);

    try {
      // Fetch all data from database
      const [subRes, facRes, roomRes, fsRes] = await Promise.all([
        supabase.from('subjects').select('*'),
        supabase.from('faculty').select('*'),
        supabase.from('rooms').select('*'),
        supabase.from('faculty_subjects').select('*'),
      ]);

      const subjects = subRes.data || [];
      const faculty = facRes.data || [];
      const rooms = roomRes.data || [];
      const facultySubjects = fsRes.data || [];

      if (subjects.length === 0 || faculty.length === 0 || rooms.length === 0) {
        toast({ title: 'Missing data', description: 'Add subjects, faculty and rooms first', variant: 'destructive' });
        setGenerating(false);
        return;
      }

      // Build faculty-subjects map
      const facSubMap: Record<string, string[]> = {};
      facultySubjects.forEach((fs: any) => {
        if (!facSubMap[fs.faculty_id]) facSubMap[fs.faculty_id] = [];
        facSubMap[fs.faculty_id].push(fs.subject_id);
      });

      const config = getSchoolConfig();
      const workingDays = config.workingDays;
      const slotDefs = generateSlotsFromConfig(config);
      const conflicts: string[] = [];

      // Generate slot grid: day × time
      type SlotKey = { day: string; start: string; end: string };
      const allSlots: SlotKey[] = [];
      workingDays.forEach(day => {
        slotDefs.forEach(s => allSlots.push({ day, start: s.start, end: s.end }));
      });

      // Track occupied slots for this section
      const occupied: Record<string, { facultyIds: Set<string>; roomIds: Set<string> }> = {};
      const getOcc = (key: string) => {
        if (!occupied[key]) occupied[key] = { facultyIds: new Set(), roomIds: new Set() };
        return occupied[key];
      };

      const subjectDayUsed: Record<string, Set<string>> = {};
      const entries: { day: string; start_time: string; end_time: string; subject_id: string; faculty_id: string; room_id: string; section_id: string }[] = [];

      // Also load existing timetable entries for OTHER sections to prevent faculty/room clashes
      const { data: existingEntries } = await supabase.from('timetable_entries').select('*').neq('section_id', selectedSection);
      (existingEntries || []).forEach((e: any) => {
        const key = `${e.day}-${e.start_time}`;
        const occ = getOcc(key);
        occ.facultyIds.add(e.faculty_id);
        occ.roomIds.add(e.room_id);
      });

      for (const subject of subjects) {
        const assignedFaculty = faculty.filter(f => (facSubMap[f.id] || []).includes(subject.id));
        if (assignedFaculty.length === 0) {
          conflicts.push(`No faculty assigned for ${subject.name} (${subject.code})`);
          continue;
        }

        const chosenFaculty = assignedFaculty[0];
        if (!subjectDayUsed[subject.id]) subjectDayUsed[subject.id] = new Set();

        const suitableRooms = rooms.filter(r =>
          subject.type === 'lab' ? r.type === 'lab' : r.type === 'classroom'
        );
        if (suitableRooms.length === 0) {
          conflicts.push(`No suitable ${subject.type === 'lab' ? 'lab' : 'classroom'} for ${subject.name}`);
          continue;
        }

        const facultyDays = chosenFaculty.available_days?.length > 0 ? chosenFaculty.available_days : workingDays;
        let hoursScheduled = 0;

        for (const day of facultyDays) {
          if (hoursScheduled >= subject.hours_per_week) break;
          if (subject.type === 'theory' && subjectDayUsed[subject.id].has(day)) continue;

          const daySlots = allSlots.filter(s => s.day === day);
          for (const slot of daySlots) {
            if (hoursScheduled >= subject.hours_per_week) break;
            if (subject.type === 'theory' && subjectDayUsed[subject.id].has(day)) break;

            const key = `${slot.day}-${slot.start}`;
            const occ = getOcc(key);

            if (occ.facultyIds.has(chosenFaculty.id)) continue;

            const freeRoom = suitableRooms.find(r => !occ.roomIds.has(r.id));
            if (!freeRoom) continue;

            entries.push({
              day: slot.day,
              start_time: slot.start,
              end_time: slot.end,
              subject_id: subject.id,
              faculty_id: chosenFaculty.id,
              room_id: freeRoom.id,
              section_id: selectedSection,
            });

            occ.facultyIds.add(chosenFaculty.id);
            occ.roomIds.add(freeRoom.id);
            subjectDayUsed[subject.id].add(slot.day);
            hoursScheduled++;
          }
        }

        if (hoursScheduled < subject.hours_per_week) {
          conflicts.push(`Could only schedule ${hoursScheduled}/${subject.hours_per_week} hours for ${subject.name}`);
        }
      }

      // Delete old entries for this section, then insert new
      await supabase.from('timetable_entries').delete().eq('section_id', selectedSection);
      if (entries.length > 0) {
        const { error } = await supabase.from('timetable_entries').insert(entries);
        if (error) {
          toast({ title: 'Error saving timetable', description: error.message, variant: 'destructive' });
          setGenerating(false);
          return;
        }
      }

      setResult({ entries: entries.length, conflicts });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }

    setGenerating(false);
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="Generate Timetable" subtitle="Auto-schedule classes per section" backTo="/dashboard" />

        <div className="bg-card rounded-xl p-8 card-shadow mb-6">
          <CalendarClock className="w-16 h-16 text-primary mx-auto mb-4" />

          {/* Branch/Section picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 text-left">
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">Branch</label>
              <select
                value={selectedBranch}
                onChange={e => { setSelectedBranch(e.target.value); setSelectedSection(''); }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Select branch...</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">Section</label>
              <select
                value={selectedSection}
                onChange={e => setSelectedSection(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                disabled={!selectedBranch}
              >
                <option value="">Select section...</option>
                {filteredSections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <p className="text-muted-foreground mb-6 text-sm">
            Select a branch and section, then generate the timetable. Faculty and room clashes across sections are automatically avoided.
          </p>
          <Button onClick={handleGenerate} disabled={generating || !selectedSection} size="lg" className="gap-2">
            {generating ? 'Generating...' : 'Generate Timetable'}
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className="bg-card rounded-xl p-6 card-shadow">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle className="w-5 h-5 text-accent" />
                <h3 className="font-display font-semibold text-foreground">Result</h3>
              </div>
              <p className="text-card-foreground">{result.entries} classes scheduled successfully.</p>
              <Button variant="outline" className="mt-4" onClick={() => navigate('/timetable')}>
                View Timetable →
              </Button>
            </div>

            {result.conflicts.length > 0 && (
              <div className="bg-card rounded-xl p-6 card-shadow">
                <div className="flex items-center gap-2 mb-3">
                  <AlertTriangle className="w-5 h-5 text-secondary" />
                  <h3 className="font-display font-semibold text-foreground">Warnings</h3>
                </div>
                <ul className="space-y-1">
                  {result.conflicts.map((c, i) => (
                    <li key={i} className="text-sm text-muted-foreground">• {c}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default GeneratePage;
