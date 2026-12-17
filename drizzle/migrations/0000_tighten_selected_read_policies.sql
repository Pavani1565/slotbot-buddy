DROP POLICY IF EXISTS "Lab group subjects viewable by authenticated" ON public.lab_group_subjects;
DROP POLICY IF EXISTS "Public view lab group subjects" ON public.lab_group_subjects;
DROP POLICY IF EXISTS "Public can view subject branch hours" ON public.subject_branch_hours;
DROP POLICY IF EXISTS "Subject branch hours viewable by authenticated" ON public.subject_branch_hours;
DROP POLICY IF EXISTS "Version entries viewable by authenticated" ON public.timetable_version_entries;
DROP POLICY IF EXISTS "CRT carry forward viewable by authenticated" ON public.crt_carry_forward;
DROP POLICY IF EXISTS "Faculty availability viewable by authenticated" ON public.faculty_availability;
DROP POLICY IF EXISTS "Backup viewable by authenticated" ON public.timetable_backup;
DROP POLICY IF EXISTS "Lab group faculty viewable by authenticated" ON public.lab_group_faculty;
DROP POLICY IF EXISTS "Public view lab group faculty" ON public.lab_group_faculty;
DROP POLICY IF EXISTS "Faculty assignments viewable by authenticated" ON public.faculty_assignments;
DROP POLICY IF EXISTS "Public view faculty assignments" ON public.faculty_assignments;
DROP POLICY IF EXISTS "Public can view subjects" ON public.subjects;
DROP POLICY IF EXISTS "Subjects viewable by all authenticated" ON public.subjects;
DROP POLICY IF EXISTS "Public can view sections" ON public.sections;
DROP POLICY IF EXISTS "Sections viewable by all authenticated" ON public.sections;
DROP POLICY IF EXISTS "Faculty viewable by all authenticated" ON public.faculty;
DROP POLICY IF EXISTS "Public can view lab time windows" ON public.lab_time_windows;
DROP POLICY IF EXISTS "Lab time windows viewable by authenticated" ON public.lab_time_windows;
DROP POLICY IF EXISTS "Timetable imports viewable by authenticated" ON public.timetable_imports;
DROP POLICY IF EXISTS "Public can view timetable entries" ON public.timetable_entries;
DROP POLICY IF EXISTS "Timetable viewable by all authenticated" ON public.timetable_entries;
DROP POLICY IF EXISTS "Public view lab groups" ON public.lab_groups;
DROP POLICY IF EXISTS "Lab groups viewable by authenticated" ON public.lab_groups;
DROP POLICY IF EXISTS "Faculty subjects viewable by all authenticated" ON public.faculty_subjects;
DROP POLICY IF EXISTS "Faculty sections viewable by authenticated" ON public.faculty_sections;
DROP POLICY IF EXISTS "Public can view rooms" ON public.rooms;
DROP POLICY IF EXISTS "Rooms viewable by all authenticated" ON public.rooms;
DROP POLICY IF EXISTS "Timetable versions viewable by authenticated" ON public.timetable_versions;

CREATE POLICY "Students can view sections in their college"
ON public.sections FOR SELECT TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'student'::public.app_role)
  AND EXISTS (
    SELECT 1
    FROM public.branches b
    LEFT JOIN public.profiles p ON p.user_id = (SELECT auth.uid())
    WHERE b.id = sections.branch_id
      AND (b.college_id IS NULL OR b.college_id = p.college_id)
  )
);

CREATE POLICY "Students can view timetables in their college"
ON public.timetable_entries FOR SELECT TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'student'::public.app_role)
  AND EXISTS (
    SELECT 1
    FROM public.sections s
    JOIN public.branches b ON b.id = s.branch_id
    LEFT JOIN public.profiles p ON p.user_id = (SELECT auth.uid())
    WHERE s.id = timetable_entries.section_id
      AND (b.college_id IS NULL OR b.college_id = p.college_id)
  )
);

CREATE POLICY "Students can view subjects used in their data"
ON public.subjects FOR SELECT TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'student'::public.app_role)
  AND (
    EXISTS (
      SELECT 1 FROM public.timetable_entries te
      WHERE te.subject_id = subjects.id
    )
    OR EXISTS (
      SELECT 1
      FROM public.marks m
      JOIN public.students st ON st.id = m.student_id
      WHERE m.subject_id = subjects.id
        AND st.user_id = (SELECT auth.uid())
    )
  )
);

CREATE POLICY "Students can view faculty on their timetables"
ON public.faculty FOR SELECT TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'student'::public.app_role)
  AND EXISTS (
    SELECT 1 FROM public.timetable_entries te
    WHERE te.faculty_id = faculty.id
  )
);

CREATE POLICY "Students can view rooms on their timetables"
ON public.rooms FOR SELECT TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'student'::public.app_role)
  AND EXISTS (
    SELECT 1 FROM public.timetable_entries te
    WHERE te.room_id = rooms.id
  )
);