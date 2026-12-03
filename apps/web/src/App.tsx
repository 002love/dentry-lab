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
} from '@dentry/lab/react';
import {
  Code2,
  Eye,
  Package,
  Play,
  RotateCcw,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_STATES, type CardEnv } from '@/cardStates';
import {
  DOTWAVE_API_PROPS,
  generateReactSnippet,
  generateVanillaSnippet,
  getPackageInstallCommand,
  getShadcnAddCommand,
  REGISTRY_ITEM_URL,
  type CodeFormat,
  type PackageManager,
  type PaletteMode,
} from '@/codeGen';
import { CodeBlock } from '@/components/CodeBlock';
import { CommandSearch } from '@/components/CommandSearch';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteSidebar } from '@/components/SiteSidebar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TooltipProvider } from '@/components/ui/tooltip';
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

const PRESET_LIST: ReadonlyArray<{ id: DotWavePresetName; label: string; dot: string }> = [
  { id: 'solarWave', label: 'Solar Wave', dot: 'bg-amber-400' },
  { id: 'prismDissolve', label: 'Prism Dissolve', dot: 'bg-violet-400' },
  { id: 'auroraBurst', label: 'Aurora Burst', dot: 'bg-emerald-400' },
  { id: 'monoMinimal', label: 'Mono Minimal', dot: 'bg-zinc-300' },
];

const PACKAGE_MANAGERS: readonly PackageManager[] = ['pnpm', 'npm', 'bun', 'yarn'];

export function App() {
  const dotWave = useDotWave();

  const [config, setConfig] = useState<DotWaveConfig>({ ...DEFAULT_CONFIG });
  const [paletteMode, setPaletteMode] = useState<PaletteMode>('auto');
  const [affectButton, setAffectButton] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<DotWavePresetName | null>('solarWave');

  const [stageTab, setStageTab] = useState<'preview' | 'code'>('preview');
  const [codeFormat, setCodeFormat] = useState<CodeFormat>('react');
  const [installTab, setInstallTab] = useState<'cli' | 'package'>('cli');
  const [pm, setPm] = useState<PackageManager>('pnpm');

  const [activeSection, setActiveSection] = useState<string>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  const [transition, setTransition] = useState<TransitionState>({
    env: 'staging',
    seq: 0,
    palette: CARD_STATES.staging.defaultPalette,
  });

  // Zero-re-render 60fps HUD refs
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
      setStageTab('preview');
      triggerNext(p.palette, p.palette);
    },
    [triggerNext]
  );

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

  const handleNavigate = useCallback((sectionId: string) => {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Global keyboard shortcuts: Space to play, Cmd/Ctrl+K for search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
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

  const reactSnippet = useMemo(
    () => generateReactSnippet({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );

  const vanillaSnippet = useMemo(
    () => generateVanillaSnippet({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );

  const cliSnippet = useMemo(
    () =>
      `# Add directly to your project via shadcn registry (0 npm deps)\n${getShadcnAddCommand(pm)}\n\n# Or install the standalone package\n${getPackageInstallCommand(pm)}`,
    [pm]
  );

  const activeCode =
    codeFormat === 'react'
      ? reactSnippet
      : codeFormat === 'vanilla'
        ? vanillaSnippet
        : cliSnippet;

  const activeLang =
    codeFormat === 'react'
      ? 'tsx'
      : codeFormat === 'vanilla'
        ? 'typescript'
        : 'bash';

  const activeFilename =
    codeFormat === 'react'
      ? 'DeployCard.tsx'
      : codeFormat === 'vanilla'
        ? 'dotwave.ts'
        : 'terminal';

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
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-screen bg-background text-foreground">
        {/* Left Navigation Sidebar */}
        <SiteSidebar
          activeSection={activeSection}
          onNavigate={handleNavigate}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <SiteHeader
            onOpenMobileNav={() => setMobileNavOpen(true)}
            onOpenSearch={() => setSearchOpen(true)}
          />

          <main className="mx-auto w-full max-w-6xl flex-1 space-y-12 px-4 py-8 lg:px-10 lg:py-10">
            {/* Hero / Effect Header */}
            <section id="overview" className="scroll-mt-20 space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="accent" className="font-mono text-[10.5px]">
                  <Sparkles className="size-3" />
                  Effect 01 · Live DOM Transition
                </Badge>
                <Badge variant="muted" className="font-mono text-[10.5px]">
                  WebGL2 + SVG Filter
                </Badge>
                <Badge variant="muted" className="font-mono text-[10.5px]">
                  No html2canvas
                </Badge>
                <Badge variant="muted" className="font-mono text-[10.5px]">
                  0 runtime deps
                </Badge>
              </div>

              <div className="space-y-2.5">
                <h1 className="text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl">
                  DotWave
                </h1>
                <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                  A tactile halftone dome wave and synchronized RGB chromatic refraction
                  layer over live DOM elements. Previous children stay mounted during
                  dissolve and swap automatically at the hidden midpoint—no DOM snapshots,
                  zero layout shift, 60 fps.
                </p>
              </div>

              {/* Quick Presets Row */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="mr-1 font-mono text-[11px] text-zinc-500">Presets:</span>
                {PRESET_LIST.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-preset={preset.id}
                    onClick={() => handleApplyPreset(preset.id)}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                      activePreset === preset.id
                        ? 'border-white/20 bg-secondary text-foreground'
                        : 'border-border bg-card/60 text-muted-foreground hover:border-white/15 hover:text-foreground'
                    )}
                  >
                    <span className={cn('size-1.5 rounded-full', preset.dot)} />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* Interactive Preview & Code Workbench */}
            <section id="playground" className="scroll-mt-20 space-y-4">
              <Tabs
                value={stageTab}
                onValueChange={(v) => setStageTab(v as 'preview' | 'code')}
                className="space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <TabsList>
                    <TabsTrigger value="preview" data-stage-tab="preview">
                      <Eye className="size-3.5" />
                      <span>Preview</span>
                    </TabsTrigger>
                    <TabsTrigger value="code" data-stage-tab="code">
                      <Code2 className="size-3.5" />
                      <span>Code</span>
                    </TabsTrigger>
                  </TabsList>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      id="btn-trigger"
                      onClick={() => {
                        setStageTab('preview');
                        triggerNext();
                      }}
                    >
                      <Play className="size-3 fill-current" />
                      <span>Play</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      id="btn-reset"
                      onClick={handleReset}
                    >
                      <RotateCcw className="size-3" />
                      <span>Reset</span>
                    </Button>
                  </div>
                </div>

                {/* PREVIEW TAB */}
                <TabsContent value="preview" className="mt-0">
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_336px]">
                    {/* Spotlight Stage */}
                    <div className="stage-grid-bg relative flex min-h-[540px] flex-col items-center justify-center rounded-2xl border border-border p-6 sm:p-10">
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

                      {/* Bottom Floating Telemetry Pill */}
                      <div
                        id="hud-metrics"
                        className="mt-6 inline-flex items-center gap-2 rounded-full border border-border bg-background/85 px-3.5 py-1.5 font-mono text-[11px] text-muted-foreground backdrop-blur-xs"
                      >
                        <span
                          id="hud-phase"
                          ref={hudPhaseRef}
                          className="min-w-[60px] text-right text-zinc-200"
                        >
                          idle
                        </span>
                        <span className="opacity-35">·</span>
                        <span id="hud-fps" ref={hudFpsRef}>
                          click button or press Space
                        </span>
                      </div>
                    </div>

                    {/* Right Studio Props Inspector */}
                    <aside
                      aria-label="Animation settings"
                      className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <h2 className="font-mono text-xs font-semibold tracking-tight text-foreground">
                            Inspector
                          </h2>
                          <p className="text-[11px] text-muted-foreground">
                            Live shader &amp; SVG parameters
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setStageTab('code')}
                        >
                          <Code2 className="size-3" />
                          <span>Get Code</span>
                        </Button>
                      </div>

                      <Separator />

                      {/* Reveal Mode */}
                      <div className="space-y-1.5">
                        <span className="text-[11.5px] font-medium text-muted-foreground">
                          Reveal Mode
                        </span>
                        <div
                          className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-background p-0.5"
                          role="group"
                          aria-label="Reveal mode"
                        >
                          {(
                            [
                              ['wave', 'Wave Reveal'],
                              ['dissolve', 'Dissolve First'],
                            ] as const
                          ).map(([value, label]) => (
                            <button
                              key={value}
                              type="button"
                              data-reveal={value}
                              onClick={() => handleSelectReveal(value)}
                              className={cn(
                                'rounded-md px-2 py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer',
                                config.reveal === value
                                  ? 'bg-secondary text-foreground shadow-xs'
                                  : 'text-muted-foreground hover:text-foreground'
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Palette */}
                      <div className="space-y-1.5">
                        <span className="text-[11.5px] font-medium text-muted-foreground">
                          Palette
                        </span>
                        <div
                          className="grid grid-cols-5 gap-0.5 rounded-lg border border-border bg-background p-0.5"
                          role="group"
                          aria-label="Wave palette"
                        >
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
                              data-palette={value}
                              onClick={() => handleSelectPalette(value)}
                              className={cn(
                                'rounded-md px-1 py-1.5 text-[11px] font-medium transition-colors cursor-pointer',
                                paletteMode === value
                                  ? 'bg-secondary text-foreground shadow-xs'
                                  : 'text-muted-foreground hover:text-foreground'
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Wave Origin */}
                      <div className="space-y-1.5">
                        <span className="text-[11.5px] font-medium text-muted-foreground">
                          Wave Origin
                        </span>
                        <div
                          className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-background p-0.5"
                          role="group"
                          aria-label="Wave origin"
                        >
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
                              data-origin={value}
                              onClick={() => handleSelectOrigin(value)}
                              className={cn(
                                'rounded-md px-2 py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer',
                                config.origin === value
                                  ? 'bg-secondary text-foreground shadow-xs'
                                  : 'text-muted-foreground hover:text-foreground'
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <Separator />

                      {/* Sliders */}
                      <div className="space-y-3.5">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">Duration</span>
                            <span
                              id="val-duration"
                              className="font-mono text-[11.5px] text-foreground tabular-nums"
                            >
                              {durationSec}
                            </span>
                          </div>
                          <Slider
                            aria-label="Duration"
                            min={1100}
                            max={4600}
                            step={100}
                            value={[config.durationMs]}
                            onValueChange={([v]) => {
                              setActivePreset(null);
                              setConfig((prev) => ({ ...prev, durationMs: v }));
                            }}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">Edge Particles</span>
                            <span
                              id="val-afterglow"
                              className="font-mono text-[11.5px] text-foreground tabular-nums"
                            >
                              {afterglowPct}%
                            </span>
                          </div>
                          <Slider
                            aria-label="Edge Particles"
                            min={0}
                            max={100}
                            step={2}
                            value={[afterglowPct]}
                            onValueChange={([v]) => {
                              setActivePreset(null);
                              setConfig((prev) => ({ ...prev, afterglow: v / 100 }));
                            }}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">Dot Size</span>
                            <span
                              id="val-cell"
                              className="font-mono text-[11.5px] text-foreground tabular-nums"
                            >
                              {config.cellSize.toFixed(1)}px
                            </span>
                          </div>
                          <Slider
                            aria-label="Dot Size"
                            min={2.4}
                            max={8.0}
                            step={0.1}
                            value={[config.cellSize]}
                            onValueChange={([v]) => {
                              setActivePreset(null);
                              setConfig((prev) => ({ ...prev, cellSize: v }));
                            }}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">RGB Split</span>
                            <span
                              id="val-distortion"
                              className="font-mono text-[11.5px] text-foreground tabular-nums"
                            >
                              {distortionPct === 0 ? 'off' : `${distortionPct}%`}
                            </span>
                          </div>
                          <Slider
                            aria-label="RGB Split"
                            min={0}
                            max={200}
                            step={5}
                            value={[distortionPct]}
                            onValueChange={([v]) => {
                              setActivePreset(null);
                              setConfig((prev) => ({ ...prev, distortion: v / 100 }));
                            }}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">Wave Glow</span>
                            <span
                              id="val-intensity"
                              className="font-mono text-[11.5px] text-foreground tabular-nums"
                            >
                              {intensityPct}%
                            </span>
                          </div>
                          <Slider
                            aria-label="Wave Glow"
                            min={40}
                            max={160}
                            step={5}
                            value={[intensityPct]}
                            onValueChange={([v]) => {
                              setActivePreset(null);
                              setConfig((prev) => ({ ...prev, intensity: v / 100 }));
                            }}
                          />
                        </div>
                      </div>

                      <Separator />

                      {/* Switches */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="toggle-button"
                            className="text-xs text-muted-foreground cursor-pointer select-none"
                          >
                            Affect button
                          </label>
                          <Switch
                            id="toggle-button"
                            checked={affectButton}
                            onCheckedChange={setAffectButton}
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="toggle-breathe"
                            className="text-xs text-muted-foreground cursor-pointer select-none"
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
                    </aside>
                  </div>
                </TabsContent>

                {/* CODE TAB (Shiki Highlighted + Dynamic Inspector Values) */}
                <TabsContent value="code" className="mt-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-card p-0.5"
                      role="tablist"
                      aria-label="Code language"
                    >
                      {(
                        [
                          ['react', 'React JSX'],
                          ['vanilla', 'Vanilla TS'],
                          ['cli', 'CLI / Registry'],
                        ] as const
                      ).map(([fmt, label]) => (
                        <button
                          key={fmt}
                          type="button"
                          role="tab"
                          aria-selected={codeFormat === fmt}
                          data-code-tab={fmt}
                          onClick={() => setCodeFormat(fmt)}
                          className={cn(
                            'rounded-md px-3 py-1 font-mono text-[11.5px] font-medium transition-colors cursor-pointer',
                            codeFormat === fmt
                              ? 'bg-secondary text-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <a
                      href="/r/dotwave.json"
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      /r/dotwave.json ↗
                    </a>
                  </div>

                  <CodeBlock
                    code={activeCode}
                    lang={activeLang}
                    filename={activeFilename}
                    copyButtonId="btn-copy-code"
                    codeContainerId="code-snippet"
                  />
                </TabsContent>
              </Tabs>
            </section>

            {/* Installation Section (shadcn CLI Registry + Standalone Package) */}
            <section id="installation" className="scroll-mt-20 space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                  Installation
                </h2>
                <p className="text-xs text-muted-foreground">
                  Drop the self-contained source straight into your repo via the shadcn
                  registry, or install the zero-dependency package.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Tabs
                    value={installTab}
                    onValueChange={(v) => setInstallTab(v as 'cli' | 'package')}
                  >
                    <TabsList>
                      <TabsTrigger value="cli">
                        <Terminal className="size-3.5" />
                        <span>shadcn CLI</span>
                      </TabsTrigger>
                      <TabsTrigger value="package">
                        <Package className="size-3.5" />
                        <span>Package</span>
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>

                  <div className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-background p-0.5">
                    {PACKAGE_MANAGERS.map((manager) => (
                      <button
                        key={manager}
                        type="button"
                        onClick={() => setPm(manager)}
                        className={cn(
                          'rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer',
                          pm === manager
                            ? 'bg-secondary text-foreground'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {manager}
                      </button>
                    ))}
                  </div>
                </div>

                <CodeBlock
                  compact
                  lang="bash"
                  code={
                    installTab === 'cli'
                      ? getShadcnAddCommand(pm)
                      : getPackageInstallCommand(pm)
                  }
                  codeContainerId="install-command"
                  copyButtonId="btn-copy-install"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                  <span>
                    Registry manifest:{' '}
                    <a
                      href="/r/dotwave.json"
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-zinc-300 underline-offset-4 hover:underline"
                    >
                      {REGISTRY_ITEM_URL}
                    </a>
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    dependencies: 0 · peerDependencies: react (optional)
                  </span>
                </div>
              </div>
            </section>

            {/* API Reference Table */}
            <section id="api-reference" className="scroll-mt-20 space-y-4 pb-8">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                  API Reference
                </h2>
                <p className="text-xs text-muted-foreground">
                  Props accepted by <code className="font-mono text-zinc-300">&lt;DotWave /&gt;</code>{' '}
                  from <code className="font-mono text-zinc-300">@dentry/lab/react</code>.
                  All visual options are also available in{' '}
                  <code className="font-mono text-zinc-300">createDotWave()</code>.
                </p>
              </div>

              <div className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-[#0f0f13] font-mono text-[11px] text-zinc-400">
                        <th className="px-4 py-3 font-medium">Prop</th>
                        <th className="px-4 py-3 font-medium">Type</th>
                        <th className="px-4 py-3 font-medium">Default</th>
                        <th className="px-4 py-3 font-medium">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {DOTWAVE_API_PROPS.map((row) => (
                        <tr
                          key={row.prop}
                          className="transition-colors hover:bg-white/[0.02]"
                        >
                          <td className="px-4 py-3 font-mono text-[12px] font-medium text-zinc-100 whitespace-nowrap">
                            {row.prop}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11.5px] text-zinc-400 whitespace-nowrap">
                            {row.type}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11.5px] text-zinc-300 whitespace-nowrap">
                            {row.defaultValue}
                          </td>
                          <td className="px-4 py-3 leading-relaxed text-muted-foreground">
                            {row.description}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>

      {/* Cmd+K Quick Search Dialog */}
      <CommandSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onNavigate={handleNavigate}
        onOpenCodeTab={() => setStageTab('code')}
        onApplyPreset={handleApplyPreset}
      />
    </TooltipProvider>
  );
}
