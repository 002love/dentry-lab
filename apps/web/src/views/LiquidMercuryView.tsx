import {
  DEFAULT_MERCURY_CONFIG,
  LIQUID_MERCURY_PRESETS,
  LiquidMercury,
  useLiquidMercury,
  type LiquidMercuryConfig,
  type LiquidMercuryPresetName,
  type MercuryFrameStats,
  type MercuryMaterial,
  type MercuryMode,
  type MercuryOrigin,
} from '@dentryrocks/lab/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MERCURY_STATES, type BillingStateId } from '@/cardStates';
import {
  MERCURY_API_PROPS,
  MERCURY_GLOW,
  MERCURY_MATERIAL_SWATCHES,
  generateMercuryPropsSnippet,
  generateMercuryReactSnippet,
  generateMercuryVanillaSnippet,
  getPackageInstallCommand,
  type CodeFormat,
  type MaterialMode,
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
    __mercury?: {
      trigger: (material?: MercuryMaterial, targetState?: BillingStateId) => void;
      renderAt: (
        progress: number,
        material: MercuryMaterial,
        stateId?: BillingStateId
      ) => void;
      updateConfig: (patch: Partial<LiquidMercuryConfig>) => void;
      setReducedMotionOverride: (value: boolean | null) => void;
      getLastStats: () => MercuryFrameStats | null;
      isRunning: () => boolean;
      isWebGLReady: () => boolean;
      getStateId: () => BillingStateId;
      getSwapEvents: () => Array<{
        time: number;
        progress: number;
        stateId: BillingStateId;
      }>;
    };
  }
}

interface MercuryTransitionState {
  step: BillingStateId;
  seq: number;
  material: MercuryMaterial;
}

const PRESET_LIST: ReadonlyArray<{
  id: LiquidMercuryPresetName;
  label: string;
  material: MercuryMaterial;
  keyHint: string;
}> = [
  { id: 'quicksilver', label: 'Quicksilver', material: 'mercury', keyHint: '1' },
  { id: 'obsidianInk', label: 'Obsidian Ink', material: 'obsidian', keyHint: '2' },
  { id: 'moltenGold', label: 'Molten Gold', material: 'gold', keyHint: '3' },
  { id: 'cobaltGlass', label: 'Cobalt Glass', material: 'cobalt', keyHint: '4' },
];

const MATERIAL_MODES: readonly MaterialMode[] = [
  'auto',
  'mercury',
  'obsidian',
  'gold',
  'cobalt',
];

const BILLING_TABS: ReadonlyArray<{ id: BillingStateId; label: string }> = [
  { id: 'pro', label: 'Usage' },
  { id: 'scale', label: 'Upgrade' },
  { id: 'paid', label: 'Active' },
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

interface LiquidMercuryViewProps {
  pm: PackageManager;
  onPmChange: (pm: PackageManager) => void;
  stageTab: 'preview' | 'code';
  onStageTabChange: (tab: 'preview' | 'code') => void;
  searchOpen: boolean;
  pendingPreset: LiquidMercuryPresetName | null;
  onConsumePendingPreset: () => void;
}

export function LiquidMercuryView({
  pm,
  onPmChange,
  stageTab,
  onStageTabChange,
  searchOpen,
  pendingPreset,
  onConsumePendingPreset,
}: LiquidMercuryViewProps) {
  const mercury = useLiquidMercury();

  const [config, setConfig] = useState<LiquidMercuryConfig>({
    ...DEFAULT_MERCURY_CONFIG,
  });
  const [materialMode, setMaterialMode] = useState<MaterialMode>('auto');
  const [affectButton, setAffectButton] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<LiquidMercuryPresetName | null>(
    'quicksilver'
  );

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

  const [transition, setTransition] = useState<MercuryTransitionState>({
    step: 'pro',
    seq: 0,
    material: MERCURY_STATES.pro.defaultMaterial,
  });

  const materialModeRef = useRef<MaterialMode>(materialMode);
  materialModeRef.current = materialMode;
  const stepRef = useRef<BillingStateId>(transition.step);
  stepRef.current = transition.step;
  const swapEventsRef = useRef<
    Array<{ time: number; progress: number; stateId: BillingStateId }>
  >([]);

  useEffect(() => {
    return () => {
      if (heroCopyTimer.current !== null) window.clearTimeout(heroCopyTimer.current);
      if (codeCopyTimer.current !== null) window.clearTimeout(codeCopyTimer.current);
      if (propsCopyTimer.current !== null) window.clearTimeout(propsCopyTimer.current);
    };
  }, []);

  const handleComplete = useCallback(() => {
    setWaveGlowActive(false);
  }, []);

  const handleSwap = useCallback(() => {
    const stats = mercury.getStats();
    swapEventsRef.current.push({
      time: performance.now(),
      progress: stats?.progress ?? 0,
      stateId: stepRef.current,
    });
  }, [mercury]);

  const triggerNext = useCallback(
    (
      forcedMaterial?: MercuryMaterial,
      overrideMode?: MaterialMode,
      targetStep?: BillingStateId
    ) => {
      setWaveGlowActive(true);
      setTransition((prev) => {
        const nextStep: BillingStateId =
          targetStep ?? MERCURY_STATES[prev.step].nextId;
        const mode = overrideMode ?? materialModeRef.current;
        const resolvedMaterial: MercuryMaterial =
          forcedMaterial ??
          (mode === 'auto' ? MERCURY_STATES[nextStep].defaultMaterial : mode);
        return {
          step: nextStep,
          seq: prev.seq + 1,
          material: resolvedMaterial,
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
    setMaterialMode('auto');
    setConfig({ ...DEFAULT_MERCURY_CONFIG });
    setAffectButton(true);
    setActivePreset('quicksilver');
    triggerNext(undefined, 'auto');
  }, [triggerNext]);

  const handleApplyPreset = useCallback(
    (presetName: LiquidMercuryPresetName) => {
      const p = LIQUID_MERCURY_PRESETS[presetName];
      setActivePreset(presetName);
      setMaterialMode(p.material);
      setConfig({
        mode: p.mode,
        origin: p.origin,
        durationMs: p.durationMs,
        viscosity: p.viscosity,
        refraction: p.refraction,
        specular: p.specular,
        scale: p.scale,
        breathe: p.breathe,
      });
      onStageTabChange('preview');
      triggerNext(p.material, p.material);
    },
    [triggerNext, onStageTabChange]
  );

  useEffect(() => {
    if (pendingPreset) {
      handleApplyPreset(pendingPreset);
      onConsumePendingPreset();
    }
  }, [pendingPreset, handleApplyPreset, onConsumePendingPreset]);

  const handleSelectMode = useCallback(
    (mode: MercuryMode) => {
      setActivePreset(null);
      setConfig((prev) => ({ ...prev, mode }));
      triggerNext();
    },
    [triggerNext]
  );

  const handleSelectOrigin = useCallback(
    (origin: MercuryOrigin) => {
      setActivePreset(null);
      setConfig((prev) => ({ ...prev, origin }));
      triggerNext();
    },
    [triggerNext]
  );

  const handleSelectMaterial = useCallback(
    (mode: MaterialMode) => {
      setActivePreset(null);
      setMaterialMode(mode);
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
        handleApplyPreset('quicksilver');
      } else if (key === '2') {
        handleApplyPreset('obsidianInk');
      } else if (key === '3') {
        handleApplyPreset('moltenGold');
      } else if (key === '4') {
        handleApplyPreset('cobaltGlass');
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
    window.__mercury = {
      trigger: (material, targetState) =>
        triggerNext(material, undefined, targetState),
      renderAt: (progress, material, stateId) => {
        if (stateId) {
          setTransition((prev) => ({
            ...prev,
            step: stateId,
            material,
          }));
        }
        mercury.renderAt(progress, material);
      },
      updateConfig: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
      setReducedMotionOverride: (value) => {
        mercury.ref.current?.setReducedMotionOverride(value);
      },
      getLastStats: () => mercury.getStats(),
      isRunning: () => mercury.isRunning(),
      isWebGLReady: () => mercury.isWebGLReady(),
      getStateId: () => stepRef.current,
      getSwapEvents: () => [...swapEventsRef.current],
    };

    return () => {
      delete window.__mercury;
    };
  }, [mercury, triggerNext]);

  const reactSnippet = useMemo(
    () => generateMercuryReactSnippet({ config, materialMode, affectButton }),
    [config, materialMode, affectButton]
  );

  const vanillaSnippet = useMemo(
    () => generateMercuryVanillaSnippet({ config, materialMode, affectButton }),
    [config, materialMode, affectButton]
  );

  const propsSnippet = useMemo(
    () => generateMercuryPropsSnippet({ config, materialMode, affectButton }),
    [config, materialMode, affectButton]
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

  const currentCard = MERCURY_STATES[transition.step];

  const ctaButton = (
    <button
      className="dw-cta"
      id="lm-cta"
      type="button"
      onClick={() => triggerNext()}
    >
      <span className="dw-cta-label" id="lm-cta-label">
        {currentCard.cta}
      </span>
    </button>
  );

  const durationSec = `${(config.durationMs / 1000).toFixed(1)}s`;
  const viscosityPct = Math.round(config.viscosity * 100);
  const refractionPct = Math.round(config.refraction * 100);
  const specularPct = Math.round(config.specular * 100);

  return (
    <div className="min-w-0">
      <EffectWorkbench
        title="Liquid Mercury"
        technique="WebGL2 · fBM / Voronoi · SVG glass lensing"
        description="Metallic and ink fluid dissolve with live convex droplet refraction along the meniscus."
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
        glowBackground={MERCURY_GLOW[transition.material]}
        glowActive={waveGlowActive}
        stateTabsLabel="Billing state"
        stateTabs={BILLING_TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          active: transition.step === tab.id,
          dataAttrName: 'data-billing-tab',
          onSelect: () => {
            if (tab.id !== transition.step) {
              triggerNext(undefined, undefined, tab.id);
            }
          },
        }))}
        presets={PRESET_LIST.map((preset) => ({
          id: preset.id,
          label: preset.label,
          swatch: MERCURY_MATERIAL_SWATCHES[preset.material].gradient,
          active: activePreset === preset.id,
          onSelect: () => handleApplyPreset(preset.id),
        }))}
        onReset={handleReset}
        propsCopied={propsCopied}
        onCopyProps={handleCopyProps}
        stageContent={
          <LiquidMercury
            ref={mercury.ref}
            trigger={transition.seq}
            material={transition.material}
            mode={config.mode}
            origin={config.origin}
            durationMs={config.durationMs}
            viscosity={config.viscosity}
            refraction={config.refraction}
            specular={config.specular}
            scale={config.scale}
            breathe={config.breathe}
            bgColor="#1b1b1b"
            borderRadius={26}
            bleedPx={22}
            className="dw-card"
            contentClassName="dw-card-inner is-compact"
            aria-live="polite"
            onSwap={handleSwap}
            onComplete={handleComplete}
            overlay={affectButton ? undefined : ctaButton}
            overlayClassName="dw-cta-wrap is-floating"
          >
            <div className="usage-body">
              <div className="usage-header">
                <div className="usage-user">
                  <img
                    className="usage-avatar"
                    src={currentCard.avatar}
                    alt={currentCard.userName}
                  />
                  <span className="usage-username">{currentCard.userName}</span>
                </div>
                <span className="usage-pill" data-tone={currentCard.planTone}>
                  {currentCard.planBadge}
                </span>
              </div>

              <p className="usage-subtitle" id="lm-subtitle">
                {currentCard.subtitle}
              </p>
              <div className="usage-metric">
                <span className="metric-value" id="lm-metric-value">
                  {currentCard.metricValue}
                </span>
                <span className="metric-unit" id="lm-metric-unit">
                  {currentCard.metricUnit}
                </span>
              </div>

              <div className="usage-bar-wrap">
                <div className="usage-bar-track">
                  <div
                    className="usage-bar-fill"
                    data-tone={currentCard.planTone}
                    style={{ width: `${currentCard.usagePct}%` }}
                  />
                </div>
                <p className="usage-bar-caption">{currentCard.usageLabel}</p>
              </div>

              <div className="card-panel is-compact">
                {currentCard.rows.map(([label, value], i) => (
                  <div className="panel-row" key={label}>
                    <span className="row-label" id={`lm-row-${i}-label`}>
                      {label}
                    </span>
                    <span className="row-value" id={`lm-row-${i}-value`}>
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {affectButton ? (
              <div className="dw-cta-wrap" id="lm-cta-wrap">
                {ctaButton}
              </div>
            ) : (
              <div className="dw-cta-spacer" aria-hidden="true" />
            )}
          </LiquidMercury>
        }
        inspectorContent={
          <>
            <div className="p-4 space-y-2.5">
              <p className="text-[12px] font-medium text-subtle">Flow</p>

              <div className="space-y-1">
                <span className="block text-[12px] text-muted-foreground">Mask field</span>
                <SegmentedControl
                  ariaLabel="Liquid field mode"
                  dataAttrName="data-mode"
                  value={config.mode}
                  onChange={handleSelectMode}
                  options={[
                    { value: 'metaballs', label: 'Metaballs' },
                    { value: 'ink', label: 'Ink fBM' },
                    { value: 'voronoi', label: 'Voronoi' },
                  ]}
                />
              </div>

              <div className="space-y-1">
                <span className="block text-[12px] text-muted-foreground">Origin</span>
                <SegmentedControl
                  ariaLabel="Liquid origin"
                  dataAttrName="data-origin"
                  value={config.origin}
                  onChange={handleSelectOrigin}
                  options={[
                    { value: 'bottom', label: 'Bottom' },
                    { value: 'center', label: 'Center' },
                    { value: 'top', label: 'Top' },
                    { value: 'corners', label: 'Corners' },
                  ]}
                />
              </div>

              <FillSlider
                label="Duration"
                valueId="val-duration"
                value={config.durationMs}
                defaultValue={DEFAULT_MERCURY_CONFIG.durationMs}
                min={900}
                max={3600}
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
              <p className="text-[12px] font-medium text-subtle">Optics and fluid</p>

              <FillSlider
                label="Glass lens"
                valueId="val-refraction"
                value={refractionPct}
                defaultValue={Math.round(DEFAULT_MERCURY_CONFIG.refraction * 100)}
                min={0}
                max={200}
                step={5}
                displayValue={refractionPct === 0 ? 'off' : `${refractionPct}%`}
                onChange={(v) => {
                  setActivePreset(null);
                  setConfig((prev) => ({ ...prev, refraction: v / 100 }));
                }}
                onCommit={() => triggerNext()}
              />

              <FillSlider
                label="Viscosity"
                valueId="val-viscosity"
                value={viscosityPct}
                defaultValue={Math.round(DEFAULT_MERCURY_CONFIG.viscosity * 100)}
                min={0}
                max={100}
                step={2}
                displayValue={`${viscosityPct}%`}
                onChange={(v) => {
                  setActivePreset(null);
                  setConfig((prev) => ({ ...prev, viscosity: v / 100 }));
                }}
                onCommit={() => triggerNext()}
              />

              <FillSlider
                label="Specular"
                valueId="val-specular"
                value={specularPct}
                defaultValue={Math.round(DEFAULT_MERCURY_CONFIG.specular * 100)}
                min={30}
                max={180}
                step={5}
                displayValue={`${specularPct}%`}
                onChange={(v) => {
                  setActivePreset(null);
                  setConfig((prev) => ({ ...prev, specular: v / 100 }));
                }}
                onCommit={() => triggerNext()}
              />

              <FillSlider
                label="Blob scale"
                valueId="val-scale"
                value={config.scale}
                defaultValue={DEFAULT_MERCURY_CONFIG.scale}
                min={0.5}
                max={2.0}
                step={0.05}
                displayValue={`${config.scale.toFixed(2)}x`}
                onChange={(v) => {
                  setActivePreset(null);
                  setConfig((prev) => ({ ...prev, scale: v }));
                }}
                onCommit={() => triggerNext()}
              />
            </div>

            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-medium text-subtle">Material and behavior</p>
                <span className="font-mono text-[11.5px] text-muted-foreground">
                  {MERCURY_MATERIAL_SWATCHES[materialMode].label}
                </span>
              </div>

              <div
                role="group"
                aria-label="Liquid material"
                className="flex items-center gap-2.5 pl-[3px] py-1"
              >
                {MATERIAL_MODES.map((mode) => {
                  const active = materialMode === mode;
                  const swatch = MERCURY_MATERIAL_SWATCHES[mode];
                  return (
                    <Tooltip key={mode}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          data-material={mode}
                          aria-label={swatch.label}
                          aria-pressed={active}
                          onClick={() => handleSelectMaterial(mode)}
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
                    htmlFor="toggle-lm-button"
                    className="text-[13px] text-muted-foreground cursor-pointer select-none"
                  >
                    Include CTA in liquid
                  </label>
                  <Switch
                    id="toggle-lm-button"
                    checked={affectButton}
                    onCheckedChange={setAffectButton}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="toggle-lm-breathe"
                    className="text-[13px] text-muted-foreground cursor-pointer select-none"
                  >
                    Card breathe
                  </label>
                  <Switch
                    id="toggle-lm-breathe"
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
        registrySlug="liquid-mercury"
        componentTag="<LiquidMercury />"
        factoryName="createLiquidMercury()"
        apiProps={MERCURY_API_PROPS}
        installTab={installTab}
        onInstallTabChange={setInstallTab}
        pm={pm}
        onPmChange={onPmChange}
      />
    </div>
  );
}
