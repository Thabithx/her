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
    const now = ctx.currentTime + 0.015;

    // Lush, clearly audible rose-gold chime arpeggio (G5 - C6 - E6 - G6 - B6)
    const notes = [783.99, 1046.5, 1318.51, 1567.98, 1975.53];
    const master = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const compressor = ctx.createDynamicsCompressor();

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(5600, now);

    compressor.threshold.setValueAtTime(-14, now);
    compressor.knee.setValueAtTime(18, now);
    compressor.ratio.setValueAtTime(4, now);
    compressor.attack.setValueAtTime(0.005, now);
    compressor.release.setValueAtTime(0.25, now);

    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.62, now + 0.06);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);

    filter.connect(master);
    master.connect(compressor);
    compressor.connect(ctx.destination);

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const fifth = ctx.createOscillator();
      const shimmer = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      const fifthGain = ctx.createGain();
      const shimmerGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      fifth.type = 'sine';
      fifth.frequency.setValueAtTime(freq * 1.5, start);

      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(freq * 2, start);

      voiceGain.gain.setValueAtTime(0.0001, start);
      voiceGain.gain.linearRampToValueAtTime(0.46 - idx * 0.035, start + 0.02);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, start + 1.9);

      fifthGain.gain.setValueAtTime(0.0001, start);
      fifthGain.gain.linearRampToValueAtTime(0.11, start + 0.025);
      fifthGain.gain.exponentialRampToValueAtTime(0.0001, start + 1.2);

      shimmerGain.gain.setValueAtTime(0.0001, start);
      shimmerGain.gain.linearRampToValueAtTime(0.1, start + 0.015);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);

      osc.connect(voiceGain);
      fifth.connect(fifthGain);
      shimmer.connect(shimmerGain);
      voiceGain.connect(filter);
      fifthGain.connect(filter);
      shimmerGain.connect(filter);

      osc.start(start);
      fifth.start(start);
      shimmer.start(start);
      osc.stop(start + 2.0);
      fifth.stop(start + 1.3);
      shimmer.stop(start + 0.95);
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
