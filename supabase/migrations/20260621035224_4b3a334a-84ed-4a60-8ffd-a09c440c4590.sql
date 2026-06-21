
-- 1. Fix user_roles privilege escalation
DROP POLICY IF EXISTS "Users can insert own role" ON public.user_roles;
DROP POLICY IF EXISTS "Users can update own role" ON public.user_roles;

-- Allow new users to self-assign only student or teacher (never admin)
CREATE POLICY "Users can self-assign non-admin role"
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id AND role IN ('student'::app_role, 'teacher'::app_role));

-- 2. Remove student row claiming (admins assign student-user links)
DROP POLICY IF EXISTS "Students can claim own row" ON public.students;

-- 3. Restrict student SELECT visibility
DROP POLICY IF EXISTS "Students viewable by authenticated" ON public.students;

CREATE POLICY "Students view own student record"
ON public.students
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Teachers view students in their sections"
ON public.students
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'teacher'::app_role)
  AND EXISTS (
    SELECT 1
    FROM public.faculty f
    JOIN public.faculty_sections fs ON fs.faculty_id = f.id
    WHERE f.user_id = auth.uid() AND fs.section_id = students.section_id
  )
);

-- 4. Remove anon public read on faculty
DROP POLICY IF EXISTS "Public can view faculty" ON public.faculty;

-- 5. Restrict absences SELECT to admin + teacher
DROP POLICY IF EXISTS "Absences viewable by authenticated" ON public.absences;

CREATE POLICY "Absences viewable by admin and teacher"
ON public.absences
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'teacher'::app_role)
);

-- 6. Restrict attendance teacher access to their own faculty record
DROP POLICY IF EXISTS "Teachers manage attendance" ON public.attendance;

CREATE POLICY "Teachers manage their assigned attendance"
ON public.attendance
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'teacher'::app_role)
  AND EXISTS (
    SELECT 1 FROM public.faculty f
    WHERE f.user_id = auth.uid() AND f.id = attendance.faculty_id
  )
)
WITH CHECK (
  has_role(auth.uid(), 'teacher'::app_role)
  AND EXISTS (
    SELECT 1 FROM public.faculty f
    WHERE f.user_id = auth.uid() AND f.id = attendance.faculty_id
  )
);

-- 7. Restrict marks teacher access to subjects+sections they are assigned to
DROP POLICY IF EXISTS "Teachers manage marks" ON public.marks;

CREATE POLICY "Teachers manage marks for their assignments"
ON public.marks
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'teacher'::app_role)
  AND EXISTS (
    SELECT 1
    FROM public.faculty f
    JOIN public.faculty_assignments fa ON fa.faculty_id = f.id
    JOIN public.students s ON s.id = marks.student_id
    WHERE f.user_id = auth.uid()
      AND fa.subject_id = marks.subject_id
      AND fa.section_id = s.section_id
  )
)
WITH CHECK (
  has_role(auth.uid(), 'teacher'::app_role)
  AND EXISTS (
    SELECT 1
    FROM public.faculty f
    JOIN public.faculty_assignments fa ON fa.faculty_id = f.id
    JOIN public.students s ON s.id = marks.student_id
    WHERE f.user_id = auth.uid()
      AND fa.subject_id = marks.subject_id
      AND fa.section_id = s.section_id
  )
);
