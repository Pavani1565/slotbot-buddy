-- 1. Add visibility toggles to students
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS show_attendance boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_marks boolean NOT NULL DEFAULT false;

-- 2. Create a safe view exposing auth user emails for the linking dropdown.
--    Only users with role 'admin' or 'teacher' can read it.
CREATE OR REPLACE VIEW public.auth_users_basic
WITH (security_invoker = on) AS
SELECT
  u.id AS user_id,
  u.email
FROM auth.users u
WHERE
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'teacher'::public.app_role);

GRANT SELECT ON public.auth_users_basic TO authenticated;