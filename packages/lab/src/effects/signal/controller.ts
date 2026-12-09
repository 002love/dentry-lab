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
/** False start: the vertical deflection hiccups and recovers before it really gives up */
const SAG_START = 0.07;
const SAG_END = 0.142;
/** Vertical collapse toward the beam starts */
const COLLAPSE_START = 0.155;
/** Raster fully squeezed (content hidden behind the beam until OPEN_START) */
const COLLAPSE_FULL = 0.226;
/** New content starts opening from the beam (>= 1 frame after the swap commits) */
const OPEN_START = 0.252;
/** Vertical opening finished */
const OPEN_END = 0.298;
/** Every lock-in hop has landed by here */
const HUNT_END = 0.468;
/** Tear + misconvergence are exactly 0 and the SVG filter is removed */
const LOCK_ZERO = 0.52;
/** Lock-in ends, afterglow begins */
const AFTERGLOW_START = 0.56;
/** Degauss thump: the picture wobbles while purity blotches swirl (overlay mirrors this) */
const DEGAUSS_START = 0.34;
const DEGAUSS_END = 0.9;

/** Shapes are authored against the 1450 ms nominal duration (seconds) */
const NOMINAL_SEC = 1.45;
/** Tear band re-jump period during sync loss (nominal seconds) */
const JUMP_PERIOD_SEC = 0.048;

/** Peak band tear at glitchStrength = 1 (CSS px) */
const BAND_SHIFT_PX = 7;
/** Peak bend-wave (hook) amplitude at glitchStrength = 1 (CSS px) */
const WAVE_SHIFT_PX = 4.5;
/** Whole-picture horizontal hold drift / lock-in jump at glitchStrength = 1 (CSS px) */
const HOLD_SHIFT_PX = 2.6;
/** Vertical hold catch on lock-in (CSS px) */
const VHOLD_PX = 5;
/** Extra R / B displacement ratio at rgbSplit = 1: fringes follow the tear */
const CHROMA_RATIO = 0.42;
/** Uniform R / B misconvergence at rgbSplit = 1 (CSS px, each direction) */
const RGB_SHIFT_PX = 2.2;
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

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One landing of the hunting sync: from `t` (nominal s after OPEN_START) the value is `v` */
interface Hop {
  t: number;
  v: number;
}

/** Per-trigger randomness: every relock tears, tilts, hunts and degausses differently */
interface RelockShape {
  /** Beam line offset from the card's vertical center (fraction of card height) */
  beamOffset: number;
  /** Yoke twist of the squeezed raster at full collapse (degrees) */
  tiltDeg: number;
  /** False-start sag depth (fraction of height) */
  sagAmp: number;
  huntX: Hop[];
  huntY: Hop[];
  wobblePhase: number;
  /** Degauss corner weights: TL, TR, BL, BR */
  corners: [number, number, number, number];
}

/**
 * Hunting sequence: the PLL overshoots and lands in a few uneven hops instead of a
 * textbook spring. Magnitudes shrink irregularly, signs mostly alternate, the last hop
 * lands on exactly 0.
 */
function buildHops(rand: () => number, count: number, windowSec: number): Hop[] {
  const durs: number[] = [];
  for (let i = 0; i < count; i++) {
    durs.push(0.55 + rand() * 1.1);
  }
  const total = durs.reduce((sum, d) => sum + d, 0);
  const span = windowSec * (0.78 + 0.22 * rand());
  const hops: Hop[] = [{ t: 0, v: 1 }];
  let t = 0;
  let mag = 1;
  let sign = 1;
  for (let i = 0; i < count; i++) {
    t += (durs[i] / total) * span;
    if (i === count - 1) {
      hops.push({ t, v: 0 });
      break;
    }
    sign = rand() < 0.76 ? -sign : sign;
    mag *= 0.3 + 0.38 * rand();
    hops.push({ t, v: sign * mag });
  }
  return hops;
}

function buildShape(seed: number): RelockShape {
  const rand = mulberry32(Math.floor(seed * 2147483647) ^ 0x51a7);
  const window = (HUNT_END - OPEN_START) * NOMINAL_SEC;

  // One dominant corner, one secondary, the rest barely touched — shuffled per trigger
  const weights = [1, 0.45 + 0.35 * rand(), 0.08 + 0.2 * rand(), 0.05 * rand()];
  for (let i = weights.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [weights[i], weights[j]] = [weights[j], weights[i]];
  }

  return {
    beamOffset: (rand() - 0.5) * 0.15,
    tiltDeg: (rand() < 0.5 ? -1 : 1) * (0.55 + 0.8 * rand()),
    sagAmp: 0.035 + 0.045 * rand(),
    huntX: buildHops(rand, 4 + Math.floor(rand() * 2), window),
    huntY: buildHops(rand, 2 + Math.floor(rand() * 2), window * 0.7),
    wobblePhase: rand() * Math.PI * 2,
    corners: [weights[0], weights[1], weights[2], weights[3]],
  };
}

interface HuntSample {
  /** Signed offset, 1 = fully torn at the moment the picture opens */
  v: number;
  /** 0..1 impulse right after each landing */
  jolt: number;
  /** Index of the current hop (re-seeds which rows tear) */
  index: number;
}

const HOP_EASE_SEC = 0.012;

/**
 * Samples the hunting lock-in at `t` nominal seconds after the picture opens.
 * bounce = 1 → the full hop sequence; bounce → 0 blends into a clean critically damped
 * snap; bounce > 1 exaggerates the later hops.
 */
function huntAt(hops: Hop[], t: number, bounce: number): HuntSample {
  const b = clamp(bounce, 0, 1.5);
  const gain = Math.max(1, b);
  let v = hops[0].v;
  let jolt = 0;
  let index = 0;
  for (let i = 1; i < hops.length; i++) {
    const dt = t - hops[i].t;
    if (dt < 0) break;
    const prev = i === 1 ? hops[0].v : hops[i - 1].v * gain;
    const next = hops[i].v * gain;
    const delta = next - prev;
    v += delta * smoothstep(0, HOP_EASE_SEC, dt);
    jolt = Math.max(jolt, Math.min(1, Math.abs(delta)) * Math.exp(-dt / 0.035));
    index = i;
  }
  // While a hop is held the picture still trembles a little — never frozen
  if (index < hops.length - 1) {
    v += 0.05 * Math.abs(v) * Math.sin(t * 157 + index * 2.1);
  }
  const snap = Math.exp(-t * 20);
  return {
    v: Math.min(b, 1) * v + Math.max(0, 1 - b) * snap,
    jolt: Math.min(b, 1) * jolt,
    index,
  };
}

/** False-start sag (0..1 of shape.sagAmp): quick droop, slower uneven recovery */
function sagAt(p: number): number {
  if (p <= SAG_START || p >= SAG_END) return 0;
  const u = (p - SAG_START) / (SAG_END - SAG_START);
  if (u < 0.28) return smoothstep(0, 1, u / 0.28);
  const r = (u - 0.28) / 0.72;
  return (1 - smoothstep(0, 1, r)) * (1 + 0.25 * Math.sin(r * Math.PI * 3) * (1 - r));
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
  private shape: RelockShape = buildShape(0.37);
  private contentWidth = 456;
  private contentHeight = 442;
  private contentLeft = -18;
  private contentTop = -18;
  private cardInnerWidth = 420;
  private cardInnerHeight = 406;
  private cardWidth = 420;
  private cardHeight = 406;
  /** Inline transform-origin the host set before we started moving it around */
  private initialOrigin = '';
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
    this.initialOrigin = this.content.style.transformOrigin;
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
    const innerH = this.card.clientHeight || height;
    this.contentWidth = contentW;
    this.contentHeight = contentH;
    this.cardInnerWidth = innerW;
    this.cardInnerHeight = innerH;
    this.cardWidth = width;
    this.cardHeight = height;
    if (this.content.offsetParent === this.card) {
      this.contentLeft = this.content.offsetLeft;
      this.contentTop = this.content.offsetTop;
    } else {
      // Called with transforms reset, so the rects are layout-true here
      const cardRect = this.card.getBoundingClientRect();
      const contentRect = this.content.getBoundingClientRect();
      this.contentLeft = contentRect.left - cardRect.left - this.card.clientLeft;
      this.contentTop = contentRect.top - cardRect.top - this.card.clientTop;
    }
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
    // Every relock tears, tilts, hunts and degausses differently
    this.seed = (this.seed + 0.6180339) % 1;
    this.shape = buildShape(this.seed);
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
    const shape = this.shape;
    const tNom = p * NOMINAL_SEC;

    const c = collapseAt(p);
    const tLock = Math.max(0, p - OPEN_START) * NOMINAL_SEC;
    // Hard guarantee that everything has converged to exactly 0 at LOCK_ZERO
    const lockFade = 1 - smoothstep(0.44, LOCK_ZERO, p);
    const locking = p >= OPEN_START && p < LOCK_ZERO;
    const hx: HuntSample = locking
      ? huntAt(shape.huntX, tLock, bounce)
      : { v: 0, jolt: 0, index: 0 };
    const hy: HuntSample = locking
      ? huntAt(shape.huntY, tLock, bounce)
      : { v: 0, jolt: 0, index: 0 };

    // 1. Picture geometry. The raster collapses toward an off-center, slightly twisted
    //    line (never the exact middle), after a false start where it sags and recovers.
    const sag = sagAt(p) * shape.sagAmp;
    let scaleY = (1 - sag) * (1 - (1 - COLLAPSED_SCALE) * c);
    if (locking) {
      // V-hold catches with a slight stretch on each vertical hop
      scaleY *= 1 + 0.012 * hy.v * lockFade;
    }
    const skewDeg = shape.tiltDeg * smoothstep(0.15, 1, c);

    // Degauss thump: the raster wobbles inside the still frame and settles
    let rasterScale = 1;
    let wobX = 0;
    let wobY = 0;
    if (breathe && p > 0 && p < DEGAUSS_END) {
      rasterScale = 1 - 0.006 * c;
      const tD = (p - DEGAUSS_START) * NOMINAL_SEC;
      if (tD > 0) {
        const amp =
          Math.exp(-tD * 3.4) * smoothstep(0, 0.03, tD) * (1 - smoothstep(0.78, DEGAUSS_END, p));
        const ph = shape.wobblePhase;
        wobX = 0.9 * amp * Math.sin(tD * Math.PI * 2 * 7.3 + ph);
        wobY = 0.45 * amp * Math.sin(tD * Math.PI * 2 * 4.1 + ph * 1.7);
        rasterScale *= 1 + 0.0045 * amp * Math.sin(tD * Math.PI * 2 * 5.2 + ph * 0.6);
      }
      // Never shrink the picture past its bleed, so the card surface never peeks through
      const minScale = Math.min(1, (this.cardInnerWidth + 3) / Math.max(1, this.contentWidth));
      rasterScale = Math.max(rasterScale, minScale);
    }

    let opacity: number | null = null;
    if (p > COLLAPSE_START && p < OPEN_END + 0.04) {
      if (p < COLLAPSE_FULL) {
        opacity = (1 - 0.22 * c) * (1 - smoothstep(0.86, 1.0, c));
      } else if (p < OPEN_START) {
        opacity = 0;
      } else {
        opacity = smoothstep(0, 0.32, 1 - c);
      }
    }

    // 2. SVG sync tear (bands + rolling bend) and tear-following R/B fringes
    let bandPx = 0;
    let wavePx = 0;
    let tearSign = 1;
    let rgbPx = 0;
    let bandDy = 0;
    let holdX = 0;
    const wavePhase = tNom * 1.9 + this.seed * 3.7;
    if (p < SWAP_P) {
      const step = Math.floor(tNom / JUMP_PERIOD_SEC);
      const s = step + this.seed * 97.0;
      const lossAmp = smoothstep(0, 0.05, p) * (0.7 + 0.3 * smoothstep(0.06, 0.2, p));
      bandPx = BAND_SHIFT_PX * glitch * lossAmp * (0.5 + 0.5 * hash1(s));
      wavePx = WAVE_SHIFT_PX * glitch * lossAmp * (0.7 + 0.3 * Math.sin(tNom * 11 + this.seed * 20));
      tearSign = hash1(s * 1.7 + 4.1) < 0.32 ? -1 : 1;
      bandDy = (hash1(s * 2.3 + 9.2) - 0.5) * this.contentHeight * 0.9;
      rgbPx = RGB_SHIFT_PX * split * smoothstep(0, 0.09, p) * (0.65 + 0.35 * hash1(s + 2.7));
      holdX = HOLD_SHIFT_PX * glitch * lossAmp * (hash1(s * 3.1 + 1.9) - 0.5) * 1.2;
    } else if (locking) {
      // The torn pattern hunts with the sync: each hop re-tears different rows
      const amp = hx.v * lockFade;
      tearSign = amp < 0 ? -1 : 1;
      bandPx = BAND_SHIFT_PX * glitch * 0.85 * Math.abs(amp);
      wavePx = WAVE_SHIFT_PX * glitch * (0.25 * Math.abs(amp) + 0.5 * Math.exp(-tLock * 7)) * lockFade;
      bandDy =
        (hash1(this.seed * 53.1 + 1.3 + hx.index * 7.7) - 0.5) * this.contentHeight * 0.6;
      rgbPx = RGB_SHIFT_PX * split * (0.6 * amp + 0.4 * Math.exp(-tLock * 6) * lockFade);
      holdX = HOLD_SHIFT_PX * glitch * amp;
    }

    // Zero-jump budget: never pull transparent pixels from beyond the overscan bleed.
    // The filter works in the content's local space, so measure the bleed left after the
    // raster scale (local px) rather than the raw layout overscan.
    const sx = rasterScale;
    const sy = rasterScale * scaleY;
    const chroma = CHROMA_RATIO * split;
    const visibleOverscan = Math.max(
      0,
      this.contentWidth * 0.5 - this.cardInnerWidth / (2 * Math.max(0.5, sx))
    );
    const budget = Math.max(4, visibleOverscan - 1.5);
    let tx = holdX + wobX;
    const total = (bandPx + wavePx) * (1 + chroma) + Math.abs(rgbPx) + Math.abs(tx);
    if (total > budget) {
      const k = budget / total;
      bandPx *= k;
      wavePx *= k;
      rgbPx *= k;
      tx *= k;
    }
    const overscanY = Math.max(0, (this.contentHeight - this.cardInnerHeight) * 0.5);
    const tyLimit = Math.max(2, overscanY - 1);
    const ty = clamp(
      VHOLD_PX * (0.4 + 0.6 * Math.min(glitch, 1)) * hy.v * lockFade + wobY,
      -tyLimit,
      tyLimit
    );

    // 3. Apply transform around the (off-center) beam point
    const beamX = this.cardWidth * 0.5;
    const beamY = this.cardHeight * (0.5 + shape.beamOffset);
    const isIdentity =
      sx === 1 && sy === 1 && skewDeg === 0 && Math.abs(tx) < 1e-4 && Math.abs(ty) < 1e-4;
    if (!isIdentity) {
      this.content.style.transformOrigin = `${(beamX - this.contentLeft).toFixed(1)}px ${(
        beamY - this.contentTop
      ).toFixed(1)}px`;
      this.content.style.transform =
        `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) ` +
        `skewY(${skewDeg.toFixed(3)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    } else if (this.content.style.transform !== '') {
      this.content.style.transform = '';
      this.content.style.transformOrigin = this.initialOrigin;
    }
    if (opacity !== null) {
      this.content.style.opacity = opacity.toFixed(3);
    } else if (this.content.style.opacity !== '') {
      this.content.style.opacity = '';
    }

    const filterActive = p > 0.002 && p < LOCK_ZERO && (glitch > 0.01 || split > 0.01);
    if (filterActive) {
      this.enableFilter();
      const mainPx = bandPx + wavePx;
      this.svgFilter.update({
        scale: (tearSign * mainPx) / SIGNAL_BAND_MAP_REACH,
        chroma,
        rgbDx: rgbPx,
        bandDy,
        bandMix: mainPx > 1e-4 ? bandPx / mainPx : 0.5,
        wavePhase,
      });
    } else {
      this.disableFilter();
    }

    // 4. WebGL2 CRT overlay: grain, scanlines, ragged beam, persistence, degauss blotches
    const slopeFull = Math.tan((shape.tiltDeg * Math.PI) / 180);
    const slopeNow = Math.tan((skewDeg * Math.PI) / 180);
    const originToTop = beamY - this.contentTop;
    const originToBottom = this.contentTop + this.contentHeight - beamY;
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
      beam: [beamX + tx, beamY + ty, slopeNow, slopeFull],
      band: [Math.max(1.2, originToTop * sy), Math.max(1.2, originToBottom * sy)],
      sag: shape.sagAmp > 0 ? sag / 0.08 : 0,
      jolt: Math.max(hx.jolt, hy.jolt * 0.6) * lockFade * Math.min(1, glitch + 0.3),
      corners: shape.corners,
    });
  }

  private resetStyles(): void {
    this.disableFilter();
    this.content.style.transform = '';
    this.content.style.transformOrigin = this.initialOrigin;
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
