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
import { PrismCanvasRenderer, type PrismLensGeometry } from './shader.js';
import {
  BAR_HALF_FRAC,
  DOME_ARCH_UNITS,
  prebakePrismLensMap,
  SvgPrismLensFilter,
} from './svgFilter.js';
import {
  DEFAULT_PRISM_CONFIG,
  type OpticalPrismCallbacks,
  type OpticalPrismConfig,
  type OpticalPrismOptions,
  type PrismFrameStats,
  type PrismGlass,
  type PrismPhase,
} from './types.js';

/** Lens travel window in normalized progress (the lens is fully off-card at both ends) */
const TRAVEL_START = 0.05;
const TRAVEL_END = 0.83;
/** Swap happens exactly when the lens crosses the card center (glide(0.5) = 0.5) */
const SWAP_POINT = TRAVEL_START + (TRAVEL_END - TRAVEL_START) * 0.5;

const SQRT1_2 = Math.SQRT1_2;

/**
 * Lens wipe: the glass itself is the old -> new boundary. Outgoing layers stay visible
 * ahead of the lens, incoming layers behind it, with a soft seam riding under the glass.
 */
/** Seam crossfade half-width for bar / dome, in lens half-widths (keeps the seam under the glass) */
const WIPE_FEATHER = 0.2;
/** Orb: seam radius and crossfade half-width as fractions of the drop radius */
const WIPE_ORB_SEAM = 0.85;
const WIPE_ORB_FEATHER = 0.07;

type WipeRole = 'outgoing' | 'incoming';

/** Fully transparent mask: hides a finished outgoing layer until its owner removes it */
const HIDDEN_MASK = 'linear-gradient(transparent, transparent)';

function setMaskImage(el: HTMLElement, mask: string | null): void {
  if (mask === null) {
    el.style.removeProperty('mask-image');
    el.style.removeProperty('-webkit-mask-image');
  } else {
    el.style.setProperty('mask-image', mask);
    el.style.setProperty('-webkit-mask-image', mask);
  }
}

interface WipeLayer {
  el: HTMLElement;
  role: WipeRole;
  /** Layer border-box origin in card padding-box px */
  ox: number;
  oy: number;
  w: number;
  h: number;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Heavy-glass glide: brisk soft entry, unhurried glide through the center
 * (where refraction and the DOM swap peak), brisk exit. glide(0.5) = 0.5 exactly.
 */
function glide(t: number): number {
  const c = clamp(t, 0, 1);
  return c + 0.06 * Math.sin(2 * Math.PI * c);
}

function easeOutCubic(t: number): number {
  const c = 1 - clamp(t, 0, 1);
  return 1 - c * c * c;
}

function easeInOutSine(t: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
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

export class OpticalPrismController {
  private card: HTMLElement;
  private content: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ownsCanvas: boolean;
  private bgColor: Rgb01;
  private borderRadius: number;
  private autoDetectBg: boolean;
  private autoDetectRadius: boolean;
  private config: OpticalPrismConfig;
  private onSwap?: () => void;
  private onStats?: (stats: PrismFrameStats) => void;
  private onComplete?: (summary: PrismFrameStats) => void;

  private renderer: PrismCanvasRenderer;
  private svgFilter: SvgPrismLensFilter;
  private scheduler: RafScheduler;
  private fpsTracker: FpsTracker<PrismPhase>;
  private unobserveResize: () => void;
  private unobserveVisibility: () => void;
  private unobserveDocumentVisibility: () => void;

  private cardWidth = 332;
  private cardHeight = 406;
  private isInViewport = true;
  private isDocumentVisible = typeof document !== 'undefined' ? !document.hidden : true;
  private isContextLost = false;
  private swapped = false;
  private appliedFilterId: string | null = null;
  private activeGlass: PrismGlass;
  private reducedMotionOverride: boolean | null = null;
  private wipeLayers: WipeLayer[] = [];
  private seedOffset = 0.4;
  private lastStats: PrismFrameStats = {
    phase: 'idle',
    progress: 0,
    currentFps: 0,
    avgFps: 0,
    minFps: 0,
    p95FrameMs: 0,
    frameCount: 0,
    droppedFrames: 0,
  };

  constructor(options: OpticalPrismOptions) {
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

    this.onSwap = options.onSwap;
    this.onStats = options.onStats;
    this.onComplete = options.onComplete;

    this.config = {
      ...DEFAULT_PRISM_CONFIG,
      ...(options.glass !== undefined ? { glass: options.glass } : {}),
      ...(options.shape !== undefined ? { shape: options.shape } : {}),
      ...(options.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
      ...(options.refraction !== undefined ? { refraction: options.refraction } : {}),
      ...(options.dispersion !== undefined ? { dispersion: options.dispersion } : {}),
      ...(options.thickness !== undefined ? { thickness: options.thickness } : {}),
      ...(options.borderGlint !== undefined ? { borderGlint: options.borderGlint } : {}),
      ...(options.breathe !== undefined ? { breathe: options.breathe } : {}),
    };
    this.activeGlass = this.config.glass;

    this.renderer = new PrismCanvasRenderer(this.canvas, {
      onContextLost: () => {
        this.isContextLost = true;
        this.syncPauseState();
      },
      onContextRestored: () => {
        this.isContextLost = false;
        this.syncPauseState();
      },
    });
    this.svgFilter = new SvgPrismLensFilter();
    this.scheduler = new RafScheduler();
    this.fpsTracker = new FpsTracker<PrismPhase>();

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

  public getConfig(): OpticalPrismConfig {
    return { ...this.config };
  }

  public updateConfig(patch: Partial<OpticalPrismConfig>): void {
    this.config = { ...this.config, ...patch };
    if (patch.glass !== undefined && !this.scheduler.isRunning()) {
      this.activeGlass = patch.glass;
    }
    if (this.config.refraction <= 0.01 && this.appliedFilterId) {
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

  public setCallbacks(callbacks: OpticalPrismCallbacks): void {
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

  public getLastStats(): PrismFrameStats {
    return { ...this.lastStats };
  }

  /** Normalized progress at which `onSwap` fires (lens crest crossing the card center) */
  public getSwapPoint(): number {
    return SWAP_POINT;
  }

  /**
   * Enables the lens wipe for the next `trigger()`: `outgoing` layers (opaque snapshot of the
   * previous state, stacked above the live content) are shown ahead of the glass, `incoming`
   * layers behind it. Both get a per-frame CSS mask that follows the lens geometry.
   * Released automatically when the transition finishes or is cancelled.
   */
  public setWipeLayers(outgoing: HTMLElement[], incoming: HTMLElement[] = []): void {
    this.clearWipeLayers();
    for (const el of outgoing) {
      // Re-armed layers start unmasked (fully visible outgoing state)
      setMaskImage(el, null);
      this.wipeLayers.push(this.measureWipeLayer(el, 'outgoing'));
    }
    for (const el of incoming) this.wipeLayers.push(this.measureWipeLayer(el, 'incoming'));
  }

  /**
   * Ends the wipe: incoming layers are unmasked, outgoing layers stay fully masked out.
   * Never unmask an outgoing layer here: the owner (e.g. React) usually removes it a task
   * later, after the browser has painted, which would flash the old state for a frame.
   */
  public clearWipeLayers(): void {
    for (const layer of this.wipeLayers) {
      setMaskImage(layer.el, layer.role === 'outgoing' ? HIDDEN_MASK : null);
    }
    this.wipeLayers = [];
  }

  private measureWipeLayer(el: HTMLElement, role: WipeRole): WipeLayer {
    // offset* ignores the breathe transform, so the mask stays locked to layout coordinates
    let ox = 0;
    let oy = 0;
    let node: HTMLElement | null = el;
    while (node && node !== this.card) {
      ox += node.offsetLeft;
      oy += node.offsetTop;
      const parent = node.offsetParent as HTMLElement | null;
      if (parent && parent !== this.card) {
        ox += parent.clientLeft;
        oy += parent.clientTop;
      }
      node = parent;
    }
    if (node !== this.card) {
      const cr = this.card.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      ox = er.left - cr.left - this.card.clientLeft;
      oy = er.top - cr.top - this.card.clientTop;
    }
    return { el, role, ox, oy, w: el.offsetWidth, h: el.offsetHeight };
  }

  /** CSS mask for one wipe layer: `ahead` of the lens vs `behind` it, soft seam under the glass. */
  private wipeMask(lens: PrismLensGeometry, p: number, layer: WipeLayer): string {
    const behind = layer.role === 'outgoing' ? 'transparent' : '#000';
    const ahead = layer.role === 'outgoing' ? '#000' : 'transparent';
    const lx = lens.cx - layer.ox;
    const ly = lens.cy - layer.oy;
    const hw = Math.max(1, lens.halfWidth);

    if (lens.shape === 'bar') {
      // Straight seam through the crest, perpendicular to the sweep direction
      const deg = (Math.atan2(lens.dirX, -lens.dirY) * 180) / Math.PI;
      const len = Math.abs(layer.w * lens.dirX) + Math.abs(layer.h * lens.dirY);
      const s0 = (lx - layer.w / 2) * lens.dirX + (ly - layer.h / 2) * lens.dirY + len / 2;
      const f = WIPE_FEATHER * hw;
      return `linear-gradient(${deg.toFixed(2)}deg, ${behind} ${(s0 - f).toFixed(1)}px, ${ahead} ${(s0 + f).toFixed(1)}px)`;
    }

    if (lens.shape === 'dome') {
      // Arched seam y = apex + arch * xn^2, approximated by the top of a tall ellipse with
      // matching apex curvature (b / (2 A^2) = arch / halfW^2). Inside the ellipse = behind.
      const halfW = Math.max(1, this.cardWidth * 0.5);
      const arch = Math.max(0.5, lens.arch);
      const b = Math.max(this.cardWidth, this.cardHeight) * 4;
      const a = Math.sqrt((b * halfW * halfW) / (2 * arch));
      const f = WIPE_FEATHER * hw;
      const p0 = (1 - f / b) * 100;
      const p1 = (1 + f / b) * 100;
      return `radial-gradient(ellipse ${a.toFixed(1)}px ${b.toFixed(1)}px at ${lx.toFixed(1)}px ${(ly + b).toFixed(1)}px, ${behind} ${p0.toFixed(3)}%, ${ahead} ${p1.toFixed(3)}%)`;
    }

    // Orb: new state blooms inside the drop; seam rides the outer flank toward the rim
    const grow = smoothstep(0.05, 0.16, p);
    const rs = WIPE_ORB_SEAM * hw * grow;
    const f = WIPE_ORB_FEATHER * hw * grow;
    return `radial-gradient(circle at ${lx.toFixed(1)}px ${ly.toFixed(1)}px, ${behind} ${Math.max(0, rs - f).toFixed(1)}px, ${ahead} ${(rs + f).toFixed(1)}px)`;
  }

  private applyWipe(lens: PrismLensGeometry, p: number): void {
    for (const layer of this.wipeLayers) {
      setMaskImage(layer.el, this.wipeMask(lens, p, layer));
    }
  }

  private syncSize(): void {
    // client* ignores the breathe transform, so geometry stays stable mid-transition
    let w = this.card.clientWidth;
    let h = this.card.clientHeight;
    if (w <= 0 || h <= 0) {
      const rect = this.card.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
    }
    if (w <= 0 || h <= 0) return;
    this.cardWidth = w;
    this.cardHeight = h;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.renderer.resize(w, h, dpr);

    // Card -> content wrapper offset (bleed) so the SVG lens lands exactly under the WebGL glass
    let ox = 0;
    let oy = 0;
    if (this.content.offsetParent === this.card) {
      ox = -this.content.offsetLeft;
      oy = -this.content.offsetTop;
    } else {
      const cr = this.card.getBoundingClientRect();
      const tr = this.content.getBoundingClientRect();
      ox = cr.left - tr.left;
      oy = cr.top - tr.top;
    }
    const cw = this.content.clientWidth || w + Math.max(0, ox * 2);
    const ch = this.content.clientHeight || h + Math.max(0, oy * 2);
    this.svgFilter.setContentGeometry(ox, oy, cw, ch);

    if (this.autoDetectBg) {
      this.bgColor = resolveElementBgColor(this.content);
    }
    if (this.autoDetectRadius) {
      this.borderRadius = resolveElementBorderRadius(this.card, 26);
    }
  }

  private applyFilter(id: string): void {
    if (this.appliedFilterId === id) return;
    this.content.style.filter = `url(#${id})`;
    this.appliedFilterId = id;
  }

  private disableFilter(): void {
    if (!this.appliedFilterId) return;
    this.content.style.filter = '';
    this.appliedFilterId = null;
  }

  /**
   * Starts an Optical Prism lens sweep. `onSwap` fires while the lens crest crosses
   * the card center (max refraction + refocus micro-blur, p ≈ 0.44).
   */
  public trigger(glass: PrismGlass = this.config.glass, onSwap?: () => void): void {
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
    this.syncSize();
    this.activeGlass = glass;
    // Bake the lens map before the clock starts so frame #1 never stalls on canvas -> PNG
    prebakePrismLensMap(this.config.shape, glass === 'frosted');
    this.swapped = false;
    this.seedOffset = (this.seedOffset + 1.73) % 17.0;
    this.fpsTracker.reset();
    this.canvas.style.opacity = '1';
    // Lock wipe masks to the p = 0 state before the first paint (outgoing fully visible)
    if (this.wipeLayers.length > 0) {
      this.applyWipe(this.computeLens(0), 0);
    }

    this.scheduler.start(({ elapsedMs, deltaMs }) => {
      if (elapsedMs > 0) {
        this.fpsTracker.record(deltaMs);
      }

      const p = clamp(elapsedMs / Math.max(1, this.config.durationMs), 0, 1);

      if (!this.swapped && p >= SWAP_POINT) {
        this.swapped = true;
        this.onSwap?.();
      }

      this.applyFrame(p, elapsedMs / 1000 + this.seedOffset);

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

  /** Deterministically renders a single frame at `progress` (0..1), e.g. for storyboards. */
  public renderAt(progress: number, glass: PrismGlass = this.activeGlass): void {
    this.cancel();
    this.syncSize();
    if (!this.renderer.ensureReady()) return;
    const p = clamp(progress, 0, 1);
    this.activeGlass = glass;
    this.canvas.style.opacity = p > 0 && p < 1 ? '1' : '0';
    this.applyFrame(p, p * (this.config.durationMs / 1000) + 0.9);
  }

  private computePhase(p: number): PrismPhase {
    if (p <= 0 || p >= 1) return 'idle';
    if (p < 0.14) return 'enter';
    if (p < 0.72) return 'lens';
    return 'glint';
  }

  /** Computes the lens geometry (card DOM px) shared by WebGL and the SVG filter. */
  private computeLens(p: number): PrismLensGeometry {
    const W = this.cardWidth;
    const H = this.cardHeight;
    const shape = this.config.shape;
    const thickness = clamp(this.config.thickness, 0.18, 0.55);
    let hw = Math.max(8, thickness * H * 0.5);
    const T = clamp((p - TRAVEL_START) / (TRAVEL_END - TRAVEL_START), 0, 1);
    const travel = glide(T);

    if (shape === 'bar') {
      // Diagonal prism sweeping bottom-left -> top-right
      const dirX = SQRT1_2;
      const dirY = -SQRT1_2;
      const extent = (W + H) * 0.5 * SQRT1_2;
      // The baked diagonal map must span the whole card chord: on extreme aspect ratios
      // gently widen the glass instead of letting the band end inside the card.
      const minHw = extent / (1 / (BAR_HALF_FRAC * Math.SQRT2) - 1) + 1;
      hw = Math.max(hw, minHw);
      const reach = extent + hw * 1.2 + 4;
      const x = -reach + 2 * reach * travel;
      const presence = smoothstep(0.03, 0.12, p) * (1 - smoothstep(0.8, 0.88, p));
      return {
        shape,
        cx: W * 0.5 + dirX * x,
        cy: H * 0.5 + dirY * x,
        dirX,
        dirY,
        halfWidth: hw,
        arch: 0,
        presence,
      };
    }

    if (shape === 'dome') {
      // Arched wave-lens rising bottom -> top; apex leads, flanks lag behind by `arch`
      const arch = DOME_ARCH_UNITS * hw;
      const centerApex = H * 0.5 - arch * 0.4;
      const reach = Math.max(H + hw - centerApex, centerApex + arch + hw) + 6;
      const apex = centerApex + reach - 2 * reach * travel;
      const presence = smoothstep(0.03, 0.12, p) * (1 - smoothstep(0.8, 0.88, p));
      return {
        shape,
        cx: W * 0.5,
        cy: apex,
        dirX: 0,
        dirY: -1,
        halfWidth: hw,
        arch,
        presence,
      };
    }

    // Orb: a spherical drop-loupe swells at the center, then spreads its rim past the frame
    const rPeak = hw * 1.25;
    const rEnd = (0.5 * Math.hypot(W, H)) / 0.72;
    let radius: number;
    if (p <= SWAP_POINT) {
      const t = clamp((p - 0.05) / (SWAP_POINT - 0.05), 0, 1);
      radius = rPeak * (0.12 + 0.88 * easeOutCubic(t));
    } else {
      const t = clamp((p - SWAP_POINT) / (0.84 - SWAP_POINT), 0, 1);
      radius = rPeak + (rEnd - rPeak) * easeInOutSine(t);
    }
    const presence = smoothstep(0.05, 0.16, p) * (1 - smoothstep(0.6, 0.84, p));
    return {
      shape,
      cx: W * 0.5,
      cy: H * 0.5,
      dirX: 0,
      dirY: -1,
      halfWidth: radius,
      arch: 0,
      presence,
    };
  }

  private applyFrame(p: number, timeSec: number): void {
    const wipe = this.wipeLayers.length > 0;
    // Wipe mode has no single swap moment, so the swap pulse / dip / refocus blur are off
    const swapPulse = wipe ? 0 : Math.exp(-Math.pow((p - SWAP_POINT) / 0.04, 2));

    // 1. Tactile "inhale" while the glass enters, gentle release as it glides
    if (this.config.breathe && p > 0 && p < 0.7) {
      const inhale = Math.exp(-Math.pow((p - 0.085) / 0.06, 2));
      const release = Math.exp(-Math.pow((p - 0.3) / 0.11, 2));
      const scale = 1 - inhale * 0.01 + release * 0.0025;
      this.card.style.transform = `scale(${scale.toFixed(4)})`;
    } else if (this.card.style.transform !== '') {
      this.card.style.transform = '';
    }

    // 2. Short soft dip exactly at the DOM swap (beneath max refraction + micro-blur)
    if (!wipe && p > SWAP_POINT - 0.09 && p < SWAP_POINT + 0.09) {
      const dip = Math.exp(-Math.pow((p - SWAP_POINT) / 0.024, 2));
      this.content.style.opacity = (1 - dip * 0.3).toFixed(3);
    } else if (this.content.style.opacity !== '') {
      this.content.style.opacity = '';
    }

    const lens = this.computeLens(p);

    // 2b. Lens wipe: outgoing ahead of the glass, incoming behind it
    if (wipe) {
      this.applyWipe(lens, p);
    }

    // 3. WebGL2 translucent glass, caustics, contact shadow and border glint
    const glintT = clamp((p - 0.62) / 0.34, 0, 1);
    const glintEnvelope = smoothstep(0.6, 0.67, p) * (1 - smoothstep(0.86, 1.0, p));
    const glintOrigin: readonly [number, number] =
      lens.shape === 'bar' ? [1, -1] : lens.shape === 'dome' ? [0, -1] : [1, 0];

    this.renderer.render({
      progress: p,
      time: timeSec,
      glass: this.activeGlass,
      lens,
      refraction: this.config.refraction,
      dispersion: this.config.dispersion,
      borderGlint: clamp(this.config.borderGlint, 0, 1),
      glintTravel: p >= 0.6 ? 1 - Math.pow(1 - glintT, 2) : -1,
      glintEnvelope,
      glintOrigin,
      glintMirror: lens.shape === 'orb',
      swapPulse,
      bgColor: this.bgColor,
      borderRadius: this.borderRadius,
    });

    // 4. Live DOM convex lens refraction riding exactly under the WebGL glass
    const refraction = clamp(this.config.refraction, 0, 2);
    const strength = lens.presence * refraction;
    if (refraction > 0.01 && strength > 0.01) {
      const hw = Math.max(1, lens.halfWidth);
      // Orb: magnification is anchored to the peak drop size, so it relaxes as the rim spreads
      const orbPeak = clamp(this.config.thickness, 0.18, 0.55) * this.cardHeight * 0.5 * 1.25;
      const magnifierBase = lens.shape === 'orb' ? Math.min(hw, orbPeak) : hw;
      const rawScale = 0.2 * magnifierBase * strength * (1 + 0.12 * swapPulse);
      // Never fold the image: keep center magnification well below the flip point
      const scale = Math.min(rawScale, 0.42 * hw);
      // Swap refocus: whole-card micro-blur peaking at ~1.1px right at onSwap
      const lensBlur = 1.1 * swapPulse * lens.presence;
      const id = this.svgFilter.update({
        lens,
        cardWidth: this.cardWidth,
        cardHeight: this.cardHeight,
        scale,
        dispersion: this.config.dispersion,
        lensBlur,
        frosted: this.activeGlass === 'frosted',
      });
      if (id) {
        this.applyFilter(id);
      } else {
        this.disableFilter();
      }
    } else {
      this.disableFilter();
    }
  }

  private finish(): void {
    this.clearWipeLayers();
    this.disableFilter();
    this.card.style.transform = '';
    this.content.style.opacity = '';
    this.renderer.clear();
    this.canvas.style.opacity = '0';

    const finalStats: PrismFrameStats = {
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
    this.clearWipeLayers();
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
 * Framework-agnostic factory for creating an Optical Prism (liquid-glass lens sweep) controller.
 */
export function createOpticalPrism(options: OpticalPrismOptions): OpticalPrismController {
  return new OpticalPrismController(options);
}
