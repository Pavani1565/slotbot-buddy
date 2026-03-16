
-- Junction table for faculty-subject assignments
CREATE TABLE public.faculty_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id uuid NOT NULL REFERENCES public.faculty(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  UNIQUE(faculty_id, subject_id)
);

ALTER TABLE public.faculty_subjects ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Faculty subjects viewable by all authenticated"
  ON public.faculty_subjects FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "Teachers can manage faculty subjects"
  ON public.faculty_subjects FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Admins can manage faculty subjects"
  ON public.faculty_subjects FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Also allow teachers to manage timetable_entries, subjects, rooms, faculty
CREATE POLICY "Teachers can manage timetable"
  ON public.timetable_entries FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Teachers can manage subjects"
  ON public.subjects FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Teachers can manage rooms"
  ON public.rooms FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Teachers can manage faculty"
  ON public.faculty FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));
