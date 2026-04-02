
ALTER TABLE public.subjects DROP CONSTRAINT subjects_type_check;
ALTER TABLE public.subjects ADD CONSTRAINT subjects_type_check CHECK (type = ANY (ARRAY['theory', 'lab', 'games']));
