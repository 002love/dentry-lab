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
import { Check, Copy, Play, RotateCcw } from 'lucide-react';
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
  { id: 'armed', label: 'Armed' },
  { id: 'recording', label: 'Recording' },
  { id: 'saved', label: 'Saved' },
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

function DeviceGlyph() {
  return (
    <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true" shapeRendering="crispEdges">
      <rect x="0" y="0" width="3" height="3" />
      <rect x="4.5" y="0" width="3" height="3" opacity="0.35" />
      <rect x="9" y="0" width="3" height="3" />
      <rect x="0" y="4.5" width="3" height="3" opacity="0.35" />
      <rect x="4.5" y="4.5" width="3" height="3" />
      <rect x="9" y="4.5" width="3" height="3" opacity="0.35" />
      <rect x="0" y="9" width="3" height="3" />
      <rect x="4.5" y="9" width="3" height="3" opacity="0.35" />
      <rect x="9" y="9" width="3" height="3" />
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

  const hudPhaseRef = useRef<HTMLSpanElement | null>(null);
  const hudFpsRef = useRef<HTMLSpanElement | null>(null);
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

  const updateHud = useCallback((stats: DitherFrameStats) => {
    if (hudPhaseRef.current) {
      hudPhaseRef.current.textContent = stats.phase;
    }
    if (hudFpsRef.current && stats.frameCount > 0) {
      hudFpsRef.current.textContent = `${stats.avgFps.toFixed(0)} fps`;
    }
  }, []);

  const handleComplete = useCallback(
    (stats: DitherFrameStats) => {
      updateHud(stats);
      setScanGlowActive(false);
    },
    [updateHud]
  );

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
    <div className="mx-auto max-w-[1160px]">
      {/* Title row */}
      <section
        id="overview"
        className="scroll-mt-16 flex flex-col gap-3 pb-5 lg:flex-row lg:items-end lg:justify-between"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-[28px] leading-[32px] sm:text-[34px] sm:leading-[38px] font-semibold tracking-[-0.03em] text-foreground [text-wrap:balance]">
              Bayer Dither
            </h1>
            <span className="font-mono text-[12px] text-subtle">
              WebGL2 · Bayer 8×8 · scan beam · SVG line shift
            </span>
          </div>
          <p className="mt-1.5 max-w-[64ch] text-[14.5px] leading-[22px] text-muted-foreground [text-wrap:pretty]">
            E-ink refresh in ordered dither: old content collapses through a crisp Bayer matrix, a
            razor-thin scan beam re-inks the card row by row, and stray pixels click off along the
            edge.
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
                  style={{ background: DITHER_GLOW[transition.palette] }}
                  className={cn(
                    'pointer-events-none absolute inset-0 -z-10 transition-opacity duration-700',
                    scanGlowActive ? 'opacity-100' : 'opacity-45'
                  )}
                />

                {/* Recorder state pills above card */}
                <div
                  role="group"
                  aria-label="Recorder state"
                  className="mb-4 inline-flex items-center gap-1 rounded-full border border-border bg-background/75 p-1 backdrop-blur-sm"
                >
                  {RECORDER_TABS.map((tab) => {
                    const active = transition.step === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-recorder-tab={tab.id}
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
                  onStats={updateHud}
                  onComplete={handleComplete}
                  overlay={affectButton ? undefined : ctaButton}
                  overlayClassName="dw-cta-wrap is-floating"
                >
                  <div className="bd-body">
                    <div className="bd-header">
                      <span className="bd-device" id="bd-device">
                        <DeviceGlyph />
                        {currentCard.device}
                      </span>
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
                    <p className="bd-caption" id="bd-caption">
                      {currentCard.caption}
                    </p>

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
                            background: DITHER_PALETTE_SWATCHES[preset.palette].gradient,
                          }}
                          className="size-3 shrink-0 rounded-[3px] ring-1 ring-white/15"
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
                {/* Scan beam */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Scan Beam
                  </p>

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

                {/* Palette */}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                      Palette
                    </p>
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

                {/* Dither matrix */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Dither Matrix
                  </p>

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
                </div>

                {/* Beam & settle */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Beam &amp; Settle
                  </p>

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

                {/* Behavior */}
                <div className="p-4 space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-subtle">
                    Behavior
                  </p>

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
