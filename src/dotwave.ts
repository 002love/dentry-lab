import { WaveCanvasRenderer, type WavePalette } from './shader';
import { SvgWaveFilter } from './svgFilter';

export type TransitionPhase = 'idle' | 'dissolve' | 'wave' | 'perimeter';

export interface FrameStats {
  phase: TransitionPhase;
  progress: number;
  currentFps: number;
  avgFps: number;
  minFps: number;
  p95FrameMs: number;
  frameCount: number;
  droppedFrames: number;
}

export interface DotWaveOptions {
  card: HTMLElement;
  content: HTMLElement;
  canvas: HTMLCanvasElement;
  bgColor: [number, number, number];
  borderRadius?: number;
  cellSize?: number;
  durationMs?: number;
  enableSvgFilter?: boolean;
  onSwap?: () => void;
  onStats?: (stats: FrameStats) => void;
  onComplete?: (summary: FrameStats) => void;
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) * 0.5;
}

export class DotWaveController {
  private opts: Required<
    Pick<
      DotWaveOptions,
      'card' | 'content' | 'canvas' | 'bgColor' | 'borderRadius' | 'cellSize' | 'durationMs'
    >
  > &
    DotWaveOptions;

  private renderer: WaveCanvasRenderer;
  private svgFilter: SvgWaveFilter;
  private resizeObserver: ResizeObserver;

  private rafId: number | null = null;
  private running = false;
  private startTime = 0;
  private lastFrameTime = 0;
  private swapped = false;
  private filterApplied = false;
  private activePalette: WavePalette = 'warm';
  private enableSvgFilter: boolean;
  private reducedMotionOverride: boolean | null = null;

  // Frame timing telemetry for current/last transition
  private frameDeltas: number[] = [];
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
    this.opts = {
      borderRadius: 26,
      cellSize: 4.5,
      durationMs: 1750,
      ...options,
    };
    this.enableSvgFilter = options.enableSvgFilter ?? true;

    this.renderer = new WaveCanvasRenderer(this.opts.canvas);
    this.svgFilter = new SvgWaveFilter();

    this.syncSize();
    this.resizeObserver = new ResizeObserver(() => this.syncSize());
    this.resizeObserver.observe(this.opts.card);
  }

  public isWebGLReady(): boolean {
    return this.renderer.isReady();
  }

  public isRunning(): boolean {
    return this.running;
  }

  public setSvgFilterEnabled(enabled: boolean): void {
    this.enableSvgFilter = enabled;
    if (!enabled && this.filterApplied) {
      this.disableFilter();
    }
  }

  public setReducedMotionOverride(val: boolean | null): void {
    this.reducedMotionOverride = val;
  }

  public getLastStats(): FrameStats {
    return { ...this.lastStats };
  }

  private prefersReducedMotion(): boolean {
    if (this.reducedMotionOverride !== null) return this.reducedMotionOverride;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private syncSize(): void {
    const rect = this.opts.card.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1);
    const contentRect = this.opts.content.getBoundingClientRect();
    this.svgFilter.setSize(
      contentRect.width || rect.width,
      contentRect.height || rect.height
    );
  }

  private enableFilter(): void {
    if (this.filterApplied || !this.enableSvgFilter) return;
    this.opts.content.style.filter = `url(#${this.svgFilter.id})`;
    this.filterApplied = true;
  }

  private disableFilter(): void {
    if (!this.filterApplied) return;
    this.opts.content.style.filter = '';
    this.filterApplied = false;
  }

  public trigger(palette: WavePalette, onSwap?: () => void): void {
    if (onSwap) {
      this.opts.onSwap = onSwap;
    }

    if (this.prefersReducedMotion()) {
      this.cancel();
      this.opts.onSwap?.();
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
      this.opts.onComplete?.(this.lastStats);
      return;
    }

    // If already mid-transition, reset cleanly for the new click
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.syncSize();
    this.activePalette = palette;
    this.running = true;
    this.swapped = false;
    this.frameDeltas = [];
    this.startTime = performance.now();
    this.lastFrameTime = this.startTime;
    this.opts.canvas.style.opacity = '1';

    this.tick(this.startTime);
  }

  /**
   * Renders a deterministic static frame at any normalized progress (0..1).
   * Useful for visual inspection & automated screenshot capture across phases.
   */
  public renderAt(progress: number, palette: WavePalette): void {
    this.cancel();
    this.syncSize();
    const p = Math.max(0, Math.min(1, progress));
    this.activePalette = palette;
    this.opts.canvas.style.opacity = p > 0 && p < 1 ? '1' : '0';
    this.applyFrame(p, p * (this.opts.durationMs / 1000) + 1.2);
  }

  private computePhase(p: number): TransitionPhase {
    if (p <= 0 || p >= 1) return 'idle';
    if (p < 0.24) return 'dissolve';
    if (p < 0.76) return 'wave';
    return 'perimeter';
  }

  private applyFrame(p: number, timeSec: number): void {
    // 1. Subtle DOM content opacity dip right at the closed screen-door midpoint (p ~ 0.14)
    if (p < 0.34) {
      const dip = Math.exp(-Math.pow((p - 0.14) / 0.042, 2));
      this.opts.content.style.opacity = (1 - dip * 0.92).toFixed(3);
    } else if (this.opts.content.style.opacity !== '') {
      this.opts.content.style.opacity = '';
    }

    // 2. Render WebGL halftone dot screen + rising arc wave + perimeter glow
    this.renderer.render({
      progress: p,
      time: timeSec,
      palette: this.activePalette,
      bgColor: this.opts.bgColor,
      borderRadius: this.opts.borderRadius,
      cellSize: this.opts.cellSize,
    });

    // 3. Synchronized SVG RGB-split & refractive wave shear filter (ONLY active during Phase 2!)
    const filterActive = this.enableSvgFilter && p >= 0.19 && p <= 0.80;
    if (filterActive) {
      const waveT = Math.max(0, Math.min(1, (p - 0.20) / 0.58));
      const waveEase = easeInOutCubic(waveT);
      // Smooth envelope peaking strongly while the wave crosses the content
      const envIn = Math.min(1, (p - 0.19) / 0.07);
      const envOut = Math.min(1, (0.80 - p) / 0.10);
      const intensity = Math.max(0, Math.min(1, envIn * envOut));

      this.enableFilter();
      this.svgFilter.update(waveEase, intensity);
    } else {
      this.disableFilter();
    }
  }

  private computeStats(p: number, currentDeltaMs: number): FrameStats {
    const deltas = this.frameDeltas;
    const count = deltas.length;
    if (count === 0) {
      return {
        phase: this.computePhase(p),
        progress: p,
        currentFps: 60,
        avgFps: 60,
        minFps: 60,
        p95FrameMs: 16.7,
        frameCount: 0,
        droppedFrames: 0,
      };
    }

    const totalMs = deltas.reduce((a, b) => a + b, 0);
    const avgMs = totalMs / count;
    const maxMs = Math.max(...deltas);
    const sorted = [...deltas].sort((a, b) => a - b);
    const p95Ms = sorted[Math.min(count - 1, Math.floor(count * 0.95))];
    const droppedFrames = deltas.filter((d) => d > 25).length;

    return {
      phase: this.computePhase(p),
      progress: p,
      currentFps: currentDeltaMs > 0 ? Math.min(144, 1000 / currentDeltaMs) : 60,
      avgFps: avgMs > 0 ? 1000 / avgMs : 60,
      minFps: maxMs > 0 ? 1000 / maxMs : 60,
      p95FrameMs: p95Ms,
      frameCount: count,
      droppedFrames,
    };
  }

  private tick = (now: number): void => {
    if (!this.running) return;

    const elapsed = now - this.startTime;
    const dt = now - this.lastFrameTime;
    this.lastFrameTime = now;

    if (elapsed > 0 && dt > 0 && dt < 500) {
      this.frameDeltas.push(dt);
    }

    const p = Math.min(1, elapsed / this.opts.durationMs);

    // Swap DOM state right at the dark halftone dip (~14%)
    if (!this.swapped && p >= 0.14) {
      this.swapped = true;
      this.opts.onSwap?.();
    }

    this.applyFrame(p, elapsed / 1000 + 1.2);

    const stats = this.computeStats(p, dt || 16.67);
    this.lastStats = stats;
    this.opts.onStats?.(stats);

    if (p < 1) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.finish();
    }
  };

  private finish(): void {
    this.running = false;
    this.rafId = null;
    this.disableFilter();
    this.opts.content.style.opacity = '';
    this.renderer.clear();
    this.opts.canvas.style.opacity = '0';

    const finalStats: FrameStats = {
      ...this.lastStats,
      phase: 'idle',
      progress: 1,
    };
    this.lastStats = finalStats;
    this.opts.onStats?.(finalStats);
    this.opts.onComplete?.(finalStats);
  }

  public cancel(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.running = false;
    this.disableFilter();
    this.opts.content.style.opacity = '';
    this.renderer.clear();
    this.opts.canvas.style.opacity = '0';
  }

  public destroy(): void {
    this.cancel();
    this.resizeObserver.disconnect();
    this.renderer.destroy();
    this.svgFilter.destroy();
  }
}
