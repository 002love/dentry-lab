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
import { ArrowUpRight, Check, Wallet } from 'lucide-react';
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
import { copyTextToClipboard } from '@/components/CodeBlock';
import { EffectDocs } from '@/components/EffectDocs';
import { EffectWorkbench } from '@/components/EffectWorkbench';
import { FillSlider } from '@/components/FillSlider';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Switch } from '@/components/ui/switch';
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

  const handleComplete = useCallback(() => {
    setGlowActive(false);
  }, []);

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
    <div className="min-w-0">
      <EffectWorkbench<SpectralCodeFormat>
        title="Spectral Wave"
        technique="WebGL2 · Oklab iridescence · localized blur · RGB dispersion"
        description="Refraction wave across live DOM with Oklab iridescence, localized blur, RGB crest dispersion, and rim glow."
        quickInstallCommand={quickPackageCommand}
        heroCopied={heroCopied}
        onCopyHeroInstall={handleCopyHeroInstall}
        playgroundRef={playgroundRef}
        stageTab={stageTab}
        onStageTabChange={onStageTabChange}
        onReplay={() => triggerNext()}
        codeFormat={codeFormat}
        onCodeFormatChange={setCodeFormat}
        codeFormatOptions={[
          { value: 'react', label: 'React' },
          { value: 'vanilla', label: 'Vanilla' },
          { value: 'shadcn', label: 'shadcn' },
        ]}
        activeCode={activeCode}
        activeLang={activeLang}
        codeCopied={codeCopied}
        onCopyCode={handleCopyCode}
        glowBackground={SPECTRAL_GLOW[transition.palette]}
        glowActive={glowActive}
        stateTabsLabel="Transfer state"
        stateTabs={TRANSFER_TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          active: transition.step === tab.id,
          dataAttrName: 'data-transfer-tab',
          onSelect: () => {
            if (tab.id !== transition.step) {
              triggerNext(undefined, undefined, tab.id);
            }
          },
        }))}
        presets={PRESET_LIST.map((preset) => ({
          id: preset.id,
          label: preset.label,
          swatch: SPECTRAL_PALETTE_SWATCHES[preset.palette].gradient,
          active: activePreset === preset.id,
          onSelect: () => handleApplyPreset(preset.id),
        }))}
        onReset={handleReset}
        propsCopied={propsCopied}
        onCopyProps={handleCopyProps}
        stageContent={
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
        }
        inspectorContent={
          <>
            <div className="p-4 space-y-2.5">
              <p className="text-[12px] font-medium text-subtle">Wave</p>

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

            <div className="p-4 space-y-2.5">
              <p className="text-[12px] font-medium text-subtle">Optics</p>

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

            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-medium text-subtle">Spectrum and behavior</p>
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
                            'press size-6 rounded-[4px] cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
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

              <div className="space-y-2.5 pt-2 border-t border-border">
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
          </>
        }
      />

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
