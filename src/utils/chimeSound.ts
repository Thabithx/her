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

/**
 * Beautiful magical burst sound when the glass heart is popped.
 * A deep sparkly "whomp" followed by a rising shimmer cascade.
 */
export function playHeartPopSound(): void {
  if (heartPopHasPlayed) return;
  heartPopHasPlayed = true;

  const ctx = getAudioContext();
  if (!ctx) return;

  const schedule = () => {
    const now = ctx.currentTime + 0.01;

    const master = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(20, now);
    compressor.ratio.setValueAtTime(5, now);
    compressor.attack.setValueAtTime(0.002, now);
    compressor.release.setValueAtTime(0.3, now);
    master.connect(compressor);
    compressor.connect(ctx.destination);

    // ── 1. Deep resonant "pop" thud (kick-like) ──────────────────────────────
    const kickOsc = ctx.createOscillator();
    const kickGain = ctx.createGain();
    kickOsc.type = 'sine';
    kickOsc.frequency.setValueAtTime(220, now);
    kickOsc.frequency.exponentialRampToValueAtTime(45, now + 0.14);
    kickGain.gain.setValueAtTime(0.0001, now);
    kickGain.gain.linearRampToValueAtTime(0.9, now + 0.012);
    kickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    kickOsc.connect(kickGain);
    kickGain.connect(master);
    kickOsc.start(now);
    kickOsc.stop(now + 0.42);

    // ── 2. Crackle/noise burst ──────────────────────────────────────────────
    const bufLen = Math.floor(ctx.sampleRate * 0.18);
    const noiseBuffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1);
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    const noiseBpf = ctx.createBiquadFilter();
    noiseBpf.type = 'bandpass';
    noiseBpf.frequency.setValueAtTime(1800, now);
    noiseBpf.Q.setValueAtTime(0.9, now);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.5, now + 0.01);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    noiseSource.connect(noiseBpf);
    noiseBpf.connect(noiseGain);
    noiseGain.connect(master);
    noiseSource.start(now);

    // ── 3. Magical shimmer cascade (rising arpeggio like petals flying) ──────
    const shimmerNotes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093];
    shimmerNotes.forEach((freq, idx) => {
      const t = now + 0.04 + idx * 0.055;
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const g = ctx.createGain();
      const hg = ctx.createGain();
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(6000 - idx * 200, t);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      harm.type = 'triangle';
      harm.frequency.setValueAtTime(freq * 2.01, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.38 - idx * 0.03, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1 - idx * 0.05);

      hg.gain.setValueAtTime(0.0001, t);
      hg.gain.linearRampToValueAtTime(0.08, t + 0.015);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

      osc.connect(g); harm.connect(hg);
      g.connect(lpf); hg.connect(lpf);
      lpf.connect(master);

      osc.start(t); harm.start(t);
      osc.stop(t + 1.2); harm.stop(t + 0.65);
    });

    // ── 4. Warm low bell sustain ─────────────────────────────────────────────
    const bellOsc = ctx.createOscillator();
    const bellGain = ctx.createGain();
    bellOsc.type = 'sine';
    bellOsc.frequency.setValueAtTime(261.63, now + 0.02); // C4
    bellGain.gain.setValueAtTime(0.0001, now + 0.02);
    bellGain.gain.linearRampToValueAtTime(0.28, now + 0.08);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
    bellOsc.connect(bellGain);
    bellGain.connect(master);
    bellOsc.start(now + 0.02);
    bellOsc.stop(now + 2.3);

    // master swell envelope
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.72, now + 0.03);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(schedule).catch(() => {});
  } else {
    schedule();
  }
}
