
-- Add linked_subject_id to subjects for lab-theory linking
ALTER TABLE public.subjects ADD COLUMN linked_subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL;

-- Faculty availability by time slot
CREATE TABLE public.faculty_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id uuid NOT NULL REFERENCES public.faculty(id) ON DELETE CASCADE,
  day text NOT NULL,
  start_time text NOT NULL,
  UNIQUE(faculty_id, day, start_time)
);
ALTER TABLE public.faculty_availability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Faculty availability viewable by authenticated" ON public.faculty_availability FOR SELECT TO authenticated USING (true);
CREATE POLICY "Teachers manage faculty availability" ON public.faculty_availability FOR ALL TO authenticated USING (has_role(auth.uid(), 'teacher'::app_role)) WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));
CREATE POLICY "Admins manage faculty availability" ON public.faculty_availability FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Faculty-section assignments
CREATE TABLE public.faculty_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id uuid NOT NULL REFERENCES public.faculty(id) ON DELETE CASCADE,
  section_id uuid NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  UNIQUE(faculty_id, section_id)
);
ALTER TABLE public.faculty_sections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Faculty sections viewable by authenticated" ON public.faculty_sections FOR SELECT TO authenticated USING (true);
CREATE POLICY "Teachers manage faculty sections" ON public.faculty_sections FOR ALL TO authenticated USING (has_role(auth.uid(), 'teacher'::app_role)) WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));
CREATE POLICY "Admins manage faculty sections" ON public.faculty_sections FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Absences table
CREATE TABLE public.absences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id uuid NOT NULL REFERENCES public.faculty(id) ON DELETE CASCADE,
  absence_date date NOT NULL,
  resolved boolean NOT NULL DEFAULT false,
  action text NOT NULL DEFAULT 'free_hour',
  substitute_faculty_id uuid REFERENCES public.faculty(id) ON DELETE SET NULL,
  details text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.absences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Absences viewable by authenticated" ON public.absences FOR SELECT TO authenticated USING (true);
CREATE POLICY "Teachers manage absences" ON public.absences FOR ALL TO authenticated USING (has_role(auth.uid(), 'teacher'::app_role)) WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));
CREATE POLICY "Admins manage absences" ON public.absences FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Timetable backup for restoring after absences
CREATE TABLE public.timetable_backup (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  original_entry_id uuid NOT NULL,
  day text NOT NULL,
  start_time text NOT NULL,
  end_time text NOT NULL,
  subject_id uuid NOT NULL,
  faculty_id uuid NOT NULL,
  room_id uuid NOT NULL,
  section_id uuid NOT NULL,
  absence_id uuid REFERENCES public.absences(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.timetable_backup ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Backup viewable by authenticated" ON public.timetable_backup FOR SELECT TO authenticated USING (true);
CREATE POLICY "Teachers manage backup" ON public.timetable_backup FOR ALL TO authenticated USING (has_role(auth.uid(), 'teacher'::app_role)) WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));
CREATE POLICY "Admins manage backup" ON public.timetable_backup FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
