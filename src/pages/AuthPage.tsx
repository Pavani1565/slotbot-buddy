import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';

const AuthPage = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [collegePassword, setCollegePassword] = useState('');
  const [pendingJoin, setPendingJoin] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Verifies the college name + password server-side and links the
  // signed-in user's profile to that college. Returns the error (if any).
  const attemptJoinCollege = async (name: string, pass: string) => {
    const { error } = await (supabase as any).rpc('join_college', {
      _college_name: name.trim(),
      _password: pass,
    });
    return error;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    if (isLogin) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        toast({ title: 'Login failed', description: error.message, variant: 'destructive' });
      } else {
        // Existing users without a college are asked to join one first.
        const { data: prof } = await supabase
          .from('profiles')
          .select('college_id' as any)
          .eq('user_id', data.user.id)
          .maybeSingle();
        if ((prof as any)?.college_id) navigate('/role-select');
        else setPendingJoin(true);
      }
    } else {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) {
        toast({ title: 'Signup failed', description: error.message, variant: 'destructive' });
      } else {
        const joinError = await attemptJoinCollege(collegeName, collegePassword);
        if (joinError) {
          toast({ title: 'College not linked', description: 'College name or college password is incorrect — please retry.', variant: 'destructive' });
          setPendingJoin(true);
        } else {
          toast({ title: 'Account created!', description: 'Joined your college. Please select your role.' });
          navigate('/role-select');
        }
      }
    }
    setLoading(false);
  };

  const handleJoinCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const joinError = await attemptJoinCollege(collegeName, collegePassword);
    if (joinError) {
      toast({ title: 'Could not join college', description: 'Check the college name and college password.', variant: 'destructive' });
    } else {
      toast({ title: 'Joined college!' });
      navigate('/role-select');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-16 h-18 bg-card rounded-2xl card-shadow mx-auto mb-4 flex flex-col overflow-hidden">
            <div className="bg-primary h-5 flex items-center justify-center gap-3">
              <div className="w-1.5 h-3 bg-primary-foreground/80 rounded-full -mt-2" />
              <div className="w-1.5 h-3 bg-primary-foreground/80 rounded-full -mt-2" />
            </div>
            <div className="flex-1 flex items-center justify-center">
              <span className="text-lg font-bold text-foreground">📅</span>
            </div>
          </div>
          <h1 className="text-2xl font-bold text-foreground font-display">
            Timetable Management
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {isLogin ? 'Sign in to your account' : 'Create a new account'}
          </p>
        </div>

        {pendingJoin ? (
          <div className="bg-card rounded-xl p-6 card-shadow">
            <h2 className="font-display font-semibold text-foreground mb-1">Join Your College</h2>
            <p className="text-sm text-muted-foreground mb-4">
              Enter your college name and the college password shared by your administrator,
              so you only see your own college's timetables.
            </p>
            <form onSubmit={handleJoinCollege} className="space-y-4">
              <div>
                <Label htmlFor="joinCollegeName">College Name</Label>
                <Input
                  id="joinCollegeName"
                  value={collegeName}
                  onChange={e => setCollegeName(e.target.value)}
                  placeholder="e.g. ABC Engineering College"
                  required
                />
              </div>
              <div>
                <Label htmlFor="joinCollegePassword">College Password</Label>
                <Input
                  id="joinCollegePassword"
                  type="password"
                  value={collegePassword}
                  onChange={e => setCollegePassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Please wait...' : 'Join College'}
              </Button>
            </form>
            <div className="mt-4 text-center">
              <button onClick={() => navigate('/role-select')} className="text-sm text-muted-foreground hover:underline">
                Skip for now
              </button>
            </div>
          </div>
        ) : (
        <div className="bg-card rounded-xl p-6 card-shadow">
          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <>
                <div>
                  <Label htmlFor="fullName">Full Name</Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="Dr. Sharma"
                    required={!isLogin}
                  />
                </div>
                <div>
                  <Label htmlFor="collegeName">College Name</Label>
                  <Input
                    id="collegeName"
                    value={collegeName}
                    onChange={e => setCollegeName(e.target.value)}
                    placeholder="e.g. ABC Engineering College"
                    required={!isLogin}
                  />
                </div>
                <div>
                  <Label htmlFor="collegePassword">College Password</Label>
                  <Input
                    id="collegePassword"
                    type="password"
                    value={collegePassword}
                    onChange={e => setCollegePassword(e.target.value)}
                    placeholder="Password set by your college admin"
                    required={!isLogin}
                  />
                </div>
              </>
            )}
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@college.edu"
                required
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Please wait...' : isLogin ? 'Sign In' : 'Sign Up'}
            </Button>
          </form>

          <div className="mt-4 text-center">
            <button
              onClick={() => setIsLogin(!isLogin)}
              className="text-sm text-primary hover:underline"
            >
              {isLogin ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
            </button>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};

export default AuthPage;
