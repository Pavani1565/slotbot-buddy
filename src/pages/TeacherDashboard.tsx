import { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { CalendarClock, Edit, Eye, LogOut, ClipboardCheck, FileSpreadsheet, BarChart3, FileImage, FileText, RefreshCw } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';
import { downloadElementAsPDF, downloadElementAsPNG } from '@/lib/downloadTimetable';
import { buildDisplayDays, buildDisplaySlots } from '@/lib/timetableDisplay';

const SUBJECT_COLORS = [
  { bg: 'hsl(220, 72%, 50%, 0.12)', border: 'hsl(220, 72%, 50%, 0.35)', text: 'hsl(220, 72%, 40%)' },
  { bg: 'hsl(38, 92%, 55%, 0.12)', border: 'hsl(38, 92%, 55%, 0.35)', text: 'hsl(38, 70%, 35%)' },
  { bg: 'hsl(160, 60%, 45%, 0.12)', border: 'hsl(160, 60%, 45%, 0.35)', text: 'hsl(160, 60%, 30%)' },
  { bg: 'hsl(0, 72%, 55%, 0.12)', border: 'hsl(0, 72%, 55%, 0.35)', text: 'hsl(0, 60%, 40%)' },
  { bg: 'hsl(280, 60%, 55%, 0.12)', border: 'hsl(280, 60%, 55%, 0.35)', text: 'hsl(280, 50%, 40%)' },
  { bg: 'hsl(190, 70%, 45%, 0.12)', border: 'hsl(190, 70%, 45%, 0.35)', text: 'hsl(190, 60%, 30%)' },
];

type ViewMode = 'hub' | 'schedule';

interface TeacherEntry {
  id: string;
  day: string;
  start_time: string;
  end_time: string;
  subject: { code: string; name: string; color_index: number };
  room: { name: string };
  section: { name: string; branch: { code: string } };
}

const TeacherDashboard = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<ViewMode>('hub');
  const [entries, setEntries] = useState<TeacherEntry[]>([]);
  const [facultyName, setFacultyName] = useState('');
  const [loading, setLoading] = useState(true);
  const [unlinkedFaculty, setUnlinkedFaculty] = useState<{ id: string; name: string; department: string }[]>([]);
  const [linking, setLinking] = useState(false);
  const scheduleRef = useRef<HTMLDivElement>(null);

  const config = getSchoolConfig();
  const DAYS = buildDisplayDays(config.workingDays, entries);
  const slotDefs = buildDisplaySlots(generateSlotsFromConfig(config), entries.map(entry => ({ start_time: entry.start_time, end_time: entry.end_time })));

  const fetchSchedule = async () => {
    if (!user) return;
    setLoading(true);

    const { data: faculty } = await supabase
      .from('faculty')
      .select('id, name')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!faculty) {
      // Fetch unlinked faculty so teacher can self-link
      const { data: allFaculty } = await supabase
        .from('faculty')
        .select('id, name, department')
        .is('user_id', null);
      setUnlinkedFaculty(allFaculty || []);
      setLoading(false);
      return;
    }

    setFacultyName(faculty.name);
    setUnlinkedFaculty([]);

    const { data } = await supabase
      .from('timetable_entries')
      .select(`
        id, day, start_time, end_time,
        subjects:subject_id(code, name, color_index),
        rooms:room_id(name),
        sections:section_id(name, branches:branch_id(code))
      `)
      .eq('faculty_id', faculty.id)
      .order('day')
      .order('start_time');

    if (data) {
      const mapped = data.map((e: any) => ({
        id: e.id, day: e.day, start_time: e.start_time, end_time: e.end_time,
        subject: e.subjects, room: e.rooms,
        section: { name: e.sections?.name, branch: e.sections?.branches },
      }));
      setEntries(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchSchedule();
  }, [user]);

  // Re-fetch whenever the teacher opens the schedule view so newly
  // generated timetables show up without a full page reload.
  useEffect(() => {
    if (viewMode === 'schedule') fetchSchedule();
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== 'schedule' || !user) return;
    const channel = supabase
      .channel('teacher-schedule-refresh')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'timetable_entries' }, () => {
        fetchSchedule();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [viewMode, user]);

  const handleLinkFaculty = async (facultyId: string) => {
    if (!user) return;
    setLinking(true);
    await supabase.from('faculty').update({ user_id: user.id }).eq('id', facultyId);
    await fetchSchedule();
    setLinking(false);
  };

  const getEntry = (day: string, slotStart: string) =>
    entries.find(e => e.day === day && e.start_time === slotStart);

  const getColor = (colorIndex: number) => SUBJECT_COLORS[colorIndex % SUBJECT_COLORS.length];

  const downloadName = `my-schedule-${(facultyName || 'teacher').replace(/\s+/g, '_')}`;
  const handleDownloadPDF = () => scheduleRef.current && downloadElementAsPDF(scheduleRef.current, downloadName);
  const handleDownloadPNG = () => scheduleRef.current && downloadElementAsPNG(scheduleRef.current, downloadName);

  // Hub view - choose Edit or View
  if (viewMode === 'hub') {
    return (
      <div className="min-h-screen bg-background">
        <header className="bg-card border-b border-border px-6 py-5">
          <div className="max-w-5xl mx-auto flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
              <CalendarClock className="w-5 h-5 text-primary-foreground" />
            </div>
            <div className="flex-1">
              <h1 className="font-display font-bold text-lg text-foreground">Timetable Manager</h1>
              <p className="text-xs text-muted-foreground">Teacher Dashboard</p>
            </div>
            <Button variant="outline" size="sm" onClick={signOut}>
              <LogOut className="w-4 h-4 mr-1.5" /> Sign Out
            </Button>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-6 py-10">
          <h2 className="text-2xl font-display font-bold text-foreground mb-2">Welcome, Teacher! 👩‍🏫</h2>
          <p className="text-muted-foreground mb-8">What would you like to do?</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <button
              onClick={() => navigate('/dashboard')}
              className="bg-card rounded-xl p-6 card-shadow hover:card-hover-shadow transition-all duration-200 text-left flex flex-col items-center gap-3 border border-border hover:border-primary/30 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Edit className="w-7 h-7 text-primary" />
              </div>
              <div className="text-center">
                <h3 className="text-base font-bold text-foreground font-display">Edit Timetable</h3>
                <p className="text-xs text-muted-foreground mt-1">Manage faculty, subjects & generate</p>
              </div>
            </button>

            <button
              onClick={() => setViewMode('schedule')}
              className="bg-card rounded-xl p-6 card-shadow hover:card-hover-shadow transition-all duration-200 text-left flex flex-col items-center gap-3 border border-border hover:border-primary/30 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-secondary/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Eye className="w-7 h-7 text-secondary" />
              </div>
              <div className="text-center">
                <h3 className="text-base font-bold text-foreground font-display">View My Schedule</h3>
                <p className="text-xs text-muted-foreground mt-1">See your assigned classes</p>
              </div>
            </button>

            <button
              onClick={() => navigate('/attendance')}
              className="bg-card rounded-xl p-6 card-shadow hover:card-hover-shadow transition-all duration-200 text-left flex flex-col items-center gap-3 border border-border hover:border-primary/30 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-accent/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                <ClipboardCheck className="w-7 h-7 text-accent" />
              </div>
              <div className="text-center">
                <h3 className="text-base font-bold text-foreground font-display">Mark Attendance</h3>
                <p className="text-xs text-muted-foreground mt-1">Per-period attendance from timetable</p>
              </div>
            </button>

            <button
              onClick={() => navigate('/marks')}
              className="bg-card rounded-xl p-6 card-shadow hover:card-hover-shadow transition-all duration-200 text-left flex flex-col items-center gap-3 border border-border hover:border-primary/30 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                <FileSpreadsheet className="w-7 h-7 text-primary" />
              </div>
              <div className="text-center">
                <h3 className="text-base font-bold text-foreground font-display">Enter Marks</h3>
                <p className="text-xs text-muted-foreground mt-1">Internal, mid & semester exams</p>
              </div>
            </button>

            <button
              onClick={() => navigate('/reports')}
              className="bg-card rounded-xl p-6 card-shadow hover:card-hover-shadow transition-all duration-200 text-left flex flex-col items-center gap-3 border border-border hover:border-primary/30 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-secondary/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                <BarChart3 className="w-7 h-7 text-secondary" />
              </div>
              <div className="text-center">
                <h3 className="text-base font-bold text-foreground font-display">Reports</h3>
                <p className="text-xs text-muted-foreground mt-1">Attendance & marks analytics</p>
              </div>
            </button>
          </div>
        </main>
      </div>
    );
  }

  // Schedule view
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Loading your schedule...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <PageHeader
            title="My Schedule"
            subtitle={facultyName ? `${facultyName} — ${entries.length} classes` : 'No faculty record linked'}
          />
          <div className="flex gap-2">
            {facultyName && entries.length > 0 && (
              <>
                <Button variant="outline" onClick={handleDownloadPDF}>
                  <FileText className="w-4 h-4 mr-1.5" /> PDF
                </Button>
                <Button variant="outline" onClick={handleDownloadPNG}>
                  <FileImage className="w-4 h-4 mr-1.5" /> Image
                </Button>
              </>
            )}
            <Button variant="outline" onClick={fetchSchedule} title="Refresh schedule">
              <RefreshCw className="w-4 h-4 mr-1.5" /> Refresh
            </Button>
            <Button variant="outline" onClick={() => setViewMode('hub')}>Back</Button>
            <Button variant="outline" onClick={signOut}>Sign Out</Button>
          </div>
        </div>

        {!facultyName && unlinkedFaculty.length > 0 ? (
          <div className="bg-card rounded-xl p-8 card-shadow text-center">
            <p className="text-4xl mb-4">🔗</p>
            <p className="text-foreground font-semibold mb-2">Link Your Account</p>
            <p className="text-muted-foreground text-sm mb-4">Select your faculty profile to view your schedule:</p>
            <div className="grid gap-2 max-w-md mx-auto">
              {unlinkedFaculty.map(f => (
                <button
                  key={f.id}
                  disabled={linking}
                  onClick={() => handleLinkFaculty(f.id)}
                  className="bg-muted/50 hover:bg-primary/10 border border-border hover:border-primary/30 rounded-lg px-4 py-3 text-left transition-colors"
                >
                  <p className="font-medium text-foreground">{f.name}</p>
                  <p className="text-xs text-muted-foreground">{f.department}</p>
                </button>
              ))}
            </div>
          </div>
        ) : !facultyName ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-4xl mb-4">👩‍🏫</p>
            <p className="text-muted-foreground">No faculty records available. Add faculty from Edit mode first.</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-4xl mb-4">📅</p>
            <p className="text-muted-foreground">No classes scheduled yet. Generate the timetable first from Edit mode.</p>
          </div>
        ) : (
          <div ref={scheduleRef} className="bg-card rounded-xl card-shadow overflow-x-auto">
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
                      const color = getColor(entry.subject.color_index);
                      return (
                        <td key={i} className="p-2">
                          <div
                            className="rounded-lg border p-2 h-16 flex flex-col justify-center"
                            style={{ backgroundColor: color.bg, borderColor: color.border, color: color.text }}
                          >
                            <p className="font-semibold text-xs truncate">{entry.subject.code}</p>
                            <p className="text-[10px] opacity-75 truncate">
                              {entry.section.branch?.code}-{entry.section.name}
                            </p>
                            <p className="text-[10px] opacity-60 truncate">{entry.room.name}</p>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default TeacherDashboard;
