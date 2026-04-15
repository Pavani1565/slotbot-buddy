// =============================================
// VOICE NOTIFICATION MODULE
// Uses Web Speech API (speechSynthesis)
// Falls back to console log if not available
// =============================================

// Cache voices and ensure they're loaded
let cachedVoices: SpeechSynthesisVoice[] = [];

function loadVoices(): SpeechSynthesisVoice[] {
  if (cachedVoices.length > 0) return cachedVoices;
  if ('speechSynthesis' in window) {
    cachedVoices = window.speechSynthesis.getVoices();
  }
  return cachedVoices;
}

// Pre-load voices when available
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoices = window.speechSynthesis.getVoices();
  };
  // Trigger initial load
  loadVoices();
}

/**
 * Find a female English voice from available voices
 */
function getFemaleVoice(): SpeechSynthesisVoice | null {
  const voices = loadVoices();
  
  // Priority list of known female voice names
  const femaleNames = ['zira', 'samantha', 'karen', 'tessa', 'monica', 'victoria', 
    'female', 'fiona', 'veena', 'susan', 'heera', 'hazel', 'linda', 'catherine',
    'google uk english female', 'google us english', 'microsoft zira'];
  
  // Try to find a known female voice in English
  for (const name of femaleNames) {
    const match = voices.find(v => 
      v.lang.startsWith('en') && v.name.toLowerCase().includes(name)
    );
    if (match) return match;
  }
  
  // Fallback: any English voice
  return voices.find(v => v.lang.startsWith('en')) || voices[0] || null;
}

/**
 * Speak a message using browser's text-to-speech with a female voice
 */
export function speakNotification(message?: string) {
  const text = message || 
    "Attention please. The timetable has been updated. Kindly check your schedule.";

  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.pitch = 1.1; // Slightly higher pitch for feminine tone
    utterance.volume = 1;
    
    const voice = getFemaleVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = 'en-US';

    window.speechSynthesis.speak(utterance);
    return true;
  }
  
  console.log('[Voice Notification]:', text);
  return false;
}

/**
 * Play a simple alarm beep using AudioContext
 */
export function playAlarm() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.frequency.value = 800;
    osc.type = 'sine';
    gain.gain.value = 0.3;
    
    osc.start();
    
    // Beep pattern: beep-beep-beep
    setTimeout(() => { gain.gain.value = 0; }, 200);
    setTimeout(() => { gain.gain.value = 0.3; }, 400);
    setTimeout(() => { gain.gain.value = 0; }, 600);
    setTimeout(() => { gain.gain.value = 0.3; }, 800);
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 1000);
    
    return true;
  } catch {
    return false;
  }
}
