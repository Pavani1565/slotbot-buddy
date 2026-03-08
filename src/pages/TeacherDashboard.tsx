import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { getSchoolConfig, generateSlotsFromConfig } from '@/lib/store';

const SUBJECT_COLORS = [
  { bg: 'hsl(220, 72%, 50%, 0.12)', border: 'hsl(220, 72%, 50%, 0.35)', text: 'hsl(220, 72%, 40%)' },
  { bg: 'hsl(38, 92%, 55%, 0.12)', border: 'hsl(38, 92%, 55%, 0.35)', text: 'hsl(38, 70%, 35%)' },
  { bg: 'hsl(160, 60%, 45%, 0.12)', border: 'hsl(160, 60%, 45%, 0.35)', text: 'hsl(160, 60%, 30%)' },
  { bg: 'hsl(0, 72%, 55%, 0.12)', border: 'hsl(0, 72%, 55%, 0.35)', text: 'hsl(0, 60%, 40%)' },
  { bg: 'hsl(280, 60%, 55%, 0.12)', border: 'hsl(280, 60%, 55%, 0.35)', text: 'hsl(280, 50%, 40%)' },
  { bg: 'hsl(190, 70%, 45%, 0.12)', border: 'hsl(190, 70%, 45%, 0.35)', text: 'hsl(190, 60%, 30%)' },
];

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
  const { user, signOut, setUserRole } = useAuth();
  const navigate = useNavigate();

  const handleSwitchRole = () => {
    setUserRole(null);
    navigate('/role-select');
  };
  const [entries, setEntries] = useState<TeacherEntry[]>([]);
  const [facultyName, setFacultyName] = useState('');
  const [loading, setLoading] = useState(true);

  const config = getSchoolConfig();
  const DAYS = config.workingDays;
  const slotDefs = generateSlotsFromConfig(config);

  useEffect(() => {
    if (!user) return;

    const fetchTeacherSchedule = async () => {
      // Find faculty record linked to this user
      const { data: faculty } = await supabase
        .from('faculty')
        .select('id, name')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!faculty) {
        setLoading(false);
        return;
      }

      setFacultyName(faculty.name);

      // Fetch all timetable entries for this faculty
      const { data } = await supabase
        .from('timetable_entries')
        .select(`
          id, day, start_time, end_time,
          subjects:subject_id(code, name, color_index),
          rooms:room_id(name),
          sections:section_id(name, branches:branch_id(code))
        `)
        .eq('faculty_id', faculty.id);

      if (data) {
        const mapped = data.map((e: any) => ({
          id: e.id,
          day: e.day,
          start_time: e.start_time,
          end_time: e.end_time,
          subject: e.subjects,
          room: e.rooms,
          section: { name: e.sections?.name, branch: e.sections?.branches },
        }));
        setEntries(mapped);
      }
      setLoading(false);
    };

    fetchTeacherSchedule();
  }, [user]);

  const getEntry = (day: string, slotStart: string) =>
    entries.find(e => e.day === day && e.start_time === slotStart);

  const getColor = (colorIndex: number) => SUBJECT_COLORS[colorIndex % SUBJECT_COLORS.length];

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
            title={`My Schedule`}
            subtitle={facultyName ? `${facultyName} — ${entries.length} classes` : 'No faculty record linked'}
          />
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleSwitchRole}>Switch Role</Button>
            <Button variant="outline" onClick={signOut}>Sign Out</Button>
          </div>
        </div>

        {entries.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-4xl mb-4">👩‍🏫</p>
            <p className="text-muted-foreground">
              {facultyName
                ? 'No classes scheduled yet. Ask your admin to generate the timetable.'
                : 'Your account is not linked to any faculty record. Contact the admin.'}
            </p>
          </div>
        ) : (
          <div className="bg-card rounded-xl card-shadow overflow-x-auto">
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
