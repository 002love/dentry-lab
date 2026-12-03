export interface FrameTelemetry<TPhase extends string = string> {
  phase: TPhase;
  progress: number;
  currentFps: number;
  avgFps: number;
  minFps: number;
  p95FrameMs: number;
  frameCount: number;
  droppedFrames: number;
}

/**
 * Checks whether the user prefers reduced motion, with an optional programmatic override.
 */
export function prefersReducedMotion(override?: boolean | null): boolean {
  if (override !== null && override !== undefined) return override;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Collects frame timing deltas and produces live / summary FPS telemetry.
 */
export class FpsTracker<TPhase extends string = string> {
  private deltas: number[] = [];

  public reset(): void {
    this.deltas = [];
  }

  public record(dtMs: number): void {
    if (dtMs > 0 && dtMs < 500) {
      this.deltas.push(dtMs);
    }
  }

  public snapshot(phase: TPhase, progress: number, currentDeltaMs: number): FrameTelemetry<TPhase> {
    const count = this.deltas.length;
    if (count === 0) {
      return {
        phase,
        progress,
        currentFps: 60,
        avgFps: 60,
        minFps: 60,
        p95FrameMs: 16.7,
        frameCount: 0,
        droppedFrames: 0,
      };
    }

    let totalMs = 0;
    let maxMs = 0;
    let droppedFrames = 0;
    for (let i = 0; i < count; i++) {
      const d = this.deltas[i];
      totalMs += d;
      if (d > maxMs) maxMs = d;
      if (d > 25) droppedFrames++;
    }

    const avgMs = totalMs / count;
    const sorted = [...this.deltas].sort((a, b) => a - b);
    const p95Ms = sorted[Math.min(count - 1, Math.floor(count * 0.95))];

    return {
      phase,
      progress,
      currentFps: currentDeltaMs > 0 ? Math.min(144, 1000 / currentDeltaMs) : 60,
      avgFps: avgMs > 0 ? 1000 / avgMs : 60,
      minFps: maxMs > 0 ? 1000 / maxMs : 60,
      p95FrameMs: p95Ms,
      frameCount: count,
      droppedFrames,
    };
  }
}

export interface RafFrameInfo {
  now: number;
  elapsedMs: number;
  deltaMs: number;
}

/**
 * Lightweight requestAnimationFrame loop controller shared across effects.
 */
export class RafScheduler {
  private rafId: number | null = null;
  private running = false;
  private startTime = 0;
  private lastTime = 0;
  private onFrame: ((frame: RafFrameInfo) => boolean | void) | null = null;

  public isRunning(): boolean {
    return this.running;
  }

  /**
   * Starts a rAF loop. Return `false` from `onFrame` to stop the loop.
   */
  public start(onFrame: (frame: RafFrameInfo) => boolean | void): void {
    this.stop();
    this.running = true;
    this.onFrame = onFrame;
    this.startTime = performance.now();
    this.lastTime = this.startTime;
    this.tick(this.startTime);
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.running = false;
    this.onFrame = null;
  }

  private tick = (now: number): void => {
    if (!this.running || !this.onFrame) return;

    const elapsedMs = Math.max(0, now - this.startTime);
    const deltaMs = Math.max(0, now - this.lastTime);
    this.lastTime = now;

    const shouldContinue = this.onFrame({ now, elapsedMs, deltaMs });
    if (this.running && shouldContinue !== false) {
      this.rafId = requestAnimationFrame(this.tick);
    } else if (shouldContinue === false) {
      this.running = false;
      this.rafId = null;
      this.onFrame = null;
    }
  };
}
