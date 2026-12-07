import { createSeededRng } from './random.js';

export function createAudioEngine(seed = 101) {
  const rng = createSeededRng(seed);
  let ctx = null;
  let muted = false;
  let noiseBuffer = null;

  function ensureContext() {
    if (muted) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!noiseBuffer && ctx) {
      const len = Math.floor(ctx.sampleRate * 1.5);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = rng.next() * 2 - 1;
      }
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function playTone(freqStart, freqEnd, duration, type = 'sine', gainPeak = 0.14, delay = 0) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playWhistle(style = 'start') {
    const audio = ensureContext();
    if (!audio) return;
    if (style === 'start') {
      playTone(2780, 2920, 0.14, 'triangle', 0.12, 0);
      playTone(2860, 2650, 0.24, 'triangle', 0.13, 0.18);
    } else if (style === 'goal') {
      playTone(2950, 2720, 0.34, 'triangle', 0.14, 0);
    } else {
      playTone(2840, 2780, 0.18, 'triangle', 0.13, 0);
      playTone(2840, 2780, 0.18, 'triangle', 0.13, 0.23);
      playTone(2900, 2580, 0.45, 'triangle', 0.15, 0.48);
    }
  }

  function playKick(powerRatio = 0.7) {
    const audio = ensureContext();
    if (!audio) return;
    const strength = Math.max(0.25, Math.min(1, powerRatio));
    playTone(170 + 70 * strength, 48, 0.13, 'sine', 0.2 * strength, 0);
    if (noiseBuffer) {
      const now = audio.currentTime;
      const src = audio.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = audio.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(650 + 600 * strength, now);
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.14 * strength, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(audio.destination);
      src.start(now);
      src.stop(now + 0.1);
    }
  }

  function playPass() {
    playTone(220, 95, 0.08, 'sine', 0.12, 0);
  }

  function playPostClang() {
    playTone(760, 520, 0.28, 'triangle', 0.15, 0);
    playTone(1140, 880, 0.22, 'sine', 0.08, 0);
  }

  function playCrowdRoar() {
    const audio = ensureContext();
    if (!audio || !noiseBuffer) return;
    const now = audio.currentTime;
    const src = audio.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.linearRampToValueAtTime(980, now + 0.35);
    filter.Q.value = 1.2;

    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    src.start(now);
    src.stop(now + 1.4);

    playTone(392, 523.25, 0.22, 'triangle', 0.07, 0.05);
    playTone(523.25, 659.25, 0.28, 'triangle', 0.07, 0.16);
  }

  function playClick() {
    playTone(620, 480, 0.055, 'sine', 0.08, 0);
  }

  function toggleMute() {
    muted = !muted;
    if (!muted) {
      unlock();
      playClick();
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return {
    unlock,
    playWhistle,
    playKick,
    playPass,
    playPostClang,
    playCrowdRoar,
    playClick,
    toggleMute,
    isMuted,
  };
}
