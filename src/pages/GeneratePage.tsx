import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { CalendarClock, AlertTriangle, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/hooks/use-toast';
import { speakNotification, playAlarm } from '@/lib/notifications';
import {
  buildFacultyAvailabilityMap,
  buildFacultySectionMap,
  buildFacultySubjectMap,
  getEligibleFacultyForSection,
  isFacultyAvailableAtSlot,
} from '@/lib/timetable-helpers';

interface Branch { id: string; name: string; code: string; }
interface Section { id: string; name: string; branch_id: string; }
interface SubjectRow { id: string; name: string; code: string; type: string; hours_per_week: number; linked_subject_id: string | null; }
interface FacultyRow { id: string; name: string; available_days: string[]; }
interface RoomRow { id: string; name: string; type: string; capacity: number; building: string; floor: number; }
interface FacultySectionRow { faculty_id: string; section_id: string; }

type SlotDef = { start: string; end: string };
type EntryData = { day: string; start_time: string; end_time: string; subject_id: string; faculty_id: string; room_id: string; section_id: string };

const GeneratePage = () => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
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
      const [subRes, facRes, roomRes, facultySubjectRes, facultyAvailabilityRes, facultySectionRes] = await Promise.all([
        supabase.from('subjects').select('*'),
        supabase.from('faculty').select('*'),
        supabase.from('rooms').select('*'),
        supabase.from('faculty_subjects').select('*'),
        supabase.from('faculty_availability').select('*'),
        supabase.from('faculty_sections').select('faculty_id, section_id'),
      ]);

      const subjects: SubjectRow[] = (subRes.data || []) as any;
      const faculty: FacultyRow[] = facRes.data || [];
      const rooms: RoomRow[] = roomRes.data || [];
      const facultySubjects = facultySubjectRes.data || [];
      const facultyAvailability = facultyAvailabilityRes.data || [];
      const facultySections: FacultySectionRow[] = (facultySectionRes.data || []) as FacultySectionRow[];

      if (subjects.length === 0 || faculty.length === 0 || rooms.length === 0) {
        toast({ title: 'Missing data', description: 'Add subjects, faculty and rooms first', variant: 'destructive' });
        setGenerating(false);
        return;
      }

      // Build maps
      const facSubMap = buildFacultySubjectMap(facultySubjects as any[]);
      const facAvailMap = buildFacultyAvailabilityMap(facultyAvailability as any[]);
      const facSectionMap = buildFacultySectionMap(facultySections);
      const sectionFacultyIds = facSectionMap[selectedSection] ?? new Set<string>();

      const config = getSchoolConfig();
      const workingDays = config.workingDays;
      const slotDefs = generateSlotsFromConfig(config);
      const conflicts: string[] = [];

      if (sectionFacultyIds.size === 0) {
        toast({
          title: 'No faculty assigned to this section',
          description: 'Assign faculty to the selected section first, then generate the timetable.',
          variant: 'destructive',
        });
        setGenerating(false);
        return;
      }

      // Build slot grid
      type SlotKey = { day: string; start: string; end: string; index: number };
      const allSlots: SlotKey[] = [];
      workingDays.forEach(day => {
        slotDefs.forEach((s, i) => allSlots.push({ day, start: s.start, end: s.end, index: i }));
      });

      const lastSlotIndex = slotDefs.length - 1;
      const firstSlotIndex = 0;
      // Morning = first half of slots
      const morningEndIndex = Math.floor(slotDefs.length / 2);

      // Occupation tracking (global across sections for clash prevention)
      const occupied: Record<string, { facultyIds: Set<string>; roomIds: Set<string> }> = {};
      const getOcc = (key: string) => {
        if (!occupied[key]) occupied[key] = { facultyIds: new Set(), roomIds: new Set() };
        return occupied[key];
      };

      // Load existing entries for OTHER sections
      const { data: existingEntries } = await supabase.from('timetable_entries').select('*').neq('section_id', selectedSection);
      (existingEntries || []).forEach((e: any) => {
        const key = `${e.day}-${e.start_time}`;
        const occ = getOcc(key);
        occ.facultyIds.add(e.faculty_id);
        occ.roomIds.add(e.room_id);
      });

      const entries: EntryData[] = [];
      const subjectDayUsed: Record<string, Set<string>> = {};
      const subjectScheduledHours: Record<string, number> = {};
      const subjectHasFirstSlot: Record<string, boolean> = {};
      // Track which days already have a lab scheduled for THIS section
      const labDayUsed: Set<string> = new Set();

      // Initialize counters
      subjects.forEach(s => {
        subjectDayUsed[s.id] = new Set();
        subjectScheduledHours[s.id] = 0;
        subjectHasFirstSlot[s.id] = false;
      });

      const getAssignedFaculty = (subjectIds: string[]) =>
        getEligibleFacultyForSection({
          faculty,
          facultySectionMap: facSectionMap,
          facultySubjectMap: facSubMap,
          sectionId: selectedSection,
          subjectIds,
        });

      // Helper: check if faculty is available at a slot
      const isFacultyAvailable = (fac: FacultyRow, day: string, startTime: string): boolean => {
        return isFacultyAvailableAtSlot(fac, day, startTime, facAvailMap);
      };

      // Helper: try to place an entry
      const tryPlace = (subjectId: string, facultyId: string, day: string, start: string, end: string, roomType: string): boolean => {
        const key = `${day}-${start}`;
        const occ = getOcc(key);
        if (occ.facultyIds.has(facultyId)) return false;

        // Check section-level: no duplicate subject in same slot
        if (entries.some(e => e.day === day && e.start_time === start)) {
          // This section already has a class at this time
          const existing = entries.find(e => e.day === day && e.start_time === start);
          if (existing) return false;
        }

        const suitableRooms = rooms.filter(r => r.type === roomType && !occ.roomIds.has(r.id));
        if (suitableRooms.length === 0) return false;

        entries.push({
          day, start_time: start, end_time: end,
          subject_id: subjectId, faculty_id: facultyId,
          room_id: suitableRooms[0].id, section_id: selectedSection,
        });
        occ.facultyIds.add(facultyId);
        occ.roomIds.add(suitableRooms[0].id);
        subjectScheduledHours[subjectId] = (subjectScheduledHours[subjectId] || 0) + 1;
        subjectDayUsed[subjectId].add(day);
        return true;
      };

      // Categorize subjects
      const gamesSubjects = subjects.filter(s => s.type === 'games');
      const labSubjects = subjects.filter(s => s.type === 'lab');
      const theorySubjects = subjects.filter(s => s.type === 'theory');

      // ═══════════════════════════════════════════
      // PHASE 1: Place Games/Sports in LAST period
      // ═══════════════════════════════════════════
      for (const subject of gamesSubjects) {
        const assignedFac = getAssignedFaculty([subject.id]);
        if (assignedFac.length === 0) { conflicts.push(`No faculty assigned to this section for ${subject.name}`); continue; }
        const fac = assignedFac[0];

        for (const day of workingDays) {
          if (subjectScheduledHours[subject.id] >= subject.hours_per_week) break;
          if (!isFacultyAvailable(fac, day, slotDefs[lastSlotIndex].start)) continue;

          tryPlace(subject.id, fac.id, day, slotDefs[lastSlotIndex].start, slotDefs[lastSlotIndex].end, 'classroom');
        }
        if ((subjectScheduledHours[subject.id] || 0) < subject.hours_per_week) {
          conflicts.push(`Could only schedule ${subjectScheduledHours[subject.id] || 0}/${subject.hours_per_week} hrs for ${subject.name} (games)`);
        }
      }

      // ═══════════════════════════════════════════════════
      // PHASE 2: Place Lab sessions (continuous) + Pre-lab theory
      // ═══════════════════════════════════════════════════
      for (const labSub of labSubjects) {
        const assignedFac = getAssignedFaculty([labSub.id]);
        if (assignedFac.length === 0) { conflicts.push(`No faculty assigned to this section for ${labSub.name}`); continue; }
        const fac = assignedFac[0];

        const linkedTheoryId = labSub.linked_subject_id;
        const linkedTheory = linkedTheoryId ? subjects.find(s => s.id === linkedTheoryId) : null;
        let linkedTheoryFac: FacultyRow | null = null;
        if (linkedTheory) {
          const ltFacs = getAssignedFaculty([linkedTheory.id]);
          linkedTheoryFac = ltFacs.length > 0 ? ltFacs[0] : null;
        }

        const labHours = labSub.hours_per_week;
        const isContinuous = config.continuousLab;

        for (const day of workingDays) {
          if ((subjectScheduledHours[labSub.id] || 0) >= labHours) break;

          const daySlots = slotDefs.map((s, i) => ({ ...s, index: i }));
          // Labs should not be in first period or last period
          const validLabSlots = daySlots.filter(s => s.index > 0 && s.index < lastSlotIndex);

          if (isContinuous) {
            const remaining = labHours - (subjectScheduledHours[labSub.id] || 0);
            // Need `remaining` consecutive slots, plus 1 before for theory
            for (let startIdx = 0; startIdx <= validLabSlots.length - remaining; startIdx++) {
              const labSlotGroup = validLabSlots.slice(startIdx, startIdx + remaining);
              const theorySlotIndex = labSlotGroup[0].index - 1;

              // Check if all lab slots are free for faculty
              const allLabFree = labSlotGroup.every(s => {
                if (!isFacultyAvailable(fac, day, s.start)) return false;
                const occ = getOcc(`${day}-${s.start}`);
                if (occ.facultyIds.has(fac.id)) return false;
                if (!entries.every(e => !(e.day === day && e.start_time === s.start))) return false;
                return rooms.some(r => r.type === 'lab' && !occ.roomIds.has(r.id));
              });

              if (!allLabFree) continue;

              // Check if pre-lab theory slot is available
              let theoryPlaced = false;
              if (linkedTheory && linkedTheoryFac && theorySlotIndex >= 0) {
                const thSlot = slotDefs[theorySlotIndex];
                if (isFacultyAvailable(linkedTheoryFac, day, thSlot.start)) {
                  const thKey = `${day}-${thSlot.start}`;
                  const thOcc = getOcc(thKey);
                  if (!thOcc.facultyIds.has(linkedTheoryFac.id) && !entries.some(e => e.day === day && e.start_time === thSlot.start)) {
                    theoryPlaced = tryPlace(linkedTheory.id, linkedTheoryFac.id, day, thSlot.start, thSlot.end, 'classroom');
                    if (theoryPlaced) subjectHasFirstSlot[linkedTheory.id] = subjectHasFirstSlot[linkedTheory.id] || theorySlotIndex === 0;
                  }
                }
              }

              // Place all lab slots
              let labPlaced = true;
              for (const s of labSlotGroup) {
                if (!tryPlace(labSub.id, fac.id, day, s.start, s.end, 'lab')) {
                  labPlaced = false;
                  break;
                }
              }

              if (labPlaced) break;
            }
          } else {
            // Non-continuous: place lab slots individually
            for (const s of validLabSlots) {
              if ((subjectScheduledHours[labSub.id] || 0) >= labHours) break;
              if (!isFacultyAvailable(fac, day, s.start)) continue;
              tryPlace(labSub.id, fac.id, day, s.start, s.end, 'lab');
            }
          }
        }

        if ((subjectScheduledHours[labSub.id] || 0) < labHours) {
          conflicts.push(`Could only schedule ${subjectScheduledHours[labSub.id] || 0}/${labHours} hrs for ${labSub.name} (lab)`);
        }

        // If linked theory didn't get its pre-lab slot, warn
        if (linkedTheory && !entries.some(e => {
          if (e.subject_id !== linkedTheory.id) return false;
          // Check if any theory entry is immediately before a lab entry on same day
          return entries.some(le => le.subject_id === labSub.id && le.day === e.day &&
            slotDefs.findIndex(s => s.start === le.start_time) === slotDefs.findIndex(s => s.start === e.start_time) + 1);
        })) {
          conflicts.push(`Could not place pre-lab theory for ${labSub.name}`);
        }
      }

      // ══════════════════════════════════════════════════════
      // PHASE 3: First-slot guarantee for all remaining subjects
      // ══════════════════════════════════════════════════════
      for (const subject of theorySubjects) {
        if (subjectHasFirstSlot[subject.id]) continue;
        if ((subjectScheduledHours[subject.id] || 0) >= subject.hours_per_week) continue;

        const assignedFac = getAssignedFaculty([subject.id]);
        if (assignedFac.length === 0) continue;
        const fac = assignedFac[0];

        for (const day of workingDays) {
          if (subjectHasFirstSlot[subject.id]) break;
          if (!isFacultyAvailable(fac, day, slotDefs[firstSlotIndex].start)) continue;
          if (entries.some(e => e.day === day && e.start_time === slotDefs[firstSlotIndex].start)) continue;

          if (tryPlace(subject.id, fac.id, day, slotDefs[firstSlotIndex].start, slotDefs[firstSlotIndex].end, 'classroom')) {
            subjectHasFirstSlot[subject.id] = true;
          }
        }

        if (!subjectHasFirstSlot[subject.id]) {
          conflicts.push(`Could not guarantee first-slot class for ${subject.name}`);
        }
      }

      // ══════════════════════════════════════════════════════
      // PHASE 4: Distribute remaining theory hours
      //   - Prefer morning slots
      //   - Avoid last period
      //   - Max 1 theory class per subject per day
      //   - No consecutive same-subject
      // ══════════════════════════════════════════════════════
      for (const subject of theorySubjects) {
        const assignedFac = getAssignedFaculty([subject.id]);
        if (assignedFac.length === 0) {
          if (!conflicts.some(c => c.includes(subject.name))) {
            conflicts.push(`No faculty assigned to this section for ${subject.name} (${subject.code})`);
          }
          continue;
        }
        const fac = assignedFac[0];
        const remaining = subject.hours_per_week - (subjectScheduledHours[subject.id] || 0);
        if (remaining <= 0) continue;

        // Build prioritized slot list: morning first, avoid last
        const prioritizedSlots: { day: string; slot: SlotDef; index: number }[] = [];
        for (const day of workingDays) {
          if (subjectDayUsed[subject.id].has(day)) continue; // 1 per day
          for (let i = 0; i < slotDefs.length; i++) {
            if (i === lastSlotIndex) continue; // never last period for theory
            prioritizedSlots.push({ day, slot: slotDefs[i], index: i });
          }
        }

        // Sort: morning slots first
        prioritizedSlots.sort((a, b) => {
          const aMorning = a.index < morningEndIndex ? 0 : 1;
          const bMorning = b.index < morningEndIndex ? 0 : 1;
          if (aMorning !== bMorning) return aMorning - bMorning;
          return a.index - b.index;
        });

        let scheduled = 0;
        for (const { day, slot } of prioritizedSlots) {
          if (scheduled >= remaining) break;
          if (subjectDayUsed[subject.id].has(day)) continue;
          if (!isFacultyAvailable(fac, day, slot.start)) continue;
          if (entries.some(e => e.day === day && e.start_time === slot.start)) continue;

          if (tryPlace(subject.id, fac.id, day, slot.start, slot.end, 'classroom')) {
            scheduled++;
          }
        }

        if ((subjectScheduledHours[subject.id] || 0) < subject.hours_per_week) {
          conflicts.push(`Could only schedule ${subjectScheduledHours[subject.id] || 0}/${subject.hours_per_week} hrs for ${subject.name}`);
        }
      }

      // ════════════════════════════
      // Save to database
      // ════════════════════════════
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

      // 🔔 Voice notification on successful generation
      playAlarm();
      setTimeout(() => {
        speakNotification(`Timetable generated successfully. ${entries.length} classes scheduled.${conflicts.length > 0 ? ` ${conflicts.length} warnings found.` : ''}`);
      }, 1100);

    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }

    setGenerating(false);
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="Generate Timetable" subtitle="Auto-schedule with intelligent constraints" backTo="/dashboard" />

        <div className="bg-card rounded-xl p-8 card-shadow mb-6">
          <CalendarClock className="w-16 h-16 text-primary mx-auto mb-4" />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 text-left">
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">Branch</label>
              <select value={selectedBranch}
                onChange={e => { setSelectedBranch(e.target.value); setSelectedSection(''); }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">Select branch...</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">Section</label>
              <select value={selectedSection}
                onChange={e => setSelectedSection(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                disabled={!selectedBranch}>
                <option value="">Select section...</option>
                {filteredSections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <div className="bg-muted/50 rounded-lg p-4 mb-6 text-left">
            <p className="text-sm font-medium text-foreground mb-2">Scheduling Rules Applied:</p>
            <ul className="text-xs text-muted-foreground space-y-1">
              <li>✓ Each subject guaranteed at least one first-period class</li>
              <li>✓ Theory subjects prefer morning slots, never last period</li>
              <li>✓ Games/Sports always scheduled in the last period</li>
              <li>✓ Lab sessions get pre-lab theory in the immediately preceding slot</li>
              <li>✓ Faculty time-slot availability respected</li>
              <li>✓ No faculty or room clashes across sections</li>
            </ul>
          </div>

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
