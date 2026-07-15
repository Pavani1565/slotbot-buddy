import { supabase } from '@/integrations/supabase/client';

export interface FacultyScheduleEntry {
  id: string;
  day: string;
  start_time: string;
  end_time: string;
  subject: { code: string; name: string; color_index: number } | null;
  room: { name: string } | null;
  section: { name: string; branch: { code: string } | null } | null;
  is_co_taught?: boolean;
}

/**
 * Fetch the full schedule for a faculty member, including co-taught lab
 * sessions. Combined labs are stored as a single timetable_entries row
 * (attributed to the primary faculty), so we also pull entries for any
 * subjects that belong to a lab group the faculty is a member of.
 */
export async function fetchFacultySchedule(facultyId: string): Promise<FacultyScheduleEntry[]> {
  // 1) Direct entries where this faculty is the recorded teacher.
  const directPromise = supabase
    .from('timetable_entries')
    .select(`
      id, day, start_time, end_time,
      subjects:subject_id(code, name, color_index),
      rooms:room_id(name),
      sections:section_id(name, branches:branch_id(code))
    `)
    .eq('faculty_id', facultyId);

  // 2) Lab groups this faculty belongs to → their subjects.
  const groupsPromise = supabase
    .from('lab_group_faculty')
    .select('lab_group_id')
    .eq('faculty_id', facultyId);

  const [{ data: direct }, { data: groupRows }] = await Promise.all([directPromise, groupsPromise]);

  let coTaught: any[] = [];
  const groupIds = (groupRows || []).map(r => r.lab_group_id);
  if (groupIds.length > 0) {
    const { data: subjectRows } = await supabase
      .from('lab_group_subjects')
      .select('subject_id')
      .in('lab_group_id', groupIds);
    const subjectIds = Array.from(new Set((subjectRows || []).map(r => r.subject_id)));
    if (subjectIds.length > 0) {
      const { data: extraEntries } = await supabase
        .from('timetable_entries')
        .select(`
          id, day, start_time, end_time, faculty_id,
          subjects:subject_id(code, name, color_index),
          rooms:room_id(name),
          sections:section_id(name, branches:branch_id(code))
        `)
        .in('subject_id', subjectIds);
      coTaught = (extraEntries || []).filter(e => e.faculty_id !== facultyId);
    }
  }

  const seen = new Set<string>();
  const mapped: FacultyScheduleEntry[] = [];
  const push = (e: any, coTaughtFlag: boolean) => {
    if (seen.has(e.id)) return;
    seen.add(e.id);
    mapped.push({
      id: e.id,
      day: e.day,
      start_time: e.start_time,
      end_time: e.end_time,
      subject: e.subjects,
      room: e.rooms,
      section: e.sections ? { name: e.sections.name, branch: e.sections.branches } : null,
      is_co_taught: coTaughtFlag,
    });
  };
  (direct || []).forEach(e => push(e, false));
  coTaught.forEach(e => push(e, true));

  mapped.sort((a, b) =>
    a.day.localeCompare(b.day) || a.start_time.localeCompare(b.start_time),
  );
  return mapped;
}