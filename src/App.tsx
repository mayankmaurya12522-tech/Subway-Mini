import { useEffect, useRef, useState } from 'react';
import { RailpulseGame, type HudSnapshot } from './game/game';
import { loadProgress } from './game/rules';

function CoinBadgeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#78350f" />
      <circle cx="12" cy="12" r="8.8" fill="#fbbf24" stroke="#fef08a" strokeWidth="1.2" />
      <polygon points="12,6.4 15.2,12 12,17.6 8.8,12" fill="#f59e0b" stroke="#fffbeb" strokeWidth="0.9" />
    </svg>
  );
}

function MuteIcon({ muted }: { muted: boolean }) {
  if (muted) {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" fillOpacity="0.2" />
        <line x1="22" y1="9" x2="16" y2="15" />
        <line x1="16" y1="9" x2="22" y2="15" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" fillOpacity="0.2" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4.5" height="14" rx="1.2" />
      <rect x="13.5" y="5" width="4.5" height="14" rx="1.2" />
    </svg>
  );
}

function TitleEmblem() {
  return (
    <svg viewBox="0 0 420 112" className="w-full max-w-[360px] sm:max-w-[420px] h-auto" role="img" aria-label="Railpulse: Skyline Run">
      {/* Track chevron crest */}
      <g transform="translate(8, 12)">
        <polygon points="0,42 26,6 52,6 26,42 52,78 26,78" fill="#0ea5e9" stroke="#082f49" strokeWidth="3" />
        <polygon points="22,42 44,12 64,12 42,42 64,72 44,72" fill="#f97316" stroke="#431407" strokeWidth="2.5" />
        <polygon points="40,42 54,24 68,24 54,42 68,60 54,60" fill="#fde047" />
      </g>
      {/* Title wordmark */}
      <text
        x="84"
        y="56"
        fill="#f8fafc"
        stroke="#081226"
        strokeWidth="6"
        paintOrder="stroke fill"
        fontFamily="'Chakra Petch', sans-serif"
        fontWeight="700"
        fontSize="48"
        letterSpacing="2"
      >
        RAILPULSE
      </text>
      <text
        x="87"
        y="86"
        fill="#38bdf8"
        stroke="#081226"
        strokeWidth="4"
        paintOrder="stroke fill"
        fontFamily="'Chakra Petch', sans-serif"
        fontWeight="700"
        fontSize="20"
        letterSpacing="5.5"
      >
        SKYLINE RUN
      </text>
    </svg>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<RailpulseGame | null>(null);
  const [showHowToPlay, setShowHowToPlay] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const saved = loadProgress(typeof window !== 'undefined' ? window.localStorage : undefined);
    return {
      phase: 'title',
      score: 0,
      distance: 0,
      coins: 0,
      bestScore: saved.bestScore,
      totalCoins: saved.totalCoins,
      speed: 12,
      isNewBest: false,
      muted: saved.muted,
    };
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const game = new RailpulseGame(
      container,
      (snapshot) => {
        setHud(snapshot);
      },
      autostart,
    );
    gameRef.current = game;

    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  const handleStart = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setShowHowToPlay(false);
    gameRef.current?.startRun();
  };

  const handlePauseToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    gameRef.current?.togglePause();
  };

  const handleMuteToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    gameRef.current?.toggleMute();
  };

  const handleReturnToTitle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    setShowHowToPlay(false);
    gameRef.current?.returnToTitle();
  };

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="game-canvas-host" />

      {/* Full-viewport HUD / Overlay Shell (pointer-events-none so swipes hit canvas) */}
      <div className="fixed inset-0 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
        {/* TOP BAR */}
        <div className="flex items-start justify-between gap-3">
          {/* Active Gameplay Score Cluster */}
          {hud.phase !== 'title' ? (
            <div className="hud-plate rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 flex items-center gap-3 sm:gap-5">
              <div>
                <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-sky-300">
                  Score
                </div>
                <div
                  data-testid="hud-score"
                  className="font-display text-2xl sm:text-3xl font-bold leading-none text-white tabular-nums hud-text-stroke"
                >
                  {hud.score}
                </div>
              </div>
              <div className="h-7 sm:h-8 w-px bg-sky-400/25" />
              <div>
                <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-300">
                  Distance
                </div>
                <div
                  data-testid="hud-distance"
                  className="font-display text-lg sm:text-xl font-bold leading-none text-sky-100 tabular-nums"
                >
                  {hud.distance}m
                </div>
              </div>
            </div>
          ) : (
            <div className="hud-plate rounded-xl px-3.5 py-2 flex items-center gap-4">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-sky-300">
                  Best Score
                </div>
                <div
                  data-testid="title-best-score"
                  className="font-display text-xl font-bold leading-tight text-white tabular-nums"
                >
                  {hud.bestScore}
                </div>
              </div>
              <div className="h-7 w-px bg-sky-400/25" />
              <div className="flex items-center gap-2">
                <CoinBadgeIcon />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                    Bank
                  </div>
                  <div className="font-display text-xl font-bold leading-tight text-amber-200 tabular-nums">
                    {hud.totalCoins}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Top-Right Coin Counter & Utility Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5 pointer-events-auto">
            {hud.phase !== 'title' && (
              <div className="hud-plate rounded-xl px-3 sm:px-3.5 py-2 flex items-center gap-1.5 sm:gap-2">
                <CoinBadgeIcon />
                <span
                  data-testid="hud-coins"
                  className="font-display text-xl sm:text-2xl font-bold text-amber-300 tabular-nums"
                >
                  {hud.coins}
                </span>
              </div>
            )}

            <button
              type="button"
              tabIndex={-1}
              onClick={handleMuteToggle}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              title={hud.muted ? 'Unmute (M)' : 'Mute (M)'}
              className="hud-plate w-11 h-11 rounded-xl flex items-center justify-center text-sky-100 hover:bg-sky-500/30 active:scale-95 transition-transform cursor-pointer"
            >
              <MuteIcon muted={hud.muted} />
            </button>

            {(hud.phase === 'playing' || hud.phase === 'paused') && (
              <button
                type="button"
                tabIndex={-1}
                onClick={handlePauseToggle}
                aria-label={hud.phase === 'paused' ? 'Resume game' : 'Pause game'}
                title="Pause (P / Esc)"
                className="hud-plate w-11 h-11 rounded-xl flex items-center justify-center text-sky-100 hover:bg-sky-500/30 active:scale-95 transition-transform cursor-pointer"
              >
                <PauseIcon />
              </button>
            )}
          </div>
        </div>

        {/* TITLE SCREEN OVERLAY (centered in calm upper sky negative space above the runner) */}
        {hud.phase === 'title' && (
          <div className="mx-auto mt-2 sm:mt-4 mb-auto flex flex-col items-center text-center max-w-lg gap-3.5">
            <TitleEmblem />

            <div className="flex flex-wrap items-center justify-center gap-3 pointer-events-auto">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="font-display text-xl sm:text-2xl font-bold tracking-wider uppercase px-8 py-3.5 rounded-xl bg-amber-400 text-slate-950 border-2 border-amber-200 shadow-[0_6px_0_#b45309,0_12px_28px_rgba(0,0,0,0.45)] hover:bg-amber-300 active:translate-y-1 active:shadow-[0_2px_0_#b45309] transition-all cursor-pointer min-h-[52px]"
              >
                Play Run
              </button>

              <button
                type="button"
                aria-expanded={showHowToPlay}
                onClick={() => setShowHowToPlay((v) => !v)}
                className="font-display text-base font-bold tracking-wide uppercase px-5 py-3.5 rounded-xl hud-plate text-sky-100 hover:bg-sky-500/25 active:scale-95 transition-all cursor-pointer min-h-[52px]"
              >
                {showHowToPlay ? 'Hide Controls' : 'How to Play'}
              </button>
            </div>

            {showHowToPlay && (
              <div className="modal-card rounded-2xl p-4 sm:p-5 w-full pointer-events-auto text-left text-sm text-slate-200 space-y-2.5">
                <div className="font-display text-base font-bold uppercase tracking-wider text-sky-300">
                  Controls & Rules
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
                  <div>
                    <span className="font-bold text-amber-300">Switch Lanes:</span> A / D or ← / → (Swipe Left/Right)
                  </div>
                  <div>
                    <span className="font-bold text-amber-300">Jump Barrier:</span> W / ↑ / Space (Swipe Up)
                  </div>
                  <div>
                    <span className="font-bold text-amber-300">Slide Under:</span> S / ↓ (Swipe Down)
                  </div>
                  <div>
                    <span className="font-bold text-amber-300">Pause / Mute:</span> P or Esc · M
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Dodge oncoming metro trains and roadblocks, leap over orange barriers, slide under overhead gantries, and grab gold tokens as speed ramps up.
                </p>
              </div>
            )}
          </div>
        )}

        {/* PAUSE MODAL */}
        {hud.phase === 'paused' && (
          <div className="my-auto mx-auto w-full max-w-sm pointer-events-auto">
            <div className="modal-card rounded-2xl p-6 text-center space-y-5" role="dialog" aria-label="Game Paused">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-sky-300">
                  Run Paused
                </div>
                <h2 className="font-display text-3xl font-bold text-white mt-1">
                  SYSTEM HOLD
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3 text-left">
                <div className="hud-plate rounded-xl px-3.5 py-2.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-300">Score</div>
                  <div className="font-display text-2xl font-bold text-white tabular-nums">{hud.score}</div>
                </div>
                <div className="hud-plate rounded-xl px-3.5 py-2.5">
                  <div className="text-[11px] uppercase tracking-wider text-amber-300">Coins</div>
                  <div className="font-display text-2xl font-bold text-amber-300 tabular-nums">{hud.coins}</div>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handlePauseToggle}
                  className="font-display text-lg font-bold uppercase tracking-wider w-full py-3 rounded-xl bg-amber-400 text-slate-950 border-2 border-amber-200 hover:bg-amber-300 active:scale-[0.98] transition-all cursor-pointer min-h-[48px]"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={handleStart}
                  className="font-display text-base font-bold uppercase tracking-wider w-full py-3 rounded-xl hud-plate text-white hover:bg-sky-500/25 active:scale-[0.98] transition-all cursor-pointer min-h-[46px]"
                >
                  Restart Run
                </button>
                <button
                  type="button"
                  onClick={handleReturnToTitle}
                  className="font-display text-sm font-bold uppercase tracking-wider w-full py-2.5 rounded-xl bg-slate-800/80 text-slate-200 border border-slate-600/50 hover:bg-slate-700/80 cursor-pointer min-h-[44px]"
                >
                  Main Menu
                </button>
              </div>
            </div>
          </div>
        )}

        {/* GAME OVER MODAL */}
        {hud.phase === 'gameover' && (
          <div className="my-auto mx-auto w-full max-w-md pointer-events-auto">
            <div className="modal-card rounded-2xl p-6 text-center space-y-5" role="dialog" aria-label="Game Over">
              <div>
                {hud.isNewBest ? (
                  <div className="inline-block px-3 py-1 rounded-md bg-amber-400 text-slate-950 font-display text-xs font-bold uppercase tracking-widest mb-1.5">
                    New High Score
                  </div>
                ) : (
                  <div className="text-xs font-bold uppercase tracking-widest text-rose-400">
                    Collision Detected
                  </div>
                )}
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
                  RUN COMPLETE
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3 text-left">
                <div className="hud-plate rounded-xl px-4 py-3">
                  <div className="text-[11px] uppercase tracking-wider text-sky-300">Final Score</div>
                  <div data-testid="gameover-score" className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
                    {hud.score}
                  </div>
                </div>
                <div className="hud-plate rounded-xl px-4 py-3">
                  <div className="text-[11px] uppercase tracking-wider text-amber-300">Best Score</div>
                  <div data-testid="gameover-best" className="font-display text-2xl sm:text-3xl font-bold text-amber-300 tabular-nums">
                    {hud.bestScore}
                  </div>
                </div>
                <div className="hud-plate rounded-xl px-4 py-2.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-300">Distance</div>
                  <div className="font-display text-xl font-bold text-sky-100 tabular-nums">
                    {hud.distance}m
                  </div>
                </div>
                <div className="hud-plate rounded-xl px-4 py-2.5">
                  <div className="text-[11px] uppercase tracking-wider text-amber-300">Coins</div>
                  <div className="font-display text-xl font-bold text-amber-200 tabular-nums">
                    {hud.coins}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  data-start="true"
                  onClick={handleStart}
                  className="flex-1 font-display text-lg font-bold uppercase tracking-wider py-3.5 px-5 rounded-xl bg-amber-400 text-slate-950 border-2 border-amber-200 shadow-[0_4px_0_#b45309] hover:bg-amber-300 active:translate-y-0.5 transition-all cursor-pointer min-h-[50px]"
                >
                  Restart (Enter)
                </button>
                <button
                  type="button"
                  onClick={handleReturnToTitle}
                  className="font-display text-base font-bold uppercase tracking-wider py-3.5 px-5 rounded-xl hud-plate text-sky-100 hover:bg-sky-500/25 active:scale-[0.98] transition-all cursor-pointer min-h-[50px]"
                >
                  Main Menu
                </button>
              </div>
            </div>
          </div>
        )}

        {/* BOTTOM SAFE MARGIN HINT */}
        <div className="flex items-end justify-between gap-4">
          {hud.phase === 'title' ? (
            <p className="text-xs sm:text-sm font-medium text-sky-100/90 hud-text-stroke tracking-wide">
              A/D or Swipe Lanes · Space/Up Jump · S/Down Slide · Enter Start
            </p>
          ) : hud.phase === 'playing' ? (
            <div className="text-[11px] font-bold uppercase tracking-widest text-sky-200/80 hud-text-stroke tabular-nums">
              Speed {hud.speed} m/s
            </div>
          ) : (
            <div />
          )}
        </div>
      </div>
    </div>
  );
}
