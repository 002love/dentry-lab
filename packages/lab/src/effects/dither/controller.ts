import {
  clamp,
  FpsTracker,
  observeDocumentVisibility,
  observeElementSize,
  observeElementVisibility,
  parseCssColorToRgb01,
  prefersReducedMotion,
  RafScheduler,
  resolveElementBgColor,
  resolveElementBorderRadius,
  type Rgb01,
} from '../../engine/index.js';
import { DITHER_MAX_DPR, DitherCanvasRenderer } from './shader.js';
import { DITHER_JITTER_HALF_BAND, SvgDitherScanFilter } from './svgFilter.js';
import {
  DEFAULT_DITHER_CONFIG,
  DITHER_TIMELINE,
  type BayerDitherCallbacks,
  type BayerDitherConfig,
  type BayerDitherOptions,
  type DitherDirection,
  type DitherFrameStats,
  type DitherPalette,
  type DitherPhase,
} from './types.js';

/** Target trail length behind the beam in CSS px (quantized to whole cells). */
const TRAIL_TARGET_PX = 30;

export interface DitherScanGeometry {
  /** Dither cell size in whole device px */
  cellDev: number;
  /** Dither cell size in CSS px */
  cellCss: number;
  /** Quantized trail length in cells */
  tailCells: number;
  /** Beam travel distance across the card in CSS px */
  spanPx: number;
  /** Beam front start / end positions in CSS px */
  startPx: number;
  endPx: number;
}

function currentDpr(): number {
  const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return clamp(raw, 1, DITHER_MAX_DPR);
}

/**
 * Resolves the crisp cell grid and the scan beam travel range for a card.
 * Cells are snapped to whole device pixels so edges stay razor-sharp on Retina.
 */
export function computeDitherScanGeometry(
  width: number,
  height: number,
  direction: DitherDirection,
  pixelSize: number,
  dpr = currentDpr()
): DitherScanGeometry {
  const cellDev = Math.max(1, Math.round(clamp(pixelSize, 1, 12) * dpr));
  const cellCss = cellDev / dpr;
  const tailCells = clamp(Math.round(TRAIL_TARGET_PX / cellCss), 5, 15);
  let spanPx: number;
  if (direction === 'left') {
    spanPx = width;
  } else if (direction === 'radial') {
    spanPx = Math.hypot(width * 0.5, height * 0.5);
  } else {
    spanPx = height;
  }
  // Beam rows (core + flash) + trail must fully exit before the scan beat ends
  const startPx = -cellCss * 2;
  const endPx = spanPx + (tailCells + 3) * cellCss;
  return { cellDev, cellCss, tailCells, spanPx, startPx, endPx };
}

/** Near-linear scanner sweep with a soft mechanical start and stop. */
export function easeDitherScan(t: number): number {
  const c = clamp(t, 0, 1);
  const s = c * c * (3 - 2 * c);
  return c + (s - c) * 0.4;
}

function createOverlayCanvas(card: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.zIndex = '2';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.pointerEvents = 'none';
  canvas.style.opacity = '0';
  card.appendChild(canvas);
  return canvas;
}

export class BayerDitherController {
  private card: HTMLElement;
  private content: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ownsCanvas: boolean;
  private bgColor: Rgb01;
  private borderRadius: number;
  private autoDetectBg: boolean;
  private autoDetectRadius: boolean;
  private config: BayerDitherConfig;
  private onSwap?: () => void;
  private onStats?: (stats: DitherFrameStats) => void;
  private onComplete?: (summary: DitherFrameStats) => void;

  private renderer: DitherCanvasRenderer;
  private svgFilter: SvgDitherScanFilter;
  private scheduler: RafScheduler;
  private fpsTracker: FpsTracker<DitherPhase>;
  private unobserveResize: () => void;
  private unobserveVisibility: () => void;
  private unobserveDocumentVisibility: () => void;

  private cardWidth = 0;
  private cardHeight = 0;
  private isInViewport = true;
  private isDocumentVisible = typeof document !== 'undefined' ? !document.hidden : true;
  private isContextLost = false;
  private swapped = false;
  private filterApplied = false;
  private activePalette: DitherPalette;
  private reducedMotionOverride: boolean | null = null;
  private seed = 0.37;
  private lastStats: DitherFrameStats = {
    phase: 'idle',
    progress: 0,
    currentFps: 0,
    avgFps: 0,
    minFps: 0,
    p95FrameMs: 0,
    frameCount: 0,
    droppedFrames: 0,
  };

  constructor(options: BayerDitherOptions) {
    this.card = options.card;
    this.content = options.content;
    if (options.canvas) {
      this.canvas = options.canvas;
      this.ownsCanvas = false;
    } else {
      this.canvas = createOverlayCanvas(this.card);
      this.ownsCanvas = true;
    }
    // Nearest-neighbour compositing keeps cells razor-sharp even at fractional
    // card offsets or while the card is scaled by the tactile breathe.
    this.canvas.style.imageRendering = 'pixelated';

    this.autoDetectBg = options.bgColor === undefined;
    this.bgColor =
      options.bgColor !== undefined
        ? parseCssColorToRgb01(options.bgColor)
        : resolveElementBgColor(this.content);

    this.autoDetectRadius = options.borderRadius === undefined;
    this.borderRadius =
      options.borderRadius !== undefined
        ? options.borderRadius
        : resolveElementBorderRadius(this.card, 26);

    this.onSwap = options.onSwap;
    this.onStats = options.onStats;
    this.onComplete = options.onComplete;

    this.config = { ...DEFAULT_DITHER_CONFIG };
    const keys = Object.keys(DEFAULT_DITHER_CONFIG) as Array<keyof BayerDitherConfig>;
    for (const key of keys) {
      const value = options[key];
      if (value !== undefined) {
        (this.config as unknown as Record<string, unknown>)[key] = value;
      }
    }
    this.activePalette = this.config.palette;

    this.renderer = new DitherCanvasRenderer(this.canvas, {
      onContextLost: () => {
        this.isContextLost = true;
        this.syncPauseState();
      },
      onContextRestored: () => {
        this.isContextLost = false;
        this.syncPauseState();
      },
    });
    this.svgFilter = new SvgDitherScanFilter();
    this.scheduler = new RafScheduler();
    this.fpsTracker = new FpsTracker<DitherPhase>();

    this.syncSize();
    this.unobserveResize = observeElementSize(this.card, () => this.syncSize());
    this.unobserveVisibility = observeElementVisibility(this.card, (visible) => {
      this.isInViewport = visible;
      this.syncPauseState();
    });
    this.unobserveDocumentVisibility = observeDocumentVisibility((visible) => {
      this.isDocumentVisible = visible;
      this.syncPauseState();
    });
  }

  private syncPauseState(): void {
    if (!this.scheduler.isRunning()) return;
    if (!this.isInViewport || !this.isDocumentVisible || this.isContextLost) {
      this.scheduler.pause();
    } else {
      this.scheduler.resume();
    }
  }

  public getConfig(): BayerDitherConfig {
    return { ...this.config };
  }

  public updateConfig(patch: Partial<BayerDitherConfig>): void {
    this.config = { ...this.config, ...patch };
    if (this.config.scanJitter <= 0.01 && this.filterApplied) {
      this.disableFilter();
    }
  }

  public setBgColor(color: string | Rgb01 | undefined): void {
    if (color === undefined) {
      this.autoDetectBg = true;
      this.bgColor = resolveElementBgColor(this.content);
    } else {
      this.autoDetectBg = false;
      this.bgColor = parseCssColorToRgb01(color);
    }
  }

  public setBorderRadius(radius: number | undefined): void {
    if (radius === undefined) {
      this.autoDetectRadius = true;
      this.borderRadius = resolveElementBorderRadius(this.card, 26);
    } else {
      this.autoDetectRadius = false;
      this.borderRadius = radius;
    }
  }

  public setCallbacks(callbacks: BayerDitherCallbacks): void {
    if ('onSwap' in callbacks) this.onSwap = callbacks.onSwap;
    if ('onStats' in callbacks) this.onStats = callbacks.onStats;
    if ('onComplete' in callbacks) this.onComplete = callbacks.onComplete;
  }

  public isWebGLReady(): boolean {
    return this.renderer.isReady();
  }

  public isRunning(): boolean {
    return this.scheduler.isRunning();
  }

  public setReducedMotionOverride(val: boolean | null): void {
    this.reducedMotionOverride = val;
  }

  public getLastStats(): DitherFrameStats {
    return { ...this.lastStats };
  }

  public getSwapPoint(): number {
    return DITHER_TIMELINE.swap;
  }

  private syncSize(): void {
    // offsetWidth/offsetHeight ignore the breathe transform; rects give the bleed offset
    const width = this.card.offsetWidth || this.card.getBoundingClientRect().width;
    const height = this.card.offsetHeight || this.card.getBoundingClientRect().height;
    if (width <= 0 || height <= 0) return;
    this.cardWidth = width;
    this.cardHeight = height;
    this.renderer.resize(width, height, currentDpr());

    const cardRect = this.card.getBoundingClientRect();
    const contentRect = this.content.getBoundingClientRect();
    const scale = cardRect.width > 0 ? width / cardRect.width : 1;
    this.svgFilter.setGeometry(
      width,
      height,
      (cardRect.left - contentRect.left) * scale,
      (cardRect.top - contentRect.top) * scale
    );

    if (this.autoDetectBg) {
      this.bgColor = resolveElementBgColor(this.content);
    }
    if (this.autoDetectRadius) {
      this.borderRadius = resolveElementBorderRadius(this.card, 26);
    }
  }

  private enableFilter(): void {
    if (this.filterApplied || this.config.scanJitter <= 0.01) return;
    this.content.style.filter = `url(#${this.svgFilter.id})`;
    this.filterApplied = true;
  }

  private disableFilter(): void {
    if (!this.filterApplied) return;
    this.content.style.filter = '';
    this.svgFilter.reset();
    this.filterApplied = false;
  }

  /** Progress at which the transition is visually silent (no residual pixels left). */
  private endProgress(): number {
    return this.config.settleTail <= 0.01 ? DITHER_TIMELINE.scanEnd : 1;
  }

  public trigger(palette: DitherPalette = this.config.palette, onSwap?: () => void): void {
    if (onSwap) {
      this.onSwap = onSwap;
    }

    if (prefersReducedMotion(this.reducedMotionOverride) || !this.renderer.ensureReady()) {
      this.cancel();
      this.onSwap?.();
      this.lastStats = {
        phase: 'idle',
        progress: 1,
        currentFps: 60,
        avgFps: 60,
        minFps: 60,
        p95FrameMs: 16.7,
        frameCount: 1,
        droppedFrames: 0,
      };
      this.onStats?.(this.lastStats);
      this.onComplete?.(this.lastStats);
      return;
    }

    this.scheduler.stop();
    this.card.style.transform = '';
    this.syncSize();
    this.activePalette = palette;
    this.swapped = false;
    // New residual pixel layout on every run
    this.seed = (this.seed + 7.31) % 97.0;
    this.fpsTracker.reset();
    this.canvas.style.opacity = '1';

    this.scheduler.start(({ elapsedMs, deltaMs }) => {
      if (elapsedMs > 0) {
        this.fpsTracker.record(deltaMs);
      }

      const p = clamp(elapsedMs / Math.max(1, this.config.durationMs), 0, 1);

      if (!this.swapped && p >= this.getSwapPoint()) {
        this.swapped = true;
        this.onSwap?.();
      }

      const done = p >= this.endProgress();
      if (!done) {
        this.applyFrame(p, elapsedMs / 1000 + this.seed);
      }

      const stats = this.fpsTracker.snapshot(this.computePhase(p), p, deltaMs || 16.67);
      this.lastStats = stats;
      this.onStats?.(stats);

      if (!done) {
        return true;
      }

      this.finish();
      return false;
    });
    this.syncPauseState();
  }

  public renderAt(progress: number, palette: DitherPalette = this.activePalette): void {
    this.cancel();
    this.syncSize();
    const p = clamp(progress, 0, 1);
    this.activePalette = palette;
    this.canvas.style.opacity = p > 0 && p < 1 ? '1' : '0';
    this.applyFrame(p, p * (this.config.durationMs / 1000) + this.seed);
  }

  private computePhase(p: number): DitherPhase {
    if (p <= 0 || p >= this.endProgress()) return 'idle';
    if (p < DITHER_TIMELINE.scanStart) return 'clear';
    if (p < DITHER_TIMELINE.scanEnd) return 'scan';
    return 'settle';
  }

  private applyFrame(p: number, timeSec: number): void {
    const cfg = this.config;
    const swapP = this.getSwapPoint();

    // 1. Tactile "inhale" (~0.992) while the ink clears, tiny release after the swap
    if (cfg.breathe && p > 0 && p < 0.3) {
      const inhale = Math.exp(-Math.pow((p - 0.085) / 0.05, 2));
      const release = Math.exp(-Math.pow((p - 0.21) / 0.045, 2));
      const scale = 1 - inhale * 0.008 + release * 0.0015;
      this.card.style.transform = `scale(${scale.toFixed(4)})`;
    } else if (this.card.style.transform !== '') {
      this.card.style.transform = '';
    }

    // 2. Hard opacity gate strictly beneath the fully closed dither mask around the swap
    if (p >= swapP - 0.01 && p < swapP + 0.025) {
      this.content.style.opacity = '0';
    } else if (this.content.style.opacity !== '') {
      this.content.style.opacity = '';
    }

    // 3. Beam geometry shared by the shader and the SVG line filter
    const geo = computeDitherScanGeometry(
      this.cardWidth,
      this.cardHeight,
      cfg.direction,
      cfg.pixelSize
    );
    const scanT = clamp(
      (p - DITHER_TIMELINE.scanStart) / (DITHER_TIMELINE.scanEnd - DITHER_TIMELINE.scanStart),
      0,
      1
    );
    const frontPx = geo.startPx + (geo.endPx - geo.startPx) * easeDitherScan(scanT);

    this.renderer.render({
      progress: p,
      time: timeSec,
      seed: this.seed,
      palette: this.activePalette,
      direction: cfg.direction,
      matrix: cfg.matrix,
      cellDev: geo.cellDev,
      frontPx,
      tailCells: geo.tailCells,
      bgColor: this.bgColor,
      borderRadius: this.borderRadius,
      scanGlow: cfg.scanGlow,
      settleTail: cfg.settleTail,
    });

    // 4. Stepped display-line shift riding just behind the beam on the live DOM
    const jitter = clamp(cfg.scanJitter, 0, 2);
    const filterStart = DITHER_TIMELINE.scanStart + 0.004;
    const filterEnd = DITHER_TIMELINE.scanEnd - 0.03;
    if (jitter > 0.01 && p >= filterStart && p <= filterEnd) {
      const envIn = clamp((p - filterStart) / 0.03, 0, 1);
      const envOut = clamp((filterEnd - p) / 0.05, 0, 1);
      const strength = envIn * envOut;
      if (strength > 0.01) {
        this.enableFilter();
        this.svgFilter.update({
          direction: cfg.direction,
          frontPx,
          lagPx: (2 + geo.tailCells * 0.45) * geo.cellCss + DITHER_JITTER_HALF_BAND * 0.25,
          strength,
          maxShiftPx: 1.5 + 1.25 * jitter,
          timeSec,
        });
      } else {
        this.disableFilter();
      }
    } else {
      this.disableFilter();
    }
  }

  private finish(): void {
    this.disableFilter();
    this.card.style.transform = '';
    this.content.style.opacity = '';
    this.renderer.clear();
    this.canvas.style.opacity = '0';

    const finalStats: DitherFrameStats = {
      ...this.lastStats,
      phase: 'idle',
      progress: 1,
    };
    this.lastStats = finalStats;
    this.onStats?.(finalStats);
    this.onComplete?.(finalStats);
  }

  public cancel(): void {
    this.scheduler.stop();
    this.disableFilter();
    this.card.style.transform = '';
    this.content.style.opacity = '';
    this.renderer.clear();
    this.canvas.style.opacity = '0';
  }

  public destroy(): void {
    this.cancel();
    this.unobserveResize();
    this.unobserveVisibility();
    this.unobserveDocumentVisibility();
    this.renderer.destroy();
    this.svgFilter.destroy();
    if (this.ownsCanvas) {
      this.canvas.remove();
    }
  }
}

/**
 * Framework-agnostic factory for creating a Bayer Dither / E-Ink transition controller.
 */
export function createBayerDither(options: BayerDitherOptions): BayerDitherController {
  return new BayerDitherController(options);
}
