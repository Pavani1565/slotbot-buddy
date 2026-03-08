-- Keep only one role row per user (most recently inserted physical row)
WITH ranked AS (
  SELECT ctid, user_id,
         ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY ctid DESC) AS rn
  FROM public.user_roles
)
DELETE FROM public.user_roles u
USING ranked r
WHERE u.ctid = r.ctid
  AND r.rn > 1;

-- Enforce exactly one role per user
ALTER TABLE public.user_roles
DROP CONSTRAINT IF EXISTS user_roles_user_id_role_key;

ALTER TABLE public.user_roles
ADD CONSTRAINT user_roles_user_id_key UNIQUE (user_id);