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
import { ArrowUpRight, Check, Copy, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_STATES, type CardEnv } from '@/cardStates';
import {
  DOTWAVE_API_PROPS,
  GITHUB_URL,
  PALETTE_SWATCHES,
  generatePropsSnippet,
  generateReactSnippet,
  generateVanillaSnippet,
  getPackageInstallCommand,
  getShadcnAddCommand,
  type CodeFormat,
  type PackageManager,
  type PaletteMode,
} from '@/codeGen';
import { CodeBlock, copyTextToClipboard } from '@/components/CodeBlock';
import { CommandSearch } from '@/components/CommandSearch';
import { FillSlider } from '@/components/FillSlider';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteSidebar } from '@/components/SiteSidebar';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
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
const PACKAGE_MANAGERS: readonly PackageManager[] = ['pnpm', 'npm', 'bun', 'yarn'];
const PM_STORAGE_KEY = 'dentry-lab:pm';

function readStoredPm(): PackageManager {
  try {
    const saved = localStorage.getItem(PM_STORAGE_KEY);
    if (saved && (PACKAGE_MANAGERS as readonly string[]).includes(saved)) {
      return saved as PackageManager;
    }
  } catch {
    // Ignore storage restrictions
  }
  return 'pnpm';
}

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

export function App() {
  const dotWave = useDotWave();

  const [config, setConfig] = useState<DotWaveConfig>({ ...DEFAULT_CONFIG });
  const [paletteMode, setPaletteMode] = useState<PaletteMode>('auto');
  const [affectButton, setAffectButton] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<DotWavePresetName | null>('solarWave');

  const [stageTab, setStageTab] = useState<'preview' | 'code'>('preview');
  const [codeFormat, setCodeFormat] = useState<CodeFormat>('react');
  const [installTab, setInstallTab] = useState<'cli' | 'package'>('cli');
  const [pm, setPm] = useState<PackageManager>(readStoredPm);

  const [activeSection, setActiveSection] = useState<string>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  const [heroCopied, setHeroCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [propsCopied, setPropsCopied] = useState(false);
  const heroCopyTimer = useRef<number | null>(null);
  const codeCopyTimer = useRef<number | null>(null);
  const propsCopyTimer = useRef<number | null>(null);

  const [transition, setTransition] = useState<TransitionState>({
    env: 'staging',
    seq: 0,
    palette: CARD_STATES.staging.defaultPalette,
  });

  // Direct DOM refs for 60fps telemetry without React re-renders
  const hudPhaseRef = useRef<HTMLSpanElement | null>(null);
  const hudFpsRef = useRef<HTMLSpanElement | null>(null);
  const paletteModeRef = useRef<PaletteMode>(paletteMode);
  paletteModeRef.current = paletteMode;
  const envRef = useRef<CardEnv>(transition.env);
  envRef.current = transition.env;
  const swapEventsRef = useRef<Array<{ time: number; progress: number; stateId: CardEnv }>>([]);

  useEffect(() => {
    try {
      localStorage.setItem(PM_STORAGE_KEY, pm);
    } catch {
      // Ignore storage restrictions
    }
  }, [pm]);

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
    if (sectionId === 'overview') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Deterministic scroll-spy picking the last section whose top passed header + 96px
  useEffect(() => {
    const ids = ['overview', 'playground', 'installation', 'api-reference'] as const;
    let rafId: number | null = null;

    const computeActive = () => {
      rafId = null;
      if (window.scrollY < 40) {
        setActiveSection('overview');
        return;
      }

      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 48;
      if (nearBottom) {
        setActiveSection('api-reference');
        return;
      }

      const threshold = Math.min(280, Math.round(window.innerHeight * 0.34));
      let current: string = 'overview';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= threshold) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(computeActive);
      }
    };

    computeActive();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Global keyboard shortcuts (Cmd/Ctrl+K, Space, R, C, 1-4)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }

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
        setStageTab('preview');
        triggerNext();
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'r') {
        e.preventDefault();
        handleReset();
      } else if (key === 'c') {
        e.preventDefault();
        setStageTab((prev) => (prev === 'preview' ? 'code' : 'preview'));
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
  }, [searchOpen, triggerNext, handleReset, handleApplyPreset]);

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
    <TooltipProvider delayDuration={220}>
      <div className="min-h-screen bg-background text-foreground">
        <SiteHeader
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onNavigateHome={() => handleNavigate('overview')}
        />

        <div className="flex min-h-[calc(100dvh-3rem)]">
          <SiteSidebar
            activeSection={activeSection}
            onNavigate={handleNavigate}
            onOpenSearch={() => setSearchOpen(true)}
            mobileOpen={mobileNavOpen}
            onCloseMobile={() => setMobileNavOpen(false)}
          />

          <main className="min-w-0 flex-1 px-4 pt-5 pb-16 sm:px-6 lg:px-8 lg:pt-6">
            <div className="mx-auto max-w-[1160px]">
              {/* Title row */}
              <section
                id="overview"
                className="scroll-mt-16 flex flex-col gap-3 pb-4 lg:flex-row lg:items-end lg:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h1 className="text-[26px] leading-[30px] sm:text-[30px] sm:leading-[34px] font-semibold tracking-[-0.028em] text-foreground [text-wrap:balance]">
                      DotWave
                    </h1>
                    <span className="text-[13px] text-subtle">
                      WebGL2 · SVG refraction · 0 dependencies
                    </span>
                  </div>
                  <p className="mt-1 max-w-[58ch] text-[14px] leading-[21px] text-muted-foreground [text-wrap:pretty]">
                    Halftone wave transition over live DOM. No snapshots, no layout shift.
                  </p>
                </div>

                {/* Honest single-command install chip aligned to title bottom */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleCopyHeroInstall}
                      aria-label={`Copy ${quickPackageCommand}`}
                      className="hidden lg:inline-flex h-8 shrink-0 items-center gap-2.5 rounded-md border border-border bg-card px-3 font-mono text-[12px] text-muted-foreground transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
                    >
                      <span className="text-faint select-none">$</span>
                      <span>{quickPackageCommand}</span>
                      {heroCopied ? (
                        <Check className="size-3.5 shrink-0 text-foreground" strokeWidth={1.75} />
                      ) : (
                        <Copy className="size-3.5 shrink-0 text-subtle" strokeWidth={1.5} />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {heroCopied ? 'Copied' : `Copy ${quickPackageCommand}`}
                  </TooltipContent>
                </Tooltip>
              </section>

              {/* Workbench frame: stage/code + integrated inspector */}
              <section id="playground" className="scroll-mt-16">
                <div className="-mx-4 border-y border-border bg-card sm:mx-0 sm:rounded-xl sm:border overflow-hidden">
                  <div className="grid grid-cols-1 xl:h-[clamp(560px,calc(100dvh-168px),720px)] xl:grid-cols-[minmax(0,1fr)_300px]">
                    {/* Left column: single 44px toolbar + stage or code */}
                    <Tabs
                      value={stageTab}
                      onValueChange={(v) => setStageTab(v as 'preview' | 'code')}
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
                            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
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
                                    'inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer',
                                    codeCopied && 'text-foreground'
                                  )}
                                >
                                  {codeCopied ? (
                                    <Check className="size-3.5" strokeWidth={1.75} />
                                  ) : (
                                    <Copy className="size-3.5" strokeWidth={1.5} />
                                  )}
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>{codeCopied ? 'Copied' : 'Copy'}</TooltipContent>
                            </Tooltip>
                          </div>
                        )}
                      </div>

                      <TabsContent
                        value="preview"
                        className="relative flex flex-1 min-h-[490px] sm:min-h-[530px] xl:min-h-0 flex-col items-center justify-center bg-background px-4 pt-8 pb-5 sm:px-8 xl:py-8 data-[state=inactive]:hidden"
                      >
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

                        {/* In-flow telemetry on mobile/tablet, corner-anchored on desktop */}
                        <div
                          id="hud-metrics"
                          className="pointer-events-none mt-6 flex items-center gap-1.5 font-mono text-[12px] text-subtle tabular-nums xl:mt-0 xl:absolute xl:bottom-3.5 xl:left-4"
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
                            60 fps ready
                          </span>
                        </div>

                        <span className="pointer-events-none absolute bottom-3.5 right-4 hidden xl:inline text-[12px] text-subtle">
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
                        {/* Presets */}
                        <div className="p-3.5 space-y-2">
                          <p className="text-[12px] font-medium text-foreground/75">Presets</p>
                          <div className="grid grid-cols-2 gap-1.5">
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
                                    'group relative flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-left text-[12px] transition-[background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1',
                                    active
                                      ? 'bg-accent text-foreground shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]'
                                      : 'bg-white/[0.03] text-muted-foreground hover:bg-white/[0.06] hover:text-foreground'
                                  )}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      aria-hidden="true"
                                      style={{
                                        background: PALETTE_SWATCHES[preset.palette].gradient,
                                      }}
                                      className="size-3 shrink-0 rounded-[3px]"
                                    />
                                    <span className="truncate">{preset.label}</span>
                                  </span>
                                  <kbd className="pointer-events-none hidden sm:inline absolute right-1.5 rounded bg-card/90 px-1 font-mono text-[10.5px] text-subtle opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                                    {preset.keyHint}
                                  </kbd>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Motion */}
                        <div className="p-3.5 space-y-2.5">
                          <p className="text-[12px] font-medium text-foreground/75">Motion</p>

                          <div className="space-y-1">
                            <span className="block text-[12px] text-subtle">Reveal</span>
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
                            <span className="block text-[12px] text-subtle">Origin</span>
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
                          />
                        </div>

                        {/* Surface */}
                        <div className="p-3.5 space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-[12px] font-medium text-foreground/75">Surface</p>
                            <span className="text-[12px] text-subtle">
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
                                        'size-6 rounded-[6px] transition-transform duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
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
                          />
                        </div>

                        {/* Behavior */}
                        <div className="p-3.5 space-y-2.5">
                          <p className="text-[12px] font-medium text-foreground/75">Behavior</p>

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

              {/* Documentation sections */}
              <div className="mt-16 space-y-16 lg:mt-24 lg:space-y-24">
                {/* Installation */}
                <section id="installation" className="scroll-mt-20 max-w-[780px] space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-foreground">
                      Installation
                    </h2>
                    <p className="text-[14px] leading-[22px] text-muted-foreground">
                      Copy the self-contained source straight into your repo via the shadcn
                      registry, or install the package directly.
                    </p>
                  </div>

                  <Tabs
                    value={installTab}
                    onValueChange={(v) => setInstallTab(v as 'cli' | 'package')}
                    className="overflow-hidden rounded-xl border border-border bg-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4">
                      <TabsList aria-label="Installation method" className="h-10">
                        <TabsTrigger value="cli">shadcn CLI</TabsTrigger>
                        <TabsTrigger value="package">Package</TabsTrigger>
                      </TabsList>

                      <div className="flex items-center gap-3 py-2 sm:py-0">
                        <div
                          className="flex items-center gap-2.5"
                          role="group"
                          aria-label="Package manager"
                        >
                          {PACKAGE_MANAGERS.map((manager) => (
                            <button
                              key={manager}
                              type="button"
                              aria-pressed={pm === manager}
                              onClick={() => setPm(manager)}
                              className={cn(
                                'rounded-sm px-1 py-0.5 font-mono text-[12px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
                                pm === manager
                                  ? 'text-foreground font-medium'
                                  : 'text-subtle hover:text-foreground'
                              )}
                            >
                              {manager}
                            </button>
                          ))}
                        </div>

                        <span className="hidden sm:inline h-3.5 w-px bg-border" />

                        <a
                          href="/r/dotwave.json"
                          target="_blank"
                          rel="noreferrer"
                          className="hidden sm:inline-flex items-center gap-0.5 rounded-sm font-mono text-[12px] text-subtle transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                        >
                          <span>/r/dotwave.json</span>
                          <ArrowUpRight className="size-3" strokeWidth={1.5} />
                        </a>
                      </div>
                    </div>

                    <TabsContent value="cli">
                      <CodeBlock
                        compact
                        borderless
                        lang="bash"
                        code={getShadcnAddCommand(pm)}
                        codeContainerId={installTab === 'cli' ? 'install-command' : undefined}
                        copyButtonId={installTab === 'cli' ? 'btn-copy-install' : undefined}
                      />
                    </TabsContent>
                    <TabsContent value="package">
                      <CodeBlock
                        compact
                        borderless
                        lang="bash"
                        code={getPackageInstallCommand(pm)}
                        codeContainerId={installTab === 'package' ? 'install-command' : undefined}
                        copyButtonId={installTab === 'package' ? 'btn-copy-install' : undefined}
                      />
                    </TabsContent>
                  </Tabs>

                  <p className="text-[13px] text-subtle">
                    Zero runtime dependencies. React is an optional peer dependency; the
                    core engine runs in any browser environment via{' '}
                    <code className="font-mono text-[12.5px] text-muted-foreground">
                      createDotWave()
                    </code>
                    .
                  </p>
                </section>

                {/* API Reference (aligned to full 1160px workbench width) */}
                <section id="api-reference" className="scroll-mt-20 space-y-5">
                  <div className="max-w-[780px] space-y-1.5">
                    <h2 className="text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-foreground">
                      API Reference
                    </h2>
                    <p className="text-[14px] leading-[22px] text-muted-foreground">
                      Props accepted by{' '}
                      <code className="font-mono text-[13px] text-foreground/90">
                        &lt;DotWave /&gt;
                      </code>{' '}
                      from{' '}
                      <code className="font-mono text-[13px] text-foreground/90">
                        @dentry/lab/react
                      </code>
                      . Every visual option is mirrored in{' '}
                      <code className="font-mono text-[13px] text-foreground/90">
                        createDotWave()
                      </code>
                      .
                    </p>
                  </div>

                  {/* Desktop fixed-column table */}
                  <div className="hidden md:block border-t border-border">
                    <table className="w-full table-fixed border-collapse text-left">
                      <colgroup>
                        <col className="w-[180px]" />
                        <col className="w-[240px]" />
                        <col className="w-[96px]" />
                        <col />
                      </colgroup>
                      <thead>
                        <tr className="border-b border-border text-[12px] font-normal text-subtle">
                          <th className="py-3 pr-5 font-normal">Prop</th>
                          <th className="py-3 pr-5 font-normal">Type</th>
                          <th className="py-3 pr-5 font-normal">Default</th>
                          <th className="py-3 font-normal">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {DOTWAVE_API_PROPS.map((row) => (
                          <tr key={row.prop} className="align-top">
                            <td className="py-3.5 pr-5 font-mono text-[13px] text-foreground break-words">
                              {row.prop}
                            </td>
                            <td className="py-3.5 pr-5 font-mono text-[12.5px] text-muted-foreground leading-[20px] break-words">
                              {row.type}
                            </td>
                            <td className="py-3.5 pr-5 font-mono text-[12.5px] text-subtle whitespace-nowrap">
                              {row.defaultValue}
                            </td>
                            <td className="py-3.5 text-[13px] leading-[21px] text-muted-foreground">
                              {row.description}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile stacked definition list */}
                  <dl className="md:hidden border-t border-border divide-y divide-border">
                    {DOTWAVE_API_PROPS.map((row) => (
                      <div key={row.prop} className="py-3.5 space-y-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <dt className="font-mono text-[13px] font-medium text-foreground">
                            {row.prop}
                          </dt>
                          {row.defaultValue !== '—' ? (
                            <span className="font-mono text-[12px] text-subtle">
                              {row.defaultValue}
                            </span>
                          ) : null}
                        </div>
                        <dd className="font-mono text-[12.5px] text-subtle">
                          {row.type}
                        </dd>
                        <dd className="pt-0.5 text-[13px] leading-[21px] text-muted-foreground">
                          {row.description}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>

                {/* Page footer */}
                <footer className="border-t border-border pt-6 flex flex-wrap items-center justify-between gap-3 text-[13px] text-subtle">
                  <span>MIT License · @dentry/lab 0.1.0</span>
                  <div className="flex items-center gap-4">
                    <a
                      href="/r/dotwave.json"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                    >
                      <span>/r/dotwave.json</span>
                      <ArrowUpRight className="size-3" strokeWidth={1.5} />
                    </a>
                    <a
                      href={GITHUB_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                    >
                      <span>GitHub</span>
                      <ArrowUpRight className="size-3" strokeWidth={1.5} />
                    </a>
                  </div>
                </footer>
              </div>
            </div>
          </main>
        </div>

        <CommandSearch
          open={searchOpen}
          onOpenChange={setSearchOpen}
          onNavigate={handleNavigate}
          onOpenCodeTab={() => setStageTab('code')}
          onApplyPreset={handleApplyPreset}
          pm={pm}
        />
      </div>
    </TooltipProvider>
  );
}
