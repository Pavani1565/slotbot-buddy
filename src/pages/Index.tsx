import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import SplashScreen from '@/components/SplashScreen';
import { initializeDefaults } from '@/lib/store';

/**
 * Index Page
 * Shows splash screen first, then redirects to dashboard
 */
const Index = () => {
  const [showSplash, setShowSplash] = useState(true);
  const navigate = useNavigate();

  const handleSplashComplete = useCallback(() => {
    initializeDefaults();
    setShowSplash(false);
    navigate('/dashboard');
  }, [navigate]);

  if (showSplash) {
    return <SplashScreen onComplete={handleSplashComplete} />;
  }

  return null;
};

export default Index;
