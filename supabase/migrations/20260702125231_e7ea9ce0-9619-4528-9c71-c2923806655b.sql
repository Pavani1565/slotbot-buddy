CREATE TABLE public.timetable_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id uuid NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  name text NOT NULL,
  generation_type text NOT NULL DEFAULT 'regular',
  notes text NOT NULL DEFAULT '',
  total_classes integer NOT NULL DEFAULT 0,
  source_version_id uuid REFERENCES public.timetable_versions(id) ON DELETE SET NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.timetable_versions TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.timetable_versions TO authenticated;
GRANT ALL ON public.timetable_versions TO service_role;
ALTER TABLE public.timetable_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Timetable versions viewable by authenticated"
  ON public.timetable_versions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can create timetable versions"
  ON public.timetable_versions FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can update timetable versions"
  ON public.timetable_versions FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can delete timetable versions"
  ON public.timetable_versions FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TABLE public.timetable_version_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.timetable_versions(id) ON DELETE CASCADE,
  original_entry_id uuid,
  day text NOT NULL,
  start_time text NOT NULL,
  end_time text NOT NULL,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  faculty_id uuid NOT NULL REFERENCES public.faculty(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  section_id uuid NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  adjustment_label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.timetable_version_entries TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.timetable_version_entries TO authenticated;
GRANT ALL ON public.timetable_version_entries TO service_role;
ALTER TABLE public.timetable_version_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Version entries viewable by authenticated"
  ON public.timetable_version_entries FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can create version entries"
  ON public.timetable_version_entries FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can update version entries"
  ON public.timetable_version_entries FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can delete version entries"
  ON public.timetable_version_entries FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TABLE public.crt_carry_forward (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id uuid NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  faculty_id uuid NOT NULL REFERENCES public.faculty(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  missed_day text NOT NULL,
  missed_start_time text NOT NULL,
  missed_end_time text NOT NULL,
  target_week_label text NOT NULL DEFAULT 'Next week',
  status text NOT NULL DEFAULT 'pending',
  scheduled_version_id uuid REFERENCES public.timetable_versions(id) ON DELETE SET NULL,
  scheduled_day text,
  scheduled_start_time text,
  scheduled_end_time text,
  notes text NOT NULL DEFAULT '',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.crt_carry_forward TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.crt_carry_forward TO authenticated;
GRANT ALL ON public.crt_carry_forward TO service_role;
ALTER TABLE public.crt_carry_forward ENABLE ROW LEVEL SECURITY;
CREATE POLICY "CRT carry forward viewable by authenticated"
  ON public.crt_carry_forward FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can create CRT carry forward"
  ON public.crt_carry_forward FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can update CRT carry forward"
  ON public.crt_carry_forward FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can delete CRT carry forward"
  ON public.crt_carry_forward FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE INDEX idx_timetable_versions_section_created ON public.timetable_versions(section_id, created_at DESC);
CREATE INDEX idx_timetable_version_entries_version ON public.timetable_version_entries(version_id);
CREATE INDEX idx_crt_carry_forward_section_status ON public.crt_carry_forward(section_id, status);

CREATE TRIGGER update_timetable_versions_updated_at
  BEFORE UPDATE ON public.timetable_versions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_crt_carry_forward_updated_at
  BEFORE UPDATE ON public.crt_carry_forward
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();