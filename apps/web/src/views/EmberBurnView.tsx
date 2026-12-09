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
import { copyTextToClipboard } from '@/components/CodeBlock';
import { EffectDocs } from '@/components/EffectDocs';
import { EffectWorkbench } from '@/components/EffectWorkbench';
import { FillSlider } from '@/components/FillSlider';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Switch } from '@/components/ui/switch';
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

  const handleComplete = useCallback(() => {
    setBurnGlowActive(false);
  }, []);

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
    <div className="min-w-0">
      <EffectWorkbench
        title="Ember Burn"
        technique="WebGL2 · 3-oct fBM · GPU sparks · SVG heat haze"
        description="Smoldering carbon burn front with an incandescent edge, convective heat haze, and drifting GPU sparks."
        quickInstallCommand={quickPackageCommand}
        heroCopied={heroCopied}
        onCopyHeroInstall={handleCopyHeroInstall}
        playgroundRef={playgroundRef}
        stageTab={stageTab}
        onStageTabChange={onStageTabChange}
        onReplay={() => triggerNext()}
        codeFormat={codeFormat}
        onCodeFormatChange={setCodeFormat}
        activeCode={activeCode}
        activeLang={activeLang}
        codeCopied={codeCopied}
        onCopyCode={handleCopyCode}
        glowBackground={EMBER_GLOW[transition.palette]}
        glowActive={burnGlowActive}
        stateTabsLabel="Wrapped state"
        stateTabs={VAULT_TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          active: transition.step === tab.id,
          dataAttrName: 'data-vault-tab',
          onSelect: () => {
            if (tab.id !== transition.step) {
              triggerNext(undefined, undefined, tab.id);
            }
          },
        }))}
        presets={PRESET_LIST.map((preset) => ({
          id: preset.id,
          label: preset.label,
          swatch: EMBER_PALETTE_SWATCHES[preset.palette].gradient,
          active: activePreset === preset.id,
          onSelect: () => handleApplyPreset(preset.id),
        }))}
        onReset={handleReset}
        propsCopied={propsCopied}
        onCopyProps={handleCopyProps}
        stageContent={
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
        }
        inspectorContent={
          <>
            <div className="p-4 space-y-2.5">
              <p className="text-[12px] font-medium text-subtle">Burn front</p>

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

            <div className="p-4 space-y-2.5">
              <p className="text-[12px] font-medium text-subtle">Thermal and sparks</p>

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

            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-medium text-subtle">Palette and behavior</p>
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
          </>
        }
      />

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
