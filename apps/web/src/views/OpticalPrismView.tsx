import {
  DEFAULT_PRISM_CONFIG,
  OPTICAL_PRISM_PRESETS,
  OpticalPrism,
  useOpticalPrism,
  type OpticalPrismConfig,
  type OpticalPrismPresetName,
  type PrismFrameStats,
  type PrismGlass,
  type PrismShape,
} from '@dentryrocks/lab/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PRISM_STATES, type LensStateId } from '@/cardStates';
import {
  generatePrismPropsSnippet,
  generatePrismReactSnippet,
  generatePrismShadcnSnippet,
  generatePrismVanillaSnippet,
  getPackageInstallCommand,
  PRISM_API_PROPS,
  PRISM_GLASS_SWATCHES,
  PRISM_GLOW,
  type GlassMode,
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

type PrismCodeFormat = 'react' | 'vanilla' | 'shadcn';

declare global {
  interface Window {
    __prism?: {
      trigger: (glass?: PrismGlass, targetState?: LensStateId) => void;
      renderAt: (progress: number, glass?: PrismGlass, stateId?: LensStateId) => void;
      updateConfig: (patch: Partial<OpticalPrismConfig>) => void;
      setReducedMotionOverride: (value: boolean | null) => void;
      getLastStats: () => PrismFrameStats | null;
      getSwapPoint: () => number;
      isRunning: () => boolean;
      isWebGLReady: () => boolean;
      getStateId: () => LensStateId;
      getSwapEvents: () => Array<{
        time: number;
        progress: number;
        stateId: LensStateId;
      }>;
    };
  }
}

interface PrismTransitionState {
  step: LensStateId;
  seq: number;
  glass: PrismGlass;
}

const PRESET_LIST: ReadonlyArray<{
  id: OpticalPrismPresetName;
  label: string;
  glass: PrismGlass;
  keyHint: string;
}> = [
  { id: 'crystalSweep', label: 'Crystal Sweep', glass: 'crystal', keyHint: '1' },
  { id: 'smokedLoupe', label: 'Smoked Loupe', glass: 'smoked', keyHint: '2' },
  { id: 'dichroicOrb', label: 'Dichroic Orb', glass: 'dichroic', keyHint: '3' },
  { id: 'frostedSatin', label: 'Frosted Satin', glass: 'frosted', keyHint: '4' },
];

const GLASS_MODES: readonly GlassMode[] = ['auto', 'crystal', 'smoked', 'dichroic', 'frosted'];

const LENS_TABS: ReadonlyArray<{ id: LensStateId; label: string }> = [
  { id: 'wide', label: 'Blue Hour' },
  { id: 'portrait', label: 'Golden' },
  { id: 'macro', label: 'Dusk' },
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

interface OpticalPrismViewProps {
  pm: PackageManager;
  onPmChange: (pm: PackageManager) => void;
  stageTab: 'preview' | 'code';
  onStageTabChange: (tab: 'preview' | 'code') => void;
  searchOpen: boolean;
  pendingPreset: OpticalPrismPresetName | null;
  onConsumePendingPreset: () => void;
}

export function OpticalPrismView({
  pm,
  onPmChange,
  stageTab,
  onStageTabChange,
  searchOpen,
  pendingPreset,
  onConsumePendingPreset,
}: OpticalPrismViewProps) {
  const prism = useOpticalPrism();

  const [config, setConfig] = useState<OpticalPrismConfig>({
    ...DEFAULT_PRISM_CONFIG,
  });
  const [glassMode, setGlassMode] = useState<GlassMode>('auto');
  const [affectButton, setAffectButton] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<OpticalPrismPresetName | null>(
    'crystalSweep'
  );

  const [codeFormat, setCodeFormat] = useState<PrismCodeFormat>('react');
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

  const [transition, setTransition] = useState<PrismTransitionState>({
    step: 'wide',
    seq: 0,
    glass: PRISM_STATES.wide.defaultGlass,
  });

  const glassModeRef = useRef<GlassMode>(glassMode);
  glassModeRef.current = glassMode;
  const stepRef = useRef<LensStateId>(transition.step);
  stepRef.current = transition.step;
  const swapEventsRef = useRef<
    Array<{ time: number; progress: number; stateId: LensStateId }>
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
    const stats = prism.getStats();
    swapEventsRef.current.push({
      time: performance.now(),
      progress: stats?.progress ?? 0,
      stateId: stepRef.current,
    });
  }, [prism]);

  const triggerNext = useCallback(
    (forcedGlass?: PrismGlass, overrideMode?: GlassMode, targetStep?: LensStateId) => {
      setGlowActive(true);
      setTransition((prev) => {
        const nextStep: LensStateId = targetStep ?? PRISM_STATES[prev.step].nextId;
        const mode = overrideMode ?? glassModeRef.current;
        const resolvedGlass: PrismGlass =
          forcedGlass ?? (mode === 'auto' ? PRISM_STATES[nextStep].defaultGlass : mode);
        return {
          step: nextStep,
          seq: prev.seq + 1,
          glass: resolvedGlass,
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
    setGlassMode('auto');
    setConfig({ ...DEFAULT_PRISM_CONFIG });
    setAffectButton(true);
    setActivePreset('crystalSweep');
    triggerNext(undefined, 'auto');
  }, [triggerNext]);

  const handleApplyPreset = useCallback(
    (presetName: OpticalPrismPresetName) => {
      const p = OPTICAL_PRISM_PRESETS[presetName];
      setActivePreset(presetName);
      setGlassMode(p.glass);
      setConfig({ ...p });
      onStageTabChange('preview');
      triggerNext(p.glass, p.glass);
    },
    [triggerNext, onStageTabChange]
  );

  useEffect(() => {
    if (pendingPreset) {
      handleApplyPreset(pendingPreset);
      onConsumePendingPreset();
    }
  }, [pendingPreset, handleApplyPreset, onConsumePendingPreset]);

  const handleSelectShape = useCallback(
    (shape: PrismShape) => {
      setActivePreset(null);
      setConfig((prev) => ({ ...prev, shape }));
      triggerNext();
    },
    [triggerNext]
  );

  const handleSelectGlass = useCallback(
    (mode: GlassMode) => {
      setActivePreset(null);
      setGlassMode(mode);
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
        handleApplyPreset('crystalSweep');
      } else if (key === '2') {
        handleApplyPreset('smokedLoupe');
      } else if (key === '3') {
        handleApplyPreset('dichroicOrb');
      } else if (key === '4') {
        handleApplyPreset('frostedSatin');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, stageTab, onStageTabChange, triggerNext, handleReset, handleApplyPreset]);

  // Deterministic inspection API
  useEffect(() => {
    window.__prism = {
      trigger: (glass, targetState) => triggerNext(glass, undefined, targetState),
      renderAt: (progress, glass, stateId) => {
        if (stateId) {
          setTransition((prev) => ({
            ...prev,
            step: stateId,
            glass: glass ?? prev.glass,
          }));
        }
        prism.renderAt(progress, glass);
      },
      updateConfig: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
      setReducedMotionOverride: (value) => {
        prism.ref.current?.setReducedMotionOverride(value);
      },
      getLastStats: () => prism.getStats(),
      getSwapPoint: () => prism.ref.current?.getSwapPoint() ?? 0.44,
      isRunning: () => prism.isRunning(),
      isWebGLReady: () => prism.isWebGLReady(),
      getStateId: () => stepRef.current,
      getSwapEvents: () => [...swapEventsRef.current],
    };

    return () => {
      delete window.__prism;
    };
  }, [prism, triggerNext]);

  const snippetOptions = useMemo(
    () => ({ config, glassMode, affectButton }),
    [config, glassMode, affectButton]
  );
  const reactSnippet = useMemo(() => generatePrismReactSnippet(snippetOptions), [snippetOptions]);
  const vanillaSnippet = useMemo(
    () => generatePrismVanillaSnippet(snippetOptions),
    [snippetOptions]
  );
  const shadcnSnippet = useMemo(
    () => generatePrismShadcnSnippet(snippetOptions, pm),
    [snippetOptions, pm]
  );
  const propsSnippet = useMemo(() => generatePrismPropsSnippet(snippetOptions), [snippetOptions]);

  const quickPackageCommand = useMemo(() => getPackageInstallCommand(pm), [pm]);
  const activeCode =
    codeFormat === 'react' ? reactSnippet : codeFormat === 'shadcn' ? shadcnSnippet : vanillaSnippet;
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

  const currentCard = PRISM_STATES[transition.step];

  const ctaButton = (
    <button className="dw-cta" id="op-cta" type="button" onClick={() => triggerNext()}>
      <span className="dw-cta-label" id="op-cta-label">
        {currentCard.cta}
      </span>
    </button>
  );

  const durationSec = `${(config.durationMs / 1000).toFixed(1)}s`;
  const refractionPct = Math.round(config.refraction * 100);
  const dispersionPct = Math.round(config.dispersion * 100);
  const thicknessPct = Math.round(config.thickness * 100);
  const glintPct = Math.round(config.borderGlint * 100);

  return (
    <div className="min-w-0">
      <EffectWorkbench<PrismCodeFormat>
        title="Optical Prism"
        technique="WebGL2 · analytic lens normals · SVG loupe · Cauchy dispersion"
        description="Convex crystal lens sweep with live SVG magnification, prismatic dispersion, and a border glint."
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
        glowBackground={PRISM_GLOW[transition.glass]}
        glowActive={glowActive}
        stateTabsLabel="Lens state"
        stateTabs={LENS_TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          active: transition.step === tab.id,
          dataAttrName: 'data-lens-tab',
          onSelect: () => {
            if (tab.id !== transition.step) {
              triggerNext(undefined, undefined, tab.id);
            }
          },
        }))}
        presets={PRESET_LIST.map((preset) => ({
          id: preset.id,
          label: preset.label,
          swatch: PRISM_GLASS_SWATCHES[preset.glass].gradient,
          active: activePreset === preset.id,
          onSelect: () => handleApplyPreset(preset.id),
        }))}
        onReset={handleReset}
        propsCopied={propsCopied}
        onCopyProps={handleCopyProps}
        stageContent={
          <OpticalPrism
            ref={prism.ref}
            trigger={transition.seq}
            glass={transition.glass}
            shape={config.shape}
            durationMs={config.durationMs}
            refraction={config.refraction}
            dispersion={config.dispersion}
            thickness={config.thickness}
            borderGlint={config.borderGlint}
            breathe={config.breathe}
            bgColor="#1b1b1b"
            borderRadius={26}
            bleedPx={18}
            className="dw-card"
            contentClassName="dw-card-inner is-media"
            aria-live="polite"
            onSwap={handleSwap}
            onComplete={handleComplete}
            overlay={affectButton ? undefined : ctaButton}
            overlayClassName="dw-cta-wrap is-floating"
          >
            <div className="photo-body">
              <div className="card-banner photo-frame">
                <img
                  src={currentCard.photo}
                  alt={currentCard.title}
                  style={{ objectPosition: currentCard.photoPosition ?? 'center' }}
                />
              </div>

              <div className="photo-meta">
                <img
                  className="photo-avatar"
                  src={currentCard.avatar}
                  alt={currentCard.photographer}
                />
                <div className="photo-meta-text">
                  <span className="photo-title" id="op-subtitle">
                    {currentCard.title}
                  </span>
                  <span className="photo-sub" id="op-metric-unit">
                    {currentCard.photographer} · {currentCard.location}
                  </span>
                </div>
              </div>

              <div className="photo-exif">
                <span className="photo-exif-cell" id="op-metric-value">
                  {currentCard.focal}
                </span>
                <span className="photo-exif-cell" id="op-row-0-value">
                  {currentCard.aperture}
                </span>
                <span className="photo-exif-cell" id="op-row-1-value">
                  {currentCard.iso}
                </span>
              </div>
            </div>

            {affectButton ? (
              <div className="dw-cta-wrap" id="op-cta-wrap">
                {ctaButton}
              </div>
            ) : (
              <div className="dw-cta-spacer" aria-hidden="true" />
            )}
          </OpticalPrism>
        }
        inspectorContent={
          <>
            <div className="p-4 space-y-2.5">
              <p className="text-[12px] font-medium text-subtle">Lens</p>

              <div className="space-y-1">
                <span className="block text-[12px] text-muted-foreground">Shape</span>
                <SegmentedControl
                  ariaLabel="Lens shape"
                  dataAttrName="data-shape"
                  value={config.shape}
                  onChange={handleSelectShape}
                  options={[
                    { value: 'bar', label: 'Bar' },
                    { value: 'dome', label: 'Dome' },
                    { value: 'orb', label: 'Orb' },
                  ]}
                />
              </div>

              <FillSlider
                label="Duration"
                valueId="val-duration"
                value={config.durationMs}
                defaultValue={DEFAULT_PRISM_CONFIG.durationMs}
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

              <FillSlider
                label="Thickness"
                valueId="val-thickness"
                value={thicknessPct}
                defaultValue={Math.round(DEFAULT_PRISM_CONFIG.thickness * 100)}
                min={18}
                max={55}
                step={1}
                displayValue={`${thicknessPct}%`}
                onChange={(v) => {
                  setActivePreset(null);
                  setConfig((prev) => ({ ...prev, thickness: v / 100 }));
                }}
                onCommit={() => triggerNext()}
              />
            </div>

            <div className="p-4 space-y-2.5">
              <p className="text-[12px] font-medium text-subtle">Optics</p>

              <FillSlider
                label="Refraction"
                valueId="val-refraction"
                value={refractionPct}
                defaultValue={Math.round(DEFAULT_PRISM_CONFIG.refraction * 100)}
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
                label="Dispersion"
                valueId="val-dispersion"
                value={dispersionPct}
                defaultValue={Math.round(DEFAULT_PRISM_CONFIG.dispersion * 100)}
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
                label="Border glint"
                valueId="val-border-glint"
                value={glintPct}
                defaultValue={Math.round(DEFAULT_PRISM_CONFIG.borderGlint * 100)}
                min={0}
                max={100}
                step={5}
                displayValue={glintPct === 0 ? 'off' : `${glintPct}%`}
                onChange={(v) => {
                  setActivePreset(null);
                  setConfig((prev) => ({ ...prev, borderGlint: v / 100 }));
                }}
                onCommit={() => triggerNext()}
              />
            </div>

            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-medium text-subtle">Glass and behavior</p>
                <span className="font-mono text-[11.5px] text-muted-foreground">
                  {PRISM_GLASS_SWATCHES[glassMode].label}
                </span>
              </div>

              <div
                role="group"
                aria-label="Glass material"
                className="flex items-center gap-2.5 pl-[3px] py-1"
              >
                {GLASS_MODES.map((mode) => {
                  const active = glassMode === mode;
                  const swatch = PRISM_GLASS_SWATCHES[mode];
                  return (
                    <Tooltip key={mode}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          data-glass={mode}
                          aria-label={swatch.label}
                          aria-pressed={active}
                          onClick={() => handleSelectGlass(mode)}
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
                    htmlFor="toggle-op-button"
                    className="text-[13px] text-muted-foreground cursor-pointer select-none"
                  >
                    Include CTA in lens
                  </label>
                  <Switch
                    id="toggle-op-button"
                    checked={affectButton}
                    onCheckedChange={setAffectButton}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="toggle-op-breathe"
                    className="text-[13px] text-muted-foreground cursor-pointer select-none"
                  >
                    Card breathe
                  </label>
                  <Switch
                    id="toggle-op-breathe"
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
        registrySlug="optical-prism"
        componentTag="<OpticalPrism />"
        factoryName="createOpticalPrism()"
        apiProps={PRISM_API_PROPS}
        installTab={installTab}
        onInstallTabChange={setInstallTab}
        pm={pm}
        onPmChange={onPmChange}
      />
    </div>
  );
}
