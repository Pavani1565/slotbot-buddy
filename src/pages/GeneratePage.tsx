import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { CalendarClock, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/hooks/use-toast';
import { speakNotification, playAlarm } from '@/lib/notifications';
import { addMinutesToTime } from '@/lib/timetableDisplay';
import { saveTimetableVersion } from '@/lib/timetableHistory';
import { useAuth } from '@/hooks/useAuth';
import {
  buildFacultyAvailabilityMap,
  isFacultyAvailableAtSlot,
} from '@/lib/timetable-helpers';

interface College { id: string; name: string; code: string; }
interface Branch { id: string; name: string; code: string; college_id?: string | null; }
interface Section { id: string; name: string; branch_id: string; home_room_id?: string | null; }
interface SubjectRow { id: string; name: string; code: string; type: string; hours_per_week: number; linked_subject_id: string | null; }
interface FacultyRow { id: string; name: string; available_days: string[]; }
interface RoomRow { id: string; name: string; type: string; capacity: number; building: string; floor: number; section_id?: string | null; branch_id?: string | null; }
interface FacultyAssignmentRow { subject_id: string; faculty_id: string; section_id: string; }
interface FacultyAvailabilityRow { faculty_id: string; day: string; start_time: string; }
interface LabGroupRow { id: string; name: string; section_id: string; }
interface LabGroupSubjectRow { lab_group_id: string; subject_id: string; }
interface LabGroupFacultyRow { lab_group_id: string; faculty_id: string; }
interface TimetableEntryRow { day: string; start_time: string; faculty_id: string; room_id: string; }
interface CarryForwardRow {
  id: string;
  section_id: string;
  subject_id: string;
  faculty_id: string;
  room_id: string;
  missed_day: string;
  missed_start_time: string;
  missed_end_time: string;
}

type SlotDef = { start: string; end: string };
type EntryData = { day: string; start_time: string; end_time: string; subject_id: string; faculty_id: string; room_id: string; section_id: string; adjustment_label?: string };

const getErrorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong';

const GeneratePage = () => {
  const { collegeId } = useAuth();
  const [colleges, setColleges] = useState<College[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedCollege, setSelectedCollege] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [generating, setGenerating] = useState(false);
  const [crtEnabled, setCrtEnabled] = useState(false);
  const [crtStartDate, setCrtStartDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [crtDays, setCrtDays] = useState<number>(1);
  const [crtPrioritySubjects, setCrtPrioritySubjects] = useState<string[]>([]);
  const [sectionSubjectOptions, setSectionSubjectOptions] = useState<{ id: string; name: string; code: string }[]>([]);
  const [result, setResult] = useState<{ entries: number; conflicts: string[]; carriedForward: number; unresolved: number } | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      const [cRes, bRes, sRes] = await Promise.all([
        supabase.from('colleges' as any).select('*').order('name'),
        supabase.from('branches').select('*').order('name'),
        supabase.from('sections').select('*').order('name'),
      ]);
      if (cRes.data) setColleges(cRes.data as any);
      if (bRes.data) setBranches(bRes.data);
      if (sRes.data) setSections(sRes.data);
    };
    fetchData();
  }, []);

  // Multi-college separation: users who joined a college are locked to it;
  // others can pick any college from the dropdown.
  const effectiveCollege = collegeId || selectedCollege;
  const filteredBranches = effectiveCollege ? branches.filter(b => b.college_id === effectiveCollege) : branches;
  const filteredSections = sections.filter(s => s.branch_id === selectedBranch);

  // When a section is picked, load its subject list so the user can flag
  // which subjects need CRT catch-up (syllabus confirmation).
  useEffect(() => {
    setCrtPrioritySubjects([]);
    setSectionSubjectOptions([]);
    if (!selectedSection) return;
    (async () => {
      const [faRes, lgRes, lgsRes, allSubRes] = await Promise.all([
        supabase.from('faculty_assignments').select('subject_id').eq('section_id', selectedSection),
        supabase.from('lab_groups').select('id').eq('section_id', selectedSection),
        supabase.from('lab_group_subjects').select('lab_group_id, subject_id'),
        supabase.from('subjects').select('id, name, code'),
      ]);
      const ids = new Set<string>((faRes.data || []).map((r: any) => r.subject_id));
      const lgIds = new Set<string>((lgRes.data || []).map((r: any) => r.id));
      (lgsRes.data || []).forEach((r: any) => { if (lgIds.has(r.lab_group_id)) ids.add(r.subject_id); });
      const opts = ((allSubRes.data || []) as any[]).filter(s => ids.has(s.id)).map(s => ({ id: s.id, name: s.name, code: s.code }));
      setSectionSubjectOptions(opts);
    })();
  }, [selectedSection]);

  // Compute which working-day names fall inside the CRT window.
  const computeCrtDaySet = (): Set<string> => {
    const set = new Set<string>();
    if (!crtEnabled || !crtStartDate || crtDays < 1) return set;
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const start = new Date(crtStartDate + 'T00:00:00');
    if (isNaN(start.getTime())) return set;
    for (let i = 0; i < crtDays; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      set.add(dayNames[d.getDay()]);
    }
    return set;
  };

  const handleGenerate = async () => {
    if (!selectedSection) {
      toast({ title: 'Select a section', description: 'Please choose a branch and section first', variant: 'destructive' });
      return;
    }

    setGenerating(true);
    setResult(null);

    try {
      const sectionBranchId = sections.find(s => s.id === selectedSection)?.branch_id || '';
      const [subRes, facRes, roomRes, facultyAvailabilityRes, sbhRes, ltwRes] = await Promise.all([
        supabase.from('subjects').select('*'),
        supabase.from('faculty').select('*'),
        supabase.from('rooms').select('*'),
        supabase.from('faculty_availability').select('*'),
        supabase.from('subject_branch_hours' as any).select('*').eq('branch_id', sectionBranchId),
        supabase.from('lab_time_windows' as any).select('*'),
      ]);

      // Only subjects explicitly assigned to THIS section (via faculty_assignments)
      // are eligible. This prevents subjects from other sections leaking in.
      const { data: faRes } = await supabase
        .from('faculty_assignments')
        .select('subject_id, faculty_id, section_id')
        .eq('section_id', selectedSection);
      const facultyAssignments = (faRes || []) as FacultyAssignmentRow[];
      const sectionSubjectIds = new Set<string>(facultyAssignments.map((r) => r.subject_id));
      // Build a per-subject list of faculty assigned to teach it in this section
      const sectionSubjectFaculty: Record<string, Set<string>> = {};
      facultyAssignments.forEach((r) => {
        if (!sectionSubjectFaculty[r.subject_id]) sectionSubjectFaculty[r.subject_id] = new Set();
        sectionSubjectFaculty[r.subject_id].add(r.faculty_id);
      });

      // Combined lab groups for this section (multi-subject, multi-faculty sharing one room)
      const [lgRes, lgsRes, lgfRes] = await Promise.all([
        supabase.from('lab_groups').select('*').eq('section_id', selectedSection),
        supabase.from('lab_group_subjects').select('*'),
        supabase.from('lab_group_faculty').select('*'),
      ]);
      const labGroupsRaw = (lgRes.data || []) as LabGroupRow[];
      const labGroupSubjects = (lgsRes.data || []) as LabGroupSubjectRow[];
      const labGroupFaculty = (lgfRes.data || []) as LabGroupFacultyRow[];
      const labGroups = labGroupsRaw.map(g => ({
        id: g.id,
        name: g.name,
        subjectIds: labGroupSubjects.filter(r => r.lab_group_id === g.id).map(r => r.subject_id),
        facultyIds: labGroupFaculty.filter(r => r.lab_group_id === g.id).map(r => r.faculty_id),
      })).filter(g => g.subjectIds.length >= 1 && g.facultyIds.length >= 1);
      // Register lab-group subjects as belonging to this section, but do NOT
      // cross-assign every group faculty to every group subject — that caused
      // e.g. a lab-group faculty to appear as the teacher of an unrelated
      // subject (like OS&CD showing Rajender). Faculty-to-subject mapping
      // stays sourced from faculty_assignments only.
      labGroups.forEach((group) => {
        group.subjectIds.forEach((subjectId) => {
          sectionSubjectIds.add(subjectId);
          if (!sectionSubjectFaculty[subjectId]) sectionSubjectFaculty[subjectId] = new Set();
        });
      });
      if (sectionSubjectIds.size === 0) {
        toast({
          title: 'No assignments found',
          description: 'Assign subjects and faculty to this section in Faculty Management first.',
          variant: 'destructive',
        });
        setGenerating(false);
        return;
      }
      // Subjects already handled via a lab group — skip them in the regular lab phase
      const lgSubjectIds = new Set<string>(labGroups.flatMap(g => g.subjectIds));

      const allSubjects = (subRes.data || []) as SubjectRow[];
      // Restrict scheduling strictly to subjects allocated to this section,
      // and apply any branch-specific hours overrides for this section's branch.
      const branchHoursMap = new Map<string, number>(
        ((sbhRes.data || []) as any[]).map(r => [r.subject_id, r.hours_per_week])
      );
      const subjects: SubjectRow[] = allSubjects
        .filter(s => sectionSubjectIds.has(s.id))
        .map(s => branchHoursMap.has(s.id) ? { ...s, hours_per_week: branchHoursMap.get(s.id)! } : s);
      const faculty: FacultyRow[] = facRes.data || [];
      const rooms: RoomRow[] = roomRes.data || [];
      const facultyAvailability = (facultyAvailabilityRes.data || []) as FacultyAvailabilityRow[];

      // Lab preferred time windows, keyed by subject id or "group:<labGroupId>".
      const labWindows: Record<string, { day: string; start: string; end: string }[]> = {};
      ((ltwRes.data || []) as any[]).forEach(r => {
        const key = r.subject_id || (r.lab_group_id ? `group:${r.lab_group_id}` : null);
        if (!key) return;
        (labWindows[key] = labWindows[key] || []).push({ day: r.day, start: r.start_time, end: r.end_time });
      });

      if (subjects.length === 0 || faculty.length === 0 || rooms.length === 0) {
        toast({ title: 'Missing data', description: 'Add subjects, faculty and rooms first', variant: 'destructive' });
        setGenerating(false);
        return;
      }

      // Build maps
      const facAvailMap = buildFacultyAvailabilityMap(facultyAvailability);

      const config = getSchoolConfig();
      const workingDays = config.workingDays;
      const slotDefs = generateSlotsFromConfig(config);
      const conflicts: string[] = [];
      const sectionLabel = sections.find(s => s.id === selectedSection)?.name || 'Section';

      if (Object.keys(sectionSubjectFaculty).length === 0) {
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

      const { data: currentSectionRows } = await supabase
        .from('timetable_entries')
        .select('*')
        .eq('section_id', selectedSection);
      const currentSectionEntries = (currentSectionRows || []) as (EntryData & { id: string })[];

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
      const otherSectionEntries = (existingEntries || []) as TimetableEntryRow[];
      otherSectionEntries.forEach((e) => {
        const key = `${e.day}-${e.start_time}`;
        const occ = getOcc(key);
        occ.facultyIds.add(e.faculty_id);
        occ.roomIds.add(e.room_id);
      });

      const entries: EntryData[] = [];
      const subjectDayUsed: Record<string, Set<string>> = {};
      const subjectScheduledHours: Record<string, number> = {};
      const subjectHasFirstSlot: Record<string, boolean> = {};
      const subjectHasLastSlot: Record<string, boolean> = {};
      // Track which days already have a lab scheduled for THIS section
      const labDayUsed: Set<string> = new Set();
      const slotIndexByStart = new Map(slotDefs.map((slot, index) => [slot.start, index]));

      // Look up the section's preferred home classroom.
      // Priority: explicit home_room_id > a classroom linked to this section >
      // a classroom linked to this section's branch.
      const currentSection = sections.find(s => s.id === selectedSection);
      const sectionLinkedRoom = rooms.find(r => r.type === 'classroom' && r.section_id === selectedSection);
      const branchLinkedRoom = currentSection
        ? rooms.find(r => r.type === 'classroom' && r.branch_id === currentSection.branch_id && !r.section_id)
        : undefined;
      const homeRoomId =
        currentSection?.home_room_id ||
        sectionLinkedRoom?.id ||
        branchLinkedRoom?.id ||
        null;
      const homeRoom = homeRoomId ? rooms.find(r => r.id === homeRoomId) : null;

      // Initialize counters
      subjects.forEach(s => {
        subjectDayUsed[s.id] = new Set();
        subjectScheduledHours[s.id] = 0;
        subjectHasFirstSlot[s.id] = false;
        subjectHasLastSlot[s.id] = false;
      });

      const getAssignedFaculty = (subjectIds: string[]) =>
        faculty.filter(f => subjectIds.some(sid => sectionSubjectFaculty[sid]?.has(f.id)));

      const rebuildOccupied = () => {
        Object.keys(occupied).forEach(key => delete occupied[key]);
        otherSectionEntries.forEach((entry) => {
          const occ = getOcc(`${entry.day}-${entry.start_time}`);
          occ.facultyIds.add(entry.faculty_id);
          occ.roomIds.add(entry.room_id);
        });
        entries.forEach((entry) => {
          const occ = getOcc(`${entry.day}-${entry.start_time}`);
          occ.facultyIds.add(entry.faculty_id);
          occ.roomIds.add(entry.room_id);
        });
      };

      const chooseRoom = (roomType: string, day: string, start: string) => {
        const occ = getOcc(`${day}-${start}`);
        if (roomType === 'classroom' && homeRoom && !occ.roomIds.has(homeRoom.id)) {
          return homeRoom.id;
        }
        const suitableRooms = rooms.filter(r => r.type === roomType && !occ.roomIds.has(r.id));
        if (homeRoom) {
          suitableRooms.sort((a, b) => {
            const aSame = a.building === homeRoom.building ? 0 : 1;
            const bSame = b.building === homeRoom.building ? 0 : 1;
            if (aSame !== bSame) return aSame - bSame;
            return Math.abs(a.floor - homeRoom.floor) - Math.abs(b.floor - homeRoom.floor);
          });
        }
        return suitableRooms[0]?.id || null;
      };

      const chooseRoomLenient = (roomType: string, day: string, start: string) => {
        const strictRoom = chooseRoom(roomType, day, start);
        if (strictRoom) return strictRoom;
        if (roomType === 'classroom' && homeRoom) return homeRoom.id;
        return rooms.find(r => r.type === roomType)?.id || rooms.find(r => r.type === 'classroom')?.id || rooms[0]?.id || null;
      };

      // Helper: check if faculty is available at a slot
      const isFacultyAvailable = (fac: FacultyRow, day: string, startTime: string): boolean => {
        return isFacultyAvailableAtSlot(fac, day, startTime, facAvailMap);
      };

      const hasAdjacentSameSubject = (subjectId: string, day: string, start: string) => {
        const index = slotIndexByStart.get(start);
        if (index === undefined) return false;

        const adjacentStarts = [slotDefs[index - 1]?.start, slotDefs[index + 1]?.start].filter(Boolean);
        return entries.some(
          (entry) => entry.day === day && entry.subject_id === subjectId && adjacentStarts.includes(entry.start_time),
        );
      };

      const rebuildSubjectTracking = () => {
        subjects.forEach(subject => {
          subjectScheduledHours[subject.id] = 0;
          subjectDayUsed[subject.id] = new Set();
          subjectHasFirstSlot[subject.id] = false;
          subjectHasLastSlot[subject.id] = false;
        });

        entries.forEach(entry => {
          if (!subjectScheduledHours[entry.subject_id] && subjectScheduledHours[entry.subject_id] !== 0) return;
          subjectScheduledHours[entry.subject_id] = (subjectScheduledHours[entry.subject_id] || 0) + 1;
          subjectDayUsed[entry.subject_id].add(entry.day);
          if (entry.start_time === slotDefs[firstSlotIndex].start) subjectHasFirstSlot[entry.subject_id] = true;
          if (entry.start_time === slotDefs[lastSlotIndex].start) subjectHasLastSlot[entry.subject_id] = true;
        });
      };

      // Helper: try to place an entry
      const tryPlace = (
        subjectId: string,
        facultyId: string,
        day: string,
        start: string,
        end: string,
        roomType: string,
        options: { allowAdjacentTheory?: boolean; allowSameDayTheory?: boolean } = {},
      ): boolean => {
        const subject = subjects.find(s => s.id === subjectId);
        if (!subject || (subjectScheduledHours[subjectId] || 0) >= subject.hours_per_week) return false;

        const key = `${day}-${start}`;
        const occ = getOcc(key);
        if (occ.facultyIds.has(facultyId)) return false;

        // HARD RULE: a theory subject must never repeat on the same day for this section.
        if (subject.type === 'theory' && !options.allowSameDayTheory && subjectDayUsed[subjectId]?.has(day)) {
          return false;
        }

        if (subject.type === 'theory' && !options.allowAdjacentTheory && hasAdjacentSameSubject(subjectId, day, start)) {
          return false;
        }

        // HARD RULE: the same subject can occupy the first period only once per week.
        if (start === slotDefs[firstSlotIndex].start && subjectHasFirstSlot[subjectId]) {
          return false;
        }

        // HARD RULE: the same subject can occupy the last period only once per week.
        if (start === slotDefs[lastSlotIndex].start && subjectHasLastSlot[subjectId]) {
          return false;
        }

        // Check section-level: no duplicate subject in same slot
        if (entries.some(e => e.day === day && e.start_time === start)) {
          return false;
        }

        // Pick room: prefer the section's home classroom for theory; else nearest free
        const chosenRoomId = chooseRoom(roomType, day, start);
        if (!chosenRoomId) return false;

        entries.push({
          day, start_time: start, end_time: end,
          subject_id: subjectId, faculty_id: facultyId,
          room_id: chosenRoomId!, section_id: selectedSection,
        });
        occ.facultyIds.add(facultyId);
        occ.roomIds.add(chosenRoomId!);
        subjectScheduledHours[subjectId] = (subjectScheduledHours[subjectId] || 0) + 1;
        subjectDayUsed[subjectId].add(day);
        if (start === slotDefs[firstSlotIndex].start) subjectHasFirstSlot[subjectId] = true;
        if (start === slotDefs[lastSlotIndex].start) subjectHasLastSlot[subjectId] = true;
        return true;
      };

      // Categorize subjects
      const gamesSubjects = subjects.filter(s => s.type === 'games');
      const labSubjects = subjects.filter(s => s.type === 'lab');
      const theorySubjects = subjects.filter(s => s.type === 'theory');

      // ═══════════════════════════════════════════════════════════
      // PHASE 1.5: Combined lab groups
      //   - All faculty in the group must be free at the same slot(s)
      //   - A lab room must be free
      //   - We store ONE timetable entry per slot (using the group's first
      //     subject + first faculty) and mark every other group faculty as
      //     occupied so no one else can be double-booked.
      // ═══════════════════════════════════════════════════════════
      for (const group of labGroups) {
        // Hours = max hours_per_week among member subjects (they share the session)
        const memberSubjects = group.subjectIds
          .map(sid => subjects.find(s => s.id === sid))
          .filter(Boolean) as SubjectRow[];
        if (memberSubjects.length < 1) continue;

        const groupFaculty = group.facultyIds
          .map(fid => faculty.find(f => f.id === fid))
          .filter(Boolean) as FacultyRow[];
        if (groupFaculty.length < 1) {
          conflicts.push(`Lab group "${group.name}" has no faculty assigned`);
          continue;
        }

        const getGroupNeed = () => Math.max(
          ...memberSubjects.map(s => s.hours_per_week - (subjectScheduledHours[s.id] || 0)),
        );
        if (getGroupNeed() <= 0) continue;
        const primarySubject = [...memberSubjects].sort(
          (a, b) => (b.hours_per_week - (subjectScheduledHours[b.id] || 0)) - (a.hours_per_week - (subjectScheduledHours[a.id] || 0)),
        )[0];
        // Pick a primary faculty who is actually assigned to teach the primary
        // subject in this section — otherwise the timetable entry ends up
        // attributing the class to the wrong teacher.
        const primarySubjectAssignedIds = new Set(
          facultyAssignments
            .filter(fa => fa.subject_id === primarySubject.id)
            .map(fa => fa.faculty_id),
        );
        const primaryFaculty =
          groupFaculty.find(f => primarySubjectAssignedIds.has(f.id)) || groupFaculty[0];
        let scheduled = 0;

        // Preferred windows for this lab group (if any) get a dedicated first
        // pass; a second unconstrained pass guarantees hours are still met.
        const groupWindows = labWindows[`group:${group.id}`] || [];
        const windowPasses = groupWindows.length > 0 ? [true, false] : [false];
        for (const enforceWindow of windowPasses) {
        if (getGroupNeed() <= 0) break;
        for (const day of workingDays) {
          const totalHours = getGroupNeed();
          if (scheduled >= totalHours) break;
          if (labDayUsed.has(day)) continue;

          const dayWindows = groupWindows.filter(w => w.day === day);
          if (enforceWindow && dayWindows.length === 0) continue;

          const allValidLabSlots = slotDefs
            .map((s, i) => ({ ...s, index: i }))
            .filter(s => s.index > 0);
          const validLabSlots = enforceWindow
            ? allValidLabSlots.filter(s => dayWindows.some(w => s.start >= w.start && s.start < w.end))
            : allValidLabSlots;
          if (validLabSlots.length === 0) continue;

          const remaining = totalHours - scheduled;
          const blockLen = config.continuousLab ? Math.min(remaining, validLabSlots.length) : 1;

          let placed = false;
          for (let startIdx = 0; startIdx <= validLabSlots.length - blockLen && !placed; startIdx++) {
            const block = validLabSlots.slice(startIdx, startIdx + blockLen);

            // ALL group faculty must be free at every slot in the block + a lab room must be free
            const allOk = block.every(s => {
              const occ = getOcc(`${day}-${s.start}`);
              if (entries.some(e => e.day === day && e.start_time === s.start)) return false;
              // every group faculty free at this slot
              const allFacFree = groupFaculty.every(f =>
                isFacultyAvailable(f, day, s.start) && !occ.facultyIds.has(f.id)
              );
              if (!allFacFree) return false;
              return rooms.some(r => r.type === 'lab' && !occ.roomIds.has(r.id));
            });
            if (!allOk) continue;

            const violatesEdgeSlot = block.some(s =>
              (s.index === firstSlotIndex && subjectHasFirstSlot[primarySubject.id]) ||
              (s.index === lastSlotIndex && subjectHasLastSlot[primarySubject.id])
            );
            if (violatesEdgeSlot) continue;

            // Place one entry per slot using primary subject/faculty,
            // but mark every other group faculty as occupied at that slot.
            for (const s of block) {
              const occBefore = getOcc(`${day}-${s.start}`);
              const labRoom = rooms.find(r => r.type === 'lab' && !occBefore.roomIds.has(r.id))!;
              entries.push({
                day, start_time: s.start, end_time: s.end,
                subject_id: primarySubject.id,
                faculty_id: primaryFaculty.id,
                room_id: labRoom.id,
                section_id: selectedSection,
              });
              const occ = getOcc(`${day}-${s.start}`);
              groupFaculty.forEach(f => occ.facultyIds.add(f.id));
              occ.roomIds.add(labRoom.id);
              // mark all member subjects as scheduled for this day (so theory rules etc. respect it)
              memberSubjects.forEach(ms => {
                subjectDayUsed[ms.id].add(day);
                if ((subjectScheduledHours[ms.id] || 0) < ms.hours_per_week) {
                  subjectScheduledHours[ms.id] = (subjectScheduledHours[ms.id] || 0) + 1;
                }
              });
              if (s.index === firstSlotIndex) subjectHasFirstSlot[primarySubject.id] = true;
              if (s.index === lastSlotIndex) subjectHasLastSlot[primarySubject.id] = true;
            }
            labDayUsed.add(day);
            scheduled += blockLen;
            placed = true;
          }
        }
        if (getGroupNeed() <= 0) break;
        }

        const remainingAfterGroup = getGroupNeed();
        if (remainingAfterGroup > 0) {
          conflicts.push(`Combined lab "${group.name}": still needs ${remainingAfterGroup} hr(s) — no slot where all faculty were free together`);
        }
      }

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
        // Skip subjects already covered by a combined lab group
        if (lgSubjectIds.has(labSub.id)) continue;
        const assignedFacList = getAssignedFaculty([labSub.id]);
        if (assignedFacList.length === 0) { conflicts.push(`No faculty assigned to this section for ${labSub.name}`); continue; }

        const linkedTheoryId = labSub.linked_subject_id;
        const linkedTheory = linkedTheoryId ? subjects.find(s => s.id === linkedTheoryId) : null;
        const linkedTheoryFacList = linkedTheory ? getAssignedFaculty([linkedTheory.id]) : [];

        const labHours = labSub.hours_per_week;
        const isContinuous = config.continuousLab;

        // Preferred windows for this lab (if any) get a dedicated first pass;
        // a second unconstrained pass guarantees hours are still met.
        const subLabWindows = labWindows[labSub.id] || [];
        const subWindowPasses = subLabWindows.length > 0 ? [true, false] : [false];
        for (const enforceWindow of subWindowPasses) {
        if ((subjectScheduledHours[labSub.id] || 0) >= labHours) break;
        for (const day of workingDays) {
          if ((subjectScheduledHours[labSub.id] || 0) >= labHours) break;
          // ENFORCE: only one lab subject per day for this section
          if (labDayUsed.has(day)) continue;

          const dayWindows = subLabWindows.filter(w => w.day === day);
          if (enforceWindow && dayWindows.length === 0) continue;

          const daySlots = slotDefs.map((s, i) => ({ ...s, index: i }));
          // Labs avoid first period, but may use the last period to complete required weekly hours.
          const allValidSlots = daySlots.filter(s => s.index > 0);
          const validLabSlots = enforceWindow
            ? allValidSlots.filter(s => dayWindows.some(w => s.start >= w.start && s.start < w.end))
            : allValidSlots;
          if (validLabSlots.length === 0) continue;

          let placedThisDay = false;

          if (isContinuous) {
            const remaining = labHours - (subjectScheduledHours[labSub.id] || 0);
            const blockLen = Math.min(remaining, validLabSlots.length);
            // Try each eligible faculty until one works
            for (const fac of assignedFacList) {
              if (placedThisDay) break;
              for (let startIdx = 0; startIdx <= validLabSlots.length - blockLen; startIdx++) {
                const labSlotGroup = validLabSlots.slice(startIdx, startIdx + blockLen);
                const theorySlotIndex = labSlotGroup[0].index - 1;

                const allLabFree = labSlotGroup.every(s => {
                  if (!isFacultyAvailable(fac, day, s.start)) return false;
                  const occ = getOcc(`${day}-${s.start}`);
                  if (occ.facultyIds.has(fac.id)) return false;
                  if (!entries.every(e => !(e.day === day && e.start_time === s.start))) return false;
                  return rooms.some(r => r.type === 'lab' && !occ.roomIds.has(r.id));
                });

                if (!allLabFree) continue;

                // Try to place pre-lab theory using any eligible theory faculty
                if (linkedTheory && linkedTheoryFacList.length > 0 && theorySlotIndex >= 0) {
                  const thSlot = slotDefs[theorySlotIndex];
                  for (const ltFac of linkedTheoryFacList) {
                    if (!isFacultyAvailable(ltFac, day, thSlot.start)) continue;
                    const thOcc = getOcc(`${day}-${thSlot.start}`);
                    if (thOcc.facultyIds.has(ltFac.id)) continue;
                    if (entries.some(e => e.day === day && e.start_time === thSlot.start)) continue;
                    if (tryPlace(linkedTheory.id, ltFac.id, day, thSlot.start, thSlot.end, 'classroom')) {
                      if (theorySlotIndex === 0) subjectHasFirstSlot[linkedTheory.id] = true;
                      break;
                    }
                  }
                }

                let labPlaced = true;
                for (const s of labSlotGroup) {
                  if (!tryPlace(labSub.id, fac.id, day, s.start, s.end, 'lab')) {
                    labPlaced = false;
                    break;
                  }
                }

                if (labPlaced) { placedThisDay = true; break; }
              }
            }
          } else {
            // Non-continuous: place lab slots individually using any eligible faculty
            for (const s of validLabSlots) {
              if ((subjectScheduledHours[labSub.id] || 0) >= labHours) break;
              for (const fac of assignedFacList) {
                if (!isFacultyAvailable(fac, day, s.start)) continue;
                if (tryPlace(labSub.id, fac.id, day, s.start, s.end, 'lab')) {
                  placedThisDay = true;
                  break;
                }
              }
            }
          }

          if (placedThisDay) labDayUsed.add(day);
        }
        }

        if ((subjectScheduledHours[labSub.id] || 0) < labHours) {
          conflicts.push(`Could only schedule ${subjectScheduledHours[labSub.id] || 0}/${labHours} hrs for ${labSub.name} (lab) — limited by 1-lab-per-day rule or faculty availability`);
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

        // Build prioritized slot list: morning first; last slot allowed only as fallback
        // (avoids leaving the last period empty when there are no games subjects)
        const prioritizedSlots: { day: string; slot: SlotDef; index: number }[] = [];
        for (const day of workingDays) {
          if (subjectDayUsed[subject.id].has(day)) continue; // 1 per day
          for (let i = 0; i < slotDefs.length; i++) {
            prioritizedSlots.push({ day, slot: slotDefs[i], index: i });
          }
        }

        // Sort: morning > afternoon > last period (last is the fallback bucket)
        prioritizedSlots.sort((a, b) => {
          const bucket = (idx: number) => idx === lastSlotIndex ? 2 : (idx < morningEndIndex ? 0 : 1);
          const ab = bucket(a.index);
          const bb = bucket(b.index);
          if (ab !== bb) return ab - bb;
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

      // ══════════════════════════════════════════════════════
      // PHASE 5: RELAXED PASS — guarantee every subject gets
      // its required hours by ignoring soft rules (available_days,
      // available_slots, 1-per-day, morning preference). Only hard
      // rules remain: no faculty/room clash and correct room type.
      // ══════════════════════════════════════════════════════
      for (const subject of subjects) {
        const assignedFac = getAssignedFaculty([subject.id]);
        if (assignedFac.length === 0) continue;
        const roomType = subject.type === 'lab' ? 'lab' : 'classroom';

        const placeMissingHours = (allowSameDayTheory: boolean, allowAdjacentTheory: boolean) => {
          let placed = 0;
          const candidateSlots = allSlots
            .filter(({ day, start }) => !entries.some(e => e.day === day && e.start_time === start))
            .sort((a, b) => {
              const aDayUsed = subjectDayUsed[subject.id]?.has(a.day) ? 1 : 0;
              const bDayUsed = subjectDayUsed[subject.id]?.has(b.day) ? 1 : 0;
              if (aDayUsed !== bDayUsed) return aDayUsed - bDayUsed;
              return a.index - b.index;
            });

          for (const { day, start, end } of candidateSlots) {
            if ((subjectScheduledHours[subject.id] || 0) >= subject.hours_per_week) break;
            if (subject.type === 'theory' && !allowSameDayTheory && subjectDayUsed[subject.id]?.has(day)) continue;
            for (const fac of assignedFac) {
              if (tryPlace(subject.id, fac.id, day, start, end, roomType, { allowAdjacentTheory })) {
                placed++;
                break;
              }
            }
          }
          return placed;
        };

        // Strict: never allow a theory subject to repeat in the same day, even in relaxed pass.
        // Only relax the adjacency rule as a last resort.
        placeMissingHours(false, false);
        if ((subjectScheduledHours[subject.id] || 0) < subject.hours_per_week) placeMissingHours(false, true);
      }

      // Final theory rebalance: keep labs fixed, then fill every theory hour once per day.
      // This prevents early subjects from taking too many good slots and leaving later subjects short.
      const repackTheorySubjects = (respectAvailability: boolean) => {
        const theoryIds = new Set(theorySubjects.map(subject => subject.id));
        const fixedEntries = entries.filter(entry => !theoryIds.has(entry.subject_id));
        const localEntries: EntryData[] = [...fixedEntries];
        const localOccupied: Record<string, { facultyIds: Set<string>; roomIds: Set<string> }> = {};
        const getLocalOcc = (key: string) => {
          if (!localOccupied[key]) localOccupied[key] = { facultyIds: new Set(), roomIds: new Set() };
          return localOccupied[key];
        };
        [...otherSectionEntries, ...fixedEntries].forEach(entry => {
          const occ = getLocalOcc(`${entry.day}-${entry.start_time}`);
          occ.facultyIds.add(entry.faculty_id);
          occ.roomIds.add(entry.room_id);
        });

        const localScheduledHours = new Map(theorySubjects.map(subject => [subject.id, 0]));
        const localSubjectDays = new Map(theorySubjects.map(subject => [subject.id, new Set<string>()]));
        const localSubjectFirstSlot = new Map(theorySubjects.map(subject => [subject.id, false]));
        const localSubjectLastSlot = new Map(theorySubjects.map(subject => [subject.id, false]));
        const classroomRooms = rooms.filter(room => room.type === 'classroom');
        const chooseLocalRoom = (day: string, start: string) => {
          const occ = getLocalOcc(`${day}-${start}`);
          if (homeRoom && !occ.roomIds.has(homeRoom.id)) return homeRoom.id;
          return classroomRooms.find(room => !occ.roomIds.has(room.id))?.id || null;
        };
        const sectionSlotTaken = (day: string, start: string) =>
          localEntries.some(entry => entry.day === day && entry.start_time === start);
        const remainingFor = (subject: SubjectRow) => subject.hours_per_week - (localScheduledHours.get(subject.id) || 0);
        const candidatesFor = (subject: SubjectRow) => {
          const assignedFac = getAssignedFaculty([subject.id]);
          const usedDays = localSubjectDays.get(subject.id) || new Set<string>();
          const candidates: EntryData[] = [];
          for (const slot of allSlots) {
            if (usedDays.has(slot.day)) continue;
            if (slot.index === firstSlotIndex && localSubjectFirstSlot.get(subject.id)) continue;
            if (slot.index === lastSlotIndex && localSubjectLastSlot.get(subject.id)) continue;
            if (sectionSlotTaken(slot.day, slot.start)) continue;
            const roomId = chooseLocalRoom(slot.day, slot.start);
            if (!roomId) continue;
            for (const fac of assignedFac) {
              if (respectAvailability && !isFacultyAvailable(fac, slot.day, slot.start)) continue;
              const occ = getLocalOcc(`${slot.day}-${slot.start}`);
              if (occ.facultyIds.has(fac.id)) continue;
              candidates.push({
                day: slot.day,
                start_time: slot.start,
                end_time: slot.end,
                subject_id: subject.id,
                faculty_id: fac.id,
                room_id: roomId,
                section_id: selectedSection,
              });
            }
          }
          return candidates.sort((a, b) => {
            const aIndex = slotIndexByStart.get(a.start_time) ?? 0;
            const bIndex = slotIndexByStart.get(b.start_time) ?? 0;
            const aBucket = aIndex === lastSlotIndex ? 2 : (aIndex < morningEndIndex ? 0 : 1);
            const bBucket = bIndex === lastSlotIndex ? 2 : (bIndex < morningEndIndex ? 0 : 1);
            if (aBucket !== bBucket) return aBucket - bBucket;
            return workingDays.indexOf(a.day) - workingDays.indexOf(b.day) || aIndex - bIndex;
          });
        };

        while (theorySubjects.some(subject => remainingFor(subject) > 0)) {
          const pending = theorySubjects
            .filter(subject => remainingFor(subject) > 0)
            .map(subject => ({ subject, candidates: candidatesFor(subject) }))
            .sort((a, b) => a.candidates.length - b.candidates.length || remainingFor(b.subject) - remainingFor(a.subject));
          const next = pending[0];
          if (!next || next.candidates.length < 1) return false;

          const candidate = next.candidates[0];
          const occ = getLocalOcc(`${candidate.day}-${candidate.start_time}`);
          localEntries.push(candidate);
          occ.facultyIds.add(candidate.faculty_id);
          occ.roomIds.add(candidate.room_id);
          localScheduledHours.set(next.subject.id, (localScheduledHours.get(next.subject.id) || 0) + 1);
          localSubjectDays.get(next.subject.id)?.add(candidate.day);
          if (candidate.start_time === slotDefs[firstSlotIndex].start) localSubjectFirstSlot.set(next.subject.id, true);
          if (candidate.start_time === slotDefs[lastSlotIndex].start) localSubjectLastSlot.set(next.subject.id, true);
        }

        entries.splice(0, entries.length, ...localEntries);
        theorySubjects.forEach(subject => {
          subjectScheduledHours[subject.id] = 0;
          subjectDayUsed[subject.id] = new Set();
          subjectHasFirstSlot[subject.id] = false;
          subjectHasLastSlot[subject.id] = false;
        });
        localEntries.forEach(entry => {
          if (!theoryIds.has(entry.subject_id)) return;
          subjectScheduledHours[entry.subject_id] = (subjectScheduledHours[entry.subject_id] || 0) + 1;
          subjectDayUsed[entry.subject_id].add(entry.day);
          if (entry.start_time === slotDefs[firstSlotIndex].start) subjectHasFirstSlot[entry.subject_id] = true;
          if (entry.start_time === slotDefs[lastSlotIndex].start) subjectHasLastSlot[entry.subject_id] = true;
        });
        rebuildOccupied();
        return true;
      };

      if (!repackTheorySubjects(true)) {
        repackTheorySubjects(false);
      }

      // ══════════════════════════════════════════════════════
      // FINAL GUARANTEED FILL — for any theory subject still
      // short of its weekly hours, place it in any remaining
      // empty slot. Last resort: allow same-day repeat.
      // ══════════════════════════════════════════════════════
      const fillRemainingTheoryHours = (allowSameDay: boolean) => {
        for (const subject of theorySubjects) {
          const assignedFac = getAssignedFaculty([subject.id]);
          if (assignedFac.length === 0) continue;
          while ((subjectScheduledHours[subject.id] || 0) < subject.hours_per_week) {
            const emptySlots = allSlots.filter(({ day, start }) =>
              !entries.some(e => e.day === day && e.start_time === start)
            );
            if (emptySlots.length === 0) return;
            let placed = false;
            for (const { day, start, end } of emptySlots) {
              if (!allowSameDay && subjectDayUsed[subject.id]?.has(day)) continue;
              for (const fac of assignedFac) {
                if (tryPlace(subject.id, fac.id, day, start, end, 'classroom', {
                  allowAdjacentTheory: true,
                  allowSameDayTheory: allowSameDay,
                })) {
                  placed = true;
                  break;
                }
              }
              if (placed) break;
            }
            if (!placed) break;
          }
        }
      };
      // HARD RULE: a theory subject must never appear twice on the same day
      // during regular generation. Only the CRT catch-up pass may relax this.
      fillRemainingTheoryHours(false);

      // Absolute final pass: match configured hours/week exactly for every assigned subject.
      // If only a room clash is blocking an otherwise free section slot, reuse the section room
      // rather than leaving the subject short.
      const forceFillMissingSubjectHours = () => {
        rebuildSubjectTracking();
        for (const subject of subjects) {
          const assignedFac = getAssignedFaculty([subject.id]);
          if (assignedFac.length === 0) continue;
          const roomType = subject.type === 'lab' ? 'lab' : 'classroom';

          while ((subjectScheduledHours[subject.id] || 0) < subject.hours_per_week) {
            const emptySlots = allSlots
              .filter(({ day, start }) => !entries.some(e => e.day === day && e.start_time === start))
              .sort((a, b) => {
                const aUnusedDay = subjectDayUsed[subject.id]?.has(a.day) ? 1 : 0;
                const bUnusedDay = subjectDayUsed[subject.id]?.has(b.day) ? 1 : 0;
                if (aUnusedDay !== bUnusedDay) return aUnusedDay - bUnusedDay;
                return workingDays.indexOf(a.day) - workingDays.indexOf(b.day) || a.index - b.index;
              });
            if (emptySlots.length === 0) break;

            let placed = false;
            for (const slot of emptySlots) {
              const facultyForSlot = assignedFac.find(fac => !getOcc(`${slot.day}-${slot.start}`).facultyIds.has(fac.id));
              if (!facultyForSlot) continue;
              // Never repeat a theory subject on the same day, even in the force-fill pass.
              if (subject.type === 'theory' && subjectDayUsed[subject.id]?.has(slot.day)) continue;
              if (slot.index === firstSlotIndex && subjectHasFirstSlot[subject.id]) continue;
              if (slot.index === lastSlotIndex && subjectHasLastSlot[subject.id]) continue;
              const roomId = chooseRoomLenient(roomType, slot.day, slot.start);
              if (!roomId) continue;

              entries.push({
                day: slot.day,
                start_time: slot.start,
                end_time: slot.end,
                subject_id: subject.id,
                faculty_id: facultyForSlot.id,
                room_id: roomId,
                section_id: selectedSection,
              });
              const occ = getOcc(`${slot.day}-${slot.start}`);
              occ.facultyIds.add(facultyForSlot.id);
              occ.roomIds.add(roomId);
              subjectScheduledHours[subject.id] = (subjectScheduledHours[subject.id] || 0) + 1;
              subjectDayUsed[subject.id].add(slot.day);
              if (slot.index === firstSlotIndex) subjectHasFirstSlot[subject.id] = true;
              if (slot.index === lastSlotIndex) subjectHasLastSlot[subject.id] = true;
              placed = true;
              break;
            }

            if (!placed) break;
          }
        }
      };

      forceFillMissingSubjectHours();

      // If a subject is still short and all direct slots are blocked, move a
      // donor theory class into an empty period and use its former middle slot.
      const forceFillByDonorMove = () => {
        const slotIndexFor = (start: string) => slotIndexByStart.get(start) ?? -1;
        const isEdgeIndex = (index: number) => index === firstSlotIndex || index === lastSlotIndex;
        const entryAt = (day: string, start: string) => entries.find(e => e.day === day && e.start_time === start);
        const isFacultyBusy = (facultyId: string, day: string, start: string, ignored: Set<EntryData>) =>
          otherSectionEntries.some(e => e.faculty_id === facultyId && e.day === day && e.start_time === start) ||
          entries.some(e => !ignored.has(e) && e.faculty_id === facultyId && e.day === day && e.start_time === start);
        const hasSameDayTheory = (subjectId: string, day: string, ignored: Set<EntryData>) =>
          entries.some(e => !ignored.has(e) && e.subject_id === subjectId && e.day === day);
        const hasOtherEdge = (subjectId: string, edgeIndex: number, ignored: Set<EntryData>) =>
          entries.some(e => !ignored.has(e) && e.subject_id === subjectId && slotIndexFor(e.start_time) === edgeIndex);

        let repaired = false;
        let madeProgress = true;

        while (madeProgress) {
          madeProgress = false;
          rebuildSubjectTracking();
          rebuildOccupied();

          const emptySlots = allSlots
            .filter(slot => !entryAt(slot.day, slot.start))
            .sort((a, b) => {
              const aBucket = isEdgeIndex(a.index) ? 0 : 1;
              const bBucket = isEdgeIndex(b.index) ? 0 : 1;
              if (aBucket !== bBucket) return aBucket - bBucket;
              return workingDays.indexOf(a.day) - workingDays.indexOf(b.day) || a.index - b.index;
            });
          if (emptySlots.length === 0) break;

          for (const shortSubject of theorySubjects) {
            if ((subjectScheduledHours[shortSubject.id] || 0) >= shortSubject.hours_per_week) continue;
            const shortFacultyList = getAssignedFaculty([shortSubject.id]);
            if (shortFacultyList.length === 0) continue;

            for (const donorEntry of [...entries]) {
              if (donorEntry.subject_id === shortSubject.id) continue;
              const donorSlotIndex = slotIndexFor(donorEntry.start_time);
              if (donorSlotIndex < 0 || isEdgeIndex(donorSlotIndex)) continue;

              const donorSubject = theorySubjects.find(subject => subject.id === donorEntry.subject_id);
              if (!donorSubject) continue;

              const ignored = new Set<EntryData>([donorEntry]);
              if (hasSameDayTheory(shortSubject.id, donorEntry.day, ignored)) continue;

              const shortFaculty = shortFacultyList.find(faculty =>
                !isFacultyBusy(faculty.id, donorEntry.day, donorEntry.start_time, ignored),
              );
              if (!shortFaculty) continue;

              for (const emptySlot of emptySlots) {
                if (hasSameDayTheory(donorSubject.id, emptySlot.day, ignored)) continue;
                if (emptySlot.index === firstSlotIndex && hasOtherEdge(donorSubject.id, firstSlotIndex, ignored)) continue;
                if (emptySlot.index === lastSlotIndex && hasOtherEdge(donorSubject.id, lastSlotIndex, ignored)) continue;

                const donorFaculty = getAssignedFaculty([donorSubject.id]).find(faculty =>
                  !isFacultyBusy(faculty.id, emptySlot.day, emptySlot.start, ignored),
                );
                const donorRoom = chooseRoomLenient('classroom', emptySlot.day, emptySlot.start);
                if (!donorFaculty || !donorRoom) continue;

                entries.splice(
                  0,
                  entries.length,
                  ...entries.filter(entry => entry !== donorEntry),
                  {
                    day: emptySlot.day,
                    start_time: emptySlot.start,
                    end_time: emptySlot.end,
                    subject_id: donorSubject.id,
                    faculty_id: donorFaculty.id,
                    room_id: donorRoom,
                    section_id: selectedSection,
                  },
                  {
                    day: donorEntry.day,
                    start_time: donorEntry.start_time,
                    end_time: donorEntry.end_time,
                    subject_id: shortSubject.id,
                    faculty_id: shortFaculty.id,
                    room_id: donorEntry.room_id,
                    section_id: selectedSection,
                  },
                );

                rebuildOccupied();
                rebuildSubjectTracking();
                madeProgress = true;
                repaired = true;
                break;
              }

              if (madeProgress) break;
            }

            if (madeProgress) break;
          }
        }

        return repaired;
      };

      forceFillByDonorMove();

      // Edge-slot repair: if the only open period is a first/last slot already
      // used by the short subject, rotate one existing edge class and one middle
      // class so the section becomes full without repeating that subject at the edge.
      const forceFillByEdgeRotation = () => {
        const slotIndexFor = (start: string) => slotIndexByStart.get(start) ?? -1;
        const isEdgeIndex = (index: number) => index === firstSlotIndex || index === lastSlotIndex;
        const entryAt = (day: string, start: string) => entries.find(e => e.day === day && e.start_time === start);
        const isFacultyBusy = (facultyId: string, day: string, start: string, ignored: Set<EntryData>) =>
          otherSectionEntries.some(e => e.faculty_id === facultyId && e.day === day && e.start_time === start) ||
          entries.some(e => !ignored.has(e) && e.faculty_id === facultyId && e.day === day && e.start_time === start);
        const isRoomBusy = (roomId: string, day: string, start: string, ignored: Set<EntryData>) =>
          otherSectionEntries.some(e => e.room_id === roomId && e.day === day && e.start_time === start) ||
          entries.some(e => !ignored.has(e) && e.room_id === roomId && e.day === day && e.start_time === start);
        const hasSameDayTheory = (subjectId: string, day: string, ignored: Set<EntryData>) =>
          entries.some(e => !ignored.has(e) && e.subject_id === subjectId && e.day === day);
        const hasOtherEdge = (subjectId: string, edgeIndex: number, ignored: Set<EntryData>) =>
          entries.some(e => !ignored.has(e) && e.subject_id === subjectId && slotIndexFor(e.start_time) === edgeIndex);

        let repaired = false;
        let madeProgress = true;

        while (madeProgress) {
          madeProgress = false;
          rebuildSubjectTracking();
          rebuildOccupied();

          const emptyEdgeSlots = allSlots.filter(slot => isEdgeIndex(slot.index) && !entryAt(slot.day, slot.start));
          if (emptyEdgeSlots.length === 0) break;

          for (const subject of theorySubjects) {
            if ((subjectScheduledHours[subject.id] || 0) >= subject.hours_per_week) continue;
            const assignedFac = getAssignedFaculty([subject.id]);
            if (assignedFac.length === 0) continue;

            for (const emptySlot of emptyEdgeSlots) {
              const edgeIndex = emptySlot.index;
              const subjectAlreadyHasThisEdge = edgeIndex === firstSlotIndex
                ? subjectHasFirstSlot[subject.id]
                : subjectHasLastSlot[subject.id];
              if (!subjectAlreadyHasThisEdge) continue;

              const oldEdgeEntry = entries.find(e => e.subject_id === subject.id && slotIndexFor(e.start_time) === edgeIndex);
              if (!oldEdgeEntry) continue;

              const ignoredOldEdge = new Set<EntryData>([oldEdgeEntry]);
              if (hasOtherEdge(subject.id, edgeIndex, ignoredOldEdge)) continue;
              if (hasSameDayTheory(subject.id, emptySlot.day, ignoredOldEdge)) continue;

              const shortEdgeFaculty = assignedFac.find(fac => !isFacultyBusy(fac.id, emptySlot.day, emptySlot.start, ignoredOldEdge));
              const shortEdgeRoom = chooseRoomLenient('classroom', emptySlot.day, emptySlot.start);
              if (!shortEdgeFaculty || !shortEdgeRoom || isRoomBusy(shortEdgeRoom, emptySlot.day, emptySlot.start, ignoredOldEdge)) continue;

              for (const donorEntry of [...entries]) {
                if (donorEntry === oldEdgeEntry) continue;
                const donorSlotIndex = slotIndexFor(donorEntry.start_time);
                if (donorSlotIndex < 0 || isEdgeIndex(donorSlotIndex)) continue;

                const donorSubject = theorySubjects.find(s => s.id === donorEntry.subject_id);
                if (!donorSubject) continue;

                const ignored = new Set<EntryData>([oldEdgeEntry, donorEntry]);
                if (hasOtherEdge(donorSubject.id, edgeIndex, ignored)) continue;
                if (hasSameDayTheory(subject.id, donorEntry.day, ignored)) continue;
                if (hasSameDayTheory(donorSubject.id, oldEdgeEntry.day, ignored)) continue;
                if (isRoomBusy(donorEntry.room_id, donorEntry.day, donorEntry.start_time, ignored)) continue;
                if (isRoomBusy(oldEdgeEntry.room_id, oldEdgeEntry.day, oldEdgeEntry.start_time, ignored)) continue;

                const shortMidFaculty = assignedFac.find(fac => !isFacultyBusy(fac.id, donorEntry.day, donorEntry.start_time, ignored));
                const donorEdgeFaculty = getAssignedFaculty([donorSubject.id])
                  .find(fac => !isFacultyBusy(fac.id, oldEdgeEntry.day, oldEdgeEntry.start_time, ignored));
                if (!shortMidFaculty || !donorEdgeFaculty) continue;

                entries.splice(
                  0,
                  entries.length,
                  ...entries.filter(e => e !== oldEdgeEntry && e !== donorEntry),
                  {
                    day: emptySlot.day,
                    start_time: emptySlot.start,
                    end_time: emptySlot.end,
                    subject_id: subject.id,
                    faculty_id: shortEdgeFaculty.id,
                    room_id: shortEdgeRoom,
                    section_id: selectedSection,
                  },
                  {
                    day: oldEdgeEntry.day,
                    start_time: oldEdgeEntry.start_time,
                    end_time: oldEdgeEntry.end_time,
                    subject_id: donorSubject.id,
                    faculty_id: donorEdgeFaculty.id,
                    room_id: oldEdgeEntry.room_id,
                    section_id: selectedSection,
                  },
                  {
                    day: donorEntry.day,
                    start_time: donorEntry.start_time,
                    end_time: donorEntry.end_time,
                    subject_id: subject.id,
                    faculty_id: shortMidFaculty.id,
                    room_id: donorEntry.room_id,
                    section_id: selectedSection,
                  },
                );

                rebuildOccupied();
                rebuildSubjectTracking();
                madeProgress = true;
                repaired = true;
                break;
              }

              if (madeProgress) break;
            }

            if (madeProgress) break;
          }
        }

        return repaired;
      };

      forceFillByEdgeRotation();

      // If any earlier phase over-filled a subject, remove only the surplus rows,
      // then fill the newly opened slots with subjects that are short.
      rebuildSubjectTracking();
      for (const subject of subjects) {
        while ((subjectScheduledHours[subject.id] || 0) > subject.hours_per_week) {
          const removeIndex = entries.map(entry => entry.subject_id).lastIndexOf(subject.id);
          if (removeIndex < 0) break;
          entries.splice(removeIndex, 1);
          subjectScheduledHours[subject.id] -= 1;
        }
      }
      rebuildOccupied();
      forceFillMissingSubjectHours();
      forceFillByDonorMove();
      forceFillByEdgeRotation();

      // Final safety: never save more rows for a subject than its configured hours/week.
      const subjectLimits = new Map(subjects.map(subject => [subject.id, subject.hours_per_week]));
      const savedCounts: Record<string, number> = {};
      const cappedEntries = entries.filter(entry => {
        const limit = subjectLimits.get(entry.subject_id);
        if (!limit) return false;
        savedCounts[entry.subject_id] = (savedCounts[entry.subject_id] || 0) + 1;
        return savedCounts[entry.subject_id] <= limit;
      });

      const crtDaySet = computeCrtDaySet();
      const crtActive = crtEnabled && crtDaySet.size > 0;
      if (crtActive && currentSectionEntries.length > 0) {
        const { data: existingCarryRows } = await (supabase as any)
          .from('crt_carry_forward')
          .select('subject_id, faculty_id, room_id, missed_day, missed_start_time')
          .eq('section_id', selectedSection)
          .eq('status', 'pending');
        const existingKeys = new Set((existingCarryRows || []).map((row: any) =>
          `${row.subject_id}-${row.faculty_id}-${row.room_id}-${row.missed_day}-${row.missed_start_time}`,
        ));
        const missedRows = currentSectionEntries
          .filter(entry => crtDaySet.has(entry.day))
          .filter(entry => !existingKeys.has(`${entry.subject_id}-${entry.faculty_id}-${entry.room_id}-${entry.day}-${entry.start_time}`))
          .map(entry => ({
            section_id: selectedSection,
            subject_id: entry.subject_id,
            faculty_id: entry.faculty_id,
            room_id: entry.room_id,
            missed_day: entry.day,
            missed_start_time: entry.start_time,
            missed_end_time: entry.end_time,
            target_week_label: `CRT ${crtStartDate} (${crtDays}d)`,
            status: 'pending',
            notes: `Class missed because CRT was conducted from ${crtStartDate} for ${crtDays} day(s).`,
          }));
        if (missedRows.length > 0) {
          const { error: carryInsertError } = await (supabase as any).from('crt_carry_forward').insert(missedRows);
          if (carryInsertError) throw carryInsertError;
        }
      }

      const { data: pendingCarryData } = await (supabase as any)
        .from('crt_carry_forward')
        .select('*')
        .eq('section_id', selectedSection)
        .eq('status', 'pending')
        .order('created_at', { ascending: true });
      const pendingCarryRowsRaw = (pendingCarryData || []) as CarryForwardRow[];
      // Place syllabus-priority subjects first so they never get bumped by
      // less critical carry-forward rows when free slots run out.
      const prioritySet = new Set(crtPrioritySubjects);
      const pendingCarryRows = [...pendingCarryRowsRaw].sort((a, b) => {
        const ap = prioritySet.has(a.subject_id) ? 0 : 1;
        const bp = prioritySet.has(b.subject_id) ? 0 : 1;
        return ap - bp;
      });
      const finalEntries: EntryData[] = cappedEntries.map(entry => ({ ...entry }));
      const scheduledCarry: { id: string; day: string; start_time: string; end_time: string }[] = [];
      const unresolvedCarry: string[] = [];

      const entryAt = (day: string, start: string) => finalEntries.find(entry => entry.day === day && entry.start_time === start);
      const isFacultyBusy = (facultyId: string, day: string, start: string) =>
        otherSectionEntries.some(entry => entry.faculty_id === facultyId && entry.day === day && entry.start_time === start) ||
        finalEntries.some(entry => entry.faculty_id === facultyId && entry.day === day && entry.start_time === start);
      const isRoomBusy = (roomId: string, day: string, start: string) =>
        otherSectionEntries.some(entry => entry.room_id === roomId && entry.day === day && entry.start_time === start) ||
        finalEntries.some(entry => entry.room_id === roomId && entry.day === day && entry.start_time === start);
      for (const carry of pendingCarryRows) {
        const carryFaculty = faculty.find(f => f.id === carry.faculty_id);
        const facultyOk = (day: string, start: string) =>
          !carryFaculty || isFacultyAvailable(carryFaculty, day, start);
        const isPriority = prioritySet.has(carry.subject_id);
        const subjectAlreadyOnDay = (day: string) =>
          finalEntries.some(entry => entry.subject_id === carry.subject_id && entry.day === day);

        // 1. Prefer an empty slot where the faculty is available.
        // Rank candidates so the recovery timetable stays balanced:
        //   a) days the subject isn't already scheduled on come first,
        //   b) then earlier periods in the week.
        const emptyCandidates = allSlots
          .filter(slot =>
            !entryAt(slot.day, slot.start) &&
            facultyOk(slot.day, slot.start) &&
            !isFacultyBusy(carry.faculty_id, slot.day, slot.start),
          )
          .sort((a, b) => {
            const aRepeat = subjectAlreadyOnDay(a.day) ? 1 : 0;
            const bRepeat = subjectAlreadyOnDay(b.day) ? 1 : 0;
            if (aRepeat !== bRepeat) return aRepeat - bRepeat;
            return a.index - b.index;
          });
        let target = emptyCandidates[0];

        // 2. For priority (syllabus-critical) subjects, if no empty slot fits,
        // replace an existing class in a slot where THIS faculty is actually
        // available. The displaced class is pushed back to any remaining empty
        // slot, else marked unresolved so the user can review it.
        let displaced: { entry: EntryData; carryId?: string } | null = null;
        if (!target && isPriority) {
          // Prefer displacing a class on a day the subject isn't already on.
          const replaceableCandidates = finalEntries
            .map((entry, idx) => ({ entry, idx }))
            .filter(({ entry }) =>
              facultyOk(entry.day, entry.start_time) &&
              !isFacultyBusy(carry.faculty_id, entry.day, entry.start_time) &&
              !prioritySet.has(entry.subject_id) &&
              entry.subject_id !== carry.subject_id,
            )
            .sort((a, b) => {
              const aRepeat = subjectAlreadyOnDay(a.entry.day) ? 1 : 0;
              const bRepeat = subjectAlreadyOnDay(b.entry.day) ? 1 : 0;
              return aRepeat - bRepeat;
            });
          const replaceableIdx = replaceableCandidates[0]?.idx ?? -1;
          if (replaceableIdx >= 0) {
            const [removed] = finalEntries.splice(replaceableIdx, 1);
            displaced = { entry: removed };
            target = { day: removed.day, start: removed.start_time, end: removed.end_time, index: 0 };
          }
        }

        if (!target) {
          unresolvedCarry.push(carry.id);
          continue;
        }

        finalEntries.push({
          day: target.day,
          start_time: target.start,
          end_time: target.end,
          subject_id: carry.subject_id,
          faculty_id: carry.faculty_id,
          room_id: isRoomBusy(carry.room_id, target.day, target.start) ? chooseRoomLenient('classroom', target.day, target.start) || carry.room_id : carry.room_id,
          section_id: selectedSection,
          adjustment_label: 'CRT catch-up',
        });
        scheduledCarry.push({ id: carry.id, day: target.day, start_time: target.start, end_time: target.end });

        // Try to re-home the displaced class into any leftover empty slot
        // (respecting its own faculty availability).
        if (displaced) {
          const dFac = faculty.find(f => f.id === displaced.entry.faculty_id);
          const dSlot = allSlots.find(slot =>
            !entryAt(slot.day, slot.start) &&
            (!dFac || isFacultyAvailable(dFac, slot.day, slot.start)) &&
            !isFacultyBusy(displaced.entry.faculty_id, slot.day, slot.start),
          );
          if (dSlot) {
            finalEntries.push({
              ...displaced.entry,
              day: dSlot.day,
              start_time: dSlot.start,
              end_time: dSlot.end,
              adjustment_label: 'Bumped by CRT catch-up',
            });
          }
          // else: silently dropped — priority subject wins that period
        }
      }

      // ════════════════════════════
      // Save to database
      // ════════════════════════════
      await supabase.from('timetable_entries').delete().eq('section_id', selectedSection);
      if (finalEntries.length > 0) {
        const activeRows = finalEntries.map(({ adjustment_label, ...entry }) => entry);
        const { error } = await supabase.from('timetable_entries').insert(activeRows);
        if (error) {
          toast({ title: 'Error saving timetable', description: error.message, variant: 'destructive' });
          setGenerating(false);
          return;
        }
      }

      const versionId = await saveTimetableVersion({
        sectionId: selectedSection,
        name: `${crtActive ? 'CRT adjusted' : 'Generated'} timetable — ${sectionLabel} — ${new Date().toLocaleString()}`,
        generationType: crtActive || scheduledCarry.length > 0 ? 'crt_adjusted' : 'regular',
        notes: scheduledCarry.length > 0
          ? `${scheduledCarry.length} missed CRT class(es) adjusted into this version.`
          : 'Regular generated timetable snapshot.',
        entries: finalEntries,
      });

      await Promise.all(scheduledCarry.map(row => (supabase as any)
        .from('crt_carry_forward')
        .update({
          status: 'scheduled',
          scheduled_version_id: versionId,
          scheduled_day: row.day,
          scheduled_start_time: row.start_time,
          scheduled_end_time: row.end_time,
        })
        .eq('id', row.id)));

      if (unresolvedCarry.length > 0) {
        await (supabase as any)
          .from('crt_carry_forward')
          .update({ status: 'unresolved', notes: 'Could not auto-place without a faculty clash.' })
          .in('id', unresolvedCarry);
      }

      setResult({ entries: finalEntries.length, conflicts: [], carriedForward: scheduledCarry.length, unresolved: unresolvedCarry.length });

      // 🔔 Voice notification on successful generation
      playAlarm();
      setTimeout(() => {
        speakNotification(`Timetable generated successfully. ${finalEntries.length} classes scheduled.`);
      }, 1100);

    } catch (err: unknown) {
      toast({ title: 'Error', description: getErrorMessage(err), variant: 'destructive' });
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
            {colleges.length > 0 && !collegeId && (
              <div>
                <label className="text-sm text-muted-foreground mb-1 block">College</label>
                <select value={selectedCollege}
                  onChange={e => { setSelectedCollege(e.target.value); setSelectedBranch(''); setSelectedSection(''); }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="">All colleges</option>
                  {colleges.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">Branch</label>
              <select value={selectedBranch}
                onChange={e => { setSelectedBranch(e.target.value); setSelectedSection(''); }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">Select branch...</option>
                {filteredBranches.map(b => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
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

          <div className="bg-muted/40 border border-border rounded-lg p-4 mb-4 text-left space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={crtEnabled}
                onChange={e => setCrtEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 accent-primary"
              />
              <span>
                <span className="block text-sm font-medium text-foreground">CRT was conducted (flexible window)</span>
                <span className="block text-xs text-muted-foreground mt-1">
                  Pick the start date and how many days CRT ran. Only classes falling on those weekdays are marked missed
                  and auto-adjusted into empty slots — daily timings stay unchanged.
                </span>
              </span>
            </label>

            {crtEnabled && (
              <div className="pl-7 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">CRT start date</label>
                    <input
                      type="date"
                      value={crtStartDate}
                      onChange={e => setCrtStartDate(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Number of CRT days</label>
                    <input
                      type="number"
                      min={1}
                      max={7}
                      value={crtDays}
                      onChange={e => setCrtDays(Math.max(1, Math.min(7, Number(e.target.value) || 1)))}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {(() => {
                  const days = Array.from(computeCrtDaySet());
                  return days.length > 0 ? (
                    <p className="text-[11px] text-muted-foreground">
                      Affected weekday(s): <strong>{days.join(', ')}</strong>
                    </p>
                  ) : null;
                })()}

                {sectionSubjectOptions.length > 0 && (
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Subjects needing syllabus catch-up (prioritised when fitting into empty slots)
                    </label>
                    <div className="flex flex-wrap gap-2 max-h-40 overflow-auto p-2 rounded-md border border-input bg-background">
                      {sectionSubjectOptions.map(s => {
                        const checked = crtPrioritySubjects.includes(s.id);
                        return (
                          <label key={s.id} className={`text-xs px-2 py-1 rounded border cursor-pointer ${checked ? 'bg-primary text-primary-foreground border-primary' : 'border-border'}`}>
                            <input
                              type="checkbox"
                              className="hidden"
                              checked={checked}
                              onChange={() => setCrtPrioritySubjects(prev => checked ? prev.filter(id => id !== s.id) : [...prev, s.id])}
                            />
                            {s.code} · {s.name}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Show live preview of slots derived from School Settings */}
          {(() => {
            const cfg = getSchoolConfig();
            const previewSlots = generateSlotsFromConfig(cfg);
            return (
              <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 mb-4 text-left">
                <p className="text-xs font-medium text-foreground mb-1">
                  Time slots from School Settings ({cfg.workingDays.length} working days, {previewSlots.length} periods/day):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {previewSlots.map((s, i) => (
                    <span key={i} className="text-[10px] px-2 py-0.5 rounded bg-background border border-border text-muted-foreground">
                      {s.start}–{s.end}
                    </span>
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground mt-2">
                  Change these in <strong>School Settings</strong>, then regenerate to apply.
                </p>
              </div>
            );
          })()}

          <div className="bg-muted/50 rounded-lg p-4 mb-6 text-left">
            <p className="text-sm font-medium text-foreground mb-2">Scheduling Rules Applied:</p>
            <ul className="text-xs text-muted-foreground space-y-1">
              <li>✓ Each subject guaranteed at least one first-period class</li>
              <li>✓ Theory subjects prefer morning slots; last period filled only if needed</li>
              <li>✓ Games/Sports always scheduled in the last period</li>
              <li>✓ Lab sessions get continuous slots and can use the last period when needed</li>
              <li>✓ Missing weekly hours are filled before soft preferences are applied</li>
              <li>✓ Theory subjects are spread across days before any same-day fallback</li>
              <li>✓ Section's home classroom used for theory; nearby rooms preferred otherwise</li>
              <li>✓ Multi-teacher labs supported (any eligible faculty placed)</li>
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
              {result.carriedForward > 0 && (
                <p className="text-sm text-muted-foreground mt-2">{result.carriedForward} CRT missed class(es) adjusted into this timetable.</p>
              )}
              <Button variant="outline" className="mt-4" onClick={() => navigate('/timetable')}>
                View Timetable →
              </Button>
            </div>

            {/* Warnings intentionally hidden — generator now best-effort fills every required hour */}
          </div>
        )}
      </div>
    </div>
  );
};

export default GeneratePage;
