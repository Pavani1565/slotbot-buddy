import { Users, BookOpen, Building, FlaskConical, CalendarClock, UserX, Table, Settings } from 'lucide-react';
import DashboardCard from '@/components/DashboardCard';

/**
 * Dashboard Page
 * Main navigation hub with icon cards for all modules
 */
const Dashboard = () => {
  const cards = [
    { title: 'School Settings', description: 'Days, hours & breaks', icon: Settings, to: '/settings', color: 'bg-muted' },
    { title: 'Add Faculty', description: 'Manage faculty members', icon: Users, to: '/faculty', color: 'bg-primary' },
    { title: 'Add Subjects', description: 'Define courses & labs', icon: BookOpen, to: '/subjects', color: 'bg-secondary' },
    { title: 'Add Classrooms', description: 'Configure rooms', icon: Building, to: '/classrooms', color: 'bg-accent' },
    { title: 'Add Labs', description: 'Setup lab facilities', icon: FlaskConical, to: '/labs', color: 'bg-destructive' },
    { title: 'Generate Timetable', description: 'Auto-schedule classes', icon: CalendarClock, to: '/generate', color: 'bg-primary' },
    { title: 'Mark Absent', description: 'Handle faculty absence', icon: UserX, to: '/absence', color: 'bg-secondary' },
    { title: 'View Timetable', description: 'Weekly schedule view', icon: Table, to: '/timetable', color: 'bg-accent' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border px-6 py-5">
        <div className="max-w-5xl mx-auto flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
            <CalendarClock className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-display font-bold text-lg text-foreground">Timetable Manager</h1>
            <p className="text-xs text-muted-foreground">Dynamic Class & Lab Slotting System</p>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10">
        <h2 className="text-2xl font-display font-bold text-foreground mb-2">Dashboard</h2>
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
