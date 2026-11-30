/**
 * Gentle, romantic Web Audio harmonic chime played once when the 2-second
 * eye-closure trigger completes. Zero external audio files required.
 */

let sharedCtx: AudioContext | null = null;
let chimeHasPlayed = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  return sharedCtx;
}

export function unlockChimeAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function playEyeTriggerChime(): void {
  if (chimeHasPlayed) return;
  chimeHasPlayed = true;

  const ctx = getAudioContext();
  if (!ctx) return;

  const schedule = () => {
    const now = ctx.currentTime + 0.02;

    // Warm, delicate rose-gold chime arpeggio (C6 - E6 - G6 - B6)
    const notes = [1046.5, 1318.51, 1567.98, 1975.53];
    const master = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3400, now);

    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.085, now + 0.08);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

    filter.connect(master);
    master.connect(ctx.destination);

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const shimmer = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      const shimmerGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(freq * 2, start);

      voiceGain.gain.setValueAtTime(0.0001, start);
      voiceGain.gain.linearRampToValueAtTime(0.32 - idx * 0.04, start + 0.025);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, start + 1.65);

      shimmerGain.gain.setValueAtTime(0.0001, start);
      shimmerGain.gain.linearRampToValueAtTime(0.045, start + 0.02);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);

      osc.connect(voiceGain);
      shimmer.connect(shimmerGain);
      voiceGain.connect(filter);
      shimmerGain.connect(filter);

      osc.start(start);
      shimmer.start(start);
      osc.stop(start + 1.75);
      shimmer.stop(start + 0.8);
    });
  };

  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(schedule)
      .catch(() => {});
  } else {
    schedule();
  }
}
