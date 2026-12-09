import {
  DEFAULT_EMBER_CONFIG,
  EMBER_BURN_PRESETS,
  EmberBurn,
  useEmberBurn,
  type EmberBurnConfig,
  type EmberBurnPresetName,
  type EmberFrameStats,
  type EmberOrigin,
  type EmberPalette,
} from '@dentryrocks/lab/react';
import { Check, Copy, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EMBER_STATES, type VaultStateId } from '@/cardStates';
import {
  EMBER_API_PROPS,
  EMBER_GLOW,
  EMBER_PALETTE_SWATCHES,
  generateEmberPropsSnippet,
  generateEmberReactSnippet,
  generateEmberVanillaSnippet,
  getPackageInstallCommand,
  type CodeFormat,
  type EmberPaletteMode,
  type PackageManager,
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
    __ember?: {
      trigger: (palette?: EmberPalette, targetState?: VaultStateId) => void;
      renderAt: (
        progress: number,
        palette: EmberPalette,
        stateId?: VaultStateId,
        originPoint?: readonly [number, number] | null
      ) => void;
      updateConfig: (patch: Partial<EmberBurnConfig>) => void;
      setReducedMotionOverride: (value: boolean | null) => void;
      getLastStats: () => EmberFrameStats | null;
      isRunning: () => boolean;
      isWebGLReady: () => boolean;
      getStateId: () => VaultStateId;
      getSwapEvents: () => Array<{
        time: number;
        progress: number;
        stateId: VaultStateId;
      }>;
    };
  }
}

interface EmberTransitionState {
  step: VaultStateId;
  seq: number;
  palette: EmberPalette;
}

const PRESET_LIST: ReadonlyArray<{
  id: EmberBurnPresetName;
  label: string;
  palette: EmberPalette;
  keyHint: string;
}> = [
  { id: 'carbonEmber', label: 'Carbon Ember', palette: 'ember', keyHint: '1' },
  { id: 'arcWeld', label: 'Arc Weld', palette: 'plasma', keyHint: '2' },
  { id: 'arcaneAsh', label: 'Arcane Ash', palette: 'violet', keyHint: '3' },
  { id: 'silverCinder', label: 'Silver Cinder', palette: 'ash', keyHint: '4' },
];

const PALETTE_MODES: readonly EmberPaletteMode[] = [
  'auto',
  'ember',
  'plasma',
  'violet',
  'ash',
];

const VAULT_TABS: ReadonlyArray<{ id: VaultStateId; label: string }> = [
  { id: 'active', label: 'This Week' },
  { id: 'archived', label: 'Peak Day' },
  { id: 'purged', label: 'Streak' },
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

interface EmberBurnViewProps {
  pm: PackageManager;
  onPmChange: (pm: PackageManager) => void;
  stageTab: 'preview' | 'code';
  onStageTabChange: (tab: 'preview' | 'code') => void;
  searchOpen: boolean;
  pendingPreset: EmberBurnPresetName | null;
  onConsumePendingPreset: () => void;
}

export function EmberBurnView({
  pm,
  onPmChange,
  stageTab,
  onStageTabChange,
  searchOpen,
  pendingPreset,
  onConsumePendingPreset,
}: EmberBurnViewProps) {
  const ember = useEmberBurn();

  const [config, setConfig] = useState<EmberBurnConfig>({
    ...DEFAULT_EMBER_CONFIG,
  });
  const [paletteMode, setPaletteMode] = useState<EmberPaletteMode>('auto');
  const [affectButton, setAffectButton] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<EmberBurnPresetName | null>(
    'carbonEmber'
  );

  const [codeFormat, setCodeFormat] = useState<CodeFormat>('react');
  const [installTab, setInstallTab] = useState<'cli' | 'package'>('cli');

  const [heroCopied, setHeroCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [propsCopied, setPropsCopied] = useState(false);
  const [burnGlowActive, setBurnGlowActive] = useState(false);
  const heroCopyTimer = useRef<number | null>(null);
  const codeCopyTimer = useRef<number | null>(null);
  const propsCopyTimer = useRef<number | null>(null);
  const playgroundRef = useRef<HTMLElement | null>(null);
  const hasAutoPlayedRef = useRef(false);

  const [transition, setTransition] = useState<EmberTransitionState>({
    step: 'active',
    seq: 0,
    palette: EMBER_STATES.active.defaultPalette,
  });

  const hudPhaseRef = useRef<HTMLSpanElement | null>(null);
  const hudFpsRef = useRef<HTMLSpanElement | null>(null);
  const paletteModeRef = useRef<EmberPaletteMode>(paletteMode);
  paletteModeRef.current = paletteMode;
  const stepRef = useRef<VaultStateId>(transition.step);
  stepRef.current = transition.step;
  const swapEventsRef = useRef<
    Array<{ time: number; progress: number; stateId: VaultStateId }>
  >([]);

  useEffect(() => {
    return () => {
      if (heroCopyTimer.current !== null) window.clearTimeout(heroCopyTimer.current);
      if (codeCopyTimer.current !== null) window.clearTimeout(codeCopyTimer.current);
      if (propsCopyTimer.current !== null) window.clearTimeout(propsCopyTimer.current);
    };
  }, []);

  const updateHud = useCallback((stats: EmberFrameStats) => {
    if (hudPhaseRef.current) {
      hudPhaseRef.current.textContent = stats.phase;
    }
    if (hudFpsRef.current && stats.frameCount > 0) {
      hudFpsRef.current.textContent = `${stats.avgFps.toFixed(0)} fps`;
    }
  }, []);

  const handleComplete = useCallback(
    (stats: EmberFrameStats) => {
      updateHud(stats);
      setBurnGlowActive(false);
    },
    [updateHud]
  );

  const handleSwap = useCallback(() => {
    const stats = ember.getStats();
    swapEventsRef.current.push({
      time: performance.now(),
      progress: stats?.progress ?? 0,
      stateId: stepRef.current,
    });
  }, [ember]);

  const triggerNext = useCallback(
    (
      forcedPalette?: EmberPalette,
      overrideMode?: EmberPaletteMode,
      targetStep?: VaultStateId
    ) => {
      setBurnGlowActive(true);
      setTransition((prev) => {
        const nextStep: VaultStateId =
          targetStep ?? EMBER_STATES[prev.step].nextId;
        const mode = overrideMode ?? paletteModeRef.current;
        const resolvedPalette: EmberPalette =
          forcedPalette ??
          (mode === 'auto' ? EMBER_STATES[nextStep].defaultPalette : mode);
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
    setConfig({ ...DEFAULT_EMBER_CONFIG });
    setAffectButton(true);
    setActivePreset('carbonEmber');
    triggerNext(undefined, 'auto');
  }, [triggerNext]);

  const handleApplyPreset = useCallback(
    (presetName: EmberBurnPresetName) => {
      const p = EMBER_BURN_PRESETS[presetName];
      setActivePreset(presetName);
      setPaletteMode(p.palette);
      setConfig({
        origin: p.origin,
        durationMs: p.durationMs,
        sparks: p.sparks,
        roughness: p.roughness,
        heatHaze: p.heatHaze,
        glow: p.glow,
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

  const handleSelectOrigin = useCallback(
    (origin: EmberOrigin) => {
      setActivePreset(null);
      setConfig((prev) => ({ ...prev, origin }));
      triggerNext();
    },
    [triggerNext]
  );

  const handleSelectPalette = useCallback(
    (mode: EmberPaletteMode) => {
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
        handleApplyPreset('carbonEmber');
      } else if (key === '2') {
        handleApplyPreset('arcWeld');
      } else if (key === '3') {
        handleApplyPreset('arcaneAsh');
      } else if (key === '4') {
        handleApplyPreset('silverCinder');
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
    window.__ember = {
      trigger: (palette, targetState) =>
        triggerNext(palette, undefined, targetState),
      renderAt: (progress, palette, stateId, originPoint) => {
        if (stateId) {
          setTransition((prev) => ({
            ...prev,
            step: stateId,
            palette,
          }));
        }
        ember.renderAt(progress, palette, originPoint);
      },
      updateConfig: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
      setReducedMotionOverride: (value) => {
        ember.ref.current?.setReducedMotionOverride(value);
      },
      getLastStats: () => ember.getStats(),
      isRunning: () => ember.isRunning(),
      isWebGLReady: () => ember.isWebGLReady(),
      getStateId: () => stepRef.current,
      getSwapEvents: () => [...swapEventsRef.current],
    };

    return () => {
      delete window.__ember;
    };
  }, [ember, triggerNext]);

  const reactSnippet = useMemo(
    () => generateEmberReactSnippet({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );

  const vanillaSnippet = useMemo(
    () => generateEmberVanillaSnippet({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );

  const propsSnippet = useMemo(
    () => generateEmberPropsSnippet({ config, paletteMode, affectButton }),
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

  const currentCard = EMBER_STATES[transition.step];

  const ctaButton = (
    <button
      className="dw-cta"
      id="eb-cta"
      type="button"
      onClick={() => triggerNext()}
    >
      <span className="dw-cta-label" id="eb-cta-label">
        {currentCard.cta}
      </span>
    </button>
  );

  const durationSec = `${(config.durationMs / 1000).toFixed(1)}s`;
  const sparksPct = Math.round(config.sparks * 100);
  const roughnessPct = Math.round(config.roughness * 100);
  const heatHazePct = Math.round(config.heatHaze * 100);
  const glowPct = Math.round(config.glow * 100);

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
              Ember Burn
            </h1>
            <span className="font-mono text-[12px] text-subtle">
              WebGL2 · 3-oct fBM · GPU sparks · SVG heat haze
            </span>
          </div>
          <p className="mt-1.5 max-w-[64ch] text-[14.5px] leading-[22px] text-muted-foreground [text-wrap:pretty]">
            Noble smoldering carbon burn front with a razor-thin incandescent edge, live convective
            heat haze, patchy cooling rim coals, and drifting procedural sparks.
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
                className="relative isolate flex flex-1 min-h-[560px] sm:min-h-[580px] xl:min-h-0 flex-col items-center justify-center overflow-hidden bg-stage px-4 pt-6 pb-6 sm:px-8 xl:py-6 data-[state=inactive]:hidden"
              >
                <div
                  aria-hidden="true"
                  className="stage-dots pointer-events-none absolute inset-0 -z-20"
                />
                <div
                  aria-hidden="true"
                  style={{ background: EMBER_GLOW[transition.palette] }}
                  className={cn(
                    'pointer-events-none absolute inset-0 -z-10 transition-opacity duration-700',
                    burnGlowActive ? 'opacity-100' : 'opacity-45'
                  )}
                />

                {/* Vault lifecycle state pills above card */}
                <div
                  role="group"
                  aria-label="Vault state"
                  className="mb-4 inline-flex items-center gap-1 rounded-full border border-border bg-background/75 p-1 backdrop-blur-sm"
                >
                  {VAULT_TABS.map((tab) => {
                    const active = transition.step === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-vault-tab={tab.id}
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

                <EmberBurn
                  ref={ember.ref}
                  trigger={transition.seq}
                  palette={transition.palette}
                  origin={config.origin}
                  durationMs={config.durationMs}
                  sparks={config.sparks}
                  roughness={config.roughness}
                  heatHaze={config.heatHaze}
                  glow={config.glow}
                  breathe={config.breathe}
                  bgColor="#1b1b1b"
                  borderRadius={26}
                  bleedPx={22}
                  className="dw-card"
                  contentClassName="dw-card-inner is-media"
                  aria-live="polite"
                  onSwap={handleSwap}
                  onStats={updateHud}
                  onComplete={handleComplete}
                  overlay={affectButton ? undefined : ctaButton}
                  overlayClassName="dw-cta-wrap is-floating"
                >
                  <div className="wrapped-body">
                    <div className="card-banner wrapped-banner">
                      <img
                        src={currentCard.banner}
                        alt=""
                        style={{ objectPosition: currentCard.bannerPosition ?? 'center' }}
                      />
                      <div className="wrapped-banner-scrim" aria-hidden="true" />
                      <div className="wrapped-banner-meta">
                        <span className="wrapped-user">
                          <img
                            className="wrapped-avatar"
                            src={currentCard.avatar}
                            alt={currentCard.userHandle}
                          />
                          <span className="wrapped-handle">{currentCard.userHandle}</span>
                        </span>
                        <span className="wrapped-eyebrow" id="eb-subtitle">
                          {currentCard.eyebrow}
                        </span>
                      </div>
                    </div>

                    <div className="wrapped-metric">
                      <span className="metric-value" id="eb-metric-value">
                        {currentCard.metricValue}
                      </span>
                      <span className="metric-unit" id="eb-metric-unit">
                        {currentCard.metricUnit}
                      </span>
                    </div>

                    <div className="card-panel is-compact">
                      {currentCard.rows.map(([label, value], i) => (
                        <div className="panel-row" key={label}>
                          <span className="row-label" id={`eb-row-${i}-label`}>
                            {label}
                          </span>
                          <span className="row-value" id={`eb-row-${i}-value`}>
                            {value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {affectButton ? (
                    <div className="dw-cta-wrap" id="eb-cta-wrap">
                      {ctaButton}
                    </div>
                  ) : (
                    <div className="dw-cta-spacer" aria-hidden="true" />
                  )}
                </EmberBurn>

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
                            background: EMBER_PALETTE_SWATCHES[preset.palette].gradient,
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
                {/* Ignition & Timing */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Burn Front
                  </p>

                  <div className="space-y-1">
                    <span className="block text-[12px] text-muted-foreground">Origin</span>
                    <SegmentedControl
                      ariaLabel="Burn origin"
                      dataAttrName="data-origin"
                      value={config.origin}
                      onChange={handleSelectOrigin}
                      options={[
                        { value: 'bottom', label: 'Bottom' },
                        { value: 'corner', label: 'Corner' },
                        { value: 'center', label: 'Center' },
                        { value: 'top', label: 'Top' },
                      ]}
                    />
                  </div>

                  <FillSlider
                    label="Duration"
                    valueId="val-duration"
                    value={config.durationMs}
                    defaultValue={DEFAULT_EMBER_CONFIG.durationMs}
                    min={900}
                    max={3800}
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

                {/* Palette */}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                      Palette
                    </p>
                    <span className="font-mono text-[11.5px] text-muted-foreground">
                      {EMBER_PALETTE_SWATCHES[paletteMode].label}
                    </span>
                  </div>

                  <div
                    role="group"
                    aria-label="Ember palette"
                    className="flex items-center gap-2.5 pl-[3px] py-1"
                  >
                    {PALETTE_MODES.map((mode) => {
                      const active = paletteMode === mode;
                      const swatch = EMBER_PALETTE_SWATCHES[mode];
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

                {/* Thermal & Embers */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Thermal &amp; Embers
                  </p>

                  <FillSlider
                    label="Sparks"
                    valueId="val-sparks"
                    value={sparksPct}
                    defaultValue={Math.round(DEFAULT_EMBER_CONFIG.sparks * 100)}
                    min={0}
                    max={100}
                    step={2}
                    displayValue={sparksPct === 0 ? 'off' : `${sparksPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, sparks: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="Roughness"
                    valueId="val-roughness"
                    value={roughnessPct}
                    defaultValue={Math.round(DEFAULT_EMBER_CONFIG.roughness * 100)}
                    min={0}
                    max={100}
                    step={2}
                    displayValue={`${roughnessPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, roughness: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="Heat haze"
                    valueId="val-heat-haze"
                    value={heatHazePct}
                    defaultValue={Math.round(DEFAULT_EMBER_CONFIG.heatHaze * 100)}
                    min={0}
                    max={200}
                    step={5}
                    displayValue={heatHazePct === 0 ? 'off' : `${heatHazePct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, heatHaze: v / 100 }));
                    }}
                    onCommit={() => triggerNext()}
                  />

                  <FillSlider
                    label="Ember glow"
                    valueId="val-glow"
                    value={glowPct}
                    defaultValue={Math.round(DEFAULT_EMBER_CONFIG.glow * 100)}
                    min={40}
                    max={180}
                    step={5}
                    displayValue={`${glowPct}%`}
                    onChange={(v) => {
                      setActivePreset(null);
                      setConfig((prev) => ({ ...prev, glow: v / 100 }));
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
                      htmlFor="toggle-eb-button"
                      className="text-[13px] text-muted-foreground cursor-pointer select-none"
                    >
                      Include CTA in burn
                    </label>
                    <Switch
                      id="toggle-eb-button"
                      checked={affectButton}
                      onCheckedChange={setAffectButton}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="toggle-eb-breathe"
                      className="text-[13px] text-muted-foreground cursor-pointer select-none"
                    >
                      Card breathe
                    </label>
                    <Switch
                      id="toggle-eb-breathe"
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
        registrySlug="ember-burn"
        componentTag="<EmberBurn />"
        factoryName="createEmberBurn()"
        apiProps={EMBER_API_PROPS}
        installTab={installTab}
        onInstallTabChange={setInstallTab}
        pm={pm}
        onPmChange={onPmChange}
      />
    </div>
  );
}
