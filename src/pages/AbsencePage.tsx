import { useState, useEffect } from 'react';
import { getFaculty, addAbsence, uid } from '@/lib/store';
import { handleAbsence } from '@/lib/scheduler';
import { speakNotification, playAlarm } from '@/lib/notifications';
import { Faculty, DAYS } from '@/lib/types';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { UserX, Info } from 'lucide-react';

const AbsencePage = () => {
  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [selectedFaculty, setSelectedFaculty] = useState('');
  const [selectedDay, setSelectedDay] = useState(DAYS[0]);
  const [result, setResult] = useState<{ action: string; details: string } | null>(null);

  useEffect(() => setFaculty(getFaculty()), []);

  const handleMark = () => {
    if (!selectedFaculty) return;

    const res = handleAbsence(selectedFaculty, selectedDay);
    setResult(res);

    // Record absence
    addAbsence({
      id: uid(),
      facultyId: selectedFaculty,
      date: selectedDay,
      resolved: true,
      action: res.action,
      substituteFacultyId: res.substituteFacultyId,
    });

    // Voice alert about timetable change
    if (res.action !== 'free_hour' || res.details.includes('cancelled')) {
      playAlarm();
      setTimeout(() => speakNotification('Attention please. A faculty absence has been recorded. The timetable has been updated accordingly.'), 1200);
    }
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="Mark Faculty Absent" subtitle="Handle absence and auto-reschedule" />

        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Select Faculty</label>
              <div className="flex flex-wrap gap-2">
                {faculty.map(f => (
                  <button
                    key={f.id}
                    onClick={() => setSelectedFaculty(f.id)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      selectedFaculty === f.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Select Day</label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map(d => (
                  <button
                    key={d}
                    onClick={() => setSelectedDay(d)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      selectedDay === d ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <Button onClick={handleMark} disabled={!selectedFaculty} className="gap-2">
              <UserX className="w-4 h-4" /> Mark Absent
            </Button>
          </div>
        </div>

        {result && (
          <div className="bg-card rounded-xl p-6 card-shadow">
            <div className="flex items-center gap-2 mb-3">
              <Info className="w-5 h-5 text-primary" />
              <h3 className="font-display font-semibold text-foreground">Resolution</h3>
            </div>
            <p className="text-sm text-muted-foreground mb-1">
              Action: <span className="font-medium text-foreground capitalize">{result.action.replace('_', ' ')}</span>
            </p>
            <p className="text-sm text-muted-foreground">{result.details}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default AbsencePage;
