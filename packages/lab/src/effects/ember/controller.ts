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
import { EmberCanvasRenderer } from './shader.js';
import { SvgEmberHeatFilter } from './svgFilter.js';
import {
  DEFAULT_EMBER_CONFIG,
  type EmberBurnCallbacks,
  type EmberBurnConfig,
  type EmberBurnOptions,
  type EmberFrameStats,
  type EmberPalette,
  type EmberPhase,
} from './types.js';

function easeBurnFront(t: number): number {
  const c = clamp(t, 0, 1);
  const s = c * c * (3 - 2 * c);
  const inv = 1 - c;
  const fastOut = 1 - inv * inv * Math.sqrt(Math.max(inv, 0));
  return s + (fastOut - s) * 0.52;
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

export class EmberBurnController {
  private card: HTMLElement;
  private content: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ownsCanvas: boolean;
  private bgColor: Rgb01;
  private borderRadius: number;
  private autoDetectBg: boolean;
  private autoDetectRadius: boolean;
  private config: EmberBurnConfig;
  private defaultPalette: EmberPalette;
  private onSwap?: () => void;
  private onStats?: (stats: EmberFrameStats) => void;
  private onComplete?: (summary: EmberFrameStats) => void;

  private renderer: EmberCanvasRenderer;
  private svgFilter: SvgEmberHeatFilter;
  private scheduler: RafScheduler;
  private fpsTracker: FpsTracker<EmberPhase>;
  private unobserveResize: () => void;
  private unobserveVisibility: () => void;
  private unobserveDocumentVisibility: () => void;

  private isInViewport = true;
  private isDocumentVisible = typeof document !== 'undefined' ? !document.hidden : true;
  private isContextLost = false;
  private swapped = false;
  private filterApplied = false;
  private activePalette: EmberPalette;
  private activeOriginPoint: readonly [number, number] | null = null;
  private reducedMotionOverride: boolean | null = null;
  private seedOffset = 0.6;
  private lastStats: EmberFrameStats = {
    phase: 'idle',
    progress: 0,
    currentFps: 0,
    avgFps: 0,
    minFps: 0,
    p95FrameMs: 0,
    frameCount: 0,
    droppedFrames: 0,
  };

  constructor(options: EmberBurnOptions) {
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

    this.defaultPalette = options.palette ?? 'ember';
    this.activePalette = this.defaultPalette;
    this.onSwap = options.onSwap;
    this.onStats = options.onStats;
    this.onComplete = options.onComplete;

    this.config = {
      ...DEFAULT_EMBER_CONFIG,
      ...(options.origin !== undefined ? { origin: options.origin } : {}),
      ...(options.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
      ...(options.sparks !== undefined ? { sparks: options.sparks } : {}),
      ...(options.roughness !== undefined ? { roughness: options.roughness } : {}),
      ...(options.heatHaze !== undefined ? { heatHaze: options.heatHaze } : {}),
      ...(options.glow !== undefined ? { glow: options.glow } : {}),
      ...(options.breathe !== undefined ? { breathe: options.breathe } : {}),
    };

    this.renderer = new EmberCanvasRenderer(this.canvas, {
      onContextLost: () => {
        this.isContextLost = true;
        this.syncPauseState();
      },
      onContextRestored: () => {
        this.isContextLost = false;
        this.syncPauseState();
      },
    });
    this.svgFilter = new SvgEmberHeatFilter();
    this.scheduler = new RafScheduler();
    this.fpsTracker = new FpsTracker<EmberPhase>();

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

  public getConfig(): EmberBurnConfig {
    return { ...this.config };
  }

  public updateConfig(patch: Partial<EmberBurnConfig>): void {
    this.config = { ...this.config, ...patch };
    if (this.config.heatHaze <= 0.01 && this.filterApplied) {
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

  public setCallbacks(callbacks: EmberBurnCallbacks): void {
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

  public getLastStats(): EmberFrameStats {
    return { ...this.lastStats };
  }

  public getSwapPoint(): number {
    return 0.14;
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
    if (this.filterApplied || this.config.heatHaze <= 0.01) return;
    this.content.style.filter = `url(#${this.svgFilter.id})`;
    this.filterApplied = true;
  }

  private disableFilter(): void {
    if (!this.filterApplied) return;
    this.content.style.filter = '';
    this.filterApplied = false;
  }

  public trigger(
    palette: EmberPalette = this.defaultPalette,
    onSwap?: () => void,
    originPoint?: readonly [number, number] | null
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
    this.activeOriginPoint = originPoint ?? null;
    this.swapped = false;
    // Slightly vary noise/spark phase on repeated triggers so every burn feels organic
    this.seedOffset = (this.seedOffset + 2.31) % 19.0;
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
    palette: EmberPalette = this.activePalette,
    originPoint?: readonly [number, number] | null
  ): void {
    this.cancel();
    this.syncSize();
    const p = clamp(progress, 0, 1);
    this.activePalette = palette;
    this.activeOriginPoint = originPoint ?? null;
    this.canvas.style.opacity = p > 0 && p < 1 ? '1' : '0';
    this.applyFrame(p, p * (this.config.durationMs / 1000) + 1.2);
  }

  private computePhase(p: number): EmberPhase {
    if (p <= 0 || p >= 1) return 'idle';
    if (p < 0.14) return 'ignite';
    if (p < 0.56) return 'burn';
    return 'embers';
  }

  private applyFrame(p: number, timeSec: number): void {
    const swapP = this.getSwapPoint();

    // 1. Beat 1 tactile ignition "inhale" (~0.988) & gentle settle
    if (this.config.breathe && p > 0 && p < 0.65) {
      const inhale = Math.exp(-Math.pow((p - 0.105) / 0.068, 2));
      const release = Math.exp(-Math.pow((p - 0.30) / 0.12, 2));
      const scale = 1 - inhale * 0.012 + release * 0.003;
      this.card.style.transform = `scale(${scale.toFixed(4)})`;
    } else if (this.card.style.transform !== '') {
      this.card.style.transform = '';
    }

    // 2. Crisp opacity dip strictly beneath the dark carbon char veil at DOM swap (p = 0.14)
    if (p < swapP + 0.095) {
      const dip = Math.exp(-Math.pow((p - swapP) / 0.026, 2));
      this.content.style.opacity = (1 - dip * 0.94).toFixed(3);
    } else if (this.content.style.opacity !== '') {
      this.content.style.opacity = '';
    }

    // 3. Render WebGL2 razor-thin incandescent burn front, cooling rim embers & rising sparks
    this.renderer.render({
      progress: p,
      time: timeSec,
      palette: this.activePalette,
      origin: this.config.origin,
      originPoint: this.activeOriginPoint,
      bgColor: this.bgColor,
      borderRadius: this.borderRadius,
      sparks: this.config.sparks,
      roughness: this.config.roughness,
      glow: this.config.glow,
    });

    // 4. Synchronized SVG convective heat-haze distortion riding across the live emerging edge
    const filterStart = 0.09;
    const filterEnd = 0.60;
    const filterActive =
      this.config.heatHaze > 0.01 && p >= filterStart && p <= filterEnd;

    if (filterActive) {
      const burnT = easeBurnFront(clamp((p - 0.11) / 0.45, 0, 1));
      const frontPos = -0.15 + (1.26 - -0.15) * burnT;
      const envIn = clamp((p - filterStart) / 0.06, 0, 1);
      const envOut = clamp((filterEnd - p) / 0.075, 0, 1);
      const strength = envIn * envOut * this.config.heatHaze;

      if (strength > 0.01) {
        this.enableFilter();
        this.svgFilter.update(
          frontPos,
          strength,
          timeSec,
          this.config.origin,
          this.activeOriginPoint
        );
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

    const finalStats: EmberFrameStats = {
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
 * Framework-agnostic factory for creating an Ember Burn smoldering transition controller.
 */
export function createEmberBurn(options: EmberBurnOptions): EmberBurnController {
  return new EmberBurnController(options);
}
