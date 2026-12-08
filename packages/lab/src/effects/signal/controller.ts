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
import { SignalCanvasRenderer } from './shader.js';
import { SIGNAL_BAND_MAP_REACH, SvgSignalFilter } from './svgFilter.js';
import {
  DEFAULT_SIGNAL_CONFIG,
  type SignalFrameStats,
  type SignalLockCallbacks,
  type SignalLockConfig,
  type SignalLockOptions,
  type SignalPalette,
  type SignalPhase,
} from './types.js';

// ---------------------------------------------------------------------------
// Choreography (normalized progress)
// ---------------------------------------------------------------------------
/** Invisible DOM swap point — the raster is fully squeezed into the phosphor beam */
const SWAP_P = 0.24;
/** Vertical collapse toward the beam starts */
const COLLAPSE_START = 0.158;
/** Raster fully squeezed (content hidden behind the beam until OPEN_START) */
const COLLAPSE_FULL = 0.226;
/** New content starts springing open from the beam (>= 1 frame after the swap commits) */
const OPEN_START = 0.252;
/** Vertical opening finished */
const OPEN_END = 0.298;
/** Tear + misconvergence converge to exactly 0 and the SVG filter is removed */
const LOCK_ZERO = 0.52;
/** Lock-in ends, phosphor afterglow begins */
const AFTERGLOW_START = 0.56;

/** Shapes are authored against the 1450 ms nominal duration (seconds) */
const NOMINAL_SEC = 1.45;
/** Tear band re-jump period during sync loss (nominal seconds) */
const JUMP_PERIOD_SEC = 0.048;

/** Peak horizontal band tear at glitchStrength = 1 (CSS px) */
const BAND_SHIFT_PX = 8;
/** Peak R / B beam misconvergence at rgbSplit = 1 (CSS px, each direction) */
const RGB_SHIFT_PX = 6;
/** Content scaleY at full collapse */
const COLLAPSED_SCALE = 0.012;

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Damped lock-in spring. `t` = nominal seconds since the picture starts opening.
 * bounce = 1 → exp(-t*9) * cos(t*44); bounce → 0 blends into a critically damped snap.
 */
function lockSpring(t: number, bounce: number): number {
  const b = clamp(bounce, 0, 1.5);
  const osc = Math.exp(-t * 9) * Math.cos(t * 44);
  const snap = Math.exp(-t * 20);
  return b * osc + Math.max(0, 1 - b) * snap;
}

/** Quadrature (sin) companion of the spring, used for the tactile vertical overshoot */
function lockSpringSin(t: number): number {
  return Math.exp(-t * 9) * Math.sin(t * 44);
}

/** Vertical collapse amount (0 = full raster, 1 = squeezed into the beam) */
function collapseAt(p: number): number {
  if (p <= COLLAPSE_START || p >= OPEN_END) return 0;
  if (p < COLLAPSE_FULL) {
    const u = (p - COLLAPSE_START) / (COLLAPSE_FULL - COLLAPSE_START);
    // Accelerating squeeze with a soft start (deflection drops out like a real tube)
    return u * u * (2.2 - 1.2 * u);
  }
  if (p < OPEN_START) return 1;
  const u = (p - OPEN_START) / (OPEN_END - OPEN_START);
  // Fast snap-open, decelerating into place
  return Math.pow(1 - u, 3.2);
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

export class SignalLockController {
  private card: HTMLElement;
  private content: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ownsCanvas: boolean;
  private bgColor: Rgb01;
  private borderRadius: number;
  private autoDetectBg: boolean;
  private autoDetectRadius: boolean;
  private config: SignalLockConfig;
  private defaultPalette: SignalPalette;
  private onSwap?: () => void;
  private onStats?: (stats: SignalFrameStats) => void;
  private onComplete?: (summary: SignalFrameStats) => void;

  private renderer: SignalCanvasRenderer;
  private svgFilter: SvgSignalFilter;
  private scheduler: RafScheduler;
  private fpsTracker: FpsTracker<SignalPhase>;
  private unobserveResize: () => void;
  private unobserveVisibility: () => void;
  private unobserveDocumentVisibility: () => void;

  private isInViewport = true;
  private isDocumentVisible = typeof document !== 'undefined' ? !document.hidden : true;
  private isContextLost = false;
  private swapped = false;
  private filterApplied = false;
  private activePalette: SignalPalette;
  private reducedMotionOverride: boolean | null = null;
  private seed = 0.37;
  private contentWidth = 456;
  private contentHeight = 442;
  private cardInnerWidth = 420;
  private lastStats: SignalFrameStats = {
    phase: 'idle',
    progress: 0,
    currentFps: 0,
    avgFps: 0,
    minFps: 0,
    p95FrameMs: 0,
    frameCount: 0,
    droppedFrames: 0,
  };

  constructor(options: SignalLockOptions) {
    this.card = options.card;
    this.content = options.content;
    if (options.canvas) {
      this.canvas = options.canvas;
      this.ownsCanvas = false;
    } else {
      this.canvas = createOverlayCanvas(this.card);
      this.ownsCanvas = true;
    }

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

    this.defaultPalette = options.palette ?? 'pvm';
    this.activePalette = this.defaultPalette;
    this.onSwap = options.onSwap;
    this.onStats = options.onStats;
    this.onComplete = options.onComplete;

    this.config = {
      ...DEFAULT_SIGNAL_CONFIG,
      ...(options.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
      ...(options.glitchStrength !== undefined
        ? { glitchStrength: options.glitchStrength }
        : {}),
      ...(options.scanlines !== undefined ? { scanlines: options.scanlines } : {}),
      ...(options.rgbSplit !== undefined ? { rgbSplit: options.rgbSplit } : {}),
      ...(options.snapBounce !== undefined ? { snapBounce: options.snapBounce } : {}),
      ...(options.breathe !== undefined ? { breathe: options.breathe } : {}),
    };

    this.renderer = new SignalCanvasRenderer(this.canvas, {
      onContextLost: () => {
        this.isContextLost = true;
        this.syncPauseState();
      },
      onContextRestored: () => {
        this.isContextLost = false;
        this.syncPauseState();
      },
    });
    this.svgFilter = new SvgSignalFilter();
    this.scheduler = new RafScheduler();
    this.fpsTracker = new FpsTracker<SignalPhase>();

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

  public getConfig(): SignalLockConfig {
    return { ...this.config };
  }

  public updateConfig(patch: Partial<SignalLockConfig>): void {
    this.config = { ...this.config, ...patch };
    if (
      this.filterApplied &&
      this.config.glitchStrength <= 0.01 &&
      this.config.rgbSplit <= 0.01
    ) {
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

  public setCallbacks(callbacks: SignalLockCallbacks): void {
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

  public getLastStats(): SignalFrameStats {
    return { ...this.lastStats };
  }

  public getSwapPoint(): number {
    return SWAP_P;
  }

  private syncSize(): void {
    // Layout sizes (offset*) are immune to the breathe / collapse transforms
    const width = this.card.offsetWidth || this.card.getBoundingClientRect().width;
    const height = this.card.offsetHeight || this.card.getBoundingClientRect().height;
    if (width <= 0 || height <= 0) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.renderer.resize(width, height, dpr);

    const contentW = this.content.offsetWidth || width;
    const contentH = this.content.offsetHeight || height;
    const innerW = this.card.clientWidth || width;
    this.contentWidth = contentW;
    this.contentHeight = contentH;
    this.cardInnerWidth = innerW;
    this.svgFilter.setSize(contentW, contentH);

    if (this.autoDetectBg) {
      this.bgColor = resolveElementBgColor(this.content);
    }
    if (this.autoDetectRadius) {
      this.borderRadius = resolveElementBorderRadius(this.card, 26);
    }
  }

  private enableFilter(): void {
    if (this.filterApplied) return;
    this.content.style.filter = `url(#${this.svgFilter.id})`;
    this.filterApplied = true;
  }

  private disableFilter(): void {
    if (!this.filterApplied) return;
    this.content.style.filter = '';
    this.filterApplied = false;
  }

  public trigger(palette: SignalPalette = this.defaultPalette, onSwap?: () => void): void {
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
    this.resetStyles();
    this.syncSize();
    this.activePalette = palette;
    this.swapped = false;
    // Every relock tears differently
    this.seed = (this.seed + 0.6180339) % 1;
    this.fpsTracker.reset();
    this.canvas.style.opacity = '1';

    this.scheduler.start(({ elapsedMs, deltaMs }) => {
      if (elapsedMs > 0) {
        this.fpsTracker.record(deltaMs);
      }

      const p = clamp(elapsedMs / Math.max(1, this.config.durationMs), 0, 1);

      if (!this.swapped && p >= SWAP_P) {
        this.swapped = true;
        this.onSwap?.();
      }

      this.applyFrame(p, elapsedMs / 1000 + this.seed * 7.3);

      const stats = this.fpsTracker.snapshot(this.computePhase(p), p, deltaMs || 16.67);
      this.lastStats = stats;
      this.onStats?.(stats);

      if (p < 1) {
        return true;
      }

      this.finish();
      return false;
    });
    this.syncPauseState();
  }

  /** Deterministically renders a single progress frame (0..1), e.g. for storyboards & tests */
  public renderAt(progress: number, palette: SignalPalette = this.activePalette): void {
    this.cancel();
    this.syncSize();
    const p = clamp(progress, 0, 1);
    this.activePalette = palette;
    this.canvas.style.opacity = p > 0 && p < 1 ? '1' : '0';
    this.applyFrame(p, p * (this.config.durationMs / 1000) + this.seed * 7.3);
  }

  private computePhase(p: number): SignalPhase {
    if (p <= 0 || p >= 1) return 'idle';
    if (p < SWAP_P) return 'loss';
    if (p < AFTERGLOW_START) return 'lock';
    return 'afterglow';
  }

  private applyFrame(p: number, timeSec: number): void {
    const { glitchStrength, rgbSplit, snapBounce, scanlines, breathe } = this.config;
    const glitch = clamp(glitchStrength, 0, 2);
    const split = clamp(rgbSplit, 0, 2);
    const bounce = clamp(snapBounce, 0, 1.5);

    const c = collapseAt(p);
    const tLock = Math.max(0, p - OPEN_START) * NOMINAL_SEC;
    const springSin = p >= OPEN_START ? lockSpringSin(tLock) : 0;

    // 1. Raster "breathing" (HV sag on collapse, springy rebound on lock-in). It lives on
    //    the picture, not the bezel: real tubes breathe inside a still frame, and an
    //    animated ancestor transform makes Firefox re-rasterize the SVG filter every frame.
    let rasterScale = 1;
    if (breathe && p > 0 && p < AFTERGLOW_START) {
      rasterScale = 1 - 0.006 * c + 0.0045 * Math.min(bounce, 1.2) * springSin;
      // Never shrink the picture past its bleed, so the card surface never peeks through
      const minScale = Math.min(1, (this.cardInnerWidth + 3) / Math.max(1, this.contentWidth));
      rasterScale = Math.max(rasterScale, minScale);
    }

    // 2. Vertical raster collapse into the phosphor beam & snap-open of the new content
    let scaleY = 1;
    let opacity: number | null = null;
    if (p > COLLAPSE_START && p < OPEN_END + 0.04) {
      scaleY = 1 - (1 - COLLAPSED_SCALE) * c;
      if (p >= OPEN_START) {
        scaleY *= 1 + 0.014 * Math.min(bounce, 1.5) * springSin;
      }
      if (p < COLLAPSE_FULL) {
        opacity = (1 - 0.22 * c) * (1 - smoothstep(0.86, 1.0, c));
      } else if (p < OPEN_START) {
        opacity = 0;
      } else {
        opacity = smoothstep(0, 0.32, 1 - c);
      }
    }
    const sx = rasterScale;
    const sy = rasterScale * scaleY;
    if (sx !== 1 || sy !== 1) {
      this.content.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    } else if (this.content.style.transform !== '') {
      this.content.style.transform = '';
    }
    if (opacity !== null) {
      this.content.style.opacity = opacity.toFixed(3);
    } else if (this.content.style.opacity !== '') {
      this.content.style.opacity = '';
    }

    // 3. SVG horizontal sync tear + R/B beam misconvergence over the live DOM
    let shiftPx = 0;
    let rgbPx = 0;
    let bandDy = 0;
    if (p < SWAP_P) {
      const step = Math.floor((p * NOMINAL_SEC) / JUMP_PERIOD_SEC);
      const s = step + this.seed * 97.0;
      const lossAmp = smoothstep(0, 0.05, p) * (0.7 + 0.3 * smoothstep(0.06, 0.2, p));
      const jitter = 0.55 + 0.45 * hash1(s);
      const sign = hash1(s * 1.7 + 4.1) < 0.32 ? -1 : 1;
      shiftPx = BAND_SHIFT_PX * glitch * lossAmp * jitter * sign;
      bandDy = (hash1(s * 2.3 + 9.2) - 0.5) * this.contentHeight * 0.9;
      rgbPx =
        RGB_SHIFT_PX * split * smoothstep(0, 0.09, p) * (0.82 + 0.18 * hash1(s + 2.7));
    } else if (p < LOCK_ZERO) {
      // Frozen tear pattern; the whole picture springs back into alignment
      const spring = lockSpring(tLock, bounce) * (1 - smoothstep(0.44, LOCK_ZERO, p));
      shiftPx = BAND_SHIFT_PX * glitch * 0.85 * spring;
      rgbPx = RGB_SHIFT_PX * split * spring;
      bandDy = (hash1(this.seed * 53.1 + 1.3) - 0.5) * this.contentHeight * 0.6;
    }

    // Zero-jump budget: never pull transparent pixels from beyond the overscan bleed.
    // The filter works in the content's local space, so measure the bleed left after the
    // raster scale (local px) rather than the raw layout overscan.
    const visibleOverscan = Math.max(
      0,
      this.contentWidth * 0.5 - this.cardInnerWidth / (2 * Math.max(0.5, sx))
    );
    const budget = Math.max(4, visibleOverscan - 1.5);
    const total = Math.abs(shiftPx) + Math.abs(rgbPx);
    if (total > budget) {
      const k = budget / total;
      shiftPx *= k;
      rgbPx *= k;
    }

    const filterActive =
      p > 0.002 && p < LOCK_ZERO && (glitch > 0.01 || split > 0.01);
    if (filterActive) {
      this.enableFilter();
      this.svgFilter.update(shiftPx / SIGNAL_BAND_MAP_REACH, rgbPx, bandDy);
    } else {
      this.disableFilter();
    }

    // 4. WebGL2 CRT overlay: scanlines, grain, collapse beam, V-sync sweep, phosphor rim
    this.renderer.render({
      progress: p,
      time: timeSec,
      palette: this.activePalette,
      bgColor: this.bgColor,
      borderRadius: this.borderRadius,
      scanlines: clamp(scanlines, 0, 1),
      glitch,
      rgbSplit: split,
      collapse: c,
      seed: this.seed,
    });
  }

  private resetStyles(): void {
    this.disableFilter();
    this.content.style.transform = '';
    this.content.style.opacity = '';
  }

  private finish(): void {
    this.resetStyles();
    this.renderer.clear();
    this.canvas.style.opacity = '0';

    const finalStats: SignalFrameStats = {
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
    this.resetStyles();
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
 * Framework-agnostic factory for creating a CRT Signal Lock transition controller.
 */
export function createSignalLock(options: SignalLockOptions): SignalLockController {
  return new SignalLockController(options);
}
