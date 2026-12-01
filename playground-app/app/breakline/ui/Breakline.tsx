'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { SimEvent } from '../game/events';
import type { HeldControl } from '../game/input';
import { browserStore, DEFAULT_SAVE, loadSave, recordSession, writeSave, type Quality, type SaveData } from '../game/storage';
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
      try {
        game = new Game(canvasRef.current, resolveQuality(loaded.quality), loaded.muted, {
          onHud: (snapshot) => setHud(snapshot),
          onPhase: (next, isPaused) => {
            setPhase(next);
            setPaused(isPaused);
          },
          onFinish: (result) => {
            const before = saveRef.current;
            const { save: next, newBest } = recordSession(before, result);
            setSave(next);
            setOutcome({ result, newBest, best: next.best });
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
        setStatus('ready');
      } catch (error) {
        console.error('BREAKLINE failed to start', error);
        setStatus('error');
      }
    });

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

  const playing = phase === 'countdown' || phase === 'riding' || phase === 'finishing';
  const showHud = playing || phase === 'results';
  const timeLeft = hud?.timeLeft ?? 90;
  const settings = (
    <div className={styles.settings}>
      <button type="button" className={styles.chip} onClick={toggleMute} aria-pressed={!save.muted}>
        {save.muted ? 'Sound off' : 'Sound on'}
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

      {/* Start screen */}
      {phase === 'menu' && status === 'ready' && (
        <div className={styles.menuLayer}>
          <div className={styles.card + ' ' + styles.startCard}>
            <p className={styles.eyebrow}>A 90-second surf session</p>
            <h1 className={styles.wordmark}>BREAKLINE</h1>
            <p className={styles.body}>
              Drop down the face, bottom turn, drive at the lip and launch. Link maneuvers into a combo, ride clean to bank it,
              and stay ahead of the whitewater.
            </p>
            <div className={styles.bestRow}>
              <span>Personal best</span>
              <strong>{formatScore(save.best)}</strong>
            </div>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} onClick={start} autoFocus>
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
      {phase === 'menu' && status === 'loading' && (
        <div className={styles.menuLayer}>
          <div className={styles.card + ' ' + styles.startCard}>
            <h1 className={styles.wordmark}>BREAKLINE</h1>
            <p className={styles.body}>Waxing the board…</p>
          </div>
        </div>
      )}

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
            <p className={styles.eyebrow}>Session over</p>
            <p className={styles.total}>{formatScore(outcome.result.score)}</p>
            {outcome.newBest && <p className={styles.newBest}>New personal best</p>}
            <dl className={styles.stats}>
              <div><dt>Personal best</dt><dd>{formatScore(outcome.best)}</dd></div>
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
