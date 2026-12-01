// Synthesized sound: ocean ambience, rail carving, wind in the air, and short cues.
// Nothing is created until the player interacts, and everything is torn down on dispose.

export type Cue = 'launch' | 'land' | 'sketchy' | 'wipeout' | 'trick' | 'bank' | 'lost' | 'beat' | 'go' | 'finish' | 'click';

export interface AmbientMix {
  /** 0..1 rail spray. */
  carve: number;
  speed: number;
  airborne: boolean;
  /** 0..1 closeness to the breaking curl. */
  curl: number;
}

function noiseBuffer(context: AudioContext, seconds: number, brown: boolean) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      data[i] = white;
    }
  }
  return buffer;
}

export class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private white: AudioBuffer | null = null;
  private ocean: GainNode | null = null;
  private roar: GainNode | null = null;
  private carve: GainNode | null = null;
  private carveFilter: BiquadFilterNode | null = null;
  private wind: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private muted = false;
  private swell = 0;

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.context) this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.context.currentTime, 0.05);
  }

  /** Call from a user gesture. Builds the graph the first time. */
  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.context) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.context = new Ctor();
      } catch {
        return;
      }
      this.build();
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
  }

  private loop(buffer: AudioBuffer, destination: AudioNode) {
    const context = this.context!;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(destination);
    source.start();
    this.sources.push(source);
  }

  private build() {
    const context = this.context!;
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const compressor = context.createDynamicsCompressor();
    this.master.connect(compressor).connect(context.destination);

    const brown = noiseBuffer(context, 4, true);
    this.white = noiseBuffer(context, 2, false);

    // Ocean bed: brown noise, low-passed, with slow swells.
    this.ocean = context.createGain();
    this.ocean.gain.value = 0.35;
    const oceanFilter = context.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 420;
    this.ocean.connect(this.master);
    oceanFilter.connect(this.ocean);
    this.loop(brown, oceanFilter);

    // The breaking curl: a brighter roar that grows as you get close.
    this.roar = context.createGain();
    this.roar.gain.value = 0;
    const roarFilter = context.createBiquadFilter();
    roarFilter.type = 'bandpass';
    roarFilter.frequency.value = 700;
    roarFilter.Q.value = 0.5;
    roarFilter.connect(this.roar).connect(this.master);
    this.loop(this.white, roarFilter);

    // Rail carve: hissing spray that follows slip and speed.
    this.carve = context.createGain();
    this.carve.gain.value = 0;
    this.carveFilter = context.createBiquadFilter();
    this.carveFilter.type = 'bandpass';
    this.carveFilter.frequency.value = 2000;
    this.carveFilter.Q.value = 0.9;
    this.carveFilter.connect(this.carve).connect(this.master);
    this.loop(this.white, this.carveFilter);

    // Wind while airborne.
    this.wind = context.createGain();
    this.wind.gain.value = 0;
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'highpass';
    windFilter.frequency.value = 900;
    windFilter.connect(this.wind).connect(this.master);
    this.loop(brown, windFilter);
  }

  update(mix: AmbientMix, dt: number) {
    const context = this.context;
    if (!context || context.state !== 'running' || !this.ocean || !this.roar || !this.carve || !this.wind || !this.carveFilter) return;
    const now = context.currentTime;
    this.swell += dt;
    this.ocean.gain.setTargetAtTime(0.3 + 0.12 * Math.sin(this.swell * 0.6) + 0.06 * Math.sin(this.swell * 1.7), now, 0.2);
    this.roar.gain.setTargetAtTime(0.05 + mix.curl * 0.3, now, 0.15);
    const carve = mix.airborne ? 0 : Math.min(1, mix.carve) * Math.min(1, mix.speed / 14);
    this.carve.gain.setTargetAtTime(0.03 + carve * 0.45, now, 0.05);
    this.carveFilter.frequency.setTargetAtTime(1400 + mix.speed * 70, now, 0.1);
    this.wind.gain.setTargetAtTime(mix.airborne ? 0.08 + Math.min(0.2, mix.speed * 0.012) : 0, now, 0.1);
  }

  /** Silences continuous layers (pause, results). */
  quiet() {
    const context = this.context;
    if (!context || !this.carve || !this.wind) return;
    this.carve.gain.setTargetAtTime(0, context.currentTime, 0.05);
    this.wind.gain.setTargetAtTime(0, context.currentTime, 0.05);
  }

  suspend() {
    if (this.context && this.context.state === 'running') void this.context.suspend().catch(() => undefined);
  }

  resume() {
    if (this.context && this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
  }

  private burst(start: number, duration: number, from: number, to: number, volume: number, type: BiquadFilterType = 'bandpass') {
    const context = this.context!;
    const source = context.createBufferSource();
    source.buffer = this.white;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(this.master!);
    source.start(start);
    source.stop(start + duration + 0.05);
  }

  private tone(start: number, frequency: number, duration: number, volume: number, type: OscillatorType = 'sine', glideTo?: number) {
    const context = this.context!;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (glideTo) oscillator.frequency.exponentialRampToValueAtTime(glideTo, start + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(this.master!);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  play(cue: Cue, intensity = 1) {
    const context = this.context;
    if (!context || context.state !== 'running' || !this.master || !this.white) return;
    const t = context.currentTime + 0.005;
    switch (cue) {
      case 'launch':
        this.burst(t, 0.35, 600, 2600, 0.25 * intensity);
        break;
      case 'land':
        this.burst(t, 0.45, 1800, 300, 0.5 * intensity, 'lowpass');
        this.tone(t, 90, 0.18, 0.25 * intensity, 'sine', 50);
        break;
      case 'sketchy':
        this.burst(t, 0.6, 2400, 250, 0.55, 'lowpass');
        this.tone(t, 120, 0.25, 0.2, 'triangle', 60);
        break;
      case 'wipeout':
        this.burst(t, 1.4, 3000, 120, 0.75, 'lowpass');
        this.tone(t, 70, 0.5, 0.35, 'sine', 35);
        break;
      case 'trick':
        this.tone(t, 660 * intensity, 0.18, 0.08);
        this.tone(t + 0.06, 990 * intensity, 0.22, 0.06);
        break;
      case 'bank':
        [523, 659, 784, 1047].forEach((frequency, i) => this.tone(t + i * 0.06, frequency, 0.3, 0.07, 'triangle'));
        break;
      case 'lost':
        this.tone(t, 330, 0.35, 0.08, 'triangle', 160);
        break;
      case 'beat':
        this.tone(t, 520, 0.12, 0.09, 'triangle');
        break;
      case 'go':
        this.tone(t, 780, 0.28, 0.1, 'triangle');
        this.tone(t + 0.04, 1170, 0.3, 0.06, 'sine');
        break;
      case 'finish':
        [784, 659, 523, 392].forEach((frequency, i) => this.tone(t + i * 0.09, frequency, 0.4, 0.07, 'triangle'));
        break;
      case 'click':
        this.tone(t, 880, 0.05, 0.04, 'square');
        break;
    }
  }

  dispose() {
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
    }
    this.sources = [];
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = null;
    this.master = null;
  }
}
