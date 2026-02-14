// =============================================
// VOICE NOTIFICATION MODULE
// Uses Web Speech API (speechSynthesis)
// Falls back to console log if not available
// =============================================

/**
 * Speak a message using browser's text-to-speech
 * Announcement: "Attention please. The timetable has been updated. 
 * Kindly check your schedule."
 */
export function speakNotification(message?: string) {
  const text = message || 
    "Attention please. The timetable has been updated. Kindly check your schedule.";

  if ('speechSynthesis' in window) {
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.pitch = 1;
    utterance.volume = 1;
    
    // Try to use a pleasant voice
    const voices = window.speechSynthesis.getVoices();
    const englishVoice = voices.find(v => v.lang.startsWith('en') && v.name.includes('Female'))
      || voices.find(v => v.lang.startsWith('en'))
      || voices[0];
    
    if (englishVoice) utterance.voice = englishVoice;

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
