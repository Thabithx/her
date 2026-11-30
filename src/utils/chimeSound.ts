/**
 * Gentle, romantic Web Audio harmonic chime played once when the 2-second
 * eye-closure trigger completes. Zero external audio files required.
 */

let sharedCtx: AudioContext | null = null;
let chimeHasPlayed = false;
let heartPopHasPlayed = false;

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
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  // Play 1-sample silent buffer to unlock iOS Safari hardware audio pipeline
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // ignore
  }
}

/**
 * Haptic vibration feedback for mobile devices
 */
export function triggerHapticFeedback(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      // Crisp satisfying tactile double-tap: snappy pop then soft release
      navigator.vibrate([35, 25, 45]);
    } catch {
      // ignore
    }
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

/**
 * Crisp, juicy, deeply satisfying tactile pop sound with instant haptic vibration.
 * Like a champagne cork / crystal bubble burst: snappy attack, rounded cavity pop,
 * and a delicate fairy-dust sparkle tail.
 */
export function playHeartPopSound(): void {
  // Always trigger haptic vibration immediately on touch
  triggerHapticFeedback();

  if (heartPopHasPlayed) return;
  heartPopHasPlayed = true;

  const ctx = getAudioContext();
  if (!ctx) return;

  const schedule = () => {
    const now = ctx.currentTime + 0.004;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.88, now + 0.003);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    master.connect(ctx.destination);

    // ── 1. Snappy tactile click transient (high-frequency tactile edge) ──────
    const clickLen = Math.floor(ctx.sampleRate * 0.008);
    const clickBuffer = ctx.createBuffer(1, clickLen, ctx.sampleRate);
    const clickData = clickBuffer.getChannelData(0);
    for (let i = 0; i < clickLen; i++) {
      clickData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (clickLen * 0.28));
    }
    const clickSource = ctx.createBufferSource();
    clickSource.buffer = clickBuffer;
    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'highpass';
    clickFilter.frequency.setValueAtTime(2800, now);
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.42, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.008);
    clickSource.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(master);
    clickSource.start(now);

    // ── 2. Primary juicy pop bubble sweep (720Hz -> 140Hz) ───────────────────
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(720, now);
    popOsc.frequency.exponentialRampToValueAtTime(140, now + 0.052);
    popGain.gain.setValueAtTime(0.0001, now);
    popGain.gain.linearRampToValueAtTime(0.92, now + 0.0025);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    popOsc.connect(popGain);
    popGain.connect(master);
    popOsc.start(now);
    popOsc.stop(now + 0.08);

    // ── 3. Cavity body warmth (adds round acoustic punch) ────────────────────
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(1100, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(240, now + 0.038);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.38, now + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(master);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.06);

    // ── 4. Subtle sub-thump (tactile chest/phone sensation) ───────────────────
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(140, now);
    subOsc.frequency.exponentialRampToValueAtTime(52, now + 0.045);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.48, now + 0.003);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    subOsc.connect(subGain);
    subGain.connect(master);
    subOsc.start(now);
    subOsc.stop(now + 0.055);

    // ── 5. Delicate crystal sparkle tail (subtle romantic fairy dust) ────────
    const sparkles = [1567.98, 2349.32]; // G6, D7
    sparkles.forEach((freq, idx) => {
      const spStart = now + 0.02 + idx * 0.025;
      const spOsc = ctx.createOscillator();
      const spGain = ctx.createGain();
      spOsc.type = 'sine';
      spOsc.frequency.setValueAtTime(freq, spStart);
      spGain.gain.setValueAtTime(0.0001, spStart);
      spGain.gain.linearRampToValueAtTime(0.12, spStart + 0.01);
      spGain.gain.exponentialRampToValueAtTime(0.0001, spStart + 0.22);
      spOsc.connect(spGain);
      spGain.connect(master);
      spOsc.start(spStart);
      spOsc.stop(spStart + 0.24);
    });
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(schedule).catch(() => {});
  } else {
    schedule();
  }
}
