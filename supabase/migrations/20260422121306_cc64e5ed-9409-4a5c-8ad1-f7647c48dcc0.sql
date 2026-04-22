-- Add per-section visibility toggles
ALTER TABLE public.sections
  ADD COLUMN IF NOT EXISTS show_attendance boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_marks boolean NOT NULL DEFAULT false;