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
import { SpectralCanvasRenderer, type SpectralWaveGeometry } from './shader.js';
import {
  prebakeSpectralWaveMap,
  SvgSpectralWaveFilter,
  WAVE_ARCH_UNITS,
} from './svgFilter.js';
import {
  DEFAULT_SPECTRAL_CONFIG,
  type SpectralFrameStats,
  type SpectralOrigin,
  type SpectralPalette,
  type SpectralPhase,
  type SpectralWaveCallbacks,
  type SpectralWaveConfig,
  type SpectralWaveOptions,
} from './types.js';

/** Wave starts surging after the quick origin gather impulse */
const TRAVEL_START = 0.08;
/** Wave dome finishes sweeping past the far border while its edge wake continues to decay */
const TRAVEL_END = 0.64;
/** DOM swap fires at peak dome coverage + creamy localized blur (fully masks the swap) */
const SWAP_POINT = 0.40;
/** Max frame dt integrated per normal tick (10 FPS floor; avoids slow-mo on mobile while preventing tab-switch jumps) */
const MAX_FRAME_DT_MS = 100;
/** Tighter dt clamp used ONLY on the single tick after `onSwap` so a React commit never teleports the wave */
const MAX_SWAP_FRAME_DT_MS = 34;

/**
 * Wave wipe: the spectral dome itself is the old -> new boundary. Outgoing layers stay
 * visible ahead of the crest, incoming layers behind it, with a soft seam riding under the
 * crest glow and the localized blur core.
 */
/** Seam lag behind the crest, in band widths (centers it on the blur core, -0.58..+0.42) */
const WIPE_SEAM_LAG = 0.08;
/** Seam crossfade half-width, in band widths (covers the shader's ±0.3 bw crest ripple) */
const WIPE_FEATHER = 0.3;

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
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Elastic surge curve for the liquid dome:
 * gathers momentum out of the origin impulse, surges powerfully through the center
 * (the "boom"), then decelerates smoothly as it pours into the far rounded corners.
 */
function surgeCurve(t: number): number {
  const c = clamp(t, 0, 1);
  // Smooth S-curve with energetic mid-acceleration and silky deceleration into the far edge
  const inOut = c < 0.45
    ? Math.pow(c / 0.45, 1.75) * 0.42
    : 0.42 + (1 - Math.pow(1 - (c - 0.45) / 0.55, 2.3)) * 0.58;
  return clamp(inOut, 0, 1);
}

function createOverlayCanvas(card: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.zIndex = '3';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.pointerEvents = 'none';
  canvas.style.opacity = '0';
  card.appendChild(canvas);
  return canvas;
}

function createBlurOverlay(card: HTMLElement, beforeNode: Node): HTMLDivElement {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('data-spectral-blur', 'wave');
  el.style.position = 'absolute';
  el.style.top = '0';
  el.style.left = '0';
  el.style.width = '100%';
  el.style.height = '100%';
  el.style.zIndex = '2';
  el.style.pointerEvents = 'none';
  el.style.borderRadius = 'inherit';
  el.style.display = 'none';
  el.style.willChange = 'transform';
  if (beforeNode.parentNode === card) {
    card.insertBefore(el, beforeNode);
  } else {
    card.appendChild(el);
  }
  return el;
}

interface StaticBandMaskInfo {
  key: string;
  bandW: number;
  bandH: number;
  offsetX: number;
  offsetY: number;
  mask: string;
}

/**
 * Builds a single 7-stop Gaussian-feathered curved radial-gradient mask synchronized to
 * the organic liquid dome. Expands briefly at `swapPulse` so the DOM swap happens
 * completely concealed inside creamy localized optical blur.
 */
function buildWaveBlurMask(
  wave: SpectralWaveGeometry,
  cardW: number,
  cardH: number,
  swapPulse: number,
  originShiftX = 0,
  originShiftY = 0
): string {
  const bw = Math.max(24, wave.bandWidth);
  // Smoothly blooms slightly wider right at the swap peak, then tightens as the wave clears
  const expand = 1 + 0.68 * swapPulse;
  const aheadOuter = bw * 1.85 * expand;
  const aheadMid = bw * 1.05 * expand;
  const aheadCore = bw * 0.42 * expand;
  const backCore = bw * 0.58 * expand;
  const backMid = bw * 1.25 * expand;
  const backOuter = bw * 2.15 * expand;

  if (wave.origin === 'center') {
    const r = Math.max(0, wave.radius);
    const r0 = Math.max(0, r - backOuter);
    const r1 = Math.max(0, r - backMid);
    const r2 = Math.max(0, r - backCore);
    const r3 = r + aheadCore;
    const r4 = r + aheadMid;
    const r5 = r + aheadOuter;
    return `radial-gradient(circle at ${Math.round(wave.cx - originShiftX)}px ${Math.round(wave.cy - originShiftY)}px, transparent ${Math.round(r0)}px, rgba(0,0,0,0.22) ${Math.round(r1)}px, rgba(0,0,0,0.88) ${Math.round(r2)}px, #000 ${Math.round(r3)}px, rgba(0,0,0,0.38) ${Math.round(r4)}px, transparent ${Math.round(r5)}px)`;
  }

  if (wave.origin === 'bottom' || wave.origin === 'top') {
    const domeR = clamp(Math.max(wave.arch * 5.2, cardH * 0.62), cardH * 0.55, cardH * 1.45);
    const rxBase = cardW * 0.96;
    const maxR = domeR + aheadOuter;
    const scaleX = (rxBase / domeR) * maxR;
    const anchorY = wave.origin === 'bottom' ? wave.cy + domeR : wave.cy - domeR;

    const p0 = clamp(((domeR - backOuter) / maxR) * 100, 0, 99.0);
    const p1 = clamp(((domeR - backMid) / maxR) * 100, p0 + 0.2, 99.2);
    const p2 = clamp(((domeR - backCore) / maxR) * 100, p1 + 0.2, 99.4);
    const p3 = clamp(((domeR + aheadCore) / maxR) * 100, p2 + 0.2, 99.6);
    const p4 = clamp(((domeR + aheadMid) / maxR) * 100, p3 + 0.2, 99.8);
    return `radial-gradient(${Math.round(scaleX)}px ${Math.round(maxR)}px at ${Math.round(wave.cx - originShiftX)}px ${Math.round(anchorY - originShiftY)}px, transparent ${p0.toFixed(1)}%, rgba(0,0,0,0.22) ${p1.toFixed(1)}%, rgba(0,0,0,0.9) ${p2.toFixed(1)}%, #000 ${p3.toFixed(1)}%, rgba(0,0,0,0.38) ${p4.toFixed(1)}%, transparent 100%)`;
  }

  // 'left' -> curved vertical dome sweeping left -> right
  const domeR = clamp(Math.max(wave.arch * 5.2, cardW * 0.62), cardW * 0.55, cardW * 1.45);
  const ryBase = cardH * 0.96;
  const maxR = domeR + aheadOuter;
  const scaleY = (ryBase / domeR) * maxR;
  const anchorX = wave.cx - domeR;

  const p0 = clamp(((domeR - backOuter) / maxR) * 100, 0, 99.0);
  const p1 = clamp(((domeR - backMid) / maxR) * 100, p0 + 0.2, 99.2);
  const p2 = clamp(((domeR - backCore) / maxR) * 100, p1 + 0.2, 99.4);
  const p3 = clamp(((domeR + aheadCore) / maxR) * 100, p2 + 0.2, 99.6);
  const p4 = clamp(((domeR + aheadMid) / maxR) * 100, p3 + 0.2, 99.8);
  return `radial-gradient(${Math.round(maxR)}px ${Math.round(scaleY)}px at ${Math.round(anchorX - originShiftX)}px ${Math.round(wave.cy - originShiftY)}px, transparent ${p0.toFixed(1)}%, rgba(0,0,0,0.22) ${p1.toFixed(1)}%, rgba(0,0,0,0.9) ${p2.toFixed(1)}%, #000 ${p3.toFixed(1)}%, rgba(0,0,0,0.38) ${p4.toFixed(1)}%, transparent 100%)`;
}

/**
 * Computes a static-mask band box for directional wipe sweeps (swapPulse === 0).
 * Because the gradient shape never changes across the sweep, the mask bitmap is
 * rasterized ONCE and simply translated each frame via GPU `translate3d`.
 */
function buildStaticDirectionalBandMask(
  wave: SpectralWaveGeometry,
  cardW: number,
  cardH: number
): StaticBandMaskInfo {
  const bw = Math.max(24, wave.bandWidth);
  const aheadOuter = bw * 1.85;
  const aheadMid = bw * 1.05;
  const aheadCore = bw * 0.42;
  const backCore = bw * 0.58;
  const backMid = bw * 1.25;
  const backOuter = bw * 2.15;
  const key = `${wave.origin}:${Math.round(cardW)}:${Math.round(cardH)}:${bw.toFixed(1)}:${wave.arch.toFixed(1)}`;

  if (wave.origin === 'bottom' || wave.origin === 'top') {
    const domeR = clamp(Math.max(wave.arch * 5.2, cardH * 0.62), cardH * 0.55, cardH * 1.45);
    const rxBase = cardW * 0.96;
    const maxR = domeR + aheadOuter;
    const scaleX = (rxBase / domeR) * maxR;
    const innerR = Math.max(0, domeR - backOuter);
    const innerRx = (rxBase / domeR) * innerR;
    const halfW = cardW * 0.5;
    const innerEdgeY =
      innerRx > halfW ? innerR * Math.sqrt(Math.max(0, 1 - Math.pow(halfW / innerRx, 2))) : 0;

    const p0 = clamp(((domeR - backOuter) / maxR) * 100, 0, 99.0);
    const p1 = clamp(((domeR - backMid) / maxR) * 100, p0 + 0.2, 99.2);
    const p2 = clamp(((domeR - backCore) / maxR) * 100, p1 + 0.2, 99.4);
    const p3 = clamp(((domeR + aheadCore) / maxR) * 100, p2 + 0.2, 99.6);
    const p4 = clamp(((domeR + aheadMid) / maxR) * 100, p3 + 0.2, 99.8);

    const offsetY = wave.origin === 'bottom' ? -aheadOuter - 2 : -(domeR - innerEdgeY) - 2;
    const bandH = Math.ceil(aheadOuter + (domeR - innerEdgeY) + 4);
    const localAnchorY = (wave.origin === 'bottom' ? domeR : -domeR) - offsetY;

    const mask = `radial-gradient(${Math.round(scaleX)}px ${Math.round(maxR)}px at ${Math.round(wave.cx)}px ${Math.round(localAnchorY)}px, transparent ${p0.toFixed(1)}%, rgba(0,0,0,0.22) ${p1.toFixed(1)}%, rgba(0,0,0,0.9) ${p2.toFixed(1)}%, #000 ${p3.toFixed(1)}%, rgba(0,0,0,0.38) ${p4.toFixed(1)}%, transparent 100%)`;
    return { key, bandW: Math.ceil(cardW), bandH, offsetX: 0, offsetY, mask };
  }

  // 'left'
  const domeR = clamp(Math.max(wave.arch * 5.2, cardW * 0.62), cardW * 0.55, cardW * 1.45);
  const ryBase = cardH * 0.96;
  const maxR = domeR + aheadOuter;
  const scaleY = (ryBase / domeR) * maxR;
  const innerR = Math.max(0, domeR - backOuter);
  const innerRy = (ryBase / domeR) * innerR;
  const halfH = cardH * 0.5;
  const innerEdgeX =
    innerRy > halfH ? innerR * Math.sqrt(Math.max(0, 1 - Math.pow(halfH / innerRy, 2))) : 0;

  const p0 = clamp(((domeR - backOuter) / maxR) * 100, 0, 99.0);
  const p1 = clamp(((domeR - backMid) / maxR) * 100, p0 + 0.2, 99.2);
  const p2 = clamp(((domeR - backCore) / maxR) * 100, p1 + 0.2, 99.4);
  const p3 = clamp(((domeR + aheadCore) / maxR) * 100, p2 + 0.2, 99.6);
  const p4 = clamp(((domeR + aheadMid) / maxR) * 100, p3 + 0.2, 99.8);

  const offsetX = -(domeR - innerEdgeX) - 2;
  const bandW = Math.ceil(aheadOuter + (domeR - innerEdgeX) + 4);
  const localAnchorX = -domeR - offsetX;

  const mask = `radial-gradient(${Math.round(maxR)}px ${Math.round(scaleY)}px at ${Math.round(localAnchorX)}px ${Math.round(wave.cy)}px, transparent ${p0.toFixed(1)}%, rgba(0,0,0,0.22) ${p1.toFixed(1)}%, rgba(0,0,0,0.9) ${p2.toFixed(1)}%, #000 ${p3.toFixed(1)}%, rgba(0,0,0,0.38) ${p4.toFixed(1)}%, transparent 100%)`;
  return { key, bandW, bandH: Math.ceil(cardH), offsetX, offsetY: 0, mask };
}

export class SpectralWaveController {
  private card: HTMLElement;
  private content: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ownsCanvas: boolean;
  private blurEl: HTMLDivElement;
  private bgColor: Rgb01;
  private borderRadius: number;
  private autoDetectBg: boolean;
  private autoDetectRadius: boolean;
  private config: SpectralWaveConfig;
  private onSwap?: () => void;
  private onStats?: (stats: SpectralFrameStats) => void;
  private onComplete?: (summary: SpectralFrameStats) => void;

  private renderer: SpectralCanvasRenderer;
  private svgFilter: SvgSpectralWaveFilter;
  private scheduler: RafScheduler;
  private fpsTracker: FpsTracker<SpectralPhase>;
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
  private activePalette: SpectralPalette;
  private reducedMotionOverride: boolean | null = null;
  private wipeLayers: WipeLayer[] = [];
  private seedOffset = 0.7;
  private blurVisible = false;
  private blurFilterStr = '';
  private blurMaskStr = '';
  private blurOpacityStr = '';
  private blurWidthStr = '';
  private blurHeightStr = '';
  private blurTransformStr = '';
  private blurBorderRadius = true;
  private staticBandCache: StaticBandMaskInfo | null = null;
  private lastProgress = 0;
  private lastDeltaMs = 16.67;
  private lastStats: SpectralFrameStats = {
    phase: 'idle',
    progress: 0,
    currentFps: 0,
    avgFps: 0,
    minFps: 0,
    p95FrameMs: 0,
    frameCount: 0,
    droppedFrames: 0,
  };

  constructor(options: SpectralWaveOptions) {
    this.card = options.card;
    this.content = options.content;
    if (options.canvas) {
      this.canvas = options.canvas;
      this.ownsCanvas = false;
    } else {
      this.canvas = createOverlayCanvas(this.card);
      this.ownsCanvas = true;
    }

    // Single lightweight GPU masked backdrop-filter layer directly beneath the WebGL2 canvas
    this.blurEl = createBlurOverlay(this.card, this.canvas);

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
      ...DEFAULT_SPECTRAL_CONFIG,
      ...(options.palette !== undefined ? { palette: options.palette } : {}),
      ...(options.origin !== undefined ? { origin: options.origin } : {}),
      ...(options.originPoint !== undefined ? { originPoint: options.originPoint } : {}),
      ...(options.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
      ...(options.intensity !== undefined ? { intensity: options.intensity } : {}),
      ...(options.dispersion !== undefined ? { dispersion: options.dispersion } : {}),
      ...(options.blur !== undefined ? { blur: options.blur } : {}),
      ...(options.sparkles !== undefined ? { sparkles: options.sparkles } : {}),
      ...(options.rimGlow !== undefined ? { rimGlow: options.rimGlow } : {}),
      ...(options.breathe !== undefined ? { breathe: options.breathe } : {}),
    };
    this.activePalette = this.config.palette;

    this.renderer = new SpectralCanvasRenderer(this.canvas, {
      onContextLost: () => {
        this.isContextLost = true;
        this.syncPauseState();
      },
      onContextRestored: () => {
        this.isContextLost = false;
        this.syncPauseState();
      },
    });
    this.svgFilter = new SvgSpectralWaveFilter();
    this.scheduler = new RafScheduler();
    this.fpsTracker = new FpsTracker<SpectralPhase>();

    // Warm the displacement map cache up-front so the very first click never hitches
    prebakeSpectralWaveMap(this.config.origin);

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

  public getConfig(): SpectralWaveConfig {
    return { ...this.config };
  }

  public updateConfig(patch: Partial<SpectralWaveConfig>): void {
    this.config = { ...this.config, ...patch };
    if (patch.palette !== undefined && !this.scheduler.isRunning()) {
      this.activePalette = patch.palette;
    }
    if (patch.origin !== undefined) {
      prebakeSpectralWaveMap(patch.origin);
    }
    if (this.config.blur <= 0.01) {
      this.clearBlurLayer();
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

  public setCallbacks(callbacks: SpectralWaveCallbacks): void {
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

  public getLastStats(): SpectralFrameStats {
    if (this.scheduler.isRunning() && !this.onStats) {
      this.lastStats = this.fpsTracker.snapshot(
        this.computePhase(this.lastProgress),
        this.lastProgress,
        this.lastDeltaMs || 16.67
      );
    }
    return { ...this.lastStats };
  }

  /** Normalized progress at which `onSwap` fires (peak dome + localized blur) */
  public getSwapPoint(): number {
    return SWAP_POINT;
  }

  /**
   * Enables the wave wipe for the next `trigger()`: `outgoing` layers (opaque snapshot of the
   * previous state, stacked above the live content) are shown ahead of the wave crest,
   * `incoming` layers behind it. Both get a per-frame CSS mask that follows the dome geometry.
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
    return { el, role, ox, oy };
  }

  /**
   * CSS mask for one wipe layer: `ahead` of the crest vs `behind` it, soft seam under the crest.
   * Mirrors the shader's wave front (minus its small ripple, which the feather absorbs):
   *   bottom: y = cy + arch * xn^2   top: y = cy - arch * xn^2   left: x = cx - arch * yn^2
   *   center: circle of `radius` around (cx, cy)
   */
  private wipeMask(wave: SpectralWaveGeometry, p: number, layer: WipeLayer): string {
    const behind = layer.role === 'outgoing' ? 'transparent' : '#000';
    const ahead = layer.role === 'outgoing' ? '#000' : 'transparent';
    const bw = Math.max(1, wave.bandWidth);
    const lag = WIPE_SEAM_LAG * bw;
    const f = WIPE_FEATHER * bw;
    const lx = wave.cx - layer.ox;
    const ly = wave.cy - layer.oy;

    if (wave.origin === 'center') {
      // The ring launches from a 6px seed: grow the seam in with the travel so no dot of
      // the new state shows through the origin impulse glow
      const grow = smoothstep(TRAVEL_START, TRAVEL_START + 0.07, p);
      const rs = Math.max(0, wave.radius - lag) * grow;
      const rf = f * grow;
      return `radial-gradient(circle at ${lx.toFixed(1)}px ${ly.toFixed(1)}px, ${behind} ${Math.max(0, rs - rf).toFixed(1)}px, ${ahead} ${(rs + rf).toFixed(1)}px)`;
    }

    // Parabolic dome front approximated by the near end of a tall ellipse with matching apex
    // curvature (b / (2 A^2) = arch / half^2). Inside the ellipse = behind the crest.
    const arch = Math.max(0.5, wave.arch);
    const b = Math.max(this.cardWidth, this.cardHeight) * 4;
    const p0 = (1 - f / b) * 100;
    const p1 = (1 + f / b) * 100;

    if (wave.origin === 'left') {
      const halfH = Math.max(1, this.cardHeight * 0.5);
      const a = halfH * Math.sqrt(b / (2 * arch));
      const apexX = lx - lag;
      return `radial-gradient(ellipse ${b.toFixed(1)}px ${a.toFixed(1)}px at ${(apexX - b).toFixed(1)}px ${ly.toFixed(1)}px, ${behind} ${p0.toFixed(3)}%, ${ahead} ${p1.toFixed(3)}%)`;
    }

    const halfW = Math.max(1, this.cardWidth * 0.5);
    const a = halfW * Math.sqrt(b / (2 * arch));
    // bottom: behind = below the apex; top: behind = above it
    const dir = wave.origin === 'bottom' ? 1 : -1;
    const apexY = ly + dir * lag;
    return `radial-gradient(ellipse ${a.toFixed(1)}px ${b.toFixed(1)}px at ${lx.toFixed(1)}px ${(apexY + dir * b).toFixed(1)}px, ${behind} ${p0.toFixed(3)}%, ${ahead} ${p1.toFixed(3)}%)`;
  }

  private applyWipe(wave: SpectralWaveGeometry, p: number): void {
    for (const layer of this.wipeLayers) {
      setMaskImage(layer.el, this.wipeMask(wave, p, layer));
    }
  }

  private syncSize(): void {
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

    // Card -> content wrapper bleed offset so SVG refraction matches WebGL2 & blur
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
    this.staticBandCache = null;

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

  private clearBlurLayer(): void {
    if (!this.blurVisible) return;
    const el = this.blurEl;
    el.style.display = 'none';
    el.style.backdropFilter = '';
    el.style.setProperty('-webkit-backdrop-filter', '');
    el.style.maskImage = '';
    el.style.setProperty('-webkit-mask-image', '');
    el.style.opacity = '0';
    el.style.transform = '';
    this.blurVisible = false;
    this.blurFilterStr = '';
    this.blurMaskStr = '';
    this.blurOpacityStr = '';
    this.blurTransformStr = '';
  }

  private updateBlurLayer(
    wave: SpectralWaveGeometry,
    blurPx: number,
    opacity: number,
    swapPulse: number
  ): void {
    if (blurPx <= 0.1 || opacity <= 0.01) {
      this.clearBlurLayer();
      return;
    }

    const el = this.blurEl;
    const cardW = this.cardWidth;
    const cardH = this.cardHeight;
    let widthStr = '100%';
    let heightStr = '100%';
    let transformStr = '';
    let maskStr = '';
    let useBorderRadius = true;

    if (swapPulse < 0.001 && wave.origin !== 'center') {
      // Static-mask directional band: rasterize the gradient mask ONCE, move via GPU translate3d
      const bw = Math.max(24, wave.bandWidth);
      const cacheKey = `${wave.origin}:${Math.round(cardW)}:${Math.round(cardH)}:${bw.toFixed(1)}:${wave.arch.toFixed(1)}`;
      if (!this.staticBandCache || this.staticBandCache.key !== cacheKey) {
        this.staticBandCache = buildStaticDirectionalBandMask(wave, cardW, cardH);
      }
      const band = this.staticBandCache;
      const tx = wave.origin === 'left' ? Math.round((wave.cx + band.offsetX) * 2) / 2 : 0;
      const ty = wave.origin === 'left' ? 0 : Math.round((wave.cy + band.offsetY) * 2) / 2;

      if (tx >= cardW || tx + band.bandW <= 0 || ty >= cardH || ty + band.bandH <= 0) {
        this.clearBlurLayer();
        return;
      }

      widthStr = `${band.bandW}px`;
      heightStr = `${band.bandH}px`;
      transformStr = `translate3d(${tx}px, ${ty}px, 0)`;
      maskStr = band.mask;
      useBorderRadius = false;
    } else if (wave.origin === 'center') {
      // Clamp backdrop-filter box to the expanding ring's intersection with the card
      const bw = Math.max(24, wave.bandWidth);
      const expand = 1 + 0.68 * swapPulse;
      const r5 = Math.max(0, wave.radius) + bw * 1.85 * expand;
      const x0 = Math.max(0, Math.floor(wave.cx - r5 - 2));
      const y0 = Math.max(0, Math.floor(wave.cy - r5 - 2));
      const x1 = Math.min(Math.ceil(cardW), Math.ceil(wave.cx + r5 + 2));
      const y1 = Math.min(Math.ceil(cardH), Math.ceil(wave.cy + r5 + 2));
      const rw = x1 - x0;
      const rh = y1 - y0;
      if (rw <= 0 || rh <= 0) {
        this.clearBlurLayer();
        return;
      }
      widthStr = `${rw}px`;
      heightStr = `${rh}px`;
      transformStr = `translate3d(${x0}px, ${y0}px, 0)`;
      maskStr = buildWaveBlurMask(wave, cardW, cardH, swapPulse, x0, y0);
      useBorderRadius = false;
    } else {
      maskStr = buildWaveBlurMask(wave, cardW, cardH, swapPulse);
    }

    // Quantize blur to 0.5px to cut blur-kernel reallocations while staying visually smooth
    const qBlur = Math.round(blurPx * 2) / 2;
    const filterStr = `blur(${qBlur}px)`;
    const opacityStr = clamp(opacity, 0, 1).toFixed(2);

    if (!this.blurVisible) {
      el.style.display = 'block';
      this.blurVisible = true;
    }
    if (this.blurWidthStr !== widthStr) {
      el.style.width = widthStr;
      this.blurWidthStr = widthStr;
    }
    if (this.blurHeightStr !== heightStr) {
      el.style.height = heightStr;
      this.blurHeightStr = heightStr;
    }
    if (this.blurBorderRadius !== useBorderRadius) {
      el.style.borderRadius = useBorderRadius ? 'inherit' : '';
      this.blurBorderRadius = useBorderRadius;
    }
    if (this.blurTransformStr !== transformStr) {
      el.style.transform = transformStr;
      this.blurTransformStr = transformStr;
    }
    if (this.blurFilterStr !== filterStr) {
      el.style.backdropFilter = filterStr;
      el.style.setProperty('-webkit-backdrop-filter', filterStr);
      this.blurFilterStr = filterStr;
    }
    if (this.blurMaskStr !== maskStr) {
      el.style.maskImage = maskStr;
      el.style.setProperty('-webkit-mask-image', maskStr);
      this.blurMaskStr = maskStr;
    }
    if (this.blurOpacityStr !== opacityStr) {
      el.style.opacity = opacityStr;
      this.blurOpacityStr = opacityStr;
    }
  }

  private clearTransforms(): void {
    if (this.card.style.transform !== '') {
      this.card.style.transform = '';
    }
    if (this.content.style.transform !== '') {
      this.content.style.transform = '';
    }
    if (this.content.style.opacity !== '') {
      this.content.style.opacity = '';
    }
  }

  /**
   * Starts a Spectral Wave transition with dt-clamped smooth progression so a React
   * DOM swap at `onSwap` never causes the animation to jump over its middle frames.
   */
  public trigger(
    palette: SpectralPalette = this.config.palette,
    onSwap?: () => void
  ): void {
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
    this.activePalette = palette;
    prebakeSpectralWaveMap(this.config.origin);
    this.swapped = false;
    this.seedOffset = (this.seedOffset + 1.618) % 19.0;
    this.fpsTracker.reset();
    this.canvas.style.opacity = '1';
    // Lock wipe masks to the p = 0 state before the first paint (outgoing fully visible)
    if (this.wipeLayers.length > 0) {
      this.applyWipe(this.computeWave(0), 0);
    }

    // Virtual dt-clamped clock: tight clamp only right after DOM swap commit so a React
    // spike never skips the middle of the wave, while normal frames run at true wall-clock speed.
    let animElapsedMs = 0;
    let firstFrame = true;
    let clampNextTick = false;

    this.scheduler.start(({ deltaMs }) => {
      if (firstFrame) {
        firstFrame = false;
      } else {
        this.fpsTracker.record(deltaMs);
        const dtCap = clampNextTick ? MAX_SWAP_FRAME_DT_MS : MAX_FRAME_DT_MS;
        clampNextTick = false;
        animElapsedMs += Math.min(Math.max(deltaMs, 0), dtCap);
      }

      const duration = Math.max(1, this.config.durationMs);
      const p = clamp(animElapsedMs / duration, 0, 1);
      this.lastProgress = p;
      this.lastDeltaMs = deltaMs || 16.67;

      if (!this.swapped && p >= SWAP_POINT) {
        this.swapped = true;
        clampNextTick = true;
        this.onSwap?.();
      }

      this.applyFrame(p, animElapsedMs / 1000 + this.seedOffset);

      if (this.onStats) {
        const stats = this.fpsTracker.snapshot(this.computePhase(p), p, this.lastDeltaMs);
        this.lastStats = stats;
        this.onStats(stats);
      }

      if (p < 1) {
        return true;
      }

      this.finish();
      return false;
    });
    this.syncPauseState();
  }

  /** Deterministically renders a single frame at `progress` (0..1) for inspection. */
  public renderAt(
    progress: number,
    palette: SpectralPalette = this.activePalette
  ): void {
    this.cancel();
    this.syncSize();
    if (!this.renderer.ensureReady()) return;
    const p = clamp(progress, 0, 1);
    this.activePalette = palette;
    this.canvas.style.opacity = p > 0 && p < 1 ? '1' : '0';
    this.applyFrame(p, p * (this.config.durationMs / 1000) + 1.1);
  }

  private computePhase(p: number): SpectralPhase {
    if (p <= 0 || p >= 1) return 'idle';
    if (p < 0.22) return 'impulse';
    if (p < 0.64) return 'sweep';
    return 'rim';
  }

  private computeWave(p: number): SpectralWaveGeometry {
    const W = this.cardWidth;
    const H = this.cardHeight;
    const origin: SpectralOrigin = this.config.origin;

    const rawT = clamp((p - TRAVEL_START) / (TRAVEL_END - TRAVEL_START), 0, 1);
    const travel = surgeCurve(rawT);

    // Continuous monotonic wave coordinate along the card axis:
    //   -0.25 at start -> 0.0 at launch edge -> 1.0 at far edge -> 2.45 at finish
    // Keeps increasing smoothly after the dome exits so per-pixel edge wakes decay
    // naturally in the exact chronological order the wave passed each border point.
    const postTail = Math.max(0, (p - TRAVEL_END) / (1 - TRAVEL_END));
    const waveCoord = -0.25 + travel * 1.48 + postTail * 1.22;

    const presence =
      smoothstep(0.05, 0.19, p) * (1 - smoothstep(0.56, 0.72, p));

    if (origin === 'bottom') {
      const bandWidth = clamp(H * 0.23, 52, 118);
      const arch = bandWidth * WAVE_ARCH_UNITS;
      const startY = H + bandWidth * 0.95;
      const endY = -(bandWidth * 1.35 + arch);
      const cy = startY + (endY - startY) * travel;
      return {
        origin,
        cx: W * 0.5,
        cy,
        radius: 0,
        bandWidth,
        arch,
        presence,
        waveCoord,
      };
    }

    if (origin === 'top') {
      const bandWidth = clamp(H * 0.23, 52, 118);
      const arch = bandWidth * WAVE_ARCH_UNITS;
      const startY = -(bandWidth * 0.95);
      const endY = H + bandWidth * 1.35 + arch;
      const cy = startY + (endY - startY) * travel;
      return {
        origin,
        cx: W * 0.5,
        cy,
        radius: 0,
        bandWidth,
        arch,
        presence,
        waveCoord,
      };
    }

    if (origin === 'left') {
      const bandWidth = clamp(W * 0.24, 48, 112);
      const arch = bandWidth * WAVE_ARCH_UNITS;
      const startX = -(bandWidth * 0.95);
      const endX = W + bandWidth * 1.35 + arch;
      const cx = startX + (endX - startX) * travel;
      return {
        origin,
        cx,
        cy: H * 0.5,
        radius: 0,
        bandWidth,
        arch,
        presence,
        waveCoord,
      };
    }

    // Center (or custom normalized originPoint) organic radial ring
    const ox = this.config.originPoint ? clamp(this.config.originPoint[0], 0, 1) * W : W * 0.5;
    const oy = this.config.originPoint ? clamp(this.config.originPoint[1], 0, 1) * H : H * 0.5;
    const bandWidth = clamp(Math.min(W, H) * 0.22, 46, 98);
    const maxCornerDist = Math.max(
      Math.hypot(ox, oy),
      Math.hypot(W - ox, oy),
      Math.hypot(ox, H - oy),
      Math.hypot(W - ox, H - oy)
    );
    const startR = 6;
    const endR = maxCornerDist + bandWidth * 1.35;
    const radius = startR + (endR - startR) * travel;
    return {
      origin,
      cx: ox,
      cy: oy,
      radius,
      bandWidth,
      arch: 0,
      presence,
      waveCoord,
    };
  }

  private applyFrame(p: number, timeSec: number): void {
    const intensity = clamp(this.config.intensity, 0.35, 1.85);
    const dispersion = clamp(this.config.dispersion, 0, 2);
    const blurAmt = clamp(this.config.blur, 0, 2);
    const sparkles = clamp(this.config.sparkles, 0, 1);
    const rimGlow = clamp(this.config.rimGlow, 0, 1);

    const wipe = this.wipeLayers.length > 0;
    // Wipe mode has no single swap moment, so the swap pulse / content dip / gather-bloom are off
    const swapPulse = wipe ? 0 : Math.exp(-Math.pow((p - SWAP_POINT) / 0.08, 2));
    const impulseGlow = Math.exp(-Math.pow((p - 0.12) / 0.09, 2));

    // 1. Tactile liquid choreography:
    //    Gather/pull inward before the boom -> elastic bloom at onSwap -> silky settle onto UI
    if (this.config.breathe && p > 0 && p < 0.78) {
      // Subtle container tactile press & release
      const press = Math.exp(-Math.pow((p - 0.11) / 0.075, 2));
      const lift = Math.exp(-Math.pow((p - 0.43) / 0.12, 2));
      const cardScale = 1 - press * 0.012 + lift * 0.004;
      this.card.style.transform = `scale(${cardScale.toFixed(4)})`;
    } else if (this.card.style.transform !== '') {
      this.card.style.transform = '';
    }

    if (this.config.breathe && !wipe && p > 0 && p < 0.78) {
      // Live DOM content gather ("pull together") -> boom expansion -> damped settle
      const gather = smoothstep(0.03, 0.30, p) * (1 - smoothstep(0.31, 0.43, p));
      let bloom = 0;
      if (p > SWAP_POINT - 0.03) {
        const dt = clamp((p - (SWAP_POINT - 0.03)) / 0.36, 0, 1);
        // Underdamped spring release: pops gently to +1.8% then settles smoothly into 1.000
        bloom = Math.sin(dt * Math.PI * 1.15) * Math.exp(-dt * 3.1) * (1 - smoothstep(0.78, 1, dt));
      }
      const contentScale = 1 - gather * 0.036 + bloom * 0.022;

      // Gentle directional pull toward origin while gathering, then soft follow-through on settle
      const pullAmt = gather * 5.0 - bloom * 3.5;
      let tx = 0;
      let ty = 0;
      if (this.config.origin === 'bottom') ty = pullAmt;
      else if (this.config.origin === 'top') ty = -pullAmt;
      else if (this.config.origin === 'left') tx = -pullAmt;

      this.content.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${contentScale.toFixed(4)})`;
    } else if (this.content.style.transform !== '') {
      this.content.style.transform = '';
    }

    // Gentle veil cross-fade right under the blurred dome peak at onSwap so text swap is seamless
    if (!wipe && p > SWAP_POINT - 0.12 && p < SWAP_POINT + 0.12) {
      const dip = Math.exp(-Math.pow((p - SWAP_POINT) / 0.04, 2));
      this.content.style.opacity = (1 - dip * 0.24).toFixed(3);
    } else if (this.content.style.opacity !== '') {
      this.content.style.opacity = '';
    }

    const wave = this.computeWave(p);

    // 1b. Wave wipe: outgoing ahead of the crest, incoming behind it
    if (wipe) {
      this.applyWipe(wave, p);
    }

    // 2. WebGL2 Oklab liquid dome, caustic ridge, micro-stardust & living wave-textured edge wake
    const tailFade = 1 - smoothstep(0.84, 1.0, p);

    this.renderer.render({
      progress: p,
      time: timeSec,
      seed: this.seedOffset,
      palette: this.activePalette,
      wave,
      intensity,
      dispersion,
      sparkles,
      rimGlow,
      tailFade,
      impulseGlow,
      swapPulse,
      bgColor: this.bgColor,
      borderRadius: this.borderRadius,
    });

    // 3. Live-DOM liquid-glass refraction + RGB chromatic aberration along the dome
    //    Gently pinches inward as the wave gathers (p < 0.28), then surges into a lush
    //    convex liquid-glass boom across the crest, then disables cleanly once the wave exits.
    const pinchWeight = smoothstep(0.06, 0.20, p) * (1 - smoothstep(0.22, 0.34, p));
    const bloomWeight = smoothstep(0.24, 0.40, p) * (1 - smoothstep(0.56, 0.68, p));
    const refractPx =
      (-7.5 * pinchWeight + 17.5 * bloomWeight * (1 + 0.22 * swapPulse)) * intensity;
    const dispersionPx =
      (3.6 * pinchWeight + 8.8 * bloomWeight * (1 + 0.25 * swapPulse)) * dispersion;

    if (
      wave.presence > 0.01 &&
      (Math.abs(refractPx) > 0.2 || Math.abs(dispersionPx) > 0.15)
    ) {
      const id = this.svgFilter.update({
        wave,
        cardWidth: this.cardWidth,
        cardHeight: this.cardHeight,
        refractPx,
        dispersionPx,
        useRgb: dispersion > 0.01,
      });
      if (id) {
        this.applyFilter(id);
      } else {
        this.disableFilter();
      }
    } else {
      this.disableFilter();
    }

    // 4. Single-pass GPU localized progressive blur (static-mask GPU translate3d in wipe mode)
    if (blurAmt > 0.01 && wave.presence > 0.01) {
      const blurPx = (10.5 + 5.5 * swapPulse) * blurAmt * wave.presence;
      this.updateBlurLayer(wave, blurPx, Math.min(1, wave.presence * 1.15), swapPulse);
    } else {
      this.clearBlurLayer();
    }
  }

  private finish(): void {
    this.clearWipeLayers();
    this.disableFilter();
    this.clearBlurLayer();
    this.clearTransforms();
    this.renderer.clear();
    this.canvas.style.opacity = '0';

    const finalStats = this.fpsTracker.snapshot('idle', 1, this.lastDeltaMs || 16.67);
    this.lastStats = finalStats;
    this.onStats?.(finalStats);
    this.onComplete?.(finalStats);
  }

  public cancel(): void {
    this.scheduler.stop();
    this.clearWipeLayers();
    this.disableFilter();
    this.clearBlurLayer();
    this.clearTransforms();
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
    this.blurEl.remove();
    if (this.ownsCanvas) {
      this.canvas.remove();
    }
  }
}

/**
 * Framework-agnostic factory for creating a Spectral Wave controller.
 */
export function createSpectralWave(options: SpectralWaveOptions): SpectralWaveController {
  return new SpectralWaveController(options);
}
