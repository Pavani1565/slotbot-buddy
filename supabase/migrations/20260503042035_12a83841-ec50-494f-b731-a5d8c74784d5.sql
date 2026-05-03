ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS section_id uuid REFERENCES public.sections(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_rooms_branch_id ON public.rooms(branch_id);
CREATE INDEX IF NOT EXISTS idx_rooms_section_id ON public.rooms(section_id);