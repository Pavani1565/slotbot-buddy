DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'timetable_versions'
      AND policyname = 'Teachers can manage timetable versions'
  ) THEN
    CREATE POLICY "Teachers can manage timetable versions"
      ON public.timetable_versions FOR ALL
      TO authenticated
      USING (public.has_role(auth.uid(), 'teacher'::public.app_role))
      WITH CHECK (public.has_role(auth.uid(), 'teacher'::public.app_role));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'timetable_version_entries'
      AND policyname = 'Teachers can manage version entries'
  ) THEN
    CREATE POLICY "Teachers can manage version entries"
      ON public.timetable_version_entries FOR ALL
      TO authenticated
      USING (public.has_role(auth.uid(), 'teacher'::public.app_role))
      WITH CHECK (public.has_role(auth.uid(), 'teacher'::public.app_role));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'crt_carry_forward'
      AND policyname = 'Teachers can manage CRT carry forward'
  ) THEN
    CREATE POLICY "Teachers can manage CRT carry forward"
      ON public.crt_carry_forward FOR ALL
      TO authenticated
      USING (public.has_role(auth.uid(), 'teacher'::public.app_role))
      WITH CHECK (public.has_role(auth.uid(), 'teacher'::public.app_role));
  END IF;
END $$;