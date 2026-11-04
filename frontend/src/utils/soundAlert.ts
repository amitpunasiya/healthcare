/**
 * Sound Alert Utility for CarePulse Provider Notifications
 * Uses the Web Audio API to synthesize a clean, pleasant two-tone healthcare chime.
 * Requires no external audio files, avoiding CORS, 404, or network latency issues.
 */

const SOUND_STORAGE_KEY = '@carepulse_sound_muted';

let audioCtx: (AudioContext | any) = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
};

/**
 * Checks if notification sound is muted by the provider.
 */
export const isSoundMuted = (): boolean => {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
};

/**
 * Updates the sound muted preference in localStorage.
 */
export const setSoundMuted = (muted: boolean): void => {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SOUND_STORAGE_KEY, muted ? 'true' : 'false');
};

/**
 * Toggles sound muted status and returns new value.
 */
export const toggleSoundMuted = (): boolean => {
  const next = !isSoundMuted();
  setSoundMuted(next);
  return next;
};

/**
 * Synthesizes and plays a pleasant 2-tone melodic chime:
 * Tone 1: 587.33 Hz (D5) for 150ms
 * Tone 2: 880.00 Hz (A5) for 350ms
 * Respects sound mute toggle and browser autoplay restrictions.
 */
export const playBookingAlertChime = (): void => {
  if (isSoundMuted()) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // First Tone: 587.33 Hz (D5)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now);

    gain1.gain.setValueAtTime(0, now);
    gain1.gain.linearRampToValueAtTime(0.25, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);

    osc1.start(now);
    osc1.stop(now + 0.18);

    // Second Tone: 880 Hz (A5) - higher harmonic chime
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880.0, now + 0.12);

    gain2.gain.setValueAtTime(0, now + 0.12);
    gain2.gain.linearRampToValueAtTime(0.3, now + 0.15);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc2.connect(gain2);
    gain2.connect(ctx.destination);

    osc2.start(now + 0.12);
    osc2.stop(now + 0.48);
  } catch (err) {
    // Gracefully handle browser autoplay or permissions blocking
    console.debug('[CarePulse Sound] Autoplay restriction or audio playback blocked:', err);
  }
};
