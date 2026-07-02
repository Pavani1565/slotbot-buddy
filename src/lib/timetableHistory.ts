import { supabase } from '@/integrations/supabase/client';

export interface TimetableSnapshotEntry {
  id?: string | null;
  day: string;
  start_time: string;
  end_time: string;
  subject_id: string;
  faculty_id: string;
  room_id: string;
  section_id: string;
  adjustment_label?: string;
}

export interface SaveTimetableVersionOptions {
  sectionId: string;
  name: string;
  generationType: 'regular' | 'crt_adjusted' | string;
  notes?: string;
  entries: TimetableSnapshotEntry[];
  sourceVersionId?: string | null;
}

export async function saveTimetableVersion(opts: SaveTimetableVersionOptions): Promise<string | null> {
  const { data: version, error: versionError } = await (supabase as any)
    .from('timetable_versions')
    .insert({
      section_id: opts.sectionId,
      name: opts.name,
      generation_type: opts.generationType,
      notes: opts.notes || '',
      total_classes: opts.entries.length,
      source_version_id: opts.sourceVersionId || null,
    })
    .select('id')
    .single();

  if (versionError) throw versionError;
  if (!version?.id) return null;

  if (opts.entries.length > 0) {
    const { error: entriesError } = await (supabase as any)
      .from('timetable_version_entries')
      .insert(opts.entries.map(entry => ({
        version_id: version.id,
        original_entry_id: entry.id || null,
        day: entry.day,
        start_time: entry.start_time,
        end_time: entry.end_time,
        subject_id: entry.subject_id,
        faculty_id: entry.faculty_id,
        room_id: entry.room_id,
        section_id: entry.section_id,
        adjustment_label: entry.adjustment_label || '',
      })));
    if (entriesError) throw entriesError;
  }

  return version.id;
}