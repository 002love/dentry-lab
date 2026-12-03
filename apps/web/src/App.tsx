import {
  DEFAULT_CONFIG,
  DotWave,
  useDotWave,
  type DotWaveConfig,
  type FrameStats,
  type WaveOrigin,
  type WavePalette,
  type WaveRevealMode,
} from '@dentry/lab/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_STATES, LAB_EFFECTS, type CardEnv } from './cardStates';
import {
  generateReactSnippet,
  generateVanillaSnippet,
  type CodeFormat,
  type PaletteMode,
} from './codeGen';

declare global {
  interface Window {
    __dotwave?: {
      trigger: (palette?: WavePalette) => void;
      renderAt: (progress: number, palette: WavePalette, stateId?: CardEnv) => void;
      updateConfig: (patch: Partial<DotWaveConfig>) => void;
      setReducedMotionOverride: (value: boolean | null) => void;
      getLastStats: () => FrameStats | null;
      isRunning: () => boolean;
      isWebGLReady: () => boolean;
      getStateId: () => CardEnv;
      getSwapEvents: () => Array<{ time: number; progress: number; stateId: CardEnv }>;
    };
  }
}

interface TransitionState {
  env: CardEnv;
  seq: number;
  palette: WavePalette;
}

export function App() {
  const dotWave = useDotWave();

  const [config, setConfig] = useState<DotWaveConfig>({ ...DEFAULT_CONFIG });
  const [paletteMode, setPaletteMode] = useState<PaletteMode>('auto');
  const [affectButton, setAffectButton] = useState<boolean>(true);
  const [codeFormat, setCodeFormat] = useState<CodeFormat>('react');
  const [copied, setCopied] = useState<boolean>(false);

  const [transition, setTransition] = useState<TransitionState>({
    env: 'staging',
    seq: 0,
    palette: CARD_STATES.staging.defaultPalette,
  });

  // Refs for zero-re-render 60fps HUD updates & verification hooks
  const hudPhaseRef = useRef<HTMLSpanElement | null>(null);
  const hudFpsRef = useRef<HTMLSpanElement | null>(null);
  const paletteModeRef = useRef<PaletteMode>(paletteMode);
  paletteModeRef.current = paletteMode;
  const envRef = useRef<CardEnv>(transition.env);
  envRef.current = transition.env;
  const swapEventsRef = useRef<Array<{ time: number; progress: number; stateId: CardEnv }>>([]);

  const updateHud = useCallback((stats: FrameStats) => {
    if (hudPhaseRef.current) {
      hudPhaseRef.current.textContent = stats.phase;
    }
    if (hudFpsRef.current && stats.frameCount > 0) {
      hudFpsRef.current.textContent = `avg ${stats.avgFps.toFixed(1)} fps · min ${stats.minFps.toFixed(0)} · p95 ${stats.p95FrameMs.toFixed(1)}ms`;
    }
  }, []);

  const handleSwap = useCallback(() => {
    const stats = dotWave.getStats();
    swapEventsRef.current.push({
      time: performance.now(),
      progress: stats?.progress ?? 0,
      stateId: envRef.current,
    });
  }, [dotWave]);

  const triggerNext = useCallback(
    (forcedPalette?: WavePalette, overrideMode?: PaletteMode) => {
      setTransition((prev) => {
        const nextEnv: CardEnv = prev.env === 'staging' ? 'production' : 'staging';
        const mode = overrideMode ?? paletteModeRef.current;
        const resolvedPalette: WavePalette =
          forcedPalette ?? (mode === 'auto' ? CARD_STATES[prev.env].defaultPalette : mode);
        return {
          env: nextEnv,
          seq: prev.seq + 1,
          palette: resolvedPalette,
        };
      });
    },
    []
  );

  const handleReset = useCallback(() => {
    setPaletteMode('auto');
    setConfig({ ...DEFAULT_CONFIG });
    setAffectButton(true);
    triggerNext(undefined, 'auto');
  }, [triggerNext]);

  const handleSelectReveal = useCallback(
    (reveal: WaveRevealMode) => {
      setConfig((prev) => ({ ...prev, reveal }));
      triggerNext();
    },
    [triggerNext]
  );

  const handleSelectPalette = useCallback(
    (mode: PaletteMode) => {
      setPaletteMode(mode);
      triggerNext(undefined, mode);
    },
    [triggerNext]
  );

  const handleSelectOrigin = useCallback(
    (origin: WaveOrigin) => {
      setConfig((prev) => ({ ...prev, origin }));
      triggerNext();
    },
    [triggerNext]
  );

  // Spacebar shortcut (matching original playground UX)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        triggerNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerNext]);

  // Expose deterministic inspection API for cross-browser verification
  useEffect(() => {
    window.__dotwave = {
      trigger: (palette) => triggerNext(palette),
      renderAt: (progress, palette, stateId) => {
        if (stateId) {
          setTransition((prev) => ({
            ...prev,
            env: stateId,
            palette,
          }));
        }
        dotWave.renderAt(progress, palette);
      },
      updateConfig: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
      setReducedMotionOverride: (value) => {
        dotWave.ref.current?.setReducedMotionOverride(value);
      },
      getLastStats: () => dotWave.getStats(),
      isRunning: () => dotWave.isRunning(),
      isWebGLReady: () => dotWave.isWebGLReady(),
      getStateId: () => envRef.current,
      getSwapEvents: () => [...swapEventsRef.current],
    };

    return () => {
      delete window.__dotwave;
    };
  }, [dotWave, triggerNext]);

  const codeSnippet = useMemo(
    () =>
      codeFormat === 'react'
        ? generateReactSnippet({ config, paletteMode, affectButton })
        : generateVanillaSnippet({ config, paletteMode, affectButton }),
    [codeFormat, config, paletteMode, affectButton]
  );

  const copyTimerRef = useRef<number | null>(null);
  const handleCopyCode = useCallback(async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(codeSnippet);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = codeSnippet;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600);
    }
  }, [codeSnippet]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const currentCard = CARD_STATES[transition.env];

  const ctaButton = (
    <button
      className="dw-cta"
      id="dw-cta"
      type="button"
      onClick={() => triggerNext()}
    >
      <span className="dw-cta-label" id="dw-cta-label">
        {currentCard.cta}
      </span>
    </button>
  );

  const durationSec = `${(config.durationMs / 1000).toFixed(1)}s`;
  const afterglowPct = Math.round(config.afterglow * 100);
  const distortionPct = Math.round(config.distortion * 100);
  const intensityPct = Math.round(config.intensity * 100);

  return (
    <div className="lab-shell">
      {/* Top minimal navigation for lab.dentry.rocks */}
      <header className="lab-nav">
        <div className="lab-brand">
          <span className="lab-dot" aria-hidden="true" />
          <span className="lab-wordmark">lab.dentry.rocks</span>
          <span className="lab-badge">MIT</span>
        </div>

        <nav className="lab-effects-nav" aria-label="Lab effects">
          {LAB_EFFECTS.map((effect) => (
            <button
              key={effect.id}
              type="button"
              disabled={effect.status !== 'live'}
              className={`lab-effect-pill${effect.status === 'live' ? ' is-active' : ''}`}
              aria-current={effect.status === 'live' ? 'page' : undefined}
            >
              <span className="pill-idx">{effect.index}</span>
              <span>{effect.name}</span>
            </button>
          ))}
        </nav>

        <div className="lab-meta">
          <span className="lab-pkg">@dentry/lab</span>
          <span className="lab-meta-sep" aria-hidden="true">
            ·
          </span>
          <span className="lab-deps">0 runtime deps</span>
        </div>
      </header>

      <main className="workbench">
        {/* Left / Center: Hero Stage + Copy Code Drawer */}
        <section className="stage">
          <div className="stage-frame">
            <DotWave
              ref={dotWave.ref}
              trigger={transition.seq}
              palette={transition.palette}
              reveal={config.reveal}
              origin={config.origin}
              durationMs={config.durationMs}
              afterglow={config.afterglow}
              cellSize={config.cellSize}
              distortion={config.distortion}
              intensity={config.intensity}
              breathe={config.breathe}
              bgColor="#232327"
              borderRadius={26}
              bleedPx={18}
              className="dw-card"
              contentClassName="dw-card-inner"
              aria-live="polite"
              onSwap={handleSwap}
              onStats={updateHud}
              onComplete={updateHud}
              overlay={affectButton ? undefined : ctaButton}
              overlayClassName="dw-cta-wrap is-floating"
            >
              <div className="card-body">
                <div className="card-emblem" id="card-emblem" aria-hidden="true">
                  {currentCard.emblem}
                </div>
                <p className="card-subtitle" id="card-subtitle">
                  {currentCard.subtitle}
                </p>
                <div className="card-metric">
                  <span className="metric-value" id="metric-value">
                    {currentCard.metricValue}
                  </span>
                  <span className="metric-unit" id="metric-unit">
                    {currentCard.metricUnit}
                  </span>
                </div>

                <div className="card-panel">
                  {currentCard.rows.map(([label, value], i) => (
                    <div className="panel-row" key={label}>
                      <span className="row-label" id={`row-${i}-label`}>
                        {label}
                      </span>
                      <span className="row-value" id={`row-${i}-value`}>
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {affectButton ? (
                <div className="dw-cta-wrap" id="dw-cta-wrap">
                  {ctaButton}
                </div>
              ) : (
                <div className="dw-cta-spacer" aria-hidden="true" />
              )}
            </DotWave>
          </div>

          <div className="hud-metrics" id="hud-metrics">
            <span className="hud-phase" id="hud-phase" ref={hudPhaseRef}>
              idle
            </span>
            <span className="hud-sep">·</span>
            <span id="hud-fps" ref={hudFpsRef}>
              click button or press Space
            </span>
          </div>
        </section>

        {/* Right: Studio Controls Inspector + Copy Code */}
        <aside className="sidebar" aria-label="Animation settings and code">
          <section className="inspector" aria-label="Animation settings">
            <div className="inspector-head">
              <span className="inspector-title">dotwave</span>
              <div className="inspector-actions">
                <button
                  type="button"
                  className="mini-btn"
                  id="btn-trigger"
                  onClick={() => triggerNext()}
                >
                  Play
                </button>
                <button
                  type="button"
                  className="mini-btn is-ghost"
                  id="btn-reset"
                  onClick={handleReset}
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="ctrl-group">
              <span className="ctrl-label">Reveal Mode</span>
              <div className="segmented segmented-2" role="group" aria-label="Reveal mode">
                <button
                  type="button"
                  className={`seg-btn${config.reveal === 'wave' ? ' is-active' : ''}`}
                  data-reveal="wave"
                  onClick={() => handleSelectReveal('wave')}
                >
                  Wave Reveal
                </button>
                <button
                  type="button"
                  className={`seg-btn${config.reveal === 'dissolve' ? ' is-active' : ''}`}
                  data-reveal="dissolve"
                  onClick={() => handleSelectReveal('dissolve')}
                >
                  Dissolve First
                </button>
              </div>
            </div>

            <div className="ctrl-group">
              <span className="ctrl-label">Palette</span>
              <div className="segmented segmented-5" role="group" aria-label="Wave palette">
                {(
                  [
                    ['auto', 'Auto'],
                    ['warm', 'Solar'],
                    ['prism', 'Prism'],
                    ['aurora', 'Aurora'],
                    ['mono', 'Mono'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`seg-btn${paletteMode === value ? ' is-active' : ''}`}
                    data-palette={value}
                    onClick={() => handleSelectPalette(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ctrl-group">
              <span className="ctrl-label">Wave Origin</span>
              <div className="segmented segmented-3" role="group" aria-label="Wave origin">
                {(
                  [
                    ['bottom', 'Bottom'],
                    ['center', 'Center'],
                    ['top', 'Top'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`seg-btn${config.origin === value ? ' is-active' : ''}`}
                    data-origin={value}
                    onClick={() => handleSelectOrigin(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ctrl-divider" />

            <div className="slider-row">
              <div className="slider-head">
                <label htmlFor="sl-duration">Duration</label>
                <span className="slider-val" id="val-duration">
                  {durationSec}
                </span>
              </div>
              <input
                id="sl-duration"
                type="range"
                min={1100}
                max={4600}
                step={100}
                value={config.durationMs}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, durationMs: Number(e.target.value) }))
                }
              />
            </div>

            <div className="slider-row">
              <div className="slider-head">
                <label htmlFor="sl-afterglow">Edge Particles</label>
                <span className="slider-val" id="val-afterglow">
                  {afterglowPct}%
                </span>
              </div>
              <input
                id="sl-afterglow"
                type="range"
                min={0}
                max={100}
                step={2}
                value={afterglowPct}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    afterglow: Number(e.target.value) / 100,
                  }))
                }
              />
            </div>

            <div className="slider-row">
              <div className="slider-head">
                <label htmlFor="sl-cell">Dot Size</label>
                <span className="slider-val" id="val-cell">
                  {config.cellSize.toFixed(1)}px
                </span>
              </div>
              <input
                id="sl-cell"
                type="range"
                min={2.4}
                max={8.0}
                step={0.1}
                value={config.cellSize}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, cellSize: Number(e.target.value) }))
                }
              />
            </div>

            <div className="slider-row">
              <div className="slider-head">
                <label htmlFor="sl-distortion">RGB Split</label>
                <span className="slider-val" id="val-distortion">
                  {distortionPct === 0 ? 'off' : `${distortionPct}%`}
                </span>
              </div>
              <input
                id="sl-distortion"
                type="range"
                min={0}
                max={200}
                step={5}
                value={distortionPct}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    distortion: Number(e.target.value) / 100,
                  }))
                }
              />
            </div>

            <div className="slider-row">
              <div className="slider-head">
                <label htmlFor="sl-intensity">Wave Glow</label>
                <span className="slider-val" id="val-intensity">
                  {intensityPct}%
                </span>
              </div>
              <input
                id="sl-intensity"
                type="range"
                min={40}
                max={160}
                step={5}
                value={intensityPct}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    intensity: Number(e.target.value) / 100,
                  }))
                }
              />
            </div>

            <div className="ctrl-divider" />

            <div className="toggles-grid">
              <label className="toggle">
                <input
                  type="checkbox"
                  id="toggle-button"
                  checked={affectButton}
                  onChange={(e) => setAffectButton(e.target.checked)}
                />
                <span>Affect button</span>
              </label>
              <label className="toggle">
                <input
                  type="checkbox"
                  id="toggle-breathe"
                  checked={config.breathe}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, breathe: e.target.checked }))
                  }
                />
                <span>Card breathe</span>
              </label>
            </div>
          </section>

          {/* Dynamic Copy Code block */}
          <section className="code-panel" aria-label="Copy code">
            <div className="code-panel-head">
              <div className="code-tabs" role="tablist" aria-label="Code language">
                <button
                  type="button"
                  role="tab"
                  aria-selected={codeFormat === 'react'}
                  className={`code-tab${codeFormat === 'react' ? ' is-active' : ''}`}
                  data-code-tab="react"
                  onClick={() => setCodeFormat('react')}
                >
                  React JSX
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={codeFormat === 'vanilla'}
                  className={`code-tab${codeFormat === 'vanilla' ? ' is-active' : ''}`}
                  data-code-tab="vanilla"
                  onClick={() => setCodeFormat('vanilla')}
                >
                  Vanilla TS
                </button>
              </div>
              <button
                type="button"
                className={`mini-btn${copied ? ' is-copied' : ''}`}
                id="btn-copy-code"
                onClick={handleCopyCode}
              >
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
            <pre className="code-pre" id="code-snippet">
              <code>{codeSnippet}</code>
            </pre>
          </section>
        </aside>
      </main>
    </div>
  );
}
