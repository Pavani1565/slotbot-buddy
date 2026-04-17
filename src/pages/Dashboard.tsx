import { Users, BookOpen, Building, FlaskConical, CalendarClock, UserX, Table, Settings, ArrowLeft, LogOut, GitBranch, GraduationCap, ClipboardCheck, FileSpreadsheet, BarChart3 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import DashboardCard from '@/components/DashboardCard';

const Dashboard = () => {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const cards = [
    { title: 'School Settings', description: 'Days, hours & breaks', icon: Settings, to: '/settings', color: 'bg-muted' },
    { title: 'Branches & Classes', description: 'Manage branches & sections', icon: GitBranch, to: '/branches', color: 'bg-primary' },
    { title: 'Add Faculty', description: 'Manage faculty members', icon: Users, to: '/faculty', color: 'bg-primary' },
    { title: 'Add Subjects', description: 'Define courses & labs', icon: BookOpen, to: '/subjects', color: 'bg-secondary' },
    { title: 'Add Classrooms', description: 'Configure rooms', icon: Building, to: '/classrooms', color: 'bg-accent' },
    { title: 'Add Labs', description: 'Setup lab facilities', icon: FlaskConical, to: '/labs', color: 'bg-destructive' },
    { title: 'Generate Timetable', description: 'Auto-schedule classes', icon: CalendarClock, to: '/generate', color: 'bg-primary' },
    { title: 'Mark Absent', description: 'Handle faculty absence', icon: UserX, to: '/absence', color: 'bg-secondary' },
    { title: 'View Timetable', description: 'Weekly schedule view', icon: Table, to: '/timetable', color: 'bg-accent' },
    { title: 'Students Roster', description: 'Manage students per section', icon: GraduationCap, to: '/students', color: 'bg-primary' },
    { title: 'Attendance', description: 'Mark per-period attendance', icon: ClipboardCheck, to: '/attendance', color: 'bg-secondary' },
    { title: 'Marks Entry', description: 'Internals, mid & semester', icon: FileSpreadsheet, to: '/marks', color: 'bg-accent' },
    { title: 'Reports', description: 'Attendance & marks analytics', icon: BarChart3, to: '/reports', color: 'bg-primary' },
  ];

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
        <h2 className="text-2xl font-display font-bold text-foreground mb-2">Edit Timetable</h2>
        <p className="text-muted-foreground mb-8">Select a module to get started</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {cards.map(card => (
            <DashboardCard key={card.to} {...card} />
          ))}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
