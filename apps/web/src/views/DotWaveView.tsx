import {
  DEFAULT_CONFIG,
  DOTWAVE_PRESETS,
  DotWave,
  useDotWave,
  type DotWaveConfig,
  type DotWavePresetName,
  type FrameStats,
  type WaveOrigin,
  type WavePalette,
  type WaveRevealMode,
} from '@dentryrocks/lab/react';
import { Check, Copy, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_STATES, type CardEnv } from '@/cardStates';
import {
  DOTWAVE_API_PROPS,
  PALETTE_GLOW,
  PALETTE_SWATCHES,
  generatePropsSnippet,
  generateReactSnippet,
  generateVanillaSnippet,
  getPackageInstallCommand,
  type CodeFormat,
  type PackageManager,
  type PaletteMode,
} from '@/codeGen';
import { CodeBlock, copyTextToClipboard } from '@/components/CodeBlock';
import { EffectDocs } from '@/components/EffectDocs';
import { FillSlider } from '@/components/FillSlider';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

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

const PRESET_LIST: ReadonlyArray<{
  id: DotWavePresetName;
  label: string;
  palette: WavePalette;
  keyHint: string;
}> = [
  { id: 'solarWave', label: 'Solar Wave', palette: 'warm', keyHint: '1' },
  { id: 'prismDissolve', label: 'Prism Dissolve', palette: 'prism', keyHint: '2' },
  { id: 'auroraBurst', label: 'Aurora Burst', palette: 'aurora', keyHint: '3' },
  { id: 'monoMinimal', label: 'Mono Minimal', palette: 'mono', keyHint: '4' },
];

const PALETTE_MODES: readonly PaletteMode[] = ['auto', 'warm', 'prism', 'aurora', 'mono'];

function shouldIgnoreGlobalShortcut(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' ||
    tag === 'A' ||
    target.isContentEditable
  ) {
    return true;
  }
  if (target.getAttribute('role') === 'slider' || target.getAttribute('role') === 'tab') {
    return true;
  }
  if (target.closest('[aria-label="Animation parameters"]')) {
    return true;
  }
  return false;
}

interface DotWaveViewProps {
  pm: PackageManager;
  onPmChange: (pm: PackageManager) => void;
  stageTab: 'preview' | 'code';
  onStageTabChange: (tab: 'preview' | 'code') => void;
  searchOpen: boolean;
  pendingPreset: DotWavePresetName | null;
  onConsumePendingPreset: () => void;
}

export function DotWaveView({
  pm,
  onPmChange,
  stageTab,
  onStageTabChange,
  searchOpen,
  pendingPreset,
  onConsumePendingPreset,
}: DotWaveViewProps) {
  const dotWave = useDotWave();

  const [config, setConfig] = useState<DotWaveConfig>({ ...DEFAULT_CONFIG });
  const [paletteMode, setPaletteMode] = useState<PaletteMode>('auto');
  const [affectButton, setAffectButton] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<DotWavePresetName | null>('solarWave');

  const [codeFormat, setCodeFormat] = useState<CodeFormat>('react');
  const [installTab, setInstallTab] = useState<'cli' | 'package'>('cli');

  const [heroCopied, setHeroCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [propsCopied, setPropsCopied] = useState(false);
  const [waveGlowActive, setWaveGlowActive] = useState(false);
  const heroCopyTimer = useRef<number | null>(null);
  const codeCopyTimer = useRef<number | null>(null);
  const propsCopyTimer = useRef<number | null>(null);
  const playgroundRef = useRef<HTMLElement | null>(null);
  const hasAutoPlayedRef = useRef(false);

  const [transition, setTransition] = useState<TransitionState>({
    env: 'staging',
    seq: 0,
    palette: CARD_STATES.staging.defaultPalette,
  });

  const hudPhaseRef = useRef<HTMLSpanElement | null>(null);
  const hudFpsRef = useRef<HTMLSpanElement | null>(null);
  const paletteModeRef = useRef<PaletteMode>(paletteMode);
  paletteModeRef.current = paletteMode;
  const envRef = useRef<CardEnv>(transition.env);
  envRef.current = transition.env;
  const swapEventsRef = useRef<Array<{ time: number; progress: number; stateId: CardEnv }>>([]);

  useEffect(() => {
    return () => {
      if (heroCopyTimer.current !== null) window.clearTimeout(heroCopyTimer.current);
      if (codeCopyTimer.current !== null) window.clearTimeout(codeCopyTimer.current);
      if (propsCopyTimer.current !== null) window.clearTimeout(propsCopyTimer.current);
    };
  }, []);

  const updateHud = useCallback((stats: FrameStats) => {
    if (hudPhaseRef.current) {
      hudPhaseRef.current.textContent = stats.phase;
    }
    if (hudFpsRef.current && stats.frameCount > 0) {
      hudFpsRef.current.textContent = `${stats.avgFps.toFixed(0)} fps`;
    }
  }, []);

  const handleComplete = useCallback(
    (stats: FrameStats) => {
      updateHud(stats);
      setWaveGlowActive(false);
    },
    [updateHud]
  );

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
      setWaveGlowActive(true);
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

  useEffect(() => {
    const el = playgroundRef.current;
    if (!el || hasAutoPlayedRef.current) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    let timer: number | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !hasAutoPlayedRef.current) {
          hasAutoPlayedRef.current = true;
          observer.disconnect();
          timer = window.setTimeout(() => triggerNext(), 420);
        }
      },
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [triggerNext]);

  const handleReset = useCallback(() => {
    setPaletteMode('auto');
    setConfig({ ...DEFAULT_CONFIG });
    setAffectButton(true);
    setActivePreset('solarWave');
    triggerNext(undefined, 'auto');
  }, [triggerNext]);

  const handleApplyPreset = useCallback(
    (presetName: DotWavePresetName) => {
      const p = DOTWAVE_PRESETS[presetName];
      setActivePreset(presetName);
      setPaletteMode(p.palette);
      setConfig({
        reveal: p.reveal,
        origin: p.origin,
        durationMs: p.durationMs,
        afterglow: p.afterglow,
        cellSize: p.cellSize,
        distortion: p.distortion,
        intensity: p.intensity,
        breathe: p.breathe,
      });
      onStageTabChange('preview');
      triggerNext(p.palette, p.palette);
    },
    [triggerNext, onStageTabChange]
  );

  useEffect(() => {
    if (pendingPreset) {
      handleApplyPreset(pendingPreset);
      onConsumePendingPreset();
    }
  }, [pendingPreset, handleApplyPreset, onConsumePendingPreset]);

  const handleSelectReveal = useCallback(
    (reveal: WaveRevealMode) => {
      setActivePreset(null);
      setConfig((prev) => ({ ...prev, reveal }));
      triggerNext();
    },
    [triggerNext]
  );

  const handleSelectPalette = useCallback(
    (mode: PaletteMode) => {
      setActivePreset(null);
      setPaletteMode(mode);
      triggerNext(undefined, mode);
    },
    [triggerNext]
  );

  const handleSelectOrigin = useCallback(
    (origin: WaveOrigin) => {
      setActivePreset(null);
      setConfig((prev) => ({ ...prev, origin }));
      triggerNext();
    },
    [triggerNext]
  );

  // Global keyboard shortcuts (Space, R, C, 1-4)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        searchOpen ||
        shouldIgnoreGlobalShortcut(e.target) ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        onStageTabChange('preview');
        triggerNext();
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'r') {
        e.preventDefault();
        handleReset();
      } else if (key === 'c') {
        e.preventDefault();
        onStageTabChange(stageTab === 'preview' ? 'code' : 'preview');
      } else if (key === '1') {
        handleApplyPreset('solarWave');
      } else if (key === '2') {
        handleApplyPreset('prismDissolve');
      } else if (key === '3') {
        handleApplyPreset('auroraBurst');
      } else if (key === '4') {
        handleApplyPreset('monoMinimal');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    searchOpen,
    stageTab,
    onStageTabChange,
    triggerNext,
    handleReset,
    handleApplyPreset,
  ]);

  // Deterministic inspection API for cross-browser verification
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

  const reactSnippet = useMemo(
    () => generateReactSnippet({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );

  const vanillaSnippet = useMemo(
    () => generateVanillaSnippet({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );

  const propsSnippet = useMemo(
    () => generatePropsSnippet({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );

  const quickPackageCommand = useMemo(() => getPackageInstallCommand(pm), [pm]);
  const activeCode = codeFormat === 'react' ? reactSnippet : vanillaSnippet;
  const activeLang = codeFormat === 'react' ? 'tsx' : 'typescript';

  const handleCopyHeroInstall = useCallback(async () => {
    const ok = await copyTextToClipboard(quickPackageCommand);
    if (ok) {
      setHeroCopied(true);
      if (heroCopyTimer.current !== null) window.clearTimeout(heroCopyTimer.current);
      heroCopyTimer.current = window.setTimeout(() => setHeroCopied(false), 1500);
    }
  }, [quickPackageCommand]);

  const handleCopyCode = useCallback(async () => {
    const ok = await copyTextToClipboard(activeCode);
    if (ok) {
      setCodeCopied(true);
      if (codeCopyTimer.current !== null) window.clearTimeout(codeCopyTimer.current);
      codeCopyTimer.current = window.setTimeout(() => setCodeCopied(false), 1500);
    }
  }, [activeCode]);

  const handleCopyProps = useCallback(async () => {
    const ok = await copyTextToClipboard(propsSnippet);
    if (ok) {
      setPropsCopied(true);
      if (propsCopyTimer.current !== null) window.clearTimeout(propsCopyTimer.current);
      propsCopyTimer.current = window.setTimeout(() => setPropsCopied(false), 1500);
    }
  }, [propsSnippet]);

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
    <div className="mx-auto max-w-[1160px]">
      {/* Title row */}
      <section
        id="overview"
        className="scroll-mt-16 flex flex-col gap-3 pb-5 lg:flex-row lg:items-end lg:justify-between"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-[28px] leading-[32px] sm:text-[34px] sm:leading-[38px] font-semibold tracking-[-0.03em] text-foreground [text-wrap:balance]">
              DotWave
            </h1>
            <span className="font-mono text-[12px] text-subtle">
              WebGL2 · SVG refraction
            </span>
          </div>
          <p className="mt-1.5 max-w-[58ch] text-[14.5px] leading-[22px] text-muted-foreground [text-wrap:pretty]">
            Halftone wave transition over live DOM. No snapshots, no layout shift.
          </p>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={handleCopyHeroInstall}
              aria-label={`Copy ${quickPackageCommand}`}
              className="press inline-flex h-8 shrink-0 items-center gap-2.5 self-start rounded-md border border-border bg-card px-3 font-mono text-[12px] text-muted-foreground hover:border-border-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 lg:self-auto cursor-pointer"
            >
              <span className="text-faint select-none">$</span>
              <span>{quickPackageCommand}</span>
              <span className="icon-swap shrink-0" aria-hidden="true">
                <Copy
                  data-shown={heroCopied ? 'false' : 'true'}
                  className="size-3.5 text-subtle"
                  strokeWidth={1.5}
                />
                <Check
                  data-shown={heroCopied ? 'true' : 'false'}
                  className="size-3.5 text-foreground"
                  strokeWidth={1.75}
                />
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {heroCopied ? 'Copied' : `Copy ${quickPackageCommand}`}
          </TooltipContent>
        </Tooltip>
      </section>

      {/* Workbench frame: stage/code + integrated inspector */}
      <section id="playground" ref={playgroundRef} className="scroll-mt-16">
        <div className="-mx-4 border-y border-border bg-card sm:mx-0 sm:rounded-xl sm:border overflow-hidden">
          <div className="grid grid-cols-1 xl:h-[clamp(580px,calc(100dvh-168px),740px)] xl:grid-cols-[minmax(0,1fr)_300px]">
            {/* Left column: single 44px toolbar + stage or code */}
            <Tabs
              value={stageTab}
              onValueChange={(v) => onStageTabChange(v as 'preview' | 'code')}
              className="flex min-w-0 flex-col xl:min-h-0"
            >
              <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4">
                <TabsList aria-label="Workbench view">
                  <TabsTrigger value="preview" data-stage-tab="preview">
                    Preview
                  </TabsTrigger>
                  <TabsTrigger value="code" data-stage-tab="code">
                    Code
                  </TabsTrigger>
                </TabsList>

                {stageTab === 'preview' ? (
                  <button
                    type="button"
                    id="btn-trigger"
                    onClick={() => triggerNext()}
                    className="press inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
                  >
                    <Play className="size-3 fill-current" />
                    <span>Replay</span>
                    <kbd className="hidden sm:inline-flex ml-0.5 items-center rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] leading-none text-subtle">
                      Space
                    </kbd>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <SegmentedControl
                      ariaLabel="Code language"
                      dataAttrName="data-code-tab"
                      value={codeFormat}
                      onChange={setCodeFormat}
                      options={[
                        { value: 'react', label: 'React JSX' },
                        { value: 'vanilla', label: 'Vanilla TS' },
                      ]}
                    />
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          id="btn-copy-code"
                          onClick={handleCopyCode}
                          aria-label={codeCopied ? 'Copied' : 'Copy code'}
                          className={cn(
                            'press inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer',
                            codeCopied && 'text-foreground'
                          )}
                        >
                          <span className="icon-swap" aria-hidden="true">
                            <Copy
                              data-shown={codeCopied ? 'false' : 'true'}
                              className="size-3.5"
                              strokeWidth={1.5}
                            />
                            <Check
                              data-shown={codeCopied ? 'true' : 'false'}
                              className="size-3.5"
                              strokeWidth={1.75}
                            />
                          </span>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{codeCopied ? 'Copied' : 'Copy'}</TooltipContent>
                    </Tooltip>
                  </div>
                )}
              </div>

              <TabsContent
                value="preview"
                className="relative isolate flex flex-1 min-h-[540px] sm:min-h-[560px] xl:min-h-0 flex-col items-center justify-center overflow-hidden bg-stage px-4 pt-8 pb-6 sm:px-8 xl:py-8 data-[state=inactive]:hidden"
              >
                <div
                  aria-hidden="true"
                  className="stage-dots pointer-events-none absolute inset-0 -z-20"
                />
                <div
                  aria-hidden="true"
                  style={{ background: PALETTE_GLOW[transition.palette] }}
                  className={cn(
                    'pointer-events-none absolute inset-0 -z-10 transition-opacity duration-700',
                    waveGlowActive ? 'opacity-100' : 'opacity-45'
                  )}
                />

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
                  bgColor="#1b1b1b"
                  borderRadius={26}
                  bleedPx={18}
                  className="dw-card"
                  contentClassName="dw-card-inner is-media"
                  aria-live="polite"
                  onSwap={handleSwap}
                  onStats={updateHud}
                  onComplete={handleComplete}
                  overlay={affectButton ? undefined : ctaButton}
                  overlayClassName="dw-cta-wrap is-floating"
                >
                  <div className="profile-body">
                    <div className="card-banner profile-banner">
                      <img
                        src={currentCard.banner}
                        alt=""
                        style={{ objectPosition: currentCard.bannerPosition ?? 'center' }}
                      />
                    </div>

                    <div className="profile-avatar-row">
                      <div className="profile-avatar-wrap">
                        <img
                          className="profile-avatar"
                          src={currentCard.avatar}
                          alt={currentCard.name}
                        />
                        {currentCard.online && (
                          <span className="profile-online-dot" aria-hidden="true" />
                        )}
                      </div>
                      <span className="profile-badge">{currentCard.badge}</span>
                    </div>

                    <div className="profile-identity">
                      <p className="profile-name" id="card-subtitle">
                        {currentCard.name}
                      </p>
                      <p className="profile-handle">{currentCard.handle}</p>
                      <p className="profile-bio">{currentCard.bio}</p>
                    </div>

                    <div className="profile-stats">
                      {currentCard.stats.map(([value, label], i) => (
                        <div className="profile-stat" key={label}>
                          <span className="profile-stat-value" id={`row-${i}-value`}>
                            {value}
                          </span>
                          <span className="profile-stat-label" id={`row-${i}-label`}>
                            {label}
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

                {/* Signature presets right on the stage */}
                <div
                  role="group"
                  aria-label="Presets"
                  className="mt-5 flex flex-wrap items-center justify-center gap-1.5"
                >
                  {PRESET_LIST.map((preset) => {
                    const active = activePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-preset={preset.id}
                        aria-pressed={active}
                        onClick={() => handleApplyPreset(preset.id)}
                        className={cn(
                          'press inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[12.5px] cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
                          active
                            ? 'border-border-strong bg-background/95 font-medium text-foreground shadow-[0_2px_10px_rgba(0,0,0,0.35)]'
                            : 'border-border bg-background/55 text-muted-foreground hover:border-border-strong hover:bg-background/80 hover:text-foreground'
                        )}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            background: PALETTE_SWATCHES[preset.palette].gradient,
                          }}
                          className="size-3 shrink-0 rounded-full ring-1 ring-white/15"
                        />
                        <span>{preset.label}</span>
                        <kbd className="hidden sm:inline font-mono text-[10.5px] text-faint">
                          {preset.keyHint}
                        </kbd>
                      </button>
                    );
                  })}
                </div>

                <div
                  id="hud-metrics"
                  className="pointer-events-none mt-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 px-2.5 py-1 font-mono text-[11.5px] text-subtle tabular-nums backdrop-blur-sm xl:mt-0 xl:absolute xl:bottom-3.5 xl:left-4"
                >
                  <span
                    id="hud-phase"
                    ref={hudPhaseRef}
                    className="text-muted-foreground"
                  >
                    idle
                  </span>
                  <span className="text-faint">·</span>
                  <span id="hud-fps" ref={hudFpsRef}>
                    60 fps
                  </span>
                </div>

                <span className="pointer-events-none absolute bottom-4 right-4 hidden xl:inline text-[12px] text-subtle">
                  Click button or press Space
                </span>
              </TabsContent>

              <TabsContent
                value="code"
                className="flex flex-1 min-h-[490px] xl:min-h-0 flex-col bg-card data-[state=inactive]:hidden"
              >
                <CodeBlock
                  borderless
                  hideHeader
                  code={activeCode}
                  lang={activeLang}
                  codeContainerId="code-snippet"
                  className="flex-1 min-h-0"
                />
              </TabsContent>
            </Tabs>

            {/* Right column: parameter inspector */}
            <aside
              aria-label="Animation parameters"
              className="flex flex-col border-t border-border bg-card xl:min-h-0 xl:border-t-0 xl:border-l"
            >
              <div className="flex-1 divide-y divide-border xl:overflow-y-auto">
                {/* Motion */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Motion
                  </p>

                  <div className="space-y-1">
                    <span className="block text-[12px] text-muted-foreground">Reveal</span>
                    <SegmentedControl
                      ariaLabel="Reveal mode"
                      dataAttrName="data-reveal"
                      value={config.reveal}
                      onChange={handleSelectReveal}
                      options={[
                        { value: 'wave', label: 'Wave' },
                        { value: 'dissolve', label: 'Dissolve' },
                      ]}
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="block text-[12px] text-muted-foreground">Origin</span>
                    <SegmentedControl
                      ariaLabel="Wave origin"
                      dataAttrName="data-origin"
                      value={config.origin}
                      onChange={handleSelectOrigin}
                      options={[
                        { value: 'bottom', label: 'Bottom' },
                        { value: 'center', label: 'Center' },
                        { value: 'top', label: 'Top' },
                      ]}
                    />
                  </div>

                  <FillSlider
                    label="Duration"
                    valueId="val-duration"
                    value={config.durationMs}
                    defaultValue={DEFAULT_CONFIG.durationMs}
                    min={1100}
                    max={4600}
                    step={100}
                    displayValue={durationSec}
                    parseInput={(raw) => {
                      const n = Number(raw.replace(/[^0-9.]/g, ''));
                      if (!Number.isFinite(n)) return null;
                      return n < 20 ? Math.round(n * 1000) : Math.round(n);
                    }}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, durationMs: v }));
                    }}
                    onCommit={() => triggerNext()}
                  />
                </div>

                {/* Color */}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                      Color
                    </p>
                    <span className="font-mono text-[11.5px] text-muted-foreground">
                      {PALETTE_SWATCHES[paletteMode].label}
                    </span>
                  </div>

                  <div
                    role="group"
                    aria-label="Wave palette"
                    className="flex items-center gap-2.5 pl-[3px] py-1"
                  >
                    {PALETTE_MODES.map((mode) => {
                      const active = paletteMode === mode;
                      const swatch = PALETTE_SWATCHES[mode];
                      return (
                        <Tooltip key={mode}>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              data-palette={mode}
                              aria-label={swatch.label}
                              aria-pressed={active}
                              onClick={() => handleSelectPalette(mode)}
                              className={cn(
                                'press size-6 rounded-[6px] cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
                                active
                                  ? 'ring-[1.5px] ring-foreground ring-offset-2 ring-offset-card'
                                  : 'opacity-80 hover:opacity-100'
                              )}
                              style={{ background: swatch.gradient }}
                            />
                          </TooltipTrigger>
                          <TooltipContent>{swatch.label}</TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>

                {/* Texture & FX */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Texture &amp; FX
                  </p>

                  <FillSlider
                    label="Dot size"
                    valueId="val-cell"
                    value={config.cellSize}
                    defaultValue={DEFAULT_CONFIG.cellSize}
                    min={2.4}
                    max={8.0}
                    step={0.1}
                    displayValue={`${config.cellSize.toFixed(1)}px`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, cellSize: v }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="Edge particles"
                    valueId="val-afterglow"
                    value={afterglowPct}
                    defaultValue={Math.round(DEFAULT_CONFIG.afterglow * 100)}
                    min={0}
                    max={100}
                    step={2}
                    displayValue={`${afterglowPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, afterglow: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="RGB split"
                    valueId="val-distortion"
                    value={distortionPct}
                    defaultValue={Math.round(DEFAULT_CONFIG.distortion * 100)}
                    min={0}
                    max={200}
                    step={5}
                    displayValue={distortionPct === 0 ? 'off' : `${distortionPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, distortion: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="Wave glow"
                    valueId="val-intensity"
                    value={intensityPct}
                    defaultValue={Math.round(DEFAULT_CONFIG.intensity * 100)}
                    min={40}
                    max={160}
                    step={5}
                    displayValue={`${intensityPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, intensity: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />
                </div>

                {/* Behavior */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Behavior
                  </p>

                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="toggle-button"
                      className="text-[13px] text-muted-foreground cursor-pointer select-none"
                    >
                      Include CTA in wave
                    </label>
                    <Switch
                      id="toggle-button"
                      checked={affectButton}
                      onCheckedChange={setAffectButton}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="toggle-breathe"
                      className="text-[13px] text-muted-foreground cursor-pointer select-none"
                    >
                      Card breathe
                    </label>
                    <Switch
                      id="toggle-breathe"
                      checked={config.breathe}
                      onCheckedChange={(checked) => {
                        setActivePreset(null);
                        setConfig((prev) => ({ ...prev, breathe: checked }));
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Inspector footer */}
              <div className="flex h-10 shrink-0 items-center justify-between border-t border-border px-3.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      id="btn-reset"
                      onClick={handleReset}
                      className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 -ml-2 text-[12.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                    >
                      <RotateCcw className="size-3" strokeWidth={1.5} />
                      <span>Reset</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Reset defaults (R)</TooltipContent>
                </Tooltip>

                <button
                  type="button"
                  onClick={handleCopyProps}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 -mr-2 text-[12.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                >
                  {propsCopied ? (
                    <Check className="size-3 text-foreground" strokeWidth={1.75} />
                  ) : (
                    <Copy className="size-3" strokeWidth={1.5} />
                  )}
                  <span className={propsCopied ? 'text-foreground' : undefined}>
                    {propsCopied ? 'Copied' : 'Copy props'}
                  </span>
                </button>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <EffectDocs
        registrySlug="dotwave"
        componentTag="<DotWave />"
        factoryName="createDotWave()"
        apiProps={DOTWAVE_API_PROPS}
        installTab={installTab}
        onInstallTabChange={setInstallTab}
        pm={pm}
        onPmChange={onPmChange}
      />
    </div>
  );
}
