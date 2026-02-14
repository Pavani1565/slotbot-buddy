import { useState } from 'react';
import { generateTimetable } from '@/lib/scheduler';
import { detectChanges } from '@/lib/scheduler';
import { getTimetable, getPrevTimetable } from '@/lib/store';
import { speakNotification, playAlarm } from '@/lib/notifications';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { CalendarClock, Volume2, AlertTriangle, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const GeneratePage = () => {
  const [result, setResult] = useState<{ entries: number; conflicts: string[]; changes: string[] } | null>(null);
  const [generating, setGenerating] = useState(false);
  const navigate = useNavigate();

  const handleGenerate = () => {
    setGenerating(true);

    // Small delay for UX feedback
    setTimeout(() => {
      const prev = getTimetable();
      const { entries, conflicts } = generateTimetable();
      const current = getTimetable();
      const changes = detectChanges(prev, current);

      setResult({ entries: entries.length, conflicts, changes });

      // If timetable changed, trigger voice notification
      if (changes.length > 0 || prev.length === 0) {
        playAlarm();
        setTimeout(() => {
          speakNotification();
        }, 1200);
      }

      setGenerating(false);
    }, 800);
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="Generate Timetable" subtitle="Auto-schedule all classes using greedy algorithm" />

        <div className="bg-card rounded-xl p-8 card-shadow text-center mb-6">
          <CalendarClock className="w-16 h-16 text-primary mx-auto mb-4" />
          <p className="text-muted-foreground mb-6">
            This will automatically assign subjects to faculty, rooms, and time slots while avoiding clashes.
          </p>
          <Button onClick={handleGenerate} disabled={generating} size="lg" className="gap-2">
            {generating ? 'Generating...' : 'Generate Timetable'}
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className="bg-card rounded-xl p-6 card-shadow">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle className="w-5 h-5 text-accent" />
                <h3 className="font-display font-semibold text-foreground">Result</h3>
              </div>
              <p className="text-card-foreground">{result.entries} classes scheduled successfully.</p>
              {result.changes.length > 0 && (
                <div className="mt-3 flex items-center gap-2 text-secondary">
                  <Volume2 className="w-4 h-4" />
                  <p className="text-sm font-medium">Voice notification played — timetable updated!</p>
                </div>
              )}
              <Button variant="outline" className="mt-4" onClick={() => navigate('/timetable')}>
                View Timetable →
              </Button>
            </div>

            {result.conflicts.length > 0 && (
              <div className="bg-card rounded-xl p-6 card-shadow">
                <div className="flex items-center gap-2 mb-3">
                  <AlertTriangle className="w-5 h-5 text-secondary" />
                  <h3 className="font-display font-semibold text-foreground">Warnings</h3>
                </div>
                <ul className="space-y-1">
                  {result.conflicts.map((c, i) => (
                    <li key={i} className="text-sm text-muted-foreground">• {c}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default GeneratePage;
