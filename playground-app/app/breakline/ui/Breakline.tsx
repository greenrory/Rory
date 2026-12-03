'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { BOARDS, boardById, type BoardId } from '../game/boards';
import type { SimEvent } from '../game/events';
import type { HeldControl } from '../game/input';
import { SPOTS, spotById, type SpotId } from '../game/spots';
import { browserStore, DEFAULT_SAVE, loadSave, recordSession, spotBest, writeSave, type Quality, type SaveData } from '../game/storage';
import type { HudSnapshot, Phase, SessionResult } from '../game/world';
import type { BreaklineGame } from '../client/game';
import styles from './breakline.module.css';

type FeedTone = 'trick' | 'repeat' | 'bank' | 'lost' | 'wipe';
interface FeedItem {
  id: number;
  text: string;
  detail?: string;
  tone: FeedTone;
}

interface Outcome {
  result: SessionResult;
  newBest: boolean;
  best: number;
  spot: SpotId;
}

const LOAD_STAGES = ['Loading the engine', 'Shaping the wave', 'Paddling out'] as const;

/** The loading screen: an animated breaking wave, the wordmark and real load stages. */
function Loader({ stage, done, error }: { stage: number; done: boolean; error: boolean }) {
  const progress = done ? 1 : (stage + 1) / (LOAD_STAGES.length + 1);
  return (
    <div className={styles.loader} data-done={done || undefined} aria-hidden={done || undefined}>
      <div className={styles.loaderGlow} />
      <div className={styles.loaderInner} role="status" aria-live="polite">
        <svg className={styles.loaderWave} viewBox="0 0 320 150" aria-hidden="true">
          <defs>
            <linearGradient id="bl-face" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7fe9d6" />
              <stop offset="0.55" stopColor="#1aa3a8" />
              <stop offset="1" stopColor="#0b4a66" />
            </linearGradient>
            <linearGradient id="bl-swell" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#13889f" />
              <stop offset="1" stopColor="#072b35" />
            </linearGradient>
            {/* Feather the strip's left and right edges into the background. */}
            <linearGradient id="bl-fade-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#000" />
              <stop offset="0.16" stopColor="#fff" />
              <stop offset="0.84" stopColor="#fff" />
              <stop offset="1" stopColor="#000" />
            </linearGradient>
            <mask id="bl-fade" maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="150">
              <rect x="0" y="0" width="320" height="150" fill="url(#bl-fade-grad)" />
            </mask>
          </defs>
          <g mask="url(#bl-fade)">
            {/* Swell lines rolling in behind the wave */}
            <path className={styles.swellFar} d="M0 104 Q40 96 80 104 T160 104 T240 104 T320 104 T400 104 T480 104 V150 H0 Z" fill="#0d5f73" opacity="0.6" />
            <path className={styles.swellNear} d="M0 116 Q40 106 80 116 T160 116 T240 116 T320 116 T400 116 T480 116 V150 H0 Z" fill="url(#bl-swell)" />
            {/* The breaking wave: face, throwing lip and the curl */}
            <g className={styles.curlGroup}>
              <path d="M54 132 C 96 128 132 104 152 66 C 166 40 196 28 222 36 C 244 43 252 64 240 78 C 232 87 218 86 214 76 C 210 66 220 58 228 62 C 214 50 190 56 180 76 C 166 104 150 124 140 132 Z" fill="url(#bl-face)" />
              <path className={styles.lipLine} d="M152 66 C 166 40 196 28 222 36 C 244 43 252 64 240 78 C 232 87 218 86 214 76" fill="none" stroke="#f2fbf8" strokeWidth="3.2" strokeLinecap="round" />
              <path className={styles.sprayLine} d="M222 34 C 236 22 254 20 268 24" fill="none" stroke="#f2fbf8" strokeWidth="2" strokeLinecap="round" strokeDasharray="2 7" />
              <path className={styles.sprayLine2} d="M230 40 C 246 30 262 30 280 36" fill="none" stroke="#bff3ea" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="1.5 8" />
            </g>
            {/* A tiny surfer trimming across the face */}
            <g className={styles.loaderSurfer}>
              <ellipse cx="0" cy="0" rx="10" ry="2" fill="#f2fbf8" transform="rotate(-24)" />
              <path d="M-2 -3 L 0 -10 L 3 -16 M 0 -10 L -5 -6 M 3 -16 L 8 -14 M 3 -16 L -3 -18" stroke="#04212a" strokeWidth="2.6" strokeLinecap="round" fill="none" transform="rotate(-18)" />
              <circle cx="4" cy="-22" r="2.6" fill="#04212a" transform="rotate(-18)" />
            </g>
            <path className={styles.foamLine} d="M0 134 Q20 130 40 134 T80 134 T120 134 T160 134 T200 134 T240 134 T280 134 T320 134 T360 134 T400 134" fill="none" stroke="#f2fbf8" strokeWidth="2" opacity="0.7" />
          </g>
        </svg>
        <p className={styles.loaderWord}>BREAKLINE</p>
        <div className={styles.loaderBar} aria-hidden="true">
          <span style={{ transform: `scaleX(${progress})` }} />
        </div>
        <p className={styles.loaderStage}>{error ? 'Something went wrong' : done ? 'Ready' : `${LOAD_STAGES[Math.min(stage, LOAD_STAGES.length - 1)]}…`}</p>
      </div>
    </div>
  );
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.meter}>
      <span>{label}</span>
      <span className={styles.meterBar} role="img" aria-label={`${label} ${value} out of 5`}>
        {[1, 2, 3, 4, 5].map((step) => (
          <i key={step} data-on={step <= value || undefined} />
        ))}
      </span>
    </div>
  );
}

interface PickerProps {
  label: string;
  title: string;
  detail: string;
  blurb: string;
  index: number;
  count: number;
  onStep(direction: -1 | 1): void;
  children?: React.ReactNode;
}

/** A compact carousel: previous and next arrows around the current choice. */
function Picker({ label, title, detail, blurb, index, count, onStep, children }: PickerProps) {
  return (
    <section className={styles.picker} aria-label={label}>
      <div className={styles.pickerHead}>
        <h2>{label}</h2>
        <span className={styles.pickerDots} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <i key={i} data-on={i === index || undefined} />
          ))}
        </span>
      </div>
      <div className={styles.pickerRow}>
        <button type="button" className={styles.pickerArrow} onClick={() => onStep(-1)} aria-label={`Previous ${label.toLowerCase()}`}>
          ‹
        </button>
        <div className={styles.pickerChoice} aria-live="polite">
          <strong>{title}</strong>
          <span>{detail}</span>
        </div>
        <button type="button" className={styles.pickerArrow} onClick={() => onStep(1)} aria-label={`Next ${label.toLowerCase()}`}>
          ›
        </button>
      </div>
      <p className={styles.pickerBlurb}>{blurb}</p>
      {children}
    </section>
  );
}

/** Runs after the browser has painted twice, so a state change is on screen first. */
function await2Frames(run: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(run));
}

const formatScore = (value: number) => Math.round(value).toLocaleString('en-US');
const formatTime = (seconds: number) => {
  const whole = Math.ceil(Math.max(0, seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

function resolveQuality(setting: Quality): 'high' | 'low' {
  if (setting !== 'auto') return setting;
  if (typeof window === 'undefined') return 'high';
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const cores = navigator.hardwareConcurrency ?? 8;
  return coarse || small || cores <= 4 ? 'low' : 'high';
}

function ControlsList() {
  return (
    <div className={styles.controlsGrid}>
      <section>
        <h3>On the face</h3>
        <dl>
          <dt><kbd>A</kbd><kbd>D</kbd></dt><dd>Steer and carve</dd>
          <dt><kbd>W</kbd></dt><dd>Compress for speed</dd>
          <dt><kbd>S</kbd></dt><dd>Stall and scrub</dd>
          <dt><kbd className={styles.wide}>Space</kbd></dt><dd>Hold, release at the lip to pop</dd>
        </dl>
      </section>
      <section>
        <h3>In the air</h3>
        <dl>
          <dt><kbd>A</kbd><kbd>D</kbd></dt><dd>Spin</dd>
          <dt><kbd>W</kbd><kbd>S</kbd></dt><dd>Front or back flip</dd>
          <dt><kbd className={styles.wide}>Shift</kbd></dt><dd>Grab</dd>
          <dt className={styles.note}>Let go</dt><dd>Settle to land</dd>
        </dl>
      </section>
      <p className={styles.controlsFoot}>
        <span><kbd>R</kbd> Restart</span>
        <span><kbd className={styles.wide}>Esc</kbd> Pause</span>
        <span><kbd>M</kbd> Mute</span>
        <span className={styles.arrowsNote}>Arrow keys work too.</span>
      </p>
    </div>
  );
}

function TouchGuide() {
  return (
    <dl className={styles.touchGuide}>
      <dt>◀ ▶</dt><dd>Steer on the face, spin in the air</dd>
      <dt>Pump</dt><dd>Speed on the face, front flip in the air</dd>
      <dt>Stall</dt><dd>Scrub speed, back flip in the air</dd>
      <dt>Pop</dt><dd>Hold, then release near the lip</dd>
      <dt>Grab</dt><dd>Hold in the air; let go to land</dd>
    </dl>
  );
}

const TOUCH: { control: HeldControl; label: string; className: string; aria: string }[] = [
  { control: 'left', label: '◀', className: 'touchLeft', aria: 'Steer left, spin left' },
  { control: 'right', label: '▶', className: 'touchRight', aria: 'Steer right, spin right' },
  { control: 'up', label: 'Pump', className: 'touchUp', aria: 'Compress, front flip' },
  { control: 'down', label: 'Stall', className: 'touchDown', aria: 'Stall, back flip' },
  { control: 'grab', label: 'Grab', className: 'touchGrab', aria: 'Grab' },
  { control: 'pop', label: 'Pop', className: 'touchPop', aria: 'Hold to load, release to pop' },
];

export function Breakline() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<BreaklineGame | null>(null);
  const bankBarRef = useRef<HTMLSpanElement>(null);
  const chargeRef = useRef<HTMLSpanElement>(null);
  const saveRef = useRef<SaveData>(DEFAULT_SAVE);
  const feedId = useRef(0);
  const [save, setSaveState] = useState<SaveData>(DEFAULT_SAVE);
  const [phase, setPhase] = useState<Phase>('menu');
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [coach, setCoach] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'no-webgl' | 'error'>('loading');
  const [loadStage, setLoadStage] = useState(0);
  const [sceneReady, setSceneReady] = useState(false);
  const [loaderGone, setLoaderGone] = useState(false);
  /** The spot being paddled out to while the scene rebuilds. */
  const [switching, setSwitching] = useState<SpotId | null>(null);
  const [touch, setTouch] = useState(false);
  const [beat, setBeat] = useState<string | null>(null);

  const setSave = useCallback((next: SaveData) => {
    saveRef.current = next;
    setSaveState(next);
    writeSave(browserStore(), next);
  }, []);

  const pushFeed = useCallback((item: Omit<FeedItem, 'id'>) => {
    feedId.current += 1;
    const id = feedId.current;
    setFeed((items) => [...items.slice(-3), { ...item, id }]);
    window.setTimeout(() => setFeed((items) => items.filter((entry) => entry.id !== id)), item.tone === 'trick' || item.tone === 'repeat' ? 1700 : 2200);
  }, []);

  // Mount: load the save, check WebGL, then load the game code on the client only.
  useEffect(() => {
    let cancelled = false;
    let game: BreaklineGame | null = null;
    const loaded = loadSave(browserStore());
    saveRef.current = loaded;
    const frame = requestAnimationFrame(() => {
      if (cancelled) return;
      setSaveState(loaded);
      setTouch(window.matchMedia('(pointer: coarse)').matches);
    });

    void import('../client/game').then(({ BreaklineGame: Game, webglAvailable }) => {
      if (cancelled || !canvasRef.current) return;
      if (!webglAvailable()) {
        setStatus('no-webgl');
        return;
      }
      setLoadStage(1);
      // Let the loader paint the new stage before the scene is built.
      await2Frames(() => {
        if (cancelled || !canvasRef.current) return;
        start3d(Game);
      });
    }).catch((error: unknown) => {
      console.error('BREAKLINE failed to load', error);
      if (!cancelled) setStatus('error');
    });

    const start3d = (Game: typeof BreaklineGame) => {
      if (!canvasRef.current) return;
      try {
        const setup = { quality: resolveQuality(loaded.quality), muted: loaded.muted, spot: loaded.spot, board: loaded.board, obstacles: loaded.obstacles };
        game = new Game(canvasRef.current, setup, {
          onReady: () => {
            setSceneReady(true);
            setSwitching(null);
          },
          onHud: (snapshot) => setHud(snapshot),
          onPhase: (next, isPaused) => {
            setPhase(next);
            setPaused(isPaused);
          },
          onFinish: (result) => {
            const before = saveRef.current;
            const spot = gameRef.current?.spot ?? before.spot;
            const { save: next, newBest } = recordSession(before, result, spot);
            setSave(next);
            setOutcome({ result, newBest, best: spotBest(next, spot), spot });
          },
          onMuteToggle: () => {
            const next = { ...saveRef.current, muted: !saveRef.current.muted };
            setSave(next);
            gameRef.current?.setMuted(next.muted);
          },
          onEvent: (event: SimEvent) => {
            switch (event.type) {
              case 'trick':
                pushFeed({ text: event.name, detail: `+${formatScore(event.points)}`, tone: event.repeat ? 'repeat' : 'trick' });
                break;
              case 'bank':
                pushFeed({ text: 'Banked', detail: `+${formatScore(event.amount)}`, tone: 'bank' });
                break;
              case 'comboLost':
                pushFeed({ text: 'Combo lost', detail: `−${formatScore(event.amount)}`, tone: 'lost' });
                break;
              case 'wipeout':
                pushFeed({ text: event.reason, tone: 'wipe' });
                break;
              case 'countdown':
                setBeat(String(event.beat));
                break;
              case 'go':
                setBeat('Go');
                window.setTimeout(() => setBeat(null), 650);
                break;
              default:
                break;
            }
          },
          onFrame: (progress, charge) => {
            if (bankBarRef.current) bankBarRef.current.style.transform = `scaleX(${progress})`;
            if (chargeRef.current) chargeRef.current.style.transform = `scaleX(${charge})`;
          },
        });
        gameRef.current = game;
        // Playtesting hook: /playground/breakline/?debug exposes the running game.
        if (new URLSearchParams(window.location.search).has('debug')) {
          (window as unknown as { breakline?: BreaklineGame }).breakline = game;
        }
        setLoadStage(2);
        setStatus('ready');
      } catch (error) {
        console.error('BREAKLINE failed to start', error);
        setStatus('error');
      }
    };

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      game?.dispose();
      gameRef.current = null;
    };
  }, [pushFeed, setSave]);

  const start = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    setOutcome(null);
    setFeed([]);
    setControlsOpen(false);
    if (!saveRef.current.controlsSeen) {
      setCoach(true);
      setSave({ ...saveRef.current, controlsSeen: true });
    }
    game.newSession();
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, [setSave]);

  // Show touch controls as soon as someone actually touches the screen (tablets, hybrid laptops).
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch') setTouch(true);
    };
    window.addEventListener('pointerdown', onPointer);
    return () => window.removeEventListener('pointerdown', onPointer);
  }, []);

  // The first-play controls card fades on its own once the player is riding.
  useEffect(() => {
    if (!coach) return;
    const timer = window.setTimeout(() => setCoach(false), 7000);
    return () => window.clearTimeout(timer);
  }, [coach]);

  const toggleMute = () => {
    const next = { ...saveRef.current, muted: !saveRef.current.muted };
    setSave(next);
    gameRef.current?.setMuted(next.muted);
    gameRef.current?.unlockAudio();
  };

  const changeQuality = (quality: Quality) => {
    setSave({ ...saveRef.current, quality });
    gameRef.current?.setQuality(resolveQuality(quality));
  };

  const toggleObstacles = () => {
    const next = { ...saveRef.current, obstacles: !saveRef.current.obstacles };
    setSave(next);
    gameRef.current?.setObstacles(next.obstacles);
  };

  const stepSpot = (direction: -1 | 1) => {
    if (switching) return;
    const index = SPOTS.findIndex((spot) => spot.id === saveRef.current.spot);
    const next = SPOTS[(index + direction + SPOTS.length) % SPOTS.length].id;
    setSave({ ...saveRef.current, spot: next });
    const game = gameRef.current;
    if (!game) return;
    // Fade to the curtain first, then rebuild the scene behind it.
    setSwitching(next);
    window.setTimeout(() => {
      if (gameRef.current === game) game.setSpot(next);
    }, 180);
  };

  const stepBoard = (direction: -1 | 1) => {
    const index = BOARDS.findIndex((board) => board.id === saveRef.current.board);
    const next: BoardId = BOARDS[(index + direction + BOARDS.length) % BOARDS.length].id;
    setSave({ ...saveRef.current, board: next });
    gameRef.current?.setBoard(next);
  };

  // The loader fades out once the first frame is on screen, then leaves the page.
  useEffect(() => {
    if (!sceneReady || loaderGone) return;
    const timer = window.setTimeout(() => setLoaderGone(true), 900);
    return () => window.clearTimeout(timer);
  }, [sceneReady, loaderGone]);

  const touchHandlers = (control: HeldControl) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      gameRef.current?.setTouch(control, true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Capture is a nicety; input already went through.
      }
    },
    onPointerUp: () => gameRef.current?.setTouch(control, false),
    onPointerCancel: () => gameRef.current?.setTouch(control, false),
    onLostPointerCapture: () => gameRef.current?.setTouch(control, false),
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  });

  const spot = spotById(save.spot);
  const board = boardById(save.board);
  const playing = phase === 'countdown' || phase === 'riding' || phase === 'finishing';
  const showHud = playing || phase === 'results';
  const timeLeft = hud?.timeLeft ?? 90;
  const settings = (
    <div className={styles.settings}>
      <button type="button" className={styles.chip} onClick={toggleMute} aria-pressed={!save.muted}>
        {save.muted ? 'Sound off' : 'Sound on'}
      </button>
      <button type="button" className={styles.chip} onClick={toggleObstacles} aria-pressed={save.obstacles}>
        <span className={styles.chipDot} data-on={save.obstacles || undefined} aria-hidden="true" />
        Obstacles {save.obstacles ? 'on' : 'off'}
      </button>
      <label className={styles.chip}>
        <span>Quality</span>
        <select value={save.quality} onChange={(event) => changeQuality(event.target.value as Quality)}>
          <option value="auto">Auto</option>
          <option value="high">High</option>
          <option value="low">Low</option>
        </select>
      </label>
    </div>
  );

  return (
    <div className={styles.app} data-phase={phase} data-paused={paused || undefined} data-playing={(playing && !paused) || undefined}>
      <div className={styles.stage}>
        <canvas ref={canvasRef} className={styles.canvas} aria-label="BREAKLINE surfing game" />
      </div>

      {status === 'no-webgl' && (
        <div className={styles.center}>
          <div className={styles.card}>
            <p className={styles.eyebrow}>BREAKLINE</p>
            <h1 className={styles.cardTitle}>This browser can’t draw the wave</h1>
            <p className={styles.body}>BREAKLINE needs WebGL. Turn on hardware acceleration or try another browser.</p>
            <a className={styles.primary} href="/playground/">← Back to Playground</a>
          </div>
        </div>
      )}
      {status === 'error' && (
        <div className={styles.center}>
          <div className={styles.card}>
            <h1 className={styles.cardTitle}>The wave didn’t load</h1>
            <p className={styles.body}>Something went wrong starting the 3D view. Reload to try again.</p>
            <a className={styles.primary} href="/playground/">← Back to Playground</a>
          </div>
        </div>
      )}

      {/* Top bar, laid out like Bishop Dive's: way back and credit on the left, controls on the right. */}
      <header className={styles.topbar}>
        <a className={styles.pill} href="/playground/">← Playground</a>
        {/* The homepage sits outside this Next app, so a plain link is correct. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className={`${styles.pill} ${styles.madeBy}`} href="/">
          <span className={styles.madeByLabel}>Made by</span>
          <b>Rory Green</b>
        </a>
        <a className={`${styles.pill} ${styles.promo}`} href="https://www.aquaedge.co/" target="_blank" rel="noopener">
          <span className={styles.promoLong}>
            Try <b>Phil</b>, the interactive tutor, free at <b>aquaedge.co</b>
          </span>
          <span className={styles.promoShort}>
            Try <b>Phil</b> free at <b>aquaedge.co</b>
          </span>
          <span aria-hidden="true">↗</span>
        </a>
        <div className={styles.topRight}>
          <button type="button" className={styles.pill} onClick={toggleMute} aria-pressed={!save.muted}>
            <svg className={styles.pillIcon} viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" />
              {save.muted ? (
                <path d="M13 7l5 6M18 7l-5 6" className={styles.stroke} />
              ) : (
                <path d="M13.2 7.2a4 4 0 0 1 0 5.6M15.6 5a7 7 0 0 1 0 10" className={styles.stroke} />
              )}
            </svg>
            <span className={styles.pillLabel}>{save.muted ? 'Sound off' : 'Sound on'}</span>
          </button>
          {playing && !paused && (
            <button type="button" className={styles.pill} onClick={() => gameRef.current?.setPaused(true)}>
              Pause
            </button>
          )}
        </div>
      </header>

      {showHud && (
        <div className={styles.hudRow}>
          <div className={styles.timer} data-low={timeLeft <= 10 || undefined} aria-label="Time left">
            {formatTime(timeLeft)}
          </div>
          <div className={styles.score}>
            <span className={styles.scoreLabel}>Score</span>
            <span className={styles.scoreValue}>{formatScore(hud?.banked ?? 0)}</span>
          </div>
        </div>
      )}

      {/* Combo, trick feed and warnings */}
      {playing && hud && (
        <div className={styles.comboArea} aria-live="polite">
          <ul className={styles.feed}>
            {feed.map((item) => (
              <li key={item.id} className={styles.feedItem} data-tone={item.tone}>
                <span>{item.text}</span>
                {item.detail && <strong>{item.detail}</strong>}
              </li>
            ))}
          </ul>
          <div className={styles.combo} data-active={hud.comboCount > 0 || undefined}>
            <span className={styles.comboValue}>{hud.comboCount > 0 ? `+${formatScore(hud.pending)}` : ''}</span>
            {hud.comboCount > 0 && <span className={styles.comboMult}>×{hud.multiplier.toFixed(2).replace(/0$/, '')}</span>}
            <span className={styles.bankTrack} aria-hidden="true"><span ref={bankBarRef} className={styles.bankFill} /></span>
          </div>
          {hud.mode === 'riding' && (hud.whitewater > 0 || hud.curlWarning) && (
            <div className={styles.warning} data-danger={hud.whitewater > 0 || undefined}>
              {hud.whitewater > 0 ? 'Whitewater: steer out' : 'Curl behind you'}
              {hud.whitewater > 0 && <span className={styles.warnTrack}><span style={{ transform: `scaleX(${hud.whitewater})` }} /></span>}
            </div>
          )}
        </div>
      )}
      {playing && <span className={styles.charge} aria-hidden="true"><span ref={chargeRef} /></span>}

      {beat && phase !== 'results' && !paused && (
        <div className={styles.beat} key={beat} aria-live="assertive">{beat}</div>
      )}

      {/* Start screen: pick a spot and a board, then paddle in. */}
      {phase === 'menu' && status === 'ready' && (
        <div className={styles.menuLayer}>
          <div className={styles.card + ' ' + styles.startCard}>
            <p className={styles.eyebrow}>A 90-second surf session</p>
            <h1 className={styles.wordmark}>BREAKLINE</h1>
            <p className={`${styles.body} ${styles.startBody}`}>
              Drop down the face, bottom turn, drive at the lip and launch. Link maneuvers into a combo, ride clean to bank it,
              and stay ahead of the whitewater.
            </p>
            <Picker
              label="Spot"
              title={spot.name}
              detail={`${spot.place} · ${spot.direction === 'right' ? 'Right' : 'Left'}`}
              blurb={spot.blurb}
              index={SPOTS.indexOf(spot)}
              count={SPOTS.length}
              onStep={stepSpot}
            />
            <Picker
              label="Board"
              title={`${board.model} ${board.size}`}
              detail={`${board.kind} · ${board.construction}`}
              blurb={board.blurb}
              index={BOARDS.indexOf(board)}
              count={BOARDS.length}
              onStep={stepBoard}
            >
              <div className={styles.meters}>
                <Meter label="Speed" value={board.stats.speed} />
                <Meter label="Turn" value={board.stats.turn} />
                <Meter label="Air" value={board.stats.air} />
                <Meter label="Glide" value={board.stats.glide} />
              </div>
            </Picker>
            <div className={styles.bestRow}>
              <span>Best at {spot.name}</span>
              <strong>{formatScore(spotBest(save, spot.id))}</strong>
            </div>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} onClick={start} autoFocus disabled={Boolean(switching)}>
                Paddle in <kbd>Enter</kbd>
              </button>
              <button type="button" className={styles.secondary} onClick={() => setControlsOpen((open) => !open)} aria-expanded={controlsOpen}>
                Controls
              </button>
            </div>
            {controlsOpen && <ControlsList />}
            {settings}
          </div>
        </div>
      )}

      {/* Spot change: a quick curtain while the new coast is built. */}
      <div className={styles.curtain} data-active={switching ? true : undefined} aria-hidden={!switching}>
        {switching && (
          <p>
            <span>Paddling out at</span>
            <strong>{spotById(switching).name}</strong>
          </p>
        )}
      </div>

      {/* First-play controls */}
      {coach && playing && !paused && (
        <button type="button" className={`${styles.coach} ${touch ? styles.coachTop : ''}`} onClick={() => setCoach(false)} aria-label="Hide controls">
          {touch ? <TouchGuide /> : <ControlsList />}
          <span className={styles.coachHint}>{touch ? 'Tap to hide' : 'Click to hide · Esc shows these again'}</span>
        </button>
      )}

      {/* Pause */}
      {paused && (
        <div className={styles.center}>
          <div className={styles.card} role="dialog" aria-label="Paused">
            <p className={styles.eyebrow}>Paused</p>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} onClick={() => gameRef.current?.setPaused(false)} autoFocus>
                Resume <kbd>Esc</kbd>
              </button>
              <button type="button" className={styles.secondary} onClick={start}>
                Restart <kbd>R</kbd>
              </button>
              <button type="button" className={styles.secondary} onClick={() => gameRef.current?.toMenu()}>
                Main menu
              </button>
            </div>
            <ControlsList />
            {settings}
            <a className={styles.backInline} href="/playground/">← Back to Playground</a>
          </div>
        </div>
      )}

      {/* Results */}
      {phase === 'results' && outcome && (
        <div className={styles.center}>
          <div className={styles.card + ' ' + styles.resultsCard} role="dialog" aria-label="Session results">
            <p className={styles.eyebrow}>Session over · {spotById(outcome.spot).name}</p>
            <p className={styles.total}>{formatScore(outcome.result.score)}</p>
            {outcome.newBest && <p className={styles.newBest}>New personal best</p>}
            <dl className={styles.stats}>
              <div><dt>Best here</dt><dd>{formatScore(outcome.best)}</dd></div>
              <div><dt>Biggest combo</dt><dd>{formatScore(outcome.result.biggestCombo)}</dd></div>
              <div>
                <dt>Best trick</dt>
                <dd>{outcome.result.bestTrick ? `${outcome.result.bestTrick.name} · ${formatScore(outcome.result.bestTrick.points)}` : '—'}</dd>
              </div>
              <div><dt>Wipeouts</dt><dd>{outcome.result.wipeouts}</dd></div>
            </dl>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} onClick={start} autoFocus>
                Paddle back out <kbd>Enter</kbd>
              </button>
              <button type="button" className={styles.secondary} onClick={() => gameRef.current?.toMenu()}>
                Main menu
              </button>
            </div>
            <a className={styles.backInline} href="/playground/">← Back to Playground</a>
          </div>
        </div>
      )}

      {!loaderGone && status !== 'no-webgl' && <Loader stage={loadStage} done={sceneReady} error={status === 'error'} />}

      {/* Touch controls */}
      {touch && playing && !paused && (
        <div className={styles.touch}>
          {TOUCH.map((button) => (
            <button
              key={button.control}
              type="button"
              className={`${styles.touchButton} ${styles[button.className]}`}
              aria-label={button.aria}
              {...touchHandlers(button.control)}
            >
              {button.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
