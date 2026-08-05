
-- 1. Colleges (lightweight multi-college separation)
CREATE TABLE public.colleges (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT ON public.colleges TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.colleges TO authenticated;
GRANT ALL ON public.colleges TO service_role;
ALTER TABLE public.colleges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view colleges" ON public.colleges FOR SELECT USING (true);
CREATE POLICY "Colleges viewable by all authenticated" ON public.colleges FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage colleges" ON public.colleges FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Teachers can manage colleges" ON public.colleges FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'teacher')) WITH CHECK (public.has_role(auth.uid(), 'teacher'));
CREATE TRIGGER update_colleges_updated_at BEFORE UPDATE ON public.colleges FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Link branches to colleges
ALTER TABLE public.branches ADD COLUMN college_id UUID REFERENCES public.colleges(id) ON DELETE SET NULL;

-- 3. Per-branch subject hours overrides
CREATE TABLE public.subject_branch_hours (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  hours_per_week INTEGER NOT NULL DEFAULT 3,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (subject_id, branch_id)
);
GRANT SELECT ON public.subject_branch_hours TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subject_branch_hours TO authenticated;
GRANT ALL ON public.subject_branch_hours TO service_role;
ALTER TABLE public.subject_branch_hours ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view subject branch hours" ON public.subject_branch_hours FOR SELECT USING (true);
CREATE POLICY "Subject branch hours viewable by authenticated" ON public.subject_branch_hours FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage subject branch hours" ON public.subject_branch_hours FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Teachers can manage subject branch hours" ON public.subject_branch_hours FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'teacher')) WITH CHECK (public.has_role(auth.uid(), 'teacher'));
CREATE TRIGGER update_subject_branch_hours_updated_at BEFORE UPDATE ON public.subject_branch_hours FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. Lab preferred time windows
CREATE TABLE public.lab_time_windows (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  lab_group_id UUID REFERENCES public.lab_groups(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT lab_time_windows_target_check CHECK (lab_group_id IS NOT NULL OR subject_id IS NOT NULL)
);
GRANT SELECT ON public.lab_time_windows TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lab_time_windows TO authenticated;
GRANT ALL ON public.lab_time_windows TO service_role;
ALTER TABLE public.lab_time_windows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view lab time windows" ON public.lab_time_windows FOR SELECT USING (true);
CREATE POLICY "Lab time windows viewable by authenticated" ON public.lab_time_windows FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage lab time windows" ON public.lab_time_windows FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Teachers can manage lab time windows" ON public.lab_time_windows FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'teacher')) WITH CHECK (public.has_role(auth.uid(), 'teacher'));

-- 5. Imported timetables registry
CREATE TABLE public.timetable_imports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  file_name TEXT NOT NULL DEFAULT '',
  entry_count INTEGER NOT NULL DEFAULT 0,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_imports TO authenticated;
GRANT ALL ON public.timetable_imports TO service_role;
ALTER TABLE public.timetable_imports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Timetable imports viewable by authenticated" ON public.timetable_imports FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage timetable imports" ON public.timetable_imports FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Teachers can manage timetable imports" ON public.timetable_imports FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'teacher')) WITH CHECK (public.has_role(auth.uid(), 'teacher'));
CREATE TRIGGER update_timetable_imports_updated_at BEFORE UPDATE ON public.timetable_imports FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6. Tag timetable entries with the import they came from
ALTER TABLE public.timetable_entries ADD COLUMN import_id UUID REFERENCES public.timetable_imports(id) ON DELETE CASCADE;
