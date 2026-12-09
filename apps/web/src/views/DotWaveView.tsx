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

  const handleComplete = useCallback(() => {
    setWaveGlowActive(false);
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
    <div className="min-w-0">
      <EffectWorkbench
        title="DotWave"
        technique="WebGL2 · SVG refraction"
        description="Halftone dot-matrix wave over live DOM elements with directional origins and RGB edge split."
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
        glowBackground={PALETTE_GLOW[transition.palette]}
        glowActive={waveGlowActive}
        presets={PRESET_LIST.map((preset) => ({
          id: preset.id,
          label: preset.label,
          swatch: PALETTE_SWATCHES[preset.palette].gradient,
          active: activePreset === preset.id,
          onSelect: () => handleApplyPreset(preset.id),
        }))}
        onReset={handleReset}
        propsCopied={propsCopied}
        onCopyProps={handleCopyProps}
        stageContent={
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
        }
        inspectorContent={
          <>
            <div className="p-4 space-y-2.5">
              <p className="text-[12px] font-medium text-subtle">Motion</p>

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

            <div className="p-4 space-y-2.5">
              <p className="text-[12px] font-medium text-subtle">Texture and optics</p>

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

            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-medium text-subtle">Color and behavior</p>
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
          </>
        }
      />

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
