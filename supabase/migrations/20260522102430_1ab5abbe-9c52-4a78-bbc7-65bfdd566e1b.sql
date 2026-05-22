-- 1. Faculty assignments: faculty teaches subject to section
CREATE TABLE public.faculty_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  section_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (faculty_id, subject_id, section_id)
);
CREATE INDEX idx_fa_faculty ON public.faculty_assignments(faculty_id);
CREATE INDEX idx_fa_section ON public.faculty_assignments(section_id);
CREATE INDEX idx_fa_subject ON public.faculty_assignments(subject_id);

ALTER TABLE public.faculty_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Faculty assignments viewable by authenticated"
  ON public.faculty_assignments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Public view faculty assignments"
  ON public.faculty_assignments FOR SELECT TO anon USING (true);
CREATE POLICY "Admins manage faculty assignments"
  ON public.faculty_assignments FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Teachers manage faculty assignments"
  ON public.faculty_assignments FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));

-- 2. Lab groups: combine 2+ subjects into one lab session
CREATE TABLE public.lab_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  section_id uuid NOT NULL,
  room_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_lg_section ON public.lab_groups(section_id);

CREATE TABLE public.lab_group_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lab_group_id uuid NOT NULL REFERENCES public.lab_groups(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL,
  UNIQUE (lab_group_id, subject_id)
);
CREATE INDEX idx_lgs_group ON public.lab_group_subjects(lab_group_id);

CREATE TABLE public.lab_group_faculty (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lab_group_id uuid NOT NULL REFERENCES public.lab_groups(id) ON DELETE CASCADE,
  faculty_id uuid NOT NULL,
  UNIQUE (lab_group_id, faculty_id)
);
CREATE INDEX idx_lgf_group ON public.lab_group_faculty(lab_group_id);

ALTER TABLE public.lab_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_group_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_group_faculty ENABLE ROW LEVEL SECURITY;

-- Lab groups policies
CREATE POLICY "Lab groups viewable by authenticated"
  ON public.lab_groups FOR SELECT TO authenticated USING (true);
CREATE POLICY "Public view lab groups"
  ON public.lab_groups FOR SELECT TO anon USING (true);
CREATE POLICY "Admins manage lab groups"
  ON public.lab_groups FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Teachers manage lab groups"
  ON public.lab_groups FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));

-- Lab group subjects policies
CREATE POLICY "Lab group subjects viewable by authenticated"
  ON public.lab_group_subjects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Public view lab group subjects"
  ON public.lab_group_subjects FOR SELECT TO anon USING (true);
CREATE POLICY "Admins manage lab group subjects"
  ON public.lab_group_subjects FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Teachers manage lab group subjects"
  ON public.lab_group_subjects FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));

-- Lab group faculty policies
CREATE POLICY "Lab group faculty viewable by authenticated"
  ON public.lab_group_faculty FOR SELECT TO authenticated USING (true);
CREATE POLICY "Public view lab group faculty"
  ON public.lab_group_faculty FOR SELECT TO anon USING (true);
CREATE POLICY "Admins manage lab group faculty"
  ON public.lab_group_faculty FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Teachers manage lab group faculty"
  ON public.lab_group_faculty FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));