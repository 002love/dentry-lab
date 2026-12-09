import {
  BAYER_DITHER_PRESETS,
  BayerDither,
  DEFAULT_DITHER_CONFIG,
  useBayerDither,
  type BayerDitherConfig,
  type BayerDitherPresetName,
  type DitherDirection,
  type DitherFrameStats,
  type DitherMatrix,
  type DitherPalette,
} from '@dentryrocks/lab/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DITHER_STATES, type RecorderStateId } from '@/cardStates';
import {
  DITHER_API_PROPS,
  DITHER_GLOW,
  DITHER_PALETTE_SWATCHES,
  generateDitherPropsSnippet,
  generateDitherReactSnippet,
  generateDitherVanillaSnippet,
  getPackageInstallCommand,
  type CodeFormat,
  type DitherPaletteMode,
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
    __dither?: {
      trigger: (palette?: DitherPalette, targetState?: RecorderStateId) => void;
      renderAt: (progress: number, palette: DitherPalette, stateId?: RecorderStateId) => void;
      updateConfig: (patch: Partial<BayerDitherConfig>) => void;
      setReducedMotionOverride: (value: boolean | null) => void;
      getLastStats: () => DitherFrameStats | null;
      isRunning: () => boolean;
      isWebGLReady: () => boolean;
      getStateId: () => RecorderStateId;
      getSwapEvents: () => Array<{
        time: number;
        progress: number;
        stateId: RecorderStateId;
      }>;
    };
  }
}

interface DitherTransitionState {
  step: RecorderStateId;
  seq: number;
  palette: DitherPalette;
}

const PRESET_LIST: ReadonlyArray<{
  id: BayerDitherPresetName;
  label: string;
  palette: DitherPalette;
  keyHint: string;
}> = [
  { id: 'einkRefresh', label: 'E-Ink Refresh', palette: 'eink', keyHint: '1' },
  { id: 'amberTerminal', label: 'Amber Terminal', palette: 'phosphor', keyHint: '2' },
  { id: 'redScanner', label: 'Red Scanner', palette: 'laser', keyHint: '3' },
  { id: 'cyberPulse', label: 'Cyber Pulse', palette: 'cyber', keyHint: '4' },
];

const PALETTE_MODES: readonly DitherPaletteMode[] = [
  'auto',
  'eink',
  'phosphor',
  'laser',
  'cyber',
];

const RECORDER_TABS: ReadonlyArray<{ id: RecorderStateId; label: string }> = [
  { id: 'armed', label: 'Now Playing' },
  { id: 'recording', label: 'Top Track' },
  { id: 'saved', label: 'Wrapped' },
];

const METER_COLS = 24;
const METER_ROWS = 5;
const METER_PITCH_X = 12;
const METER_CELL_W = 8;
const METER_CELL_H = 5;
const METER_GAP_Y = 3;
const METER_W = METER_COLS * METER_PITCH_X - (METER_PITCH_X - METER_CELL_W);
const METER_H = METER_ROWS * METER_CELL_H + (METER_ROWS - 1) * METER_GAP_Y;

function RecorderMeter({ levels }: { levels: readonly number[] }) {
  const cells: Array<{ x: number; y: number; lit: boolean }> = [];
  for (let c = 0; c < METER_COLS; c++) {
    const level = levels[c] ?? 0;
    for (let r = 0; r < METER_ROWS; r++) {
      cells.push({
        x: c * METER_PITCH_X,
        y: METER_H - METER_CELL_H - r * (METER_CELL_H + METER_GAP_Y),
        lit: r < level,
      });
    }
  }
  return (
    <svg
      className="bd-meter"
      viewBox={`0 0 ${METER_W} ${METER_H}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {cells.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x}
          y={cell.y}
          width={METER_CELL_W}
          height={METER_CELL_H}
          fill={cell.lit ? '#ededed' : 'rgba(255,255,255,0.07)'}
        />
      ))}
    </svg>
  );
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

interface BayerDitherViewProps {
  pm: PackageManager;
  onPmChange: (pm: PackageManager) => void;
  stageTab: 'preview' | 'code';
  onStageTabChange: (tab: 'preview' | 'code') => void;
  searchOpen: boolean;
  pendingPreset: BayerDitherPresetName | null;
  onConsumePendingPreset: () => void;
}

export function BayerDitherView({
  pm,
  onPmChange,
  stageTab,
  onStageTabChange,
  searchOpen,
  pendingPreset,
  onConsumePendingPreset,
}: BayerDitherViewProps) {
  const dither = useBayerDither();

  const [config, setConfig] = useState<BayerDitherConfig>({ ...DEFAULT_DITHER_CONFIG });
  const [paletteMode, setPaletteMode] = useState<DitherPaletteMode>('auto');
  const [affectButton, setAffectButton] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<BayerDitherPresetName | null>('einkRefresh');

  const [codeFormat, setCodeFormat] = useState<CodeFormat>('react');
  const [installTab, setInstallTab] = useState<'cli' | 'package'>('cli');

  const [heroCopied, setHeroCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [propsCopied, setPropsCopied] = useState(false);
  const [scanGlowActive, setScanGlowActive] = useState(false);
  const heroCopyTimer = useRef<number | null>(null);
  const codeCopyTimer = useRef<number | null>(null);
  const propsCopyTimer = useRef<number | null>(null);
  const playgroundRef = useRef<HTMLElement | null>(null);
  const hasAutoPlayedRef = useRef(false);

  const [transition, setTransition] = useState<DitherTransitionState>({
    step: 'armed',
    seq: 0,
    palette: DITHER_STATES.armed.defaultPalette,
  });

  const paletteModeRef = useRef<DitherPaletteMode>(paletteMode);
  paletteModeRef.current = paletteMode;
  const stepRef = useRef<RecorderStateId>(transition.step);
  stepRef.current = transition.step;
  const swapEventsRef = useRef<
    Array<{ time: number; progress: number; stateId: RecorderStateId }>
  >([]);

  useEffect(() => {
    return () => {
      if (heroCopyTimer.current !== null) window.clearTimeout(heroCopyTimer.current);
      if (codeCopyTimer.current !== null) window.clearTimeout(codeCopyTimer.current);
      if (propsCopyTimer.current !== null) window.clearTimeout(propsCopyTimer.current);
    };
  }, []);

  const handleComplete = useCallback(() => {
    setScanGlowActive(false);
  }, []);

  const handleSwap = useCallback(() => {
    const stats = dither.getStats();
    swapEventsRef.current.push({
      time: performance.now(),
      progress: stats?.progress ?? 0,
      stateId: stepRef.current,
    });
  }, [dither]);

  const triggerNext = useCallback(
    (
      forcedPalette?: DitherPalette,
      overrideMode?: DitherPaletteMode,
      targetStep?: RecorderStateId
    ) => {
      setScanGlowActive(true);
      setTransition((prev) => {
        const nextStep: RecorderStateId = targetStep ?? DITHER_STATES[prev.step].nextId;
        const mode = overrideMode ?? paletteModeRef.current;
        const resolvedPalette: DitherPalette =
          forcedPalette ?? (mode === 'auto' ? DITHER_STATES[nextStep].defaultPalette : mode);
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
    setConfig({ ...DEFAULT_DITHER_CONFIG });
    setAffectButton(true);
    setActivePreset('einkRefresh');
    triggerNext(undefined, 'auto');
  }, [triggerNext]);

  const handleApplyPreset = useCallback(
    (presetName: BayerDitherPresetName) => {
      const p = BAYER_DITHER_PRESETS[presetName];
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

  const handleSelectDirection = useCallback(
    (direction: DitherDirection) => {
      setActivePreset(null);
      setConfig((prev) => ({ ...prev, direction }));
      triggerNext();
    },
    [triggerNext]
  );

  const handleSelectMatrix = useCallback(
    (matrix: DitherMatrix) => {
      setActivePreset(null);
      setConfig((prev) => ({ ...prev, matrix }));
      triggerNext();
    },
    [triggerNext]
  );

  const handleSelectPalette = useCallback(
    (mode: DitherPaletteMode) => {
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
        handleApplyPreset('einkRefresh');
      } else if (key === '2') {
        handleApplyPreset('amberTerminal');
      } else if (key === '3') {
        handleApplyPreset('redScanner');
      } else if (key === '4') {
        handleApplyPreset('cyberPulse');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, stageTab, onStageTabChange, triggerNext, handleReset, handleApplyPreset]);

  // Deterministic inspection API
  useEffect(() => {
    window.__dither = {
      trigger: (palette, targetState) => triggerNext(palette, undefined, targetState),
      renderAt: (progress, palette, stateId) => {
        if (stateId) {
          setTransition((prev) => ({ ...prev, step: stateId, palette }));
        }
        dither.renderAt(progress, palette);
      },
      updateConfig: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
      setReducedMotionOverride: (value) => {
        dither.ref.current?.setReducedMotionOverride(value);
      },
      getLastStats: () => dither.getStats(),
      isRunning: () => dither.isRunning(),
      isWebGLReady: () => dither.isWebGLReady(),
      getStateId: () => stepRef.current,
      getSwapEvents: () => [...swapEventsRef.current],
    };

    return () => {
      delete window.__dither;
    };
  }, [dither, triggerNext]);

  const reactSnippet = useMemo(
    () => generateDitherReactSnippet({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );

  const vanillaSnippet = useMemo(
    () => generateDitherVanillaSnippet({ config, paletteMode, affectButton }),
    [config, paletteMode, affectButton]
  );

  const propsSnippet = useMemo(
    () => generateDitherPropsSnippet({ config, paletteMode, affectButton }),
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

  const currentCard = DITHER_STATES[transition.step];

  const ctaButton = (
    <button className="dw-cta" id="bd-cta" type="button" onClick={() => triggerNext()}>
      <span className="dw-cta-label" id="bd-cta-label">
        {currentCard.cta}
      </span>
    </button>
  );

  const durationSec = `${(config.durationMs / 1000).toFixed(1)}s`;
  const scanGlowPct = Math.round(config.scanGlow * 100);
  const jitterPct = Math.round(config.scanJitter * 100);
  const settlePct = Math.round(config.settleTail * 100);
  const jitterShift = (1.5 + 1.25 * config.scanJitter).toFixed(1);

  return (
    <div className="min-w-0">
      <EffectWorkbench
        title="Bayer Dither"
        technique="WebGL2 · Bayer 8×8 · scan beam · SVG line shift"
        description="E-ink refresh through an ordered Bayer matrix with a row-by-row scan beam and stepped line shift."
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
        glowBackground={DITHER_GLOW[transition.palette]}
        glowActive={scanGlowActive}
        stateTabsLabel="Audio state"
        stateTabs={RECORDER_TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          active: transition.step === tab.id,
          dataAttrName: 'data-recorder-tab',
          onSelect: () => {
            if (tab.id !== transition.step) {
              triggerNext(undefined, undefined, tab.id);
            }
          },
        }))}
        presets={PRESET_LIST.map((preset) => ({
          id: preset.id,
          label: preset.label,
          swatch: DITHER_PALETTE_SWATCHES[preset.palette].gradient,
          active: activePreset === preset.id,
          onSelect: () => handleApplyPreset(preset.id),
        }))}
        onReset={handleReset}
        propsCopied={propsCopied}
        onCopyProps={handleCopyProps}
        stageContent={
          <BayerDither
            ref={dither.ref}
            trigger={transition.seq}
            palette={transition.palette}
            direction={config.direction}
            matrix={config.matrix}
            pixelSize={config.pixelSize}
            scanGlow={config.scanGlow}
            scanJitter={config.scanJitter}
            settleTail={config.settleTail}
            durationMs={config.durationMs}
            breathe={config.breathe}
            bgColor="#1b1b1b"
            borderRadius={26}
            bleedPx={18}
            className="dw-card"
            contentClassName="bd-card-inner"
            aria-live="polite"
            onSwap={handleSwap}
            onComplete={handleComplete}
            overlay={affectButton ? undefined : ctaButton}
            overlayClassName="dw-cta-wrap is-floating"
          >
            <div className="bd-body">
              <div className="bd-track-header">
                <div className="bd-track-info">
                  <img
                    className="bd-cover"
                    src={currentCard.cover}
                    alt={currentCard.trackTitle}
                  />
                  <div className="bd-track-text">
                    <span className="bd-track-title" id="bd-device">
                      {currentCard.trackTitle}
                    </span>
                    <span className="bd-track-artist" id="bd-caption">
                      {currentCard.artistSubtitle}
                    </span>
                  </div>
                </div>
                <span
                  className="bd-status"
                  id="bd-status"
                  data-tone={currentCard.statusTone}
                >
                  <span className="bd-status-dot" aria-hidden="true" />
                  {currentCard.status}
                </span>
              </div>

              <div className="bd-metric">
                <span className="bd-metric-value" id="bd-metric-value">
                  {currentCard.metricValue}
                </span>
                <span className="bd-metric-unit" id="bd-metric-unit">
                  {currentCard.metricUnit}
                </span>
              </div>

              <RecorderMeter levels={currentCard.meter} />

              <div className="bd-panel">
                {currentCard.rows.map(([label, value], i) => (
                  <div className="panel-row" key={label}>
                    <span className="row-label" id={`bd-row-${i}-label`}>
                      {label}
                    </span>
                    <span className="row-value" id={`bd-row-${i}-value`}>
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {affectButton ? (
              <div className="dw-cta-wrap" id="bd-cta-wrap">
                {ctaButton}
              </div>
            ) : (
              <div className="dw-cta-spacer" aria-hidden="true" />
            )}
          </BayerDither>
        }
        inspectorContent={
          <>
            <div className="p-4 space-y-2.5">
              <p className="text-[12px] font-medium text-subtle">Scan beam</p>

              <div className="space-y-1">
                <span className="block text-[12px] text-muted-foreground">Direction</span>
                <SegmentedControl
                  ariaLabel="Scan direction"
                  dataAttrName="data-direction"
                  value={config.direction}
                  onChange={handleSelectDirection}
                  options={[
                    { value: 'top', label: 'Top' },
                    { value: 'bottom', label: 'Bottom' },
                    { value: 'left', label: 'Left' },
                    { value: 'radial', label: 'Radial' },
                  ]}
                />
              </div>

              <div className="space-y-1">
                <span className="block text-[12px] text-muted-foreground">Dither matrix</span>
                <SegmentedControl
                  ariaLabel="Dither matrix"
                  dataAttrName="data-matrix"
                  value={config.matrix}
                  onChange={handleSelectMatrix}
                  options={[
                    { value: 'bayer8', label: 'Bayer 8×8' },
                    { value: 'bayer4', label: 'Bayer 4×4' },
                    { value: 'stochastic', label: 'Stochastic' },
                  ]}
                />
              </div>

              <FillSlider
                label="Duration"
                valueId="val-duration"
                value={config.durationMs}
                defaultValue={DEFAULT_DITHER_CONFIG.durationMs}
                min={900}
                max={3200}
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
              <p className="text-[12px] font-medium text-subtle">Matrix and settle</p>

              <FillSlider
                label="Pixel size"
                valueId="val-pixel-size"
                value={config.pixelSize}
                defaultValue={DEFAULT_DITHER_CONFIG.pixelSize}
                min={2}
                max={6}
                step={0.5}
                displayValue={`${config.pixelSize}px`}
                onChange={(v) => {
                  setActivePreset(null);
                  setConfig((prev) => ({ ...prev, pixelSize: v }));
                }}
                onCommit={() => triggerNext()}
              />

              <FillSlider
                label="Scan glow"
                valueId="val-scan-glow"
                value={scanGlowPct}
                defaultValue={Math.round(DEFAULT_DITHER_CONFIG.scanGlow * 100)}
                min={0}
                max={160}
                step={5}
                displayValue={scanGlowPct === 0 ? 'off' : `${scanGlowPct}%`}
                onChange={(v) => {
                  setActivePreset(null);
                  setConfig((prev) => ({ ...prev, scanGlow: v / 100 }));
                }}
                onCommit={() => triggerNext()}
              />

              <FillSlider
                label="Line jitter"
                valueId="val-scan-jitter"
                value={jitterPct}
                defaultValue={Math.round(DEFAULT_DITHER_CONFIG.scanJitter * 100)}
                min={0}
                max={200}
                step={5}
                displayValue={jitterPct === 0 ? 'off' : `±${jitterShift}px`}
                onChange={(v) => {
                  setActivePreset(null);
                  setConfig((prev) => ({ ...prev, scanJitter: v / 100 }));
                }}
                onCommit={() => triggerNext()}
              />

              <FillSlider
                label="Settle tail"
                valueId="val-settle-tail"
                value={settlePct}
                defaultValue={Math.round(DEFAULT_DITHER_CONFIG.settleTail * 100)}
                min={0}
                max={100}
                step={5}
                displayValue={settlePct === 0 ? 'off' : `${settlePct}%`}
                onChange={(v) => {
                  setActivePreset(null);
                  setConfig((prev) => ({ ...prev, settleTail: v / 100 }));
                }}
                onCommit={() => triggerNext()}
              />
            </div>

            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-medium text-subtle">Palette and behavior</p>
                <span className="font-mono text-[11.5px] text-muted-foreground">
                  {DITHER_PALETTE_SWATCHES[paletteMode].label}
                </span>
              </div>

              <div
                role="group"
                aria-label="Dither palette"
                className="flex items-center gap-2.5 pl-[3px] py-1"
              >
                {PALETTE_MODES.map((mode) => {
                  const active = paletteMode === mode;
                  const swatch = DITHER_PALETTE_SWATCHES[mode];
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
                    htmlFor="toggle-bd-button"
                    className="text-[13px] text-muted-foreground cursor-pointer select-none"
                  >
                    Include CTA in dither
                  </label>
                  <Switch
                    id="toggle-bd-button"
                    checked={affectButton}
                    onCheckedChange={setAffectButton}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="toggle-bd-breathe"
                    className="text-[13px] text-muted-foreground cursor-pointer select-none"
                  >
                    Card breathe
                  </label>
                  <Switch
                    id="toggle-bd-breathe"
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
        registrySlug="bayer-dither"
        componentTag="<BayerDither />"
        factoryName="createBayerDither()"
        apiProps={DITHER_API_PROPS}
        installTab={installTab}
        onInstallTabChange={setInstallTab}
        pm={pm}
        onPmChange={onPmChange}
      />
    </div>
  );
}
