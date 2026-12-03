// Runs BREAKLINE in the browser: one animation loop, fixed-step simulation with interpolated
// rendering, keyboard and touch input, sound and effects. The React shell drives it through
// a small API and receives HUD snapshots and events back.

import { boardById, type BoardId } from '../game/boards.ts';
import { SIM } from '../game/config.ts';
import type { SimEvent } from '../game/events.ts';
import { clearInput, commandFor, createInput, heldControlFor, setHeld, type Command, type HeldControl } from '../game/input.ts';
import { advance, createLoop, resetLoop } from '../game/loop.ts';
import { copyQuat, lerp, quat, slerpQuat, vec3, type Quat, type Vec3 } from '../game/mathx.ts';
import { spotById, type SpotId } from '../game/spots.ts';
import {
  createWorld, hudSnapshot, setBoard, setObstaclesEnabled, setSpot, showMenu, startSession, stepWorld,
  type HudSnapshot, type Phase, type SessionResult, type World,
} from '../game/world.ts';
import { SPOT_THEMES } from '../render/spotThemes.ts';
import { GameView, type FrameState, type RenderQuality } from '../render/view.ts';
import { SoundEngine } from './audio.ts';

export interface GameCallbacks {
  onHud(snapshot: HudSnapshot): void;
  onEvent(event: SimEvent): void;
  onPhase(phase: Phase, paused: boolean): void;
  onFinish(result: SessionResult): void;
  onMuteToggle(): void;
  /** Called every frame with the bank progress (0..1) so the bar can move smoothly. */
  onFrame?(bankProgress: number, charge: number): void;
  /** Called once the first frame of a spot has been drawn. */
  onReady?(): void;
}

export interface GameSetup {
  quality: RenderQuality;
  muted: boolean;
  spot: SpotId;
  board: BoardId;
  obstacles: boolean;
}

interface Snapshot {
  position: Vec3;
  orientation: Quat;
  velocity: Vec3;
  curlX: number;
  time: number;
}

const createSnapshot = (): Snapshot => ({ position: vec3(), orientation: quat(), velocity: vec3(), curlX: 0, time: 0 });

/** Probes for WebGL support without keeping a context around. */
export function webglAvailable() {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    const lose = context?.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

export class BreaklineGame {
  private readonly world: World;
  private readonly input = createInput();
  private readonly loop = createLoop();
  private readonly view: GameView;
  private readonly sound = new SoundEngine();
  private readonly previous = createSnapshot();
  private readonly current = createSnapshot();
  private readonly callbacks: GameCallbacks;
  private frameHandle = 0;
  private lastTime = 0;
  private paused = false;
  private disposed = false;
  private hudTimer = 0;
  private lastHud = '';
  private readonly resizeObserver: ResizeObserver;
  private readonly host: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  /** Right-handers are drawn mirrored, so screen left and right swap in the simulation. */
  private mirrored = false;
  private readyPending = true;

  constructor(canvas: HTMLCanvasElement, setup: GameSetup, callbacks: GameCallbacks) {
    this.callbacks = callbacks;
    this.canvas = canvas;
    this.world = createWorld({ spot: setup.spot, board: setup.board, obstacles: setup.obstacles });
    this.view = new GameView(canvas, setup.quality, SPOT_THEMES[setup.spot], boardById(setup.board).shape);
    this.applyMirror();
    this.sound.setMuted(setup.muted);
    this.host = canvas.parentElement ?? canvas;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);
    this.resize();
    this.capture(this.current);
    this.capture(this.previous);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.frameHandle = requestAnimationFrame(this.frame);
  }

  // ---------------------------------------------------------------- public API

  /** Starts a new session from the countdown. Safe to call at any time (restart). */
  newSession() {
    this.sound.unlock();
    clearInput(this.input);
    startSession(this.world);
    resetLoop(this.loop);
    this.view.resetEffects();
    this.capture(this.current);
    this.capture(this.previous);
    this.paused = false;
    this.sound.resume();
    this.flushEvents();
    this.callbacks.onPhase(this.world.phase, false);
    this.pushHud(true);
  }

  toMenu() {
    clearInput(this.input);
    showMenu(this.world);
    this.paused = false;
    this.sound.resume();
    this.view.resetEffects();
    this.capture(this.current);
    this.capture(this.previous);
    this.callbacks.onPhase('menu', false);
    this.pushHud(true);
  }

  setPaused(paused: boolean) {
    const active = this.world.phase === 'countdown' || this.world.phase === 'riding' || this.world.phase === 'finishing';
    const next = paused && active;
    if (next === this.paused) return;
    this.paused = next;
    clearInput(this.input);
    if (next) {
      this.sound.quiet();
      this.sound.suspend();
    } else {
      this.sound.unlock();
      this.lastTime = performance.now();
    }
    this.callbacks.onPhase(this.world.phase, this.paused);
  }

  get isPaused() {
    return this.paused;
  }

  get phase() {
    return this.world.phase;
  }

  /** Moves to another spot. Only from the menu: it resets the rider to the start. */
  setSpot(spot: SpotId) {
    if (spot === this.world.spot) return;
    clearInput(this.input);
    setSpot(this.world, spot);
    this.view.setSpot(SPOT_THEMES[spot]);
    this.applyMirror();
    resetLoop(this.loop);
    this.capture(this.current);
    this.capture(this.previous);
    this.readyPending = true;
    this.paused = false;
    this.callbacks.onPhase(this.world.phase, false);
    this.pushHud(true);
  }

  setBoard(board: BoardId) {
    setBoard(this.world, board);
    this.view.setBoard(boardById(board).shape);
  }

  setObstacles(enabled: boolean) {
    setObstaclesEnabled(this.world, enabled);
  }

  get spot() {
    return this.world.spot;
  }

  private applyMirror() {
    this.mirrored = spotById(this.world.spot).direction === 'right';
    this.canvas.style.transform = this.mirrored ? 'scaleX(-1)' : '';
  }

  /** Maps an on-screen direction to the simulation's, which is flipped when the view is mirrored. */
  private toSim(control: HeldControl): HeldControl {
    if (!this.mirrored) return control;
    if (control === 'left') return 'right';
    if (control === 'right') return 'left';
    return control;
  }

  setMuted(muted: boolean) {
    this.sound.setMuted(muted);
  }

  setQuality(quality: RenderQuality) {
    this.view.setQuality(quality);
    this.resize();
  }

  /** On-screen touch controls feed the same input as the keyboard. */
  setTouch(control: HeldControl, down: boolean) {
    this.sound.unlock();
    if (this.paused) return;
    setHeld(this.input, this.toSim(control), down);
  }

  /** Read-only view of the simulation, used by the ?debug playtesting hook. */
  get debugWorld(): Readonly<World> {
    return this.world;
  }

  /** Playtesting: drives input directly, bypassing keyboard events. */
  debugHold(control: HeldControl, down: boolean) {
    setHeld(this.input, control, down);
  }

  unlockAudio() {
    this.sound.unlock();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameHandle);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.resizeObserver.disconnect();
    this.sound.dispose();
    this.view.dispose();
  }

  // ---------------------------------------------------------------- input

  private isTyping(target: EventTarget | null) {
    return target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement;
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (this.isTyping(event.target)) return;
    const playing = this.world.phase === 'countdown' || this.world.phase === 'riding' || this.world.phase === 'finishing';
    const held = heldControlFor(event.code);
    if (held) {
      // Space on a focused button in a menu should press the button, not pop.
      if (!playing && event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      this.sound.unlock();
      if (playing && !this.paused) setHeld(this.input, this.toSim(held), true);
      return;
    }
    const command = commandFor(event.code);
    if (!command || event.repeat) return;
    if (command === 'confirm' && event.target instanceof HTMLButtonElement && !playing) return;
    event.preventDefault();
    this.command(command);
  };

  private onKeyUp = (event: KeyboardEvent) => {
    const held = heldControlFor(event.code);
    if (held) setHeld(this.input, this.toSim(held), false);
  };

  private onBlur = () => {
    clearInput(this.input);
    this.setPaused(true);
  };

  private onVisibility = () => {
    if (document.hidden) this.onBlur();
  };

  command(command: Command) {
    this.sound.unlock();
    const phase = this.world.phase;
    switch (command) {
      case 'restart':
        this.newSession();
        break;
      case 'pause':
        if (phase === 'countdown' || phase === 'riding' || phase === 'finishing') this.setPaused(!this.paused);
        break;
      case 'confirm':
        if (phase === 'menu' || phase === 'results') this.newSession();
        else if (this.paused) this.setPaused(false);
        break;
      case 'mute':
        this.callbacks.onMuteToggle();
        break;
    }
  }

  // ---------------------------------------------------------------- loop

  private resize() {
    const rect = this.host.getBoundingClientRect();
    this.view.resize(Math.max(1, Math.round(rect.width)), Math.max(1, Math.round(rect.height)));
  }

  private capture(snapshot: Snapshot) {
    const rider = this.world.rider;
    snapshot.position.x = rider.position.x;
    snapshot.position.y = rider.position.y;
    snapshot.position.z = rider.position.z;
    copyQuat(snapshot.orientation, rider.orientation);
    if (rider.mode === 'riding') {
      const along = Math.cos(rider.travel) * rider.speed;
      const climb = Math.sin(rider.travel) * rider.speed;
      snapshot.velocity.x = along;
      snapshot.velocity.y = rider.sample.up.y * climb;
      snapshot.velocity.z = rider.sample.up.z * climb;
    } else {
      snapshot.velocity.x = rider.vel.x;
      snapshot.velocity.y = rider.vel.y;
      snapshot.velocity.z = rider.vel.z;
    }
    snapshot.curlX = this.world.curlX;
    snapshot.time = this.world.time;
  }

  private copySnapshot(to: Snapshot, from: Snapshot) {
    to.position.x = from.position.x;
    to.position.y = from.position.y;
    to.position.z = from.position.z;
    copyQuat(to.orientation, from.orientation);
    to.velocity.x = from.velocity.x;
    to.velocity.y = from.velocity.y;
    to.velocity.z = from.velocity.z;
    to.curlX = from.curlX;
    to.time = from.time;
  }

  private frame = (now: number) => {
    if (this.disposed) return;
    this.frameHandle = requestAnimationFrame(this.frame);
    const frameTime = this.lastTime ? (now - this.lastTime) / 1000 : SIM.dt;
    this.lastTime = now;

    let renderDt = 0;
    if (!this.paused) {
      renderDt = Math.min(frameTime, SIM.maxFrameTime);
      advance(
        this.loop,
        frameTime,
        (dt) => {
          stepWorld(this.world, this.input, dt);
          this.capture(this.current);
        },
        () => this.copySnapshot(this.previous, this.current),
      );
      this.flushEvents();
    }

    const alpha = this.paused ? 1 : this.loop.alpha;
    const rider = this.world.rider;
    const a = this.previous;
    const b = this.current;
    // Interpolating across a respawn would smear the rider along the beach; snap instead.
    const jump = Math.abs(a.position.x - b.position.x) > 5;
    const t = jump ? 1 : alpha;
    const state: FrameState = {
      time: lerp(a.time, b.time, t),
      curlX: lerp(a.curlX, b.curlX, t),
      position: {
        x: lerp(a.position.x, b.position.x, t),
        y: lerp(a.position.y, b.position.y, t),
        z: lerp(a.position.z, b.position.z, t),
      },
      orientation: slerpQuat(a.orientation, b.orientation, t),
      velocity: b.velocity,
      speed: Math.hypot(b.velocity.x, b.velocity.y, b.velocity.z),
      mode: rider.mode,
      pose: {
        compress: rider.compress,
        crouch: rider.crouch,
        rail: rider.rail,
        turn: rider.mode === 'riding' ? rider.turnRate : rider.spinRate * 0.3,
        grab: rider.grabbing && rider.mode === 'air',
        tumble: rider.mode === 'wipeout' ? Math.min(1, rider.wipeTime * 3) : 0,
        airborne: rider.mode === 'air',
        time: this.world.time,
      },
      spray: rider.mode === 'riding' ? rider.spray : 0,
      turn: rider.turnRate,
      normal: rider.sample.normal,
      whitewater: rider.mode === 'riding' && rider.sample.state === 'whitewater',
      obstacles: this.world.obstacles.list,
    };
    this.view.render(state, renderDt);
    if (this.readyPending) {
      this.readyPending = false;
      this.callbacks.onReady?.();
    }

    if (!this.paused) {
      const u = rider.x - this.world.curlX;
      this.sound.update(
        {
          carve: rider.mode === 'riding' ? rider.spray : 0,
          speed: state.speed,
          airborne: rider.mode === 'air',
          curl: Math.max(0, 1 - Math.max(0, u) / 30),
        },
        renderDt,
      );
    }
    this.hudTimer += renderDt;
    this.pushHud(false);
    const hud = this.world.combo;
    this.callbacks.onFrame?.(hud.tricks.length ? Math.min(1, hud.bankTimer / 2.2) : 0, rider.charge);
  };

  private pushHud(force: boolean) {
    if (!force && this.hudTimer < 0.08) return;
    this.hudTimer = 0;
    const snapshot = hudSnapshot(this.world);
    const key = [
      snapshot.phase, Math.ceil(snapshot.timeLeft), snapshot.countdownBeat, snapshot.banked, snapshot.pending,
      snapshot.multiplier, snapshot.comboCount, Math.round(snapshot.whitewater * 10), snapshot.curlWarning, snapshot.mode,
      Math.round(snapshot.speed),
    ].join('|');
    if (!force && key === this.lastHud) return;
    this.lastHud = key;
    this.callbacks.onHud(snapshot);
  }

  private flushEvents() {
    const events = this.world.events;
    if (!events.length) return;
    const rider = this.world.rider;
    for (const event of events) {
      switch (event.type) {
        case 'launch':
          this.sound.play('launch', event.kind === 'lip' ? 1 : 0.5);
          this.view.emit({ x: rider.position.x, y: rider.position.y, z: rider.position.z, vx: rider.vel.x * 0.3, vy: 2, vz: rider.vel.z * 0.3 + 1, spread: 2.5, size: 0.35, life: 0.8, count: event.kind === 'lip' ? 26 : 10 });
          break;
        case 'land': {
          const clean = event.air.quality === 'clean';
          this.sound.play(clean ? 'land' : 'sketchy', Math.min(1, 0.4 + event.impact / 12));
          this.view.emit({ x: rider.position.x, y: rider.position.y, z: rider.position.z, vx: 0, vy: 3.5, vz: 1, spread: 5, size: 0.4, life: 0.9, count: clean ? 34 : 46 });
          this.view.shake(clean ? 0.25 : 0.45);
          break;
        }
        case 'wipeout':
          this.sound.play('wipeout');
          this.view.emit({ x: rider.position.x, y: rider.position.y, z: rider.position.z, vx: rider.vel.x * 0.3, vy: 4.5, vz: 1.5, spread: 6, size: 0.55, life: 1.2, count: 70 });
          this.view.shake(0.8);
          break;
        case 'snap': {
          this.view.emit({ x: rider.position.x, y: rider.position.y + 0.2, z: rider.position.z, vx: 0, vy: 5, vz: 4, spread: 4, size: 0.4, life: 1, count: 44 });
          break;
        }
        case 'trick':
          this.sound.play('trick', event.points > 1500 ? 1.5 : event.points > 500 ? 1.25 : 1);
          break;
        case 'bank':
          this.sound.play('bank');
          break;
        case 'comboLost':
          this.sound.play('lost');
          break;
        case 'countdown':
          this.sound.play('beat');
          break;
        case 'go':
          this.sound.play('go');
          this.callbacks.onPhase('riding', this.paused);
          break;
        case 'finish':
          this.sound.play('finish');
          this.sound.quiet();
          clearInput(this.input);
          if (this.world.result) this.callbacks.onFinish(this.world.result);
          this.callbacks.onPhase('results', false);
          break;
        default:
          break;
      }
      this.callbacks.onEvent(event);
    }
    events.length = 0;
  }
}
