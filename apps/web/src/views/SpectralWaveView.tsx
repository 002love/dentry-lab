import {
  DEFAULT_SPECTRAL_CONFIG,
  SPECTRAL_WAVE_PRESETS,
  SpectralWave,
  useSpectralWave,
  type SpectralFrameStats,
  type SpectralOrigin,
  type SpectralPalette,
  type SpectralWaveConfig,
  type SpectralWavePresetName,
} from '@dentryrocks/lab/react';
import { ArrowUpRight, Check, Copy, Play, RotateCcw, Wallet } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SPECTRAL_STATES, type TransferStateId } from '@/cardStates';
import {
  generateSpectralPropsSnippet,
  generateSpectralReactSnippet,
  generateSpectralShadcnSnippet,
  generateSpectralVanillaSnippet,
  getPackageInstallCommand,
  SPECTRAL_API_PROPS,
  SPECTRAL_GLOW,
  SPECTRAL_PALETTE_SWATCHES,
  type PackageManager,
  type SpectralPaletteMode,
} from '@/codeGen';
import { CodeBlock, copyTextToClipboard } from '@/components/CodeBlock';
import { EffectDocs } from '@/components/EffectDocs';
import { FillSlider } from '@/components/FillSlider';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

type SpectralCodeFormat = 'react' | 'vanilla' | 'shadcn';

declare global {
  interface Window {
    __spectral?: {
      trigger: (palette?: SpectralPalette, targetState?: TransferStateId) => void;
      renderAt: (
        progress: number,
        palette?: SpectralPalette,
        stateId?: TransferStateId
      ) => void;
      updateConfig: (patch: Partial<SpectralWaveConfig>) => void;
      setReducedMotionOverride: (value: boolean | null) => void;
      getLastStats: () => SpectralFrameStats | null;
      getSwapPoint: () => number;
      isRunning: () => boolean;
      isWebGLReady: () => boolean;
      getStateId: () => TransferStateId;
      getSwapEvents: () => Array<{
        time: number;
        progress: number;
        stateId: TransferStateId;
      }>;
    };
  }
}

interface SpectralTransitionState {
  step: TransferStateId;
  seq: number;
  palette: SpectralPalette;
}

const PRESET_LIST: ReadonlyArray<{
  id: SpectralWavePresetName;
  label: string;
  palette: SpectralPalette;
  keyHint: string;
}> = [
  { id: 'prismVeil', label: 'Prism Veil', palette: 'iridescent', keyHint: '1' },
  { id: 'emeraldPulse', label: 'Emerald Pulse', palette: 'emerald', keyHint: '2' },
  { id: 'azureSweep', label: 'Azure Sweep', palette: 'azure', keyHint: '3' },
  { id: 'auroraMist', label: 'Aurora Mist', palette: 'aurora', keyHint: '4' },
];

const PALETTE_MODES: readonly SpectralPaletteMode[] = [
  'auto',
  'iridescent',
  'emerald',
  'azure',
  'aurora',
];

const TRANSFER_TABS: ReadonlyArray<{ id: TransferStateId; label: string }> = [
  { id: 'pending', label: 'Send' },
  { id: 'settled', label: 'Sent' },
  { id: 'credits', label: 'Wallet' },
];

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

interface SpectralWaveViewProps {
  pm: PackageManager;
  onPmChange: (pm: PackageManager) => void;
  stageTab: 'preview' | 'code';
  onStageTabChange: (tab: 'preview' | 'code') => void;
  searchOpen: boolean;
  pendingPreset: SpectralWavePresetName | null;
  onConsumePendingPreset: () => void;
}

export function SpectralWaveView({
  pm,
  onPmChange,
  stageTab,
  onStageTabChange,
  searchOpen,
  pendingPreset,
  onConsumePendingPreset,
}: SpectralWaveViewProps) {
  const spectral = useSpectralWave();

  const [config, setConfig] = useState<SpectralWaveConfig>({
    ...DEFAULT_SPECTRAL_CONFIG,
  });
  const [paletteMode, setPaletteMode] = useState<SpectralPaletteMode>('auto');
  const [affectButton, setAffectButton] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<SpectralWavePresetName | null>(
    'prismVeil'
  );

  const [codeFormat, setCodeFormat] = useState<SpectralCodeFormat>('react');
  const [installTab, setInstallTab] = useState<'cli' | 'package'>('cli');

  const [heroCopied, setHeroCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [propsCopied, setPropsCopied] = useState(false);
  const [glowActive, setGlowActive] = useState(false);
  const heroCopyTimer = useRef<number | null>(null);
  const codeCopyTimer = useRef<number | null>(null);
  const propsCopyTimer = useRef<number | null>(null);
  const playgroundRef = useRef<HTMLElement | null>(null);
  const hasAutoPlayedRef = useRef(false);

  const [transition, setTransition] = useState<SpectralTransitionState>({
    step: 'pending',
    seq: 0,
    palette: SPECTRAL_STATES.pending.defaultPalette,
  });

  const hudPhaseRef = useRef<HTMLSpanElement | null>(null);
  const hudFpsRef = useRef<HTMLSpanElement | null>(null);
  const paletteModeRef = useRef<SpectralPaletteMode>(paletteMode);
  paletteModeRef.current = paletteMode;
  const stepRef = useRef<TransferStateId>(transition.step);
  stepRef.current = transition.step;
  const swapEventsRef = useRef<
    Array<{ time: number; progress: number; stateId: TransferStateId }>
  >([]);

  useEffect(() => {
    return () => {
      if (heroCopyTimer.current !== null) window.clearTimeout(heroCopyTimer.current);
      if (codeCopyTimer.current !== null) window.clearTimeout(codeCopyTimer.current);
      if (propsCopyTimer.current !== null) window.clearTimeout(propsCopyTimer.current);
    };
  }, []);

  const updateHud = useCallback((stats: SpectralFrameStats) => {
    if (hudPhaseRef.current) {
      hudPhaseRef.current.textContent = stats.phase;
    }
    if (hudFpsRef.current && stats.frameCount > 0) {
      hudFpsRef.current.textContent = `${stats.avgFps.toFixed(0)} fps`;
    }
  }, []);

  const handleComplete = useCallback(
    (stats: SpectralFrameStats) => {
      updateHud(stats);
      setGlowActive(false);
    },
    [updateHud]
  );

  const handleSwap = useCallback(() => {
    const stats = spectral.getStats();
    swapEventsRef.current.push({
      time: performance.now(),
      progress: stats?.progress ?? 0,
      stateId: stepRef.current,
    });
  }, [spectral]);

  const triggerNext = useCallback(
    (
      forcedPalette?: SpectralPalette,
      overrideMode?: SpectralPaletteMode,
      targetStep?: TransferStateId
    ) => {
      setGlowActive(true);
      setTransition((prev) => {
        const nextStep: TransferStateId = targetStep ?? SPECTRAL_STATES[prev.step].nextId;
        const mode = overrideMode ?? paletteModeRef.current;
        const resolvedPalette: SpectralPalette =
          forcedPalette ??
          (mode === 'auto' ? SPECTRAL_STATES[nextStep].defaultPalette : mode);
        return {
          step: nextStep,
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
    setConfig({ ...DEFAULT_SPECTRAL_CONFIG });
    setAffectButton(true);
    setActivePreset('prismVeil');
    triggerNext(undefined, 'auto');
  }, [triggerNext]);

  const handleApplyPreset = useCallback(
    (presetName: SpectralWavePresetName) => {
      const p = SPECTRAL_WAVE_PRESETS[presetName];
      setActivePreset(presetName);
      setPaletteMode(p.palette);
      setConfig({ ...p });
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

  const handleSelectOrigin = useCallback(
    (origin: SpectralOrigin) => {
      setActivePreset(null);
      setConfig((prev) => ({ ...prev, origin, originPoint: null }));
      triggerNext();
    },
    [triggerNext]
  );

  const handleSelectPalette = useCallback(
    (mode: SpectralPaletteMode) => {
      setActivePreset(null);
      setPaletteMode(mode);
      triggerNext(undefined, mode);
    },
    [triggerNext]
  );

  // Keyboard shortcuts (Space, R, C, 1-4)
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
        handleApplyPreset('prismVeil');
      } else if (key === '2') {
        handleApplyPreset('emeraldPulse');
      } else if (key === '3') {
        handleApplyPreset('azureSweep');
      } else if (key === '4') {
        handleApplyPreset('auroraMist');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, stageTab, onStageTabChange, triggerNext, handleReset, handleApplyPreset]);

  // Deterministic inspection API
  useEffect(() => {
    window.__spectral = {
      trigger: (palette, targetState) => triggerNext(palette, undefined, targetState),
      renderAt: (progress, palette, stateId) => {
        if (stateId) {
          setTransition((prev) => ({
            ...prev,
            step: stateId,
            palette: palette ?? prev.palette,
          }));
        }
        spectral.renderAt(progress, palette);
      },
      updateConfig: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
      setReducedMotionOverride: (value) => {
        spectral.ref.current?.setReducedMotionOverride(value);
      },
      getLastStats: () => spectral.getStats(),
      getSwapPoint: () => spectral.ref.current?.getSwapPoint() ?? 0.41,
      isRunning: () => spectral.isRunning(),
      isWebGLReady: () => spectral.isWebGLReady(),
      getStateId: () => stepRef.current,
      getSwapEvents: () => [...swapEventsRef.current],
    };

    return () => {
      delete window.__spectral;
    };
  }, [spectral, triggerNext]);

  const snippetOptions = useMemo(
    () => ({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );
  const reactSnippet = useMemo(
    () => generateSpectralReactSnippet(snippetOptions),
    [snippetOptions]
  );
  const vanillaSnippet = useMemo(
    () => generateSpectralVanillaSnippet(snippetOptions),
    [snippetOptions]
  );
  const shadcnSnippet = useMemo(
    () => generateSpectralShadcnSnippet(snippetOptions, pm),
    [snippetOptions, pm]
  );
  const propsSnippet = useMemo(
    () => generateSpectralPropsSnippet(snippetOptions),
    [snippetOptions]
  );

  const quickPackageCommand = useMemo(() => getPackageInstallCommand(pm), [pm]);
  const activeCode =
    codeFormat === 'react'
      ? reactSnippet
      : codeFormat === 'shadcn'
        ? shadcnSnippet
        : vanillaSnippet;
  const activeLang = codeFormat === 'vanilla' ? 'typescript' : 'tsx';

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

  const currentCard = SPECTRAL_STATES[transition.step];

  const ctaButton = (
    <button className="dw-cta" id="sw-cta" type="button" onClick={() => triggerNext()}>
      <span className="dw-cta-label" id="sw-cta-label">
        {currentCard.cta}
      </span>
    </button>
  );

  const durationSec = `${(config.durationMs / 1000).toFixed(2)}s`;
  const intensityPct = Math.round(config.intensity * 100);
  const dispersionPct = Math.round(config.dispersion * 100);
  const blurPct = Math.round(config.blur * 100);
  const sparklesPct = Math.round(config.sparkles * 100);
  const rimGlowPct = Math.round(config.rimGlow * 100);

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
              Spectral Wave
            </h1>
            <span className="font-mono text-[12px] text-subtle">
              WebGL2 · Oklab iridescence · localized blur · RGB dispersion · stardust
            </span>
          </div>
          <p className="mt-1.5 max-w-[66ch] text-[14.5px] leading-[22px] text-muted-foreground [text-wrap:pretty]">
            An organic liquid refraction wave sweeps across live DOM with perceptually smooth
            Oklab iridescence, progressive localized blur, crisp RGB crest dispersion, subtle
            micro-sparkles, and a lingering chromatic rim hugging the rounded frame.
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
          <TooltipContent>{heroCopied ? 'Copied' : `Copy ${quickPackageCommand}`}</TooltipContent>
        </Tooltip>
      </section>

      {/* Workbench frame */}
      <section id="playground" ref={playgroundRef} className="scroll-mt-16">
        <div className="-mx-4 border-y border-border bg-card sm:mx-0 sm:rounded-xl sm:border overflow-hidden">
          <div className="grid grid-cols-1 xl:h-[clamp(580px,calc(100dvh-168px),740px)] xl:grid-cols-[minmax(0,1fr)_300px]">
            {/* Left column: stage or code */}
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
                        { value: 'react', label: 'React' },
                        { value: 'vanilla', label: 'Vanilla' },
                        { value: 'shadcn', label: 'shadcn' },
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
                className="relative isolate flex flex-1 min-h-[560px] sm:min-h-[580px] xl:min-h-0 flex-col items-center justify-center overflow-hidden bg-stage px-4 pt-6 pb-6 sm:px-8 xl:py-6 data-[state=inactive]:hidden"
              >
                <div
                  aria-hidden="true"
                  className="stage-dots pointer-events-none absolute inset-0 -z-20"
                />
                <div
                  aria-hidden="true"
                  style={{ background: SPECTRAL_GLOW[transition.palette] }}
                  className={cn(
                    'pointer-events-none absolute inset-0 -z-10 transition-opacity duration-700',
                    glowActive ? 'opacity-100' : 'opacity-45'
                  )}
                />

                {/* Card state pills above card */}
                <div
                  role="group"
                  aria-label="Card state"
                  className="mb-4 inline-flex items-center gap-1 rounded-full border border-border bg-background/75 p-1 backdrop-blur-sm"
                >
                  {TRANSFER_TABS.map((tab) => {
                    const active = transition.step === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-transfer-tab={tab.id}
                        aria-pressed={active}
                        onClick={() => {
                          if (tab.id !== transition.step) {
                            triggerNext(undefined, undefined, tab.id);
                          }
                        }}
                        className={cn(
                          'press h-6 rounded-full px-3 text-[12px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1',
                          active
                            ? 'bg-accent text-foreground shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <SpectralWave
                  ref={spectral.ref}
                  trigger={transition.seq}
                  palette={transition.palette}
                  origin={config.origin}
                  originPoint={config.originPoint}
                  durationMs={config.durationMs}
                  intensity={config.intensity}
                  dispersion={config.dispersion}
                  blur={config.blur}
                  sparkles={config.sparkles}
                  rimGlow={config.rimGlow}
                  breathe={config.breathe}
                  bgColor="#1b1b1b"
                  borderRadius={26}
                  bleedPx={18}
                  className="dw-card"
                  contentClassName="dw-card-inner is-compact"
                  aria-live="polite"
                  onSwap={handleSwap}
                  onStats={updateHud}
                  onComplete={handleComplete}
                  overlay={affectButton ? undefined : ctaButton}
                  overlayClassName="dw-cta-wrap is-floating"
                >
                  <div className="card-body">
                    <div className="transfer-avatar-wrap" id="sw-emblem">
                      <img
                        className="transfer-avatar"
                        src={currentCard.avatar}
                        alt={currentCard.subtitle}
                      />
                      <span
                        className="transfer-badge"
                        data-tone={currentCard.badgeType}
                        aria-hidden="true"
                      >
                        {currentCard.badgeType === 'check' ? (
                          <Check className="size-3" strokeWidth={2.5} />
                        ) : currentCard.badgeType === 'wallet' ? (
                          <Wallet className="size-2.5" strokeWidth={2} />
                        ) : (
                          <ArrowUpRight className="size-3" strokeWidth={2.2} />
                        )}
                      </span>
                    </div>
                    <p className="card-subtitle" id="sw-subtitle">
                      {currentCard.subtitle}
                    </p>
                    <p className="transfer-handle">{currentCard.handle}</p>
                    <div className="card-metric" style={{ marginBottom: 16 }}>
                      <span className="metric-value" id="sw-metric-value">
                        {currentCard.metricValue}
                      </span>
                      <span className="metric-unit" id="sw-metric-unit">
                        {currentCard.metricUnit}
                      </span>
                    </div>

                    <div className="card-panel is-compact">
                      {currentCard.rows.map(([label, value], i) => (
                        <div className="panel-row" key={label}>
                          <span className="row-label" id={`sw-row-${i}-label`}>
                            {label}
                          </span>
                          <span className="row-value" id={`sw-row-${i}-value`}>
                            {value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {affectButton ? (
                    <div className="dw-cta-wrap" id="sw-cta-wrap">
                      {ctaButton}
                    </div>
                  ) : (
                    <div className="dw-cta-spacer" aria-hidden="true" />
                  )}
                </SpectralWave>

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
                            background: SPECTRAL_PALETTE_SWATCHES[preset.palette].gradient,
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
                  <span id="hud-phase" ref={hudPhaseRef} className="text-muted-foreground">
                    idle
                  </span>
                  <span className="text-faint">·</span>
                  <span id="hud-fps" ref={hudFpsRef}>
                    60 fps
                  </span>
                </div>

                <span className="pointer-events-none absolute bottom-4 right-4 hidden xl:inline text-[12px] text-subtle">
                  Click state, CTA, or press Space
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
                {/* Wave geometry & timing */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Wave
                  </p>

                  <div className="space-y-1">
                    <span className="block text-[12px] text-muted-foreground">Origin</span>
                    <SegmentedControl
                      ariaLabel="Wave origin"
                      dataAttrName="data-origin"
                      value={config.origin}
                      onChange={handleSelectOrigin}
                      options={[
                        { value: 'bottom', label: 'Bottom' },
                        { value: 'top', label: 'Top' },
                        { value: 'left', label: 'Left' },
                        { value: 'center', label: 'Center' },
                      ]}
                    />
                  </div>

                  <FillSlider
                    label="Duration"
                    valueId="val-duration"
                    value={config.durationMs}
                    defaultValue={DEFAULT_SPECTRAL_CONFIG.durationMs}
                    min={750}
                    max={3200}
                    step={50}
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

                {/* Spectrum palette */}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                      Spectrum
                    </p>
                    <span className="font-mono text-[11.5px] text-muted-foreground">
                      {SPECTRAL_PALETTE_SWATCHES[paletteMode].label}
                    </span>
                  </div>

                  <div
                    role="group"
                    aria-label="Spectral palette"
                    className="flex items-center gap-2.5 pl-[3px] py-1"
                  >
                    {PALETTE_MODES.map((mode) => {
                      const active = paletteMode === mode;
                      const swatch = SPECTRAL_PALETTE_SWATCHES[mode];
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

                  <FillSlider
                    label="Intensity"
                    valueId="val-intensity"
                    value={intensityPct}
                    defaultValue={Math.round(DEFAULT_SPECTRAL_CONFIG.intensity * 100)}
                    min={40}
                    max={180}
                    step={5}
                    displayValue={`${intensityPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, intensity: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />
                </div>

                {/* Optics & atmosphere */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Optics
                  </p>

                  <FillSlider
                    label="Dispersion"
                    valueId="val-dispersion"
                    value={dispersionPct}
                    defaultValue={Math.round(DEFAULT_SPECTRAL_CONFIG.dispersion * 100)}
                    min={0}
                    max={200}
                    step={5}
                    displayValue={dispersionPct === 0 ? 'mono' : `${dispersionPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, dispersion: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="Localized blur"
                    valueId="val-blur"
                    value={blurPct}
                    defaultValue={Math.round(DEFAULT_SPECTRAL_CONFIG.blur * 100)}
                    min={0}
                    max={200}
                    step={5}
                    displayValue={blurPct === 0 ? 'off' : `${blurPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, blur: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="Sparkles"
                    valueId="val-sparkles"
                    value={sparklesPct}
                    defaultValue={Math.round(DEFAULT_SPECTRAL_CONFIG.sparkles * 100)}
                    min={0}
                    max={100}
                    step={5}
                    displayValue={sparklesPct === 0 ? 'off' : `${sparklesPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, sparkles: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="Rim glow"
                    valueId="val-rim-glow"
                    value={rimGlowPct}
                    defaultValue={Math.round(DEFAULT_SPECTRAL_CONFIG.rimGlow * 100)}
                    min={0}
                    max={100}
                    step={5}
                    displayValue={rimGlowPct === 0 ? 'off' : `${rimGlowPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, rimGlow: v / 100 }));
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
                      htmlFor="toggle-sw-button"
                      className="text-[13px] text-muted-foreground cursor-pointer select-none"
                    >
                      Include CTA in wave
                    </label>
                    <Switch
                      id="toggle-sw-button"
                      checked={affectButton}
                      onCheckedChange={setAffectButton}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="toggle-sw-breathe"
                      className="text-[13px] text-muted-foreground cursor-pointer select-none"
                    >
                      Launch impulse
                    </label>
                    <Switch
                      id="toggle-sw-breathe"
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
        registrySlug="spectral-wave"
        componentTag="<SpectralWave />"
        factoryName="createSpectralWave()"
        apiProps={SPECTRAL_API_PROPS}
        installTab={installTab}
        onInstallTabChange={setInstallTab}
        pm={pm}
        onPmChange={onPmChange}
      />
    </div>
  );
}
