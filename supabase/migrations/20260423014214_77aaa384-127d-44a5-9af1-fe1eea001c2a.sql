-- Allow a student to link themselves to an unlinked roster row by setting user_id = auth.uid()
-- Only permits the update when:
--  * the existing row has user_id IS NULL (unclaimed), AND
--  * the new user_id equals the caller's auth.uid()
CREATE POLICY "Students can claim own row"
ON public.students
FOR UPDATE
TO authenticated
USING (user_id IS NULL)
WITH CHECK (user_id = auth.uid());