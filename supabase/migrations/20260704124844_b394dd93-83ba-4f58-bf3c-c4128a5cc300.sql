
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crt_carry_forward TO authenticated;
GRANT ALL ON public.crt_carry_forward TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_versions TO authenticated;
GRANT ALL ON public.timetable_versions TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_version_entries TO authenticated;
GRANT ALL ON public.timetable_version_entries TO service_role;
