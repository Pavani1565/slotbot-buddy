-- Allow anonymous (public) read access to schedule-related tables so a shareable
-- timetable link works without requiring the visitor to sign in.
-- Personal data (students, attendance, marks, user_roles) is intentionally NOT included.

CREATE POLICY "Public can view sections"
  ON public.sections FOR SELECT TO anon USING (true);

CREATE POLICY "Public can view branches"
  ON public.branches FOR SELECT TO anon USING (true);

CREATE POLICY "Public can view subjects"
  ON public.subjects FOR SELECT TO anon USING (true);

CREATE POLICY "Public can view faculty"
  ON public.faculty FOR SELECT TO anon USING (true);

CREATE POLICY "Public can view rooms"
  ON public.rooms FOR SELECT TO anon USING (true);

CREATE POLICY "Public can view timetable entries"
  ON public.timetable_entries FOR SELECT TO anon USING (true);