import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';

type AppRole = 'admin' | 'teacher' | 'student';

const roles: { role: AppRole; icon: string; title: string; desc: string }[] = [
  { role: 'admin', icon: '👨‍💼', title: 'Admin', desc: 'Manage all timetables, branches & faculty' },
  { role: 'teacher', icon: '👩‍🏫', title: 'Teacher', desc: 'View your assigned classes across branches' },
  { role: 'student', icon: '🎓', title: 'Student', desc: 'View your class timetable' },
];

const RoleSelectPage = () => {
  const { user, role: existingRole, setUserRole } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (existingRole) {
      navigateByRole(existingRole);
    }
  }, [existingRole]);

  const navigateByRole = (role: AppRole) => {
    if (role === 'admin') navigate('/dashboard');
    else if (role === 'teacher') navigate('/teacher');
    else navigate('/student');
  };

  const selectRole = async (role: AppRole) => {
    if (!user) return;
    setLoading(true);

    const { error } = await supabase
      .from('user_roles')
      .upsert({ user_id: user.id, role }, { onConflict: 'user_id' });

    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      setUserRole(role);
      navigateByRole(role);
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-lg text-center">
        <h1 className="text-3xl font-bold text-foreground font-display mb-2">
          Welcome! 👋
        </h1>
        <p className="text-muted-foreground mb-8">Select your role to continue</p>

        <div className="grid gap-4">
          {roles.map(r => (
            <button
              key={r.role}
              onClick={() => selectRole(r.role)}
              disabled={loading}
              className="bg-card rounded-xl p-6 card-shadow hover:card-hover-shadow transition-all duration-200 text-left flex items-center gap-4 border border-border hover:border-primary/30 group"
            >
              <span className="text-4xl group-hover:scale-110 transition-transform">{r.icon}</span>
              <div>
                <h3 className="text-lg font-bold text-foreground font-display">{r.title}</h3>
                <p className="text-sm text-muted-foreground">{r.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default RoleSelectPage;
