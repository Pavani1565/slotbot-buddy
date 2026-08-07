// =============================================
// All Timetables — master view of every section's
// timetable (generated or imported) with cross-section
// faculty/room clash highlighting.
// =============================================

import { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { CalendarClock, FileImage, FileText, Pencil, AlertTriangle } from 'lucide-react';
import { downloadElementAsPDF, downloadElementAsPNG } from '@/lib/downloadTimetable';
import SectionTimetableGrid, { GridEntry, GridColor } from '@/components/SectionTimetableGrid';
import { useAuth } from '@/hooks/useAuth';

const SUBJECT_COLORS: GridColor[] = [
  { bg: 'hsl(220, 72%, 50%, 0.12)', border: 'hsl(220, 72%, 50%, 0.35)', text: 'hsl(220, 72%, 40%)' },
  { bg: 'hsl(38, 92%, 55%, 0.12)', border: 'hsl(38, 92%, 55%, 0.35)', text: 'hsl(38, 70%, 35%)' },
  { bg: 'hsl(160, 60%, 45%, 0.12)', border: 'hsl(160, 60%, 45%, 0.35)', text: 'hsl(160, 60%, 30%)' },
  { bg: 'hsl(0, 72%, 55%, 0.12)', border: 'hsl(0, 72%, 55%, 0.35)', text: 'hsl(0, 60%, 40%)' },
  { bg: 'hsl(280, 60%, 55%, 0.12)', border: 'hsl(280, 60%, 55%, 0.35)', text: 'hsl(280, 50%, 40%)' },
  { bg: 'hsl(190, 70%, 45%, 0.12)', border: 'hsl(190, 70%, 45%, 0.35)', text: 'hsl(190, 60%, 30%)' },
  { bg: 'hsl(340, 65%, 50%, 0.12)', border: 'hsl(340, 65%, 50%, 0.35)', text: 'hsl(340, 55%, 38%)' },
  { bg: 'hsl(80, 55%, 45%, 0.12)', border: 'hsl(80, 55%, 45%, 0.35)', text: 'hsl(80, 50%, 30%)' },
  { bg: 'hsl(30, 80%, 50%, 0.12)', border: 'hsl(30, 80%, 50%, 0.35)', text: 'hsl(30, 65%, 35%)' },
  { bg: 'hsl(260, 50%, 60%, 0.12)', border: 'hsl(260, 50%, 60%, 0.35)', text: 'hsl(260, 45%, 40%)' },
  { bg: 'hsl(120, 40%, 45%, 0.12)', border: 'hsl(120, 40%, 45%, 0.35)', text: 'hsl(120, 40%, 30%)' },
  { bg: 'hsl(200, 75%, 50%, 0.12)', border: 'hsl(200, 75%, 50%, 0.35)', text: 'hsl(200, 65%, 35%)' },
];

interface College { id: string; name: string; code: string }
interface Branch { id: string; name: string; code: string; college_id: string | null }
interface Section { id: string; name: string; branch_id: string }
type EntryRow = GridEntry & { section_id: string };

const AllTimetablesPage = () => {
  const navigate = useNavigate();
  const { collegeId } = useAuth();
  const [colleges, setColleges] = useState<College[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [entries, setEntries] = useState<EntryRow[]>([]);
  const [subjects, setSubjects] = useState<Map<string, any>>(new Map());
  const [facultyMap, setFacultyMap] = useState<Map<string, any>>(new Map());
  const [roomMap, setRoomMap] = useState<Map<string, any>>(new Map());
  const [subjectColorMap, setSubjectColorMap] = useState<Map<string, number>>(new Map());
  const [selectedCollege, setSelectedCollege] = useState('');
  const [loading, setLoading] = useState(true);
  const gridRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      const [cRes, bRes, sRes, eRes, subRes, facRes, roomRes] = await Promise.all([
        supabase.from('colleges').select('*').order('name'),
        supabase.from('branches').select('*').order('name'),
        supabase.from('sections').select('*').order('name'),
        supabase.from('timetable_entries').select('*'),
        supabase.from('subjects').select('*'),
        supabase.from('faculty').select('*'),
        supabase.from('rooms').select('*'),
      ]);
      if (cRes.data) setColleges(cRes.data as College[]);
      if (bRes.data) setBranches(bRes.data as Branch[]);
      if (sRes.data) setSections(sRes.data as Section[]);
      if (eRes.data) setEntries(eRes.data as EntryRow[]);
      if (subRes.data) {
        setSubjects(new Map(subRes.data.map(s => [s.id, s])));
        const sorted = [...subRes.data].sort((a, b) => a.id.localeCompare(b.id));
        const cMap = new Map<string, number>();
        sorted.forEach((s, i) => cMap.set(s.id, i % SUBJECT_COLORS.length));
        setSubjectColorMap(cMap);
      }
      if (facRes.data) setFacultyMap(new Map(facRes.data.map(f => [f.id, f])));
      if (roomRes.data) setRoomMap(new Map(roomRes.data.map(r => [r.id, r])));
      setLoading(false);
    };
    fetchAll();
  }, []);

  // Sections visible under the chosen college filter
  const effectiveCollege = collegeId || selectedCollege;
  const visibleSections = sections.filter(sec => {
    if (!effectiveCollege) return true;
    const branch = branches.find(b => b.id === sec.branch_id);
    return branch?.college_id === effectiveCollege;
  });

  // Cross-section clash detection: same faculty OR same room booked in two
  // different sections at the same day + start time.
  const clashEntryIds = new Set<string>();
  const clashDescriptions: string[] = [];
  const bySlot = new Map<string, EntryRow[]>();
  entries.forEach(e => {
    const key = `${e.day}|${e.start_time}`;
    if (!bySlot.has(key)) bySlot.set(key, []);
    bySlot.get(key)!.push(e);
  });
  bySlot.forEach((list, key) => {
    const facultySections = new Map<string, Set<string>>();
    const roomSections = new Map<string, Set<string>>();
    list.forEach(e => {
      if (!facultySections.has(e.faculty_id)) facultySections.set(e.faculty_id, new Set());
      facultySections.get(e.faculty_id)!.add(e.section_id);
      if (!roomSections.has(e.room_id)) roomSections.set(e.room_id, new Set());
      roomSections.get(e.room_id)!.add(e.section_id);
    });
    facultySections.forEach((secs, fid) => {
      if (secs.size > 1) {
        list.filter(e => e.faculty_id === fid).forEach(e => clashEntryIds.add(e.id));
        const [day, start] = key.split('|');
        clashDescriptions.push(
          `Faculty ${facultyMap.get(fid)?.name || '?'} is booked in ${secs.size} sections on ${day} at ${start}`,
        );
      }
    });
    roomSections.forEach((secs, rid) => {
      if (secs.size > 1) {
        list.filter(e => e.room_id === rid).forEach(e => clashEntryIds.add(e.id));
        const [day, start] = key.split('|');
        clashDescriptions.push(
          `Room ${roomMap.get(rid)?.name || '?'} is double-booked on ${day} at ${start}`,
        );
      }
    });
  });

  const colorFor = (subjectId: string) => SUBJECT_COLORS[subjectColorMap.get(subjectId) ?? 0];
  const sectionLabel = (sec: Section) => {
    const branch = branches.find(b => b.id === sec.branch_id);
    return `${branch?.code || '?'} – ${sec.name}`;
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <PageHeader
          title="All Timetables"
          subtitle="Master view across sections — clashes highlighted in red"
          backTo="/dashboard"
        />

        {/* College filter */}
        <div className="bg-card rounded-xl p-4 card-shadow mb-4 flex flex-wrap items-center gap-3">
          {!collegeId && (
            <>
              <label className="text-sm text-muted-foreground">College:</label>
              <select value={selectedCollege} onChange={e => setSelectedCollege(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">All colleges</option>
                {colleges.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
              </select>
            </>
          )}
          <span className="text-xs text-muted-foreground ml-auto">
            {visibleSections.length} section{visibleSections.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Clash summary */}
        {clashDescriptions.length > 0 && (
          <div className="rounded-xl p-4 mb-4 border" style={{
            backgroundColor: 'hsl(0, 72%, 55%, 0.08)',
            borderColor: 'hsl(0, 72%, 55%, 0.4)',
          }}>
            <p className="text-sm font-semibold text-foreground flex items-center gap-2 mb-1">
              <AlertTriangle className="w-4 h-4" /> {clashDescriptions.length} cross-section clash(es) detected
            </p>
            <ul className="list-disc list-inside text-xs text-muted-foreground space-y-0.5">
              {clashDescriptions.slice(0, 10).map((d, i) => <li key={i}>{d}</li>)}
              {clashDescriptions.length > 10 && <li>…and {clashDescriptions.length - 10} more</li>}
            </ul>
          </div>
        )}

        {loading ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">Loading...</p>
          </div>
        ) : visibleSections.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">No sections found. Add branches & sections first.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {visibleSections.map(sec => {
              const secEntries = entries.filter(e => e.section_id === sec.id);
              return (
                <div key={sec.id}>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <h3 className="font-display font-semibold text-foreground">{sectionLabel(sec)}</h3>
                    <span className="text-xs text-muted-foreground">
                      {secEntries.length > 0 ? `${secEntries.length} classes` : 'No timetable yet'}
                    </span>
                    <div className="ml-auto flex gap-2">
                      {secEntries.length > 0 ? (
                        <>
                          <Button variant="outline" size="sm"
                            onClick={() => {
                              const el = gridRefs.current.get(sec.id);
                              if (el) downloadElementAsPDF(el, `timetable-${sectionLabel(sec)}`);
                            }}>
                            <FileText className="w-4 h-4 mr-1" /> PDF
                          </Button>
                          <Button variant="outline" size="sm"
                            onClick={() => {
                              const el = gridRefs.current.get(sec.id);
                              if (el) downloadElementAsPNG(el, `timetable-${sectionLabel(sec)}`);
                            }}>
                            <FileImage className="w-4 h-4 mr-1" /> Image
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => navigate('/timetable')}>
                            <Pencil className="w-4 h-4 mr-1" /> View / Edit
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" onClick={() => navigate('/generate')} className="gap-1">
                          <CalendarClock className="w-4 h-4" /> Generate Timetable
                        </Button>
                      )}
                    </div>
                  </div>
                  {secEntries.length > 0 ? (
                    <SectionTimetableGrid
                      entries={secEntries}
                      subjects={subjects}
                      facultyMap={facultyMap}
                      roomMap={roomMap}
                      colorFor={colorFor}
                      isClash={(entry) => clashEntryIds.has(entry.id)}
                      innerRef={(el) => {
                        if (el) gridRefs.current.set(sec.id, el);
                        else gridRefs.current.delete(sec.id);
                      }}
                    />
                  ) : (
                    <div className="bg-card rounded-xl p-6 card-shadow text-center">
                      <p className="text-sm text-muted-foreground">
                        No timetable for this section yet — generate one or import an existing timetable.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AllTimetablesPage;