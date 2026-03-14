import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

export const ProtectedRoute = ({ children, allowedRoles }: { children: ReactNode; allowedRoles?: string[] }) => {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;
  if (!role) return <Navigate to="/role-select" replace />;
  
  // Teacher can access admin routes too (for edit mode)
  const effectiveRoles = allowedRoles?.includes('admin') 
    ? [...allowedRoles, 'teacher'] 
    : allowedRoles;
    
  if (effectiveRoles && !effectiveRoles.includes(role)) {
    if (role === 'teacher') return <Navigate to="/teacher" replace />;
    return <Navigate to="/student" replace />;
  }

  return <>{children}</>;
};
