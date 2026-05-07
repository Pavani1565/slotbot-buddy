// =============================================
// SAMPLE DATA LOADER (for viva / demo)
// Additive only — never deletes or overwrites existing rows.
// Each insert is skipped if a row with the same unique key already exists.
// =============================================
import { supabase } from '@/integrations/supabase/client';

export interface SeedReport {
  branches: number;
  sections: number;
  subjects: number;
  faculty: number;
  rooms: number;
  students: number;
  examTypes: number;
  facultySubjects: number;
  facultySections: number;
  skipped: string[];
}

/**
 * Load demonstration data into Lovable Cloud.
 * Safe to run multiple times — existing rows are detected and reused.
 */
export async function loadSampleData(): Promise<SeedReport> {
  const report: SeedReport = {
    branches: 0, sections: 0, subjects: 0, faculty: 0,
    rooms: 0, students: 0, examTypes: 0,
    facultySubjects: 0, facultySections: 0, skipped: [],
  };

  // ---------- BRANCHES ----------
  const branchSeeds = [
    { name: 'Computer Science', code: 'CSE' },
    { name: 'Electronics & Communication', code: 'ECE' },
  ];
  const branchMap: Record<string, string> = {}; // code -> id
  for (const b of branchSeeds) {
    const { data: existing } = await supabase.from('branches').select('id').eq('code', b.code).maybeSingle();
    if (existing) { branchMap[b.code] = existing.id; report.skipped.push(`branch ${b.code}`); continue; }
    const { data, error } = await supabase.from('branches').insert(b).select('id').single();
    if (!error && data) { branchMap[b.code] = data.id; report.branches++; }
  }

  // ---------- SECTIONS ----------
  const sectionSeeds = [
    { name: 'A', branch: 'CSE' },
    { name: 'B', branch: 'CSE' },
    { name: 'A', branch: 'ECE' },
  ];
  const sectionMap: Record<string, string> = {}; // "branchCode-name" -> id
  for (const s of sectionSeeds) {
    const branch_id = branchMap[s.branch];
    if (!branch_id) continue;
    const { data: existing } = await supabase
      .from('sections').select('id')
      .eq('branch_id', branch_id).eq('name', s.name).maybeSingle();
    if (existing) { sectionMap[`${s.branch}-${s.name}`] = existing.id; report.skipped.push(`section ${s.branch}-${s.name}`); continue; }
    const { data, error } = await supabase
      .from('sections').insert({ name: s.name, branch_id }).select('id').single();
    if (!error && data) { sectionMap[`${s.branch}-${s.name}`] = data.id; report.sections++; }
  }

  // ---------- SUBJECTS ----------
  const subjectSeeds = [
    { code: 'CS101', name: 'Data Structures', type: 'theory', hours_per_week: 5, color_index: 0 },
    { code: 'CS102', name: 'Operating Systems', type: 'theory', hours_per_week: 5, color_index: 1 },
    { code: 'CS103', name: 'Database Systems', type: 'theory', hours_per_week: 5, color_index: 2 },
    { code: 'CS104', name: 'Computer Networks', type: 'theory', hours_per_week: 4, color_index: 4 },
    { code: 'CS105', name: 'Software Engineering', type: 'theory', hours_per_week: 4, color_index: 5 },
    { code: 'MA101', name: 'Discrete Mathematics', type: 'theory', hours_per_week: 4, color_index: 6 },
    { code: 'CS201L', name: 'DS Lab', type: 'lab', hours_per_week: 2, color_index: 0 },
    { code: 'CS202L', name: 'DBMS Lab', type: 'lab', hours_per_week: 2, color_index: 2 },
    { code: 'CS203L', name: 'Networks Lab', type: 'lab', hours_per_week: 2, color_index: 4 },
    { code: 'EC101', name: 'Digital Electronics', type: 'theory', hours_per_week: 3, color_index: 3 },
  ];
  const subjectMap: Record<string, string> = {}; // code -> id
  for (const s of subjectSeeds) {
    const { data: existing } = await supabase.from('subjects').select('id').eq('code', s.code).maybeSingle();
    if (existing) { subjectMap[s.code] = existing.id; report.skipped.push(`subject ${s.code}`); continue; }
    const { data, error } = await supabase.from('subjects').insert(s).select('id').single();
    if (!error && data) { subjectMap[s.code] = data.id; report.subjects++; }
  }

  // Link labs to their theory pairs
  const linkPairs = [['CS201L', 'CS101'], ['CS202L', 'CS103'], ['CS203L', 'CS104']];
  for (const [labCode, theoryCode] of linkPairs) {
    if (subjectMap[labCode] && subjectMap[theoryCode]) {
      await supabase.from('subjects')
        .update({ linked_subject_id: subjectMap[theoryCode] })
        .eq('id', subjectMap[labCode]);
    }
  }

  // ---------- ROOMS ----------
  const roomSeeds = [
    { name: 'Room 101', type: 'classroom', floor: 1, capacity: 60, branch: 'CSE', section: 'A' },
    { name: 'Room 102', type: 'classroom', floor: 1, capacity: 60, branch: 'CSE', section: 'B' },
    { name: 'Room 201', type: 'classroom', floor: 2, capacity: 60, branch: 'ECE', section: 'A' },
    { name: 'Lab 1', type: 'lab', floor: 1, capacity: 30, branch: 'CSE', section: null },
    { name: 'Lab 2', type: 'lab', floor: 1, capacity: 30, branch: 'CSE', section: null },
    { name: 'Lab 3', type: 'lab', floor: 2, capacity: 30, branch: 'ECE', section: null },
  ];
  for (const r of roomSeeds) {
    const { data: existing } = await supabase.from('rooms').select('id').eq('name', r.name).maybeSingle();
    if (existing) { report.skipped.push(`room ${r.name}`); continue; }
    const branch_id = branchMap[r.branch] || null;
    const section_id = r.section ? sectionMap[`${r.branch}-${r.section}`] || null : null;
    const { error } = await supabase.from('rooms').insert({
      name: r.name, type: r.type, floor: r.floor, capacity: r.capacity,
      branch_id, section_id, building: '',
    });
    if (!error) report.rooms++;
  }

  // ---------- FACULTY ----------
  const facultySeeds = [
    { name: 'Dr. Asha Rao', department: 'CSE', subjects: ['CS101', 'CS201L'], sections: ['CSE-A', 'CSE-B'] },
    { name: 'Prof. Vikram Singh', department: 'CSE', subjects: ['CS102'], sections: ['CSE-A', 'CSE-B'] },
    { name: 'Dr. Meera Iyer', department: 'CSE', subjects: ['CS103', 'CS202L'], sections: ['CSE-A', 'CSE-B'] },
    { name: 'Mr. Karthik Reddy', department: 'CSE', subjects: ['CS104', 'CS203L'], sections: ['CSE-A', 'CSE-B'] },
    { name: 'Ms. Sneha Pillai', department: 'CSE', subjects: ['CS105'], sections: ['CSE-A', 'CSE-B'] },
    { name: 'Dr. Rajesh Kumar', department: 'CSE', subjects: ['MA101'], sections: ['CSE-A', 'CSE-B'] },
    { name: 'Mr. Arjun Das', department: 'CSE', subjects: ['CS201L', 'CS202L', 'CS203L'], sections: ['CSE-A', 'CSE-B'] }, // backup lab teacher (substitute pool)
    { name: 'Dr. Priya Nair', department: 'ECE', subjects: ['EC101'], sections: ['ECE-A'] },
  ];
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  for (const f of facultySeeds) {
    const { data: existing } = await supabase.from('faculty').select('id').eq('name', f.name).maybeSingle();
    let facultyId = existing?.id;
    if (!facultyId) {
      const { data, error } = await supabase.from('faculty')
        .insert({ name: f.name, department: f.department, available_days: days })
        .select('id').single();
      if (error || !data) continue;
      facultyId = data.id;
      report.faculty++;
    } else {
      report.skipped.push(`faculty ${f.name}`);
    }

    // faculty_subjects
    for (const code of f.subjects) {
      const subject_id = subjectMap[code];
      if (!subject_id) continue;
      const { data: ex } = await supabase.from('faculty_subjects').select('id')
        .eq('faculty_id', facultyId).eq('subject_id', subject_id).maybeSingle();
      if (!ex) {
        const { error } = await supabase.from('faculty_subjects').insert({ faculty_id: facultyId, subject_id });
        if (!error) report.facultySubjects++;
      }
    }

    // faculty_sections
    for (const sec of f.sections) {
      const section_id = sectionMap[sec];
      if (!section_id) continue;
      const { data: ex } = await supabase.from('faculty_sections').select('id')
        .eq('faculty_id', facultyId).eq('section_id', section_id).maybeSingle();
      if (!ex) {
        const { error } = await supabase.from('faculty_sections').insert({ faculty_id: facultyId, section_id });
        if (!error) report.facultySections++;
      }
    }
  }

  // ---------- STUDENTS ----------
  const studentNames = [
    'Aarav Sharma', 'Diya Patel', 'Ishaan Kumar', 'Ananya Gupta', 'Vihaan Verma',
    'Sara Khan', 'Kabir Mehta', 'Myra Joshi', 'Reyansh Bose', 'Aadhya Pillai',
  ];
  const studentSectionKey = 'CSE-A';
  const studentSectionId = sectionMap[studentSectionKey];
  if (studentSectionId) {
    for (let i = 0; i < studentNames.length; i++) {
      const roll_no = `CSE-A-${String(i + 1).padStart(3, '0')}`;
      const { data: existing } = await supabase.from('students').select('id')
        .eq('roll_no', roll_no).eq('section_id', studentSectionId).maybeSingle();
      if (existing) { report.skipped.push(`student ${roll_no}`); continue; }
      const { error } = await supabase.from('students').insert({
        name: studentNames[i], roll_no, section_id: studentSectionId,
      });
      if (!error) report.students++;
    }
  }

  // ---------- EXAM TYPES ----------
  const examSeeds = [
    { name: 'Mid 1', max_marks: 30, display_order: 1 },
    { name: 'Mid 2', max_marks: 30, display_order: 2 },
    { name: 'Final', max_marks: 100, display_order: 3 },
  ];
  for (const e of examSeeds) {
    const { data: existing } = await supabase.from('exam_types').select('id').eq('name', e.name).maybeSingle();
    if (existing) { report.skipped.push(`exam ${e.name}`); continue; }
    const { error } = await supabase.from('exam_types').insert(e);
    if (!error) report.examTypes++;
  }

  return report;
}
