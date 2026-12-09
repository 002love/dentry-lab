import {
  DEFAULT_SIGNAL_CONFIG,
  SIGNAL_LOCK_PRESETS,
  SignalLock,
  useSignalLock,
  type SignalFrameStats,
  type SignalLockConfig,
  type SignalLockPresetName,
  type SignalPalette,
} from '@dentryrocks/lab/react';
import { Check, Copy, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SIGNAL_STATES, type SignalStateId } from '@/cardStates';
import {
  SIGNAL_API_PROPS,
  SIGNAL_GLOW,
  SIGNAL_PALETTE_SWATCHES,
  generateSignalPropsSnippet,
  generateSignalReactSnippet,
  generateSignalShadcnSnippet,
  generateSignalVanillaSnippet,
  getPackageInstallCommand,
  type PackageManager,
  type SignalPaletteMode,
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
    __signal?: {
      trigger: (palette?: SignalPalette, targetState?: SignalStateId) => void;
      renderAt: (progress: number, palette: SignalPalette, stateId?: SignalStateId) => void;
      cancel: () => void;
      updateConfig: (patch: Partial<SignalLockConfig>) => void;
      setReducedMotionOverride: (value: boolean | null) => void;
      getLastStats: () => SignalFrameStats | null;
      isRunning: () => boolean;
      isWebGLReady: () => boolean;
      getStateId: () => SignalStateId;
      getSwapEvents: () => Array<{
        time: number;
        progress: number;
        stateId: SignalStateId;
      }>;
    };
  }
}

type SignalCodeFormat = 'react' | 'vanilla' | 'shadcn';

interface SignalTransitionState {
  step: SignalStateId;
  seq: number;
  palette: SignalPalette;
}

const PRESET_LIST: ReadonlyArray<{
  id: SignalLockPresetName;
  label: string;
  palette: SignalPalette;
  keyHint: string;
}> = [
  { id: 'studioPvm', label: 'Studio PVM', palette: 'pvm', keyHint: '1' },
  { id: 'amberTerminal', label: 'Amber Terminal', palette: 'amber', keyHint: '2' },
  { id: 'scopeTrace', label: 'Scope Trace', palette: 'phosphor', keyHint: '3' },
  { id: 'vaporTape', label: 'Vapor Tape', palette: 'vapor', keyHint: '4' },
];

const PALETTE_MODES: readonly SignalPaletteMode[] = [
  'auto',
  'pvm',
  'amber',
  'phosphor',
  'vapor',
];

const SIGNAL_TABS: ReadonlyArray<{ id: SignalStateId; label: string }> = [
  { id: 'program', label: 'Live' },
  { id: 'uplink', label: 'Clip' },
  { id: 'scope', label: 'Offline' },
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

interface SignalLockViewProps {
  pm: PackageManager;
  onPmChange: (pm: PackageManager) => void;
  stageTab: 'preview' | 'code';
  onStageTabChange: (tab: 'preview' | 'code') => void;
  searchOpen: boolean;
  pendingPreset: SignalLockPresetName | null;
  onConsumePendingPreset: () => void;
}

export function SignalLockView({
  pm,
  onPmChange,
  stageTab,
  onStageTabChange,
  searchOpen,
  pendingPreset,
  onConsumePendingPreset,
}: SignalLockViewProps) {
  const signal = useSignalLock();

  const [config, setConfig] = useState<SignalLockConfig>({
    ...DEFAULT_SIGNAL_CONFIG,
  });
  const [paletteMode, setPaletteMode] = useState<SignalPaletteMode>('auto');
  const [affectButton, setAffectButton] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<SignalLockPresetName | null>(
    'studioPvm'
  );

  const [codeFormat, setCodeFormat] = useState<SignalCodeFormat>('react');
  const [installTab, setInstallTab] = useState<'cli' | 'package'>('cli');

  const [heroCopied, setHeroCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [propsCopied, setPropsCopied] = useState(false);
  const [signalGlowActive, setSignalGlowActive] = useState(false);
  const heroCopyTimer = useRef<number | null>(null);
  const codeCopyTimer = useRef<number | null>(null);
  const propsCopyTimer = useRef<number | null>(null);
  const playgroundRef = useRef<HTMLElement | null>(null);
  const hasAutoPlayedRef = useRef(false);

  const [transition, setTransition] = useState<SignalTransitionState>({
    step: 'program',
    seq: 0,
    palette: SIGNAL_STATES.program.defaultPalette,
  });

  const hudPhaseRef = useRef<HTMLSpanElement | null>(null);
  const hudFpsRef = useRef<HTMLSpanElement | null>(null);
  const paletteModeRef = useRef<SignalPaletteMode>(paletteMode);
  paletteModeRef.current = paletteMode;
  const stepRef = useRef<SignalStateId>(transition.step);
  stepRef.current = transition.step;
  const swapEventsRef = useRef<
    Array<{ time: number; progress: number; stateId: SignalStateId }>
  >([]);

  useEffect(() => {
    return () => {
      if (heroCopyTimer.current !== null) window.clearTimeout(heroCopyTimer.current);
      if (codeCopyTimer.current !== null) window.clearTimeout(codeCopyTimer.current);
      if (propsCopyTimer.current !== null) window.clearTimeout(propsCopyTimer.current);
    };
  }, []);

  const updateHud = useCallback((stats: SignalFrameStats) => {
    if (hudPhaseRef.current) {
      hudPhaseRef.current.textContent = stats.phase;
    }
    if (hudFpsRef.current && stats.frameCount > 0) {
      hudFpsRef.current.textContent = `${stats.avgFps.toFixed(0)} fps`;
    }
  }, []);

  const handleComplete = useCallback(
    (stats: SignalFrameStats) => {
      updateHud(stats);
      setSignalGlowActive(false);
    },
    [updateHud]
  );

  const handleSwap = useCallback(() => {
    const stats = signal.getStats();
    swapEventsRef.current.push({
      time: performance.now(),
      progress: stats?.progress ?? 0,
      stateId: stepRef.current,
    });
  }, [signal]);

  const triggerNext = useCallback(
    (
      forcedPalette?: SignalPalette,
      overrideMode?: SignalPaletteMode,
      targetStep?: SignalStateId
    ) => {
      setSignalGlowActive(true);
      setTransition((prev) => {
        const nextStep: SignalStateId = targetStep ?? SIGNAL_STATES[prev.step].nextId;
        const mode = overrideMode ?? paletteModeRef.current;
        const resolvedPalette: SignalPalette =
          forcedPalette ??
          (mode === 'auto' ? SIGNAL_STATES[nextStep].defaultPalette : mode);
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
    setConfig({ ...DEFAULT_SIGNAL_CONFIG });
    setAffectButton(true);
    setActivePreset('studioPvm');
    triggerNext(undefined, 'auto');
  }, [triggerNext]);

  const handleApplyPreset = useCallback(
    (presetName: SignalLockPresetName) => {
      const p = SIGNAL_LOCK_PRESETS[presetName];
      setActivePreset(presetName);
      setPaletteMode(p.palette);
      setConfig({
        durationMs: p.durationMs,
        glitchStrength: p.glitchStrength,
        scanlines: p.scanlines,
        rgbSplit: p.rgbSplit,
        snapBounce: p.snapBounce,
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

  const handleSelectPalette = useCallback(
    (mode: SignalPaletteMode) => {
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
        handleApplyPreset('studioPvm');
      } else if (key === '2') {
        handleApplyPreset('amberTerminal');
      } else if (key === '3') {
        handleApplyPreset('scopeTrace');
      } else if (key === '4') {
        handleApplyPreset('vaporTape');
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

  // Deterministic inspection API
  useEffect(() => {
    window.__signal = {
      trigger: (palette, targetState) => triggerNext(palette, undefined, targetState),
      renderAt: (progress, palette, stateId) => {
        if (stateId) {
          setTransition((prev) => ({
            ...prev,
            step: stateId,
            palette,
          }));
        }
        signal.renderAt(progress, palette);
      },
      cancel: () => signal.cancel(),
      updateConfig: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
      setReducedMotionOverride: (value) => {
        signal.ref.current?.setReducedMotionOverride(value);
      },
      getLastStats: () => signal.getStats(),
      isRunning: () => signal.isRunning(),
      isWebGLReady: () => signal.isWebGLReady(),
      getStateId: () => stepRef.current,
      getSwapEvents: () => [...swapEventsRef.current],
    };

    return () => {
      delete window.__signal;
    };
  }, [signal, triggerNext]);

  const snippetOptions = useMemo(
    () => ({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );

  const reactSnippet = useMemo(
    () => generateSignalReactSnippet(snippetOptions),
    [snippetOptions]
  );
  const vanillaSnippet = useMemo(
    () => generateSignalVanillaSnippet(snippetOptions),
    [snippetOptions]
  );
  const shadcnSnippet = useMemo(
    () => generateSignalShadcnSnippet(snippetOptions, pm),
    [snippetOptions, pm]
  );
  const propsSnippet = useMemo(
    () => generateSignalPropsSnippet(snippetOptions),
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

  const currentCard = SIGNAL_STATES[transition.step];

  const ctaButton = (
    <button className="dw-cta" id="sl-cta" type="button" onClick={() => triggerNext()}>
      <span className="dw-cta-label" id="sl-cta-label">
        {currentCard.cta}
      </span>
    </button>
  );

  const durationSec = `${(config.durationMs / 1000).toFixed(2)}s`;
  const glitchPct = Math.round(config.glitchStrength * 100);
  const scanlinesPct = Math.round(config.scanlines * 100);
  const rgbSplitPct = Math.round(config.rgbSplit * 100);
  const snapBouncePct = Math.round(config.snapBounce * 100);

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
              Signal Lock
            </h1>
            <span className="font-mono text-[12px] text-subtle">
              WebGL2 · CRT degauss · hunting lock-in · SVG h-sync tear
            </span>
          </div>
          <p className="mt-1.5 max-w-[64ch] text-[14.5px] leading-[22px] text-muted-foreground [text-wrap:pretty]">
            Analog studio-monitor relock: the picture tears, sags and collapses into a ragged
            phosphor beam, the new state hunts for sync in uneven hops, then the tube degausses.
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
                  style={{ background: SIGNAL_GLOW[transition.palette] }}
                  className={cn(
                    'pointer-events-none absolute inset-0 -z-10 transition-opacity duration-700',
                    signalGlowActive ? 'opacity-100' : 'opacity-45'
                  )}
                />

                {/* Monitor source pills above card */}
                <div
                  role="group"
                  aria-label="Monitor source"
                  className="mb-4 inline-flex items-center gap-1 rounded-full border border-border bg-background/75 p-1 backdrop-blur-sm"
                >
                  {SIGNAL_TABS.map((tab) => {
                    const active = transition.step === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-signal-tab={tab.id}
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

                <SignalLock
                  ref={signal.ref}
                  trigger={transition.seq}
                  palette={transition.palette}
                  durationMs={config.durationMs}
                  glitchStrength={config.glitchStrength}
                  scanlines={config.scanlines}
                  rgbSplit={config.rgbSplit}
                  snapBounce={config.snapBounce}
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
                  <div className="stream-body">
                    <div className="card-banner stream-banner">
                      <img
                        src={currentCard.banner}
                        alt=""
                        style={{ objectPosition: currentCard.bannerPosition ?? 'center' }}
                      />
                      <div className="stream-banner-top">
                        <span className={cn('stream-pill', currentCard.badgeLive && 'is-live')}>
                          {currentCard.badgeLive && (
                            <span className="stream-live-dot" aria-hidden="true" />
                          )}
                          {currentCard.badgeText}
                        </span>
                        <span className="stream-pill" id="sl-metric-value">
                          {currentCard.viewerText}
                        </span>
                      </div>
                    </div>

                    <div className="stream-creator">
                      <img
                        className="stream-avatar"
                        src={currentCard.avatar}
                        alt={currentCard.channelName}
                      />
                      <div className="stream-creator-text">
                        <span className="stream-channel" id="sl-subtitle">
                          {currentCard.channelName}
                        </span>
                        <span className="stream-title" id="sl-metric-unit">
                          {currentCard.streamTitle}
                        </span>
                      </div>
                    </div>

                    <div className="card-panel is-compact">
                      {currentCard.rows.map(([label, value], i) => (
                        <div className="panel-row" key={label}>
                          <span className="row-label" id={`sl-row-${i}-label`}>
                            {label}
                          </span>
                          <span className="row-value" id={`sl-row-${i}-value`}>
                            {value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {affectButton ? (
                    <div className="dw-cta-wrap" id="sl-cta-wrap">
                      {ctaButton}
                    </div>
                  ) : (
                    <div className="dw-cta-spacer" aria-hidden="true" />
                  )}
                </SignalLock>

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
                            background: SIGNAL_PALETTE_SWATCHES[preset.palette].gradient,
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
                  Click source, CTA, or press Space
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
                {/* Timing */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Timing
                  </p>

                  <FillSlider
                    label="Duration"
                    valueId="val-duration"
                    value={config.durationMs}
                    defaultValue={DEFAULT_SIGNAL_CONFIG.durationMs}
                    min={800}
                    max={2400}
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

                  <FillSlider
                    label="Sync hunt"
                    valueId="val-snap-bounce"
                    value={snapBouncePct}
                    defaultValue={Math.round(DEFAULT_SIGNAL_CONFIG.snapBounce * 100)}
                    min={0}
                    max={150}
                    step={5}
                    displayValue={snapBouncePct === 0 ? 'damped' : `${snapBouncePct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, snapBounce: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />
                </div>

                {/* Palette */}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                      Phosphor
                    </p>
                    <span className="font-mono text-[11.5px] text-muted-foreground">
                      {SIGNAL_PALETTE_SWATCHES[paletteMode].label}
                    </span>
                  </div>

                  <div
                    role="group"
                    aria-label="Phosphor palette"
                    className="flex items-center gap-2.5 pl-[3px] py-1"
                  >
                    {PALETTE_MODES.map((mode) => {
                      const active = paletteMode === mode;
                      const swatch = SIGNAL_PALETTE_SWATCHES[mode];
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

                {/* Signal */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Signal &amp; Tube
                  </p>

                  <FillSlider
                    label="Sync tear"
                    valueId="val-glitch"
                    value={glitchPct}
                    defaultValue={Math.round(DEFAULT_SIGNAL_CONFIG.glitchStrength * 100)}
                    min={0}
                    max={200}
                    step={5}
                    displayValue={glitchPct === 0 ? 'off' : `${glitchPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, glitchStrength: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="RGB split"
                    valueId="val-rgb-split"
                    value={rgbSplitPct}
                    defaultValue={Math.round(DEFAULT_SIGNAL_CONFIG.rgbSplit * 100)}
                    min={0}
                    max={200}
                    step={5}
                    displayValue={rgbSplitPct === 0 ? 'off' : `${rgbSplitPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, rgbSplit: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="Scanlines"
                    valueId="val-scanlines"
                    value={scanlinesPct}
                    defaultValue={Math.round(DEFAULT_SIGNAL_CONFIG.scanlines * 100)}
                    min={0}
                    max={100}
                    step={5}
                    displayValue={scanlinesPct === 0 ? 'off' : `${scanlinesPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, scanlines: v / 100 }));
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
                      htmlFor="toggle-sl-button"
                      className="text-[13px] text-muted-foreground cursor-pointer select-none"
                    >
                      Include CTA in relock
                    </label>
                    <Switch
                      id="toggle-sl-button"
                      checked={affectButton}
                      onCheckedChange={setAffectButton}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="toggle-sl-breathe"
                      className="text-[13px] text-muted-foreground cursor-pointer select-none"
                    >
                      Degauss thump
                    </label>
                    <Switch
                      id="toggle-sl-breathe"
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
        registrySlug="signal-lock"
        componentTag="<SignalLock />"
        factoryName="createSignalLock()"
        apiProps={SIGNAL_API_PROPS}
        installTab={installTab}
        onInstallTabChange={setInstallTab}
        pm={pm}
        onPmChange={onPmChange}
      />
    </div>
  );
}
