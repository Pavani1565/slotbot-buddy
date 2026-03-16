
-- Allow teachers to manage branches
CREATE POLICY "Teachers can manage branches"
  ON public.branches FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));

-- Allow teachers to manage sections
CREATE POLICY "Teachers can manage sections"
  ON public.sections FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role))
  WITH CHECK (has_role(auth.uid(), 'teacher'::app_role));
