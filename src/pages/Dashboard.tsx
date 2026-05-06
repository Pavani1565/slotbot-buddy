import { Users, BookOpen, Building, FlaskConical, CalendarClock, UserX, Table, Settings, ArrowLeft, LogOut, GitBranch, GraduationCap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import DashboardCard from '@/components/DashboardCard';
import { loadSampleData } from '@/lib/sampleData';

// Auto-seed example data once per browser. Idempotent — existing rows are skipped,
// so all add/edit/delete features continue to work normally afterwards.
const SEED_FLAG = 'sample_data_seeded_v1';

const Dashboard = () => {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (localStorage.getItem(SEED_FLAG)) return;
    loadSampleData()
      .then(() => localStorage.setItem(SEED_FLAG, '1'))
      .catch(() => { /* silent — user can still add data manually */ });
  }, []);

  const cards = [
    { title: 'School Settings', description: 'Days, hours & breaks', icon: Settings, to: '/settings', color: 'bg-muted' },
    { title: 'Branches & Classes', description: 'Manage branches & sections', icon: GitBranch, to: '/branches', color: 'bg-primary' },
    { title: 'Students Roster', description: 'Link accounts & view permissions', icon: GraduationCap, to: '/students', color: 'bg-secondary' },
    { title: 'Add Subjects', description: 'Define courses & labs', icon: BookOpen, to: '/subjects', color: 'bg-secondary' },
    { title: 'Add Faculty', description: 'Manage faculty members', icon: Users, to: '/faculty', color: 'bg-primary' },
    { title: 'Add Classrooms', description: 'Configure rooms', icon: Building, to: '/classrooms', color: 'bg-accent' },
    { title: 'Add Labs', description: 'Setup lab facilities', icon: FlaskConical, to: '/labs', color: 'bg-destructive' },
    { title: 'Generate Timetable', description: 'Auto-schedule classes', icon: CalendarClock, to: '/generate', color: 'bg-primary' },
    { title: 'Mark Absent', description: 'Handle faculty absence', icon: UserX, to: '/absence', color: 'bg-secondary' },
    { title: 'View Timetable', description: 'Weekly schedule view', icon: Table, to: '/timetable', color: 'bg-accent' },
  ];

  const handleSeed = async () => {
    if (seeding) return;
    const ok = window.confirm(
      'Load demo data?\n\nThis adds example branches, sections, subjects, faculty, rooms, students and exam types.\n\nIt will NOT delete or overwrite anything you already have — duplicates are skipped.'
    );
    if (!ok) return;
    setSeeding(true);
    try {
      const r = await loadSampleData();
      toast.success(
        `Sample data loaded — added ${r.branches} branches, ${r.sections} sections, ${r.subjects} subjects, ${r.faculty} faculty, ${r.rooms} rooms, ${r.students} students, ${r.examTypes} exam types.${r.skipped.length ? ` (${r.skipped.length} already existed — skipped)` : ''}`
      );
    } catch (e: any) {
      toast.error(`Failed to load sample data: ${e?.message || e}`);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border px-6 py-5">
        <div className="max-w-5xl mx-auto flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
            <CalendarClock className="w-5 h-5 text-primary-foreground" />
          </div>
          <div className="flex-1">
            <h1 className="font-display font-bold text-lg text-foreground">Timetable Manager</h1>
            <p className="text-xs text-muted-foreground">Dynamic Class & Lab Slotting System</p>
          </div>
          <button onClick={() => navigate('/teacher')} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-lg hover:bg-muted">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <button onClick={signOut} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-lg hover:bg-muted">
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">Edit Timetable</h2>
            <p className="text-muted-foreground">Select a module to get started</p>
          </div>
          <Button onClick={handleSeed} disabled={seeding} variant="outline" className="gap-2">
            {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {seeding ? 'Loading…' : 'Load Sample Data'}
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {cards.map(card => (
            <DashboardCard key={card.to} {...card} />
          ))}
        </div>

        <div className="mt-8 p-4 rounded-xl bg-muted/40 border border-border text-sm text-muted-foreground">
          <p className="font-medium text-foreground mb-1">💡 Tip for viva / first run</p>
          <p>Click <span className="font-medium text-foreground">Load Sample Data</span> to populate the system with example branches (CSE, ECE), sections, subjects (with linked theory–lab pairs), faculty (including a second lab teacher), rooms, 10 students, and exam types. After that go to <span className="font-medium text-foreground">Generate Timetable</span> to see it in action. Your existing data stays untouched.</p>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
