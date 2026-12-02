import { WaveCanvasRenderer, type WavePalette } from './shader';
import { SvgWaveFilter } from './svgFilter';

export type TransitionPhase = 'idle' | 'dissolve' | 'wave' | 'afterglow';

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

function easeWaveSurge(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const s = c * c * (3 - 2 * c);
  const expOut = 1 - Math.pow(1 - c, 2.35);
  return s + (expOut - s) * 0.58;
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
      cellSize: 3.9,
      durationMs: 2900,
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
    if (p < 0.19) return 'dissolve';
    if (p < 0.54) return 'wave';
    return 'afterglow';
  }

  private applyFrame(p: number, timeSec: number): void {
    // 1. Subtle tactile breathing impulse: card gently compresses into the dissolve,
    //    then blooms softly back to 1.0 as the dome wave surges upward
    if (p > 0 && p < 0.45) {
      const inhale = Math.exp(-Math.pow((p - 0.105) / 0.085, 2));
      const bloom = Math.exp(-Math.pow((p - 0.28) / 0.11, 2));
      const scale = 1 - inhale * 0.013 + bloom * 0.005;
      this.opts.card.style.transform = `scale(${scale.toFixed(4)})`;
    } else if (this.opts.card.style.transform !== '') {
      this.opts.card.style.transform = '';
    }

    // 2. Smooth opacity dip at the closed halftone screen-door midpoint (p ~ 0.105)
    if (p < 0.25) {
      const dip = Math.exp(-Math.pow((p - 0.105) / 0.032, 2));
      this.opts.content.style.opacity = (1 - dip * 0.94).toFixed(3);
    } else if (this.opts.content.style.opacity !== '') {
      this.opts.content.style.opacity = '';
    }

    // 3. Render WebGL halftone screen-door + rising dome wave + lingering perimeter particles
    this.renderer.render({
      progress: p,
      time: timeSec,
      palette: this.activePalette,
      bgColor: this.opts.bgColor,
      borderRadius: this.opts.borderRadius,
      cellSize: this.opts.cellSize,
    });

    // 4. Synchronized SVG RGB-split & liquid wave refraction (ONLY active during wave sweep)
    const filterActive = this.enableSvgFilter && p >= 0.15 && p <= 0.57;
    if (filterActive) {
      const waveT = Math.max(0, Math.min(1, (p - 0.16) / 0.38));
      const waveEase = easeWaveSurge(waveT);
      const envIn = Math.min(1, (p - 0.15) / 0.055);
      const envOut = Math.min(1, (0.57 - p) / 0.08);
      const intensity = Math.max(0, Math.min(1, envIn * envOut));

      this.enableFilter();
      this.svgFilter.update(waveEase, intensity, timeSec);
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

    // Swap DOM state invisibly at the closed halftone dip (~10.5% -> ~300ms)
    if (!this.swapped && p >= 0.105) {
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
    this.opts.card.style.transform = '';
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
    this.opts.card.style.transform = '';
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
