import { useRef, useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Download, FileImage, FileText } from 'lucide-react';
import { downloadElementAsPDF, downloadElementAsPNG } from '@/lib/downloadTimetable';
import { buildDisplayDays, buildDisplaySlots } from '@/lib/timetableDisplay';
import { useAuth } from '@/hooks/useAuth';

const SUBJECT_COLORS = [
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

interface College { id: string; name: string; code: string; }
interface Branch { id: string; name: string; code: string; college_id?: string | null; }
interface Section { id: string; name: string; branch_id: string; }

const TimetablePage = () => {
  const { collegeId } = useAuth();
  const [colleges, setColleges] = useState<College[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedCollege, setSelectedCollege] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSection, setSelectedSection] = useState('');

  const [entries, setEntries] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<Map<string, any>>(new Map());
  const [facultyMap, setFacultyMap] = useState<Map<string, any>>(new Map());
  const [roomMap, setRoomMap] = useState<Map<string, any>>(new Map());
  const [subjectColorMap, setSubjectColorMap] = useState<Map<string, number>>(new Map());
  const [sectionSubjectIds, setSectionSubjectIds] = useState<Set<string>>(new Set());
  const timetableRef = useRef<HTMLDivElement>(null);

  const config = getSchoolConfig();
  const DAYS = buildDisplayDays(config.workingDays, entries);
  const slotDefs = buildDisplaySlots(generateSlotsFromConfig(config), entries);

  useEffect(() => {
    const fetchMeta = async () => {
      const [cRes, bRes, sRes, subRes, facRes, roomRes] = await Promise.all([
        supabase.from('colleges' as any).select('*').order('name'),
        supabase.from('branches').select('*').order('name'),
        supabase.from('sections').select('*').order('name'),
        supabase.from('subjects').select('*'),
        supabase.from('faculty').select('*'),
        supabase.from('rooms').select('*'),
      ]);
      if (cRes.data) setColleges(cRes.data as any);
      if (bRes.data) setBranches(bRes.data);
      if (sRes.data) setSections(sRes.data);
      if (subRes.data) {
        setSubjects(new Map(subRes.data.map(s => [s.id, s])));
        const sorted = [...subRes.data].sort((a, b) => a.id.localeCompare(b.id));
        const cMap = new Map<string, number>();
        sorted.forEach((s, i) => cMap.set(s.id, i % SUBJECT_COLORS.length));
        setSubjectColorMap(cMap);
      }
      if (facRes.data) setFacultyMap(new Map(facRes.data.map(f => [f.id, f])));
      if (roomRes.data) setRoomMap(new Map(roomRes.data.map(r => [r.id, r])));
    };
    fetchMeta();
  }, []);

  useEffect(() => {
    if (!selectedSection) { setEntries([]); return; }
    const fetchEntries = async () => {
      const [eRes, faRes] = await Promise.all([
        supabase.from('timetable_entries').select('*').eq('section_id', selectedSection),
        supabase.from('faculty_assignments').select('subject_id').eq('section_id', selectedSection),
      ]);
      setEntries(eRes.data || []);
      // Subjects allocated to this section come ONLY from faculty_assignments.
      // We deliberately do NOT fall back to timetable entries, because a stale
      // generation could otherwise pollute the legend with unrelated subjects.
      const ids = new Set<string>((faRes.data || []).map((r: any) => r.subject_id));
      setSectionSubjectIds(ids);
    };
    fetchEntries();
  }, [selectedSection]);

  // Multi-college separation: users who joined a college are locked to it.
  const effectiveCollege = collegeId || selectedCollege;
  const filteredBranches = effectiveCollege ? branches.filter(b => b.college_id === effectiveCollege) : branches;
  const filteredSections = sections.filter(s => s.branch_id === selectedBranch);

  const getEntry = (day: string, slotStart: string) => entries.find(e => e.day === day && e.start_time === slotStart);
  const getColor = (subjectId: string) => SUBJECT_COLORS[subjectColorMap.get(subjectId) ?? 0];

  const getDownloadLabel = () => {
    const branch = branches.find(b => b.id === selectedBranch);
    const section = sections.find(s => s.id === selectedSection);
    return `${branch?.code || 'Branch'}-${section?.name || 'Section'}`;
  };

  const handleDownloadPDF = () => timetableRef.current && downloadElementAsPDF(timetableRef.current, `timetable-${getDownloadLabel()}`);
  const handleDownloadPNG = () => timetableRef.current && downloadElementAsPNG(timetableRef.current, `timetable-${getDownloadLabel()}`);

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-start justify-between gap-3 mb-2">
          <PageHeader title="Weekly Timetable" subtitle={`${entries.length} classes scheduled`} backTo="/dashboard" />
          {selectedSection && entries.length > 0 && (
            <div className="flex flex-wrap gap-2 justify-end">
              <Button variant="outline" size="sm" onClick={handleDownloadPDF}>
                <FileText className="w-4 h-4 mr-1.5" /> PDF
              </Button>
              <Button variant="outline" size="sm" onClick={handleDownloadPNG}>
                <FileImage className="w-4 h-4 mr-1.5" /> Image
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.location.assign('/timetable/history')}>
                <Download className="w-4 h-4 mr-1.5" /> History
              </Button>
            </div>
          )}
        </div>

        {/* Branch/Section picker */}
        <div className="bg-card rounded-xl p-4 card-shadow mb-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {colleges.length > 0 && !collegeId && (
              <div>
                <label className="text-sm text-muted-foreground mb-1 block">College</label>
                <select value={selectedCollege}
                  onChange={e => { setSelectedCollege(e.target.value); setSelectedBranch(''); setSelectedSection(''); }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="">All colleges</option>
                  {colleges.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">Branch</label>
              <select value={selectedBranch}
                onChange={e => { setSelectedBranch(e.target.value); setSelectedSection(''); }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">Select branch...</option>
                {filteredBranches.map(b => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">Section</label>
              <select value={selectedSection}
                onChange={e => setSelectedSection(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                disabled={!selectedBranch}>
                <option value="">Select section...</option>
                {filteredSections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>
        </div>

        {!selectedSection ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">Select a branch and section to view the timetable.</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">No timetable generated for this section yet. Go to Generate Timetable first.</p>
          </div>
        ) : (
          <>
            {/* Legend */}
            <div className="bg-card rounded-xl p-4 card-shadow mb-4 flex flex-wrap gap-3">
              {Array.from(subjects.entries())
                .filter(([id]) => sectionSubjectIds.has(id))
                .map(([id, sub]) => {
                const color = getColor(id);
                return (
                  <div key={id} className="flex items-center gap-2 text-sm">
                    <span className="w-4 h-4 rounded border" style={{ backgroundColor: color.bg, borderColor: color.border }} />
                    <span className="text-foreground font-medium">{sub.code}</span>
                    <span className="text-muted-foreground">– {sub.name}</span>
                  </div>
                );
              })}
            </div>

            {/* Timetable grid */}
            <div ref={timetableRef} className="bg-card rounded-xl card-shadow overflow-x-auto">
              <table className="w-full min-w-[700px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className="p-3 text-left font-display text-sm text-muted-foreground w-28">Day</th>
                    {slotDefs.map((slot, i) => (
                      <th key={i} className="p-3 text-center font-display text-xs text-foreground">
                        {slot.start}<br />{slot.end}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map(day => (
                    <tr key={day} className="border-b border-border last:border-0">
                      <td className="p-3 text-sm font-semibold text-foreground whitespace-nowrap">{day}</td>
                      {slotDefs.map((slot, i) => {
                        const entry = getEntry(day, slot.start);
                        if (!entry) return <td key={i} className="p-2"><div className="h-16" /></td>;

                        const sub = subjects.get(entry.subject_id);
                        const fac = facultyMap.get(entry.faculty_id);
                        const room = roomMap.get(entry.room_id);
                        const color = getColor(entry.subject_id);

                        return (
                          <td key={i} className="p-2">
                            <div className="rounded-lg border p-2 h-16 flex flex-col justify-center"
                              style={{ backgroundColor: color.bg, borderColor: color.border, color: color.text }}>
                              <p className="font-semibold text-xs truncate">{sub?.name || '?'}</p>
                              <p className="text-[10px] opacity-75 truncate">{fac?.name || '?'}</p>
                              <p className="text-[10px] opacity-60 truncate">{room?.name || '?'}</p>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default TimetablePage;
