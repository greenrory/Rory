// Tiny Web Audio synth. Nothing is created until the player interacts (unlock()).

export type Cue = 'start' | 'tick' | 'submit' | 'miss' | 'nope' | 'reveal' | 'descend' | 'finish' | 'click';

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      context = new Ctor();
    } catch {
      return null;
    }
  }
  return context;
}

/** Call from a click or key handler so browsers allow playback. */
export function unlockAudio() {
  const ctx = audio();
  if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
}

function tone(ctx: AudioContext, freq: number, start: number, duration: number, type: OscillatorType, volume = 0.06) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function sweep(ctx: AudioContext, from: number, to: number, start: number, duration: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + duration);
  gain.gain.setValueAtTime(0.05, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** Plays a cue. `level` (0-6) raises the reveal chime for rarer tiers. */
export function play(cue: Cue, level = 0) {
  const ctx = audio();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime + 0.01;
  switch (cue) {
    case 'click':
      tone(ctx, 660, now, 0.05, 'square', 0.03);
      break;
    case 'start':
      sweep(ctx, 520, 180, now, 0.6);
      break;
    case 'tick':
      tone(ctx, 880, now, 0.06, 'square', 0.025);
      break;
    case 'submit':
      tone(ctx, 440, now, 0.07, 'square', 0.04);
      tone(ctx, 660, now + 0.07, 0.08, 'square', 0.04);
      break;
    case 'nope':
      tone(ctx, 220, now, 0.08, 'square', 0.035);
      tone(ctx, 165, now + 0.08, 0.1, 'square', 0.035);
      break;
    case 'miss':
      tone(ctx, 196, now, 0.18, 'sawtooth', 0.035);
      tone(ctx, 147, now + 0.16, 0.26, 'sawtooth', 0.035);
      break;
    case 'reveal': {
      const base = [392, 440, 494, 587, 659, 784][Math.max(0, Math.min(5, level - 1))];
      tone(ctx, base, now, 0.12, 'square', 0.04);
      tone(ctx, base * 1.25, now + 0.1, 0.12, 'square', 0.04);
      tone(ctx, base * 1.5, now + 0.2, 0.22, 'square', 0.045);
      break;
    }
    case 'descend':
      sweep(ctx, 300, 90, now, 0.9);
      break;
    case 'finish':
      [523, 659, 784, 1047].forEach((freq, index) => tone(ctx, freq, now + index * 0.12, 0.2, 'square', 0.04));
      break;
  }
}
