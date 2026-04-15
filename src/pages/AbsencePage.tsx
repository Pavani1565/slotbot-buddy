import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getSchoolConfig } from '@/lib/store';
import { speakNotification, playAlarm } from '@/lib/notifications';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { UserX, Info, RotateCcw, History } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import {
  buildFacultyAvailabilityMap,
  buildFacultySectionMap,
  buildFacultySubjectMap,
  getEligibleFacultyForSection,
  getQualifiedFaculty,
  isFacultyAvailableAtSlot,
  isFacultyBusyAtSlot,
} from '@/lib/timetable-helpers';

interface FacultyRow { id: string; name: string; department: string; }
interface AbsenceRow { id: string; faculty_id: string; absence_date: string; action: string; details: string; resolved: boolean; substitute_faculty_id: string | null; }
interface SubjectRow { id: string; linked_subject_id: string | null; }

const AbsencePage = () => {
  const config = getSchoolConfig();
  const DAYS = config.workingDays;

  const [faculty, setFaculty] = useState<FacultyRow[]>([]);
  const [absences, setAbsences] = useState<AbsenceRow[]>([]);
  const [selectedFaculty, setSelectedFaculty] = useState('');
  const [selectedDay, setSelectedDay] = useState(DAYS[0]);
  const [result, setResult] = useState<{ action: string; details: string } | null>(null);
  const [processing, setProcessing] = useState(false);

  const fetchData = async () => {
    const [facRes, absRes] = await Promise.all([
      supabase.from('faculty').select('id, name, department').order('name'),
      supabase.from('absences').select('*').order('created_at', { ascending: false }).limit(20),
    ]);
    if (facRes.data) setFaculty(facRes.data);
    if (absRes.data) setAbsences(absRes.data as any);
  };

  useEffect(() => { fetchData(); }, []);

  const handleMarkAbsent = async () => {
    if (!selectedFaculty) return;
    setProcessing(true);
    setResult(null);

    try {
      // Find affected timetable entries for this faculty on the selected day
      const { data: affected } = await supabase.from('timetable_entries')
        .select('*').eq('faculty_id', selectedFaculty).eq('day', selectedDay);

      if (!affected || affected.length === 0) {
        const res = { action: 'free_hour', details: 'Faculty has no classes on this day.' };
        setResult(res);
        await supabase.from('absences').insert({
          faculty_id: selectedFaculty,
          absence_date: new Date().toISOString().split('T')[0],
          action: 'free_hour',
          details: res.details,
          resolved: true,
        } as any);
        setProcessing(false);
        fetchData();
        return;
      }

      // Backup original entries before modifying
      const backupRows = affected.map(e => ({
        original_entry_id: e.id,
        day: e.day,
        start_time: e.start_time,
        end_time: e.end_time,
        subject_id: e.subject_id,
        faculty_id: e.faculty_id,
        room_id: e.room_id,
        section_id: e.section_id,
      }));

      // Get faculty assignments and availability to find substitutes
      const [allFacSubsRes, allEntriesRes, allFacultyRes, allFacAvailRes, allFacSectionsRes, allSubjectsRes] = await Promise.all([
        supabase.from('faculty_subjects').select('*'),
        supabase.from('timetable_entries').select('*'),
        supabase.from('faculty').select('*'),
        supabase.from('faculty_availability').select('*'),
        supabase.from('faculty_sections').select('faculty_id, section_id'),
        supabase.from('subjects').select('id, linked_subject_id'),
      ]);

      const allEntries = allEntriesRes.data || [];
      const allFaculty = (allFacultyRes.data || []) as any[];
      const facSubMap = buildFacultySubjectMap((allFacSubsRes.data || []) as any[]);
      const facAvailMap = buildFacultyAvailabilityMap((allFacAvailRes.data || []) as any[]);
      const facSectionMap = buildFacultySectionMap((allFacSectionsRes.data || []) as any[]);
      const subjects = (allSubjectsRes.data || []) as SubjectRow[];
      const relatedSubjectMap = new Map<string, Set<string>>();

      subjects.forEach((subject) => {
        if (!relatedSubjectMap.has(subject.id)) {
          relatedSubjectMap.set(subject.id, new Set([subject.id]));
        }

        if (subject.linked_subject_id) {
          relatedSubjectMap.get(subject.id)?.add(subject.linked_subject_id);

          if (!relatedSubjectMap.has(subject.linked_subject_id)) {
            relatedSubjectMap.set(subject.linked_subject_id, new Set([subject.linked_subject_id]));
          }

          relatedSubjectMap.get(subject.linked_subject_id)?.add(subject.id);
        }
      });

      let substitutedCount = 0;
      let freedCount = 0;
      const details: string[] = [];

      for (const entry of affected) {
        const relatedSubjectIds = Array.from(relatedSubjectMap.get(entry.subject_id) || new Set([entry.subject_id]));

        const sameSectionCandidates = getEligibleFacultyForSection({
          faculty: allFaculty,
          facultySectionMap: facSectionMap,
          facultySubjectMap: facSubMap,
          sectionId: entry.section_id,
          subjectIds: relatedSubjectIds,
        });

        const crossSectionCandidates = getQualifiedFaculty({
          faculty: allFaculty,
          facultySubjectMap: facSubMap,
          subjectIds: relatedSubjectIds,
          excludeFacultyId: selectedFaculty,
        });

        const candidatePool = [...sameSectionCandidates, ...crossSectionCandidates].filter(
          (candidate, index, arr) => arr.findIndex((item) => item.id === candidate.id) === index
        );

        const substitute = candidatePool.find((candidate: any) => {
          if (candidate.id === selectedFaculty) return false;
          if (!isFacultyAvailableAtSlot(candidate, entry.day, entry.start_time, facAvailMap)) return false;

          return !isFacultyBusyAtSlot(allEntries as any[], candidate.id, entry.day, entry.start_time, entry.id);
        });

        if (substitute) {
          // Update the entry with substitute
          await supabase.from('timetable_entries')
            .update({ faculty_id: (substitute as any).id })
            .eq('id', entry.id);
          substitutedCount++;
          details.push(`${entry.start_time}: ${(substitute as any).name} substitutes`);
        } else {
          freedCount++;
          details.push(`${entry.start_time}: No qualified substitute available, marked as free hour`);
        }
      }

      // Create absence record
      const absenceData: any = {
        faculty_id: selectedFaculty,
        absence_date: new Date().toISOString().split('T')[0],
        action: substitutedCount > 0 ? 'substituted' : 'free_hour',
        details: details.join('; '),
        resolved: true,
      };
      const { data: absenceRecord } = await supabase.from('absences').insert(absenceData).select().single();

      // Save backup with absence_id
      if (absenceRecord) {
        await supabase.from('timetable_backup').insert(
          backupRows.map(b => ({ ...b, absence_id: (absenceRecord as any).id }))
        );
      }

      const actionText = substitutedCount > 0
        ? `${substitutedCount} class(es) substituted, ${freedCount} free hour(s)`
        : `${freedCount} class(es) marked as free hours`;

      setResult({ action: substitutedCount > 0 ? 'substituted' : 'free_hour', details: actionText + '\n' + details.join('\n') });

      // Voice notification
      playAlarm();
      setTimeout(() => {
        const facName = faculty.find(f => f.id === selectedFaculty)?.name || 'Faculty';
        speakNotification(`Attention please. ${facName} is absent today. The timetable for ${selectedDay} has been adjusted. ${actionText}.`);
      }, 1100);

    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }

    setProcessing(false);
    fetchData();
  };

  const handleRestore = async (absenceId: string) => {
    try {
      // Fetch backup entries for this absence
      const { data: backups } = await supabase.from('timetable_backup')
        .select('*').eq('absence_id', absenceId);

      if (!backups || backups.length === 0) {
        toast({ title: 'No backup found', variant: 'destructive' });
        return;
      }

      // Restore each entry
      for (const backup of backups as any[]) {
        await supabase.from('timetable_entries')
          .update({
            faculty_id: backup.faculty_id,
            subject_id: backup.subject_id,
            room_id: backup.room_id,
          })
          .eq('id', backup.original_entry_id);
      }

      // Clean up
      await supabase.from('timetable_backup').delete().eq('absence_id', absenceId);
      await supabase.from('absences').delete().eq('id', absenceId);

      toast({ title: 'Timetable restored', description: 'Original schedule has been restored.' });

      playAlarm();
      setTimeout(() => speakNotification('The original timetable has been restored successfully.'), 1100);

      fetchData();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="Mark Faculty Absent" subtitle="Handle absence with auto-substitution & restore" backTo="/dashboard" />

        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Select Faculty</label>
              <div className="flex flex-wrap gap-2">
                {faculty.map(f => (
                  <button key={f.id} onClick={() => setSelectedFaculty(f.id)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      selectedFaculty === f.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}>
                    {f.name}
                  </button>
                ))}
                {faculty.length === 0 && <p className="text-sm text-muted-foreground">No faculty found. Add faculty first.</p>}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Select Day</label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map(d => (
                  <button key={d} onClick={() => setSelectedDay(d)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      selectedDay === d ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}>
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <Button onClick={handleMarkAbsent} disabled={!selectedFaculty || processing} className="gap-2">
              <UserX className="w-4 h-4" /> {processing ? 'Processing...' : 'Mark Absent & Adjust Timetable'}
            </Button>
          </div>
        </div>

        {result && (
          <div className="bg-card rounded-xl p-6 card-shadow mb-6">
            <div className="flex items-center gap-2 mb-3">
              <Info className="w-5 h-5 text-primary" />
              <h3 className="font-display font-semibold text-foreground">Resolution</h3>
            </div>
            <p className="text-sm text-muted-foreground mb-1">
              Action: <span className="font-medium text-foreground capitalize">{result.action.replace('_', ' ')}</span>
            </p>
            <pre className="text-sm text-muted-foreground whitespace-pre-wrap">{result.details}</pre>
          </div>
        )}

        {/* Recent absences with restore option */}
        {absences.length > 0 && (
          <div className="bg-card rounded-xl p-6 card-shadow">
            <div className="flex items-center gap-2 mb-4">
              <History className="w-5 h-5 text-muted-foreground" />
              <h3 className="font-display font-semibold text-foreground">Recent Absences</h3>
            </div>
            <div className="space-y-3">
              {absences.map(a => {
                const fac = faculty.find(f => f.id === a.faculty_id);
                return (
                  <div key={a.id} className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div>
                      <p className="text-sm font-medium text-foreground">{fac?.name || 'Unknown'}</p>
                      <p className="text-xs text-muted-foreground">{a.absence_date} • {a.action.replace('_', ' ')}</p>
                    </div>
                    <Button variant="outline" size="sm" className="gap-1" onClick={() => handleRestore(a.id)}>
                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AbsencePage;
