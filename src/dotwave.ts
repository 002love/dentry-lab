import {
  WaveCanvasRenderer,
  type WaveOrigin,
  type WavePalette,
  type WaveRevealMode,
} from './shader';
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

export interface DotWaveConfig {
  /** Reveal choreography: 'dissolve' (classic 3-phase) or 'wave' (wave unveils new content) */
  reveal: WaveRevealMode;
  /** Wave launch origin */
  origin: WaveOrigin;
  /** Total duration in ms (including lingering edge particles) */
  durationMs: number;
  /** Lingering perimeter particle afterglow (0..1) */
  afterglow: number;
  /** Halftone dot pitch in CSS px */
  cellSize: number;
  /** RGB chromatic refraction strength multiplier (0 = disabled, 1 = default, up to 2) */
  distortion: number;
  /** Wave brightness & glow multiplier (0.4..1.6) */
  intensity: number;
  /** Subtle tactile breathing scale on the card */
  breathe: boolean;
}

export interface DotWaveOptions extends Partial<DotWaveConfig> {
  card: HTMLElement;
  content: HTMLElement;
  canvas: HTMLCanvasElement;
  bgColor: [number, number, number];
  borderRadius?: number;
  onSwap?: () => void;
  onStats?: (stats: FrameStats) => void;
  onComplete?: (summary: FrameStats) => void;
}

export const DEFAULT_CONFIG: DotWaveConfig = {
  reveal: 'wave',
  origin: 'bottom',
  durationMs: 2900,
  afterglow: 0.78,
  cellSize: 3.9,
  distortion: 1.0,
  intensity: 1.0,
  breathe: true,
};

function easeWaveSurge(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const s = c * c * (3 - 2 * c);
  const expOut = 1 - Math.pow(1 - c, 2.35);
  return s + (expOut - s) * 0.58;
}

export class DotWaveController {
  private card: HTMLElement;
  private content: HTMLElement;
  private canvas: HTMLCanvasElement;
  private bgColor: [number, number, number];
  private borderRadius: number;
  private config: DotWaveConfig;
  private onSwap?: () => void;
  private onStats?: (stats: FrameStats) => void;
  private onComplete?: (summary: FrameStats) => void;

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
    this.card = options.card;
    this.content = options.content;
    this.canvas = options.canvas;
    this.bgColor = options.bgColor;
    this.borderRadius = options.borderRadius ?? 26;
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

    this.renderer = new WaveCanvasRenderer(this.canvas);
    this.svgFilter = new SvgWaveFilter();

    this.syncSize();
    this.resizeObserver = new ResizeObserver(() => this.syncSize());
    this.resizeObserver.observe(this.card);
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

  public isWebGLReady(): boolean {
    return this.renderer.isReady();
  }

  public isRunning(): boolean {
    return this.running;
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
    const rect = this.card.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1);
    const contentRect = this.content.getBoundingClientRect();
    this.svgFilter.setSize(
      contentRect.width || rect.width,
      contentRect.height || rect.height
    );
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

  private getSwapPoint(): number {
    return this.config.reveal === 'wave' ? 0.095 : 0.105;
  }

  private getWaveBounds(): { start: number; end: number } {
    const ag = Math.max(0, Math.min(1, this.config.afterglow));
    const start = this.config.reveal === 'wave' ? 0.105 : 0.16;
    const end = 0.92 + (0.48 - 0.92) * ag;
    return { start, end };
  }

  public trigger(palette: WavePalette, onSwap?: () => void): void {
    if (onSwap) {
      this.onSwap = onSwap;
    }

    if (this.prefersReducedMotion()) {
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
      this.onComplete?.(this.lastStats);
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
    this.canvas.style.opacity = '1';

    this.tick(this.startTime);
  }

  public renderAt(progress: number, palette: WavePalette): void {
    this.cancel();
    this.syncSize();
    const p = Math.max(0, Math.min(1, progress));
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
      const waveT = Math.max(0, Math.min(1, (p - waveStart) / waveSpan));
      const waveEase = easeWaveSurge(waveT);
      const envIn = Math.min(1, (p - filterStart) / 0.055);
      const envOut = Math.min(1, (filterEnd - p) / 0.08);
      const intensity = Math.max(0, Math.min(1, envIn * envOut)) * this.config.distortion;

      this.enableFilter();
      this.svgFilter.update(waveEase, intensity, timeSec, this.config.origin);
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

    const p = Math.min(1, elapsed / this.config.durationMs);

    if (!this.swapped && p >= this.getSwapPoint()) {
      this.swapped = true;
      this.onSwap?.();
    }

    this.applyFrame(p, elapsed / 1000 + 1.2);

    const stats = this.computeStats(p, dt || 16.67);
    this.lastStats = stats;
    this.onStats?.(stats);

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
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.running = false;
    this.disableFilter();
    this.card.style.transform = '';
    this.content.style.opacity = '';
    this.renderer.clear();
    this.canvas.style.opacity = '0';
  }

  public destroy(): void {
    this.cancel();
    this.resizeObserver.disconnect();
    this.renderer.destroy();
    this.svgFilter.destroy();
  }
}
