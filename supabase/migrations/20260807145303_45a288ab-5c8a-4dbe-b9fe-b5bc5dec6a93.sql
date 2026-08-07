CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS college_id uuid REFERENCES public.colleges(id);

CREATE TABLE public.college_secrets (
  college_id uuid PRIMARY KEY REFERENCES public.colleges(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT ALL ON public.college_secrets TO service_role;
ALTER TABLE public.college_secrets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct client access to college secrets" ON public.college_secrets FOR ALL USING (false) WITH CHECK (false);

CREATE TRIGGER update_college_secrets_updated_at BEFORE UPDATE ON public.college_secrets FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.set_college_password(_college_id uuid, _password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher')) THEN
    RAISE EXCEPTION 'Not authorized to set college password';
  END IF;
  IF length(trim(_password)) < 4 THEN
    RAISE EXCEPTION 'College password must be at least 4 characters';
  END IF;
  INSERT INTO public.college_secrets (college_id, password_hash)
  VALUES (_college_id, extensions.crypt(_password, extensions.gen_salt('bf')))
  ON CONFLICT (college_id) DO UPDATE SET password_hash = EXCLUDED.password_hash;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_college(_college_name text, _password text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _cid uuid;
  _hash text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  SELECT c.id, s.password_hash INTO _cid, _hash
  FROM public.colleges c
  JOIN public.college_secrets s ON s.college_id = c.id
  WHERE lower(trim(c.name)) = lower(trim(_college_name))
  LIMIT 1;
  IF _cid IS NULL OR _hash IS NULL OR _hash <> extensions.crypt(_password, _hash) THEN
    RAISE EXCEPTION 'Invalid college name or college password';
  END IF;
  UPDATE public.profiles SET college_id = _cid WHERE user_id = auth.uid();
  RETURN _cid;
END;
$$;

REVOKE ALL ON FUNCTION public.set_college_password(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_college(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_college_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_college(text, text) TO authenticated;