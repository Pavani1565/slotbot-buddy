import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

type AppRole = 'admin' | 'teacher' | 'student';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  role: AppRole | null;
  loading: boolean;
  signOut: () => Promise<void>;
  setUserRole: (role: AppRole | null) => void;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  role: null,
  loading: true,
  signOut: async () => {},
  setUserRole: () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchRole = async (userId: string) => {
    const { data } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();
    setRole(data?.role ?? null);
    setLoading(false);
  };

  useEffect(() => {
    // Track which user we've already fetched a role for, so we don't run
    // fetchRole twice on initial mount (onAuthStateChange fires INITIAL_SESSION
    // and getSession() also resolves). Double-fetching flips `loading`
    // true->false->true->false, causing every protected page to render twice.
    let lastFetchedUserId: string | null = null;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          if (lastFetchedUserId === session.user.id) return; // already fetched
          lastFetchedUserId = session.user.id;
          setLoading(true);
          setTimeout(() => fetchRole(session.user.id), 0);
        } else {
          lastFetchedUserId = null;
          setRole(null);
          setLoading(false);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        if (lastFetchedUserId === session.user.id) return;
        lastFetchedUserId = session.user.id;
        fetchRole(session.user.id);
      } else {
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setRole(null);
  };

  const setUserRole = (newRole: AppRole | null) => {
    setRole(newRole);
  };

  // Memoize the context value so consumers don't re-render on every
  // AuthProvider render (this was causing protected pages to mount twice
  // when getSession() resolved right after onAuthStateChange).
  const value = useMemo(
    () => ({ session, user, role, loading, signOut, setUserRole }),
    [session, user, role, loading]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
