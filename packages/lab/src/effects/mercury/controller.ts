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
import { MercuryCanvasRenderer } from './shader.js';
import { SvgMercuryFilter } from './svgFilter.js';
import {
  DEFAULT_MERCURY_CONFIG,
  type LiquidMercuryCallbacks,
  type LiquidMercuryConfig,
  type LiquidMercuryOptions,
  type MercuryFrameStats,
  type MercuryMaterial,
  type MercuryPhase,
} from './types.js';

function easeLiquidWave(t: number): number {
  const c = clamp(t, 0, 1);
  const s = c * c * (3 - 2 * c);
  const inv = 1 - c;
  const expOut = 1 - inv * inv * Math.sqrt(Math.max(inv, 0));
  return s + (expOut - s) * 0.45;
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

export class LiquidMercuryController {
  private card: HTMLElement;
  private content: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ownsCanvas: boolean;
  private bgColor: Rgb01;
  private borderRadius: number;
  private autoDetectBg: boolean;
  private autoDetectRadius: boolean;
  private config: LiquidMercuryConfig;
  private defaultMaterial: MercuryMaterial;
  private onSwap?: () => void;
  private onStats?: (stats: MercuryFrameStats) => void;
  private onComplete?: (summary: MercuryFrameStats) => void;

  private renderer: MercuryCanvasRenderer;
  private svgFilter: SvgMercuryFilter;
  private scheduler: RafScheduler;
  private fpsTracker: FpsTracker<MercuryPhase>;
  private unobserveResize: () => void;
  private unobserveVisibility: () => void;
  private unobserveDocumentVisibility: () => void;

  private isInViewport = true;
  private isDocumentVisible = typeof document !== 'undefined' ? !document.hidden : true;
  private isContextLost = false;
  private swapped = false;
  private filterApplied = false;
  private activeMaterial: MercuryMaterial;
  private reducedMotionOverride: boolean | null = null;
  private seedOffset = 0.8;
  private lastStats: MercuryFrameStats = {
    phase: 'idle',
    progress: 0,
    currentFps: 0,
    avgFps: 0,
    minFps: 0,
    p95FrameMs: 0,
    frameCount: 0,
    droppedFrames: 0,
  };

  constructor(options: LiquidMercuryOptions) {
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

    this.defaultMaterial = options.material ?? 'mercury';
    this.activeMaterial = this.defaultMaterial;
    this.onSwap = options.onSwap;
    this.onStats = options.onStats;
    this.onComplete = options.onComplete;

    this.config = {
      ...DEFAULT_MERCURY_CONFIG,
      ...(options.mode !== undefined ? { mode: options.mode } : {}),
      ...(options.origin !== undefined ? { origin: options.origin } : {}),
      ...(options.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
      ...(options.viscosity !== undefined ? { viscosity: options.viscosity } : {}),
      ...(options.refraction !== undefined ? { refraction: options.refraction } : {}),
      ...(options.specular !== undefined ? { specular: options.specular } : {}),
      ...(options.scale !== undefined ? { scale: options.scale } : {}),
      ...(options.breathe !== undefined ? { breathe: options.breathe } : {}),
    };

    this.renderer = new MercuryCanvasRenderer(this.canvas, {
      onContextLost: () => {
        this.isContextLost = true;
        this.syncPauseState();
      },
      onContextRestored: () => {
        this.isContextLost = false;
        this.syncPauseState();
      },
    });
    this.svgFilter = new SvgMercuryFilter();
    this.scheduler = new RafScheduler();
    this.fpsTracker = new FpsTracker<MercuryPhase>();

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

  public getConfig(): LiquidMercuryConfig {
    return { ...this.config };
  }

  public updateConfig(patch: Partial<LiquidMercuryConfig>): void {
    this.config = { ...this.config, ...patch };
    if (this.config.refraction <= 0.01 && this.filterApplied) {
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

  public setCallbacks(callbacks: LiquidMercuryCallbacks): void {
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

  public getLastStats(): MercuryFrameStats {
    return { ...this.lastStats };
  }

  public getSwapPoint(): number {
    return 0.145;
  }

  private syncSize(): void {
    const rect = this.card.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.renderer.resize(rect.width, rect.height, dpr);
    const contentRect = this.content.getBoundingClientRect();
    this.svgFilter.setSize(
      contentRect.width || rect.width,
      contentRect.height || rect.height
    );
    if (this.autoDetectBg) {
      this.bgColor = resolveElementBgColor(this.content);
    }
    if (this.autoDetectRadius) {
      this.borderRadius = resolveElementBorderRadius(this.card, 26);
    }
  }

  private enableFilter(): void {
    if (this.filterApplied || this.config.refraction <= 0.01) return;
    this.content.style.filter = `url(#${this.svgFilter.id})`;
    this.filterApplied = true;
  }

  private disableFilter(): void {
    if (!this.filterApplied) return;
    this.content.style.filter = '';
    this.filterApplied = false;
  }

  public trigger(
    material: MercuryMaterial = this.defaultMaterial,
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
    this.activeMaterial = material;
    this.swapped = false;
    // Slightly vary organic flow phase each trigger so repeated clicks feel alive
    this.seedOffset = (this.seedOffset + 1.93) % 17.0;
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

  public renderAt(
    progress: number,
    material: MercuryMaterial = this.activeMaterial
  ): void {
    this.cancel();
    this.syncSize();
    const p = clamp(progress, 0, 1);
    this.activeMaterial = material;
    this.canvas.style.opacity = p > 0 && p < 1 ? '1' : '0';
    this.applyFrame(p, p * (this.config.durationMs / 1000) + 1.4);
  }

  private computePhase(p: number): MercuryPhase {
    if (p <= 0 || p >= 1) return 'idle';
    if (p < 0.145) return 'melt';
    if (p < 0.72) return 'wave';
    return 'beads';
  }

  private applyFrame(p: number, timeSec: number): void {
    const swapP = this.getSwapPoint();

    // 1. Subtle tactile liquid pressure breathe on the container
    if (this.config.breathe && p > 0 && p < 0.80) {
      const compress = Math.exp(-Math.pow((p - swapP) / 0.085, 2));
      const release = Math.exp(-Math.pow((p - 0.38) / 0.14, 2));
      const scale = 1 - compress * 0.011 + release * 0.004;
      this.card.style.transform = `scale(${scale.toFixed(4)})`;
    } else if (this.card.style.transform !== '') {
      this.card.style.transform = '';
    }

    // 2. Smooth brief opacity dip strictly at the hidden dark-veil swap point (~0.145)
    if (p < swapP + 0.11) {
      const dip = Math.exp(-Math.pow((p - swapP) / 0.028, 2));
      this.content.style.opacity = (1 - dip * 0.92).toFixed(3);
    } else if (this.content.style.opacity !== '') {
      this.content.style.opacity = '';
    }

    // 3. Render WebGL2 smooth Gaussian dark-chrome / liquid-glass droplets + rim beads
    this.renderer.render({
      progress: p,
      time: timeSec,
      material: this.activeMaterial,
      mode: this.config.mode,
      origin: this.config.origin,
      bgColor: this.bgColor,
      borderRadius: this.borderRadius,
      viscosity: this.config.viscosity,
      specular: this.config.specular,
      scale: this.config.scale,
    });

    // 4. Synchronized SVG convex glass-droplet feDisplacementMap locked to the translucent wave ribbon
    const filterStart = 0.10;
    const filterEnd = 0.76;
    const filterActive =
      this.config.refraction > 0.01 && p >= filterStart && p <= filterEnd;

    if (filterActive) {
      const waveT = easeLiquidWave(clamp((p - 0.11) / 0.61, 0, 1));
      const waveCenter = -0.20 + (1.24 - -0.20) * waveT;
      const envIn = clamp((p - filterStart) / 0.065, 0, 1);
      const envOut = clamp((filterEnd - p) / 0.085, 0, 1);
      const strength = envIn * envOut * this.config.refraction;

      if (strength > 0.01) {
        this.enableFilter();
        this.svgFilter.update(waveCenter, strength, timeSec, this.config.origin);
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

    const finalStats: MercuryFrameStats = {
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
 * Framework-agnostic factory for creating a Liquid Mercury / Ink Dissolve controller.
 */
export function createLiquidMercury(
  options: LiquidMercuryOptions
): LiquidMercuryController {
  return new LiquidMercuryController(options);
}
