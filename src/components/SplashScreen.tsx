import { useEffect, useState } from 'react';

/**
 * Splash Screen Component
 * Shows animated timetable icon + title for 5 seconds
 * Then triggers onComplete callback to navigate to dashboard
 */
const SplashScreen = ({ onComplete }: { onComplete: () => void }) => {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const exitTimer = setTimeout(() => setExiting(true), 4500);
    const completeTimer = setTimeout(onComplete, 5000);
    return () => {
      clearTimeout(exitTimer);
      clearTimeout(completeTimer);
    };
  }, [onComplete]);

  return (
    <div className={`fixed inset-0 splash-gradient flex flex-col items-center justify-center z-50 transition-all duration-500 ${exiting ? 'animate-splash-exit' : ''}`}>
      {/* Animated calendar mascot */}
      <div className="animate-float mb-8 relative">
        {/* Pulse ring */}
        <div className="absolute inset-0 rounded-3xl bg-primary-foreground/20" style={{ animation: 'pulse-ring 2s ease-out infinite' }} />
        
        <div className="relative w-32 h-36 bg-card rounded-3xl card-shadow flex flex-col overflow-hidden">
          {/* Calendar header */}
          <div className="bg-primary h-10 flex items-center justify-center gap-6">
            <div className="w-2 h-5 bg-primary-foreground/80 rounded-full -mt-4" />
            <div className="w-2 h-5 bg-primary-foreground/80 rounded-full -mt-4" />
          </div>
          
          {/* Face */}
          <div className="flex-1 flex flex-col items-center justify-center px-3">
            {/* Eyes */}
            <div className="flex gap-4 mb-2">
              <div className="w-4 h-4 bg-foreground rounded-full relative">
                <div className="absolute top-0.5 right-0.5 w-1.5 h-1.5 bg-card rounded-full" />
              </div>
              <div className="w-4 h-4 bg-foreground rounded-full relative">
                <div className="absolute top-0.5 right-0.5 w-1.5 h-1.5 bg-card rounded-full" />
              </div>
            </div>
            {/* Smile */}
            <div className="w-8 h-4 border-b-[3px] border-foreground rounded-b-full" />
          </div>
          
          {/* Grid lines */}
          <div className="px-2 pb-2 grid grid-cols-3 gap-0.5">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-1.5 rounded-full bg-muted" />
            ))}
          </div>
        </div>
      </div>

      {/* Title */}
      <div className="text-center animate-fade-in-up">
        <h1 className="text-2xl md:text-4xl font-bold text-primary-foreground font-display mb-2">
          Dynamic Class & Lab
        </h1>
        <h2 className="text-xl md:text-3xl font-bold text-primary-foreground/90 font-display mb-4">
          Slotting Management System
        </h2>
        <p className="text-primary-foreground/70 text-sm font-body animate-fade-in-up" style={{ animationDelay: '0.3s' }}>
          with Voice Notification 🔊
        </p>
      </div>

      {/* Loading dots */}
      <div className="mt-10 flex gap-2">
        {[0, 1, 2].map(i => (
          <div
            key={i}
            className="w-2.5 h-2.5 rounded-full bg-primary-foreground/60"
            style={{
              animation: 'float 1.2s ease-in-out infinite',
              animationDelay: `${i * 0.2}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
};

export default SplashScreen;
