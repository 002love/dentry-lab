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
import { WaveCanvasRenderer } from './shader.js';
import { SvgWaveFilter } from './svgFilter.js';
import {
  DEFAULT_CONFIG,
  type DotWaveCallbacks,
  type DotWaveConfig,
  type DotWaveOptions,
  type FrameStats,
  type TransitionPhase,
  type WavePalette,
} from './types.js';

function easeWaveSurge(t: number): number {
  const c = clamp(t, 0, 1);
  const s = c * c * (3 - 2 * c);
  const expOut = 1 - Math.pow(1 - c, 2.35);
  return s + (expOut - s) * 0.58;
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

export class DotWaveController {
  private card: HTMLElement;
  private content: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ownsCanvas: boolean;
  private bgColor: Rgb01;
  private borderRadius: number;
  private autoDetectBg: boolean;
  private autoDetectRadius: boolean;
  private config: DotWaveConfig;
  private defaultPalette: WavePalette;
  private onSwap?: () => void;
  private onStats?: (stats: FrameStats) => void;
  private onComplete?: (summary: FrameStats) => void;

  private renderer: WaveCanvasRenderer;
  private svgFilter: SvgWaveFilter;
  private scheduler: RafScheduler;
  private fpsTracker: FpsTracker<TransitionPhase>;
  private unobserveResize: () => void;
  private unobserveVisibility: () => void;
  private unobserveDocumentVisibility: () => void;

  private isInViewport = true;
  private isDocumentVisible = typeof document !== 'undefined' ? !document.hidden : true;
  private isContextLost = false;
  private swapped = false;
  private filterApplied = false;
  private activePalette: WavePalette;
  private reducedMotionOverride: boolean | null = null;
  private lastStats: FrameStats = {
    phase: 'idle',
    progress: 0,
    currentFps: 0,
    avgFps: 0,
    minFps: 0,
    p95FrameMs: 0,
    frameCount: 0,
    droppedFrames: 0,
  };

  constructor(options: DotWaveOptions) {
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

    this.defaultPalette = options.palette ?? 'warm';
    this.activePalette = this.defaultPalette;
    this.onSwap = options.onSwap;
    this.onStats = options.onStats;
    this.onComplete = options.onComplete;

    this.config = {
      ...DEFAULT_CONFIG,
      ...(options.reveal !== undefined ? { reveal: options.reveal } : {}),
      ...(options.origin !== undefined ? { origin: options.origin } : {}),
      ...(options.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
      ...(options.afterglow !== undefined ? { afterglow: options.afterglow } : {}),
      ...(options.cellSize !== undefined ? { cellSize: options.cellSize } : {}),
      ...(options.distortion !== undefined ? { distortion: options.distortion } : {}),
      ...(options.intensity !== undefined ? { intensity: options.intensity } : {}),
      ...(options.breathe !== undefined ? { breathe: options.breathe } : {}),
    };

    this.renderer = new WaveCanvasRenderer(this.canvas, {
      onContextLost: () => {
        this.isContextLost = true;
        this.syncPauseState();
      },
      onContextRestored: () => {
        this.isContextLost = false;
        this.syncPauseState();
      },
    });
    this.svgFilter = new SvgWaveFilter();
    this.scheduler = new RafScheduler();
    this.fpsTracker = new FpsTracker<TransitionPhase>();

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

  public getConfig(): DotWaveConfig {
    return { ...this.config };
  }

  public updateConfig(patch: Partial<DotWaveConfig>): void {
    this.config = { ...this.config, ...patch };
    if (this.config.distortion <= 0.01 && this.filterApplied) {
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

  public setCallbacks(callbacks: DotWaveCallbacks): void {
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

  public getLastStats(): FrameStats {
    return { ...this.lastStats };
  }

  public getSwapPoint(): number {
    return this.config.reveal === 'wave' ? 0.095 : 0.105;
  }

  private getWaveBounds(): { start: number; end: number } {
    const ag = clamp(this.config.afterglow, 0, 1);
    const start = this.config.reveal === 'wave' ? 0.105 : 0.16;
    const end = 0.92 + (0.48 - 0.92) * ag;
    return { start, end };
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
    if (this.filterApplied || this.config.distortion <= 0.01) return;
    this.content.style.filter = `url(#${this.svgFilter.id})`;
    this.filterApplied = true;
  }

  private disableFilter(): void {
    if (!this.filterApplied) return;
    this.content.style.filter = '';
    this.filterApplied = false;
  }

  public trigger(palette: WavePalette = this.defaultPalette, onSwap?: () => void): void {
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
    this.swapped = false;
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

      this.applyFrame(p, elapsedMs / 1000 + 1.2);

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

  public renderAt(progress: number, palette: WavePalette = this.activePalette): void {
    this.cancel();
    this.syncSize();
    const p = clamp(progress, 0, 1);
    this.activePalette = palette;
    this.canvas.style.opacity = p > 0 && p < 1 ? '1' : '0';
    this.applyFrame(p, p * (this.config.durationMs / 1000) + 1.2);
  }

  private computePhase(p: number): TransitionPhase {
    if (p <= 0 || p >= 1) return 'idle';
    const { start, end } = this.getWaveBounds();
    if (p < start) return 'dissolve';
    if (p < end) return 'wave';
    return 'afterglow';
  }

  private applyFrame(p: number, timeSec: number): void {
    const swapP = this.getSwapPoint();
    const { start: waveStart, end: waveEnd } = this.getWaveBounds();
    const waveSpan = Math.max(0.18, waveEnd - waveStart);

    // 1. Subtle tactile breathing impulse
    if (this.config.breathe && p > 0 && p < waveEnd * 0.85) {
      const inhale = Math.exp(-Math.pow((p - swapP) / 0.08, 2));
      const bloom = Math.exp(-Math.pow((p - (waveStart + waveSpan * 0.32)) / 0.11, 2));
      const scale = 1 - inhale * 0.013 + bloom * 0.005;
      this.card.style.transform = `scale(${scale.toFixed(4)})`;
    } else if (this.card.style.transform !== '') {
      this.card.style.transform = '';
    }

    // 2. Smooth opacity dip strictly around the invisible DOM swap point
    const dipWidth = this.config.reveal === 'wave' ? 0.026 : 0.032;
    if (p < swapP + 0.12) {
      const dip = Math.exp(-Math.pow((p - swapP) / dipWidth, 2));
      this.content.style.opacity = (1 - dip * 0.94).toFixed(3);
    } else if (this.content.style.opacity !== '') {
      this.content.style.opacity = '';
    }

    // 3. Render WebGL halftone screen-door + wave + lingering perimeter particles
    this.renderer.render({
      progress: p,
      time: timeSec,
      palette: this.activePalette,
      reveal: this.config.reveal,
      origin: this.config.origin,
      bgColor: this.bgColor,
      borderRadius: this.borderRadius,
      cellSize: this.config.cellSize,
      afterglow: this.config.afterglow,
      intensity: this.config.intensity,
    });

    // 4. Synchronized SVG RGB-split & liquid wave refraction (ONLY active during wave sweep)
    const filterStart = waveStart - 0.01;
    const filterEnd = waveEnd + 0.02;
    const filterActive =
      this.config.distortion > 0.01 && p >= filterStart && p <= filterEnd;

    if (filterActive) {
      const waveT = clamp((p - waveStart) / waveSpan, 0, 1);
      const waveEase = easeWaveSurge(waveT);
      const envIn = Math.min(1, (p - filterStart) / 0.055);
      const envOut = Math.min(1, (filterEnd - p) / 0.08);
      const intensity = clamp(envIn * envOut, 0, 1) * this.config.distortion;

      this.enableFilter();
      this.svgFilter.update(waveEase, intensity, timeSec, this.config.origin);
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

    const finalStats: FrameStats = {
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
 * Framework-agnostic factory for creating a DotWave transition controller.
 */
export function createDotWave(options: DotWaveOptions): DotWaveController {
  return new DotWaveController(options);
}
