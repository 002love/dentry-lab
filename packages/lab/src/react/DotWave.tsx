'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  DEFAULT_CONFIG,
  DotWaveController,
  type DotWaveConfig,
  type FrameStats,
  type WavePalette,
} from '../effects/dotwave/index.js';
import { rgb01ToCss, type Rgb01 } from '../engine/index.js';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface DotWaveTriggerOptions {
  palette?: WavePalette;
  onSwap?: () => void;
}

export interface DotWaveHandle {
  /** Imperatively starts a transition */
  trigger: (options?: DotWaveTriggerOptions) => void;
  /** Deterministically renders a specific progress frame (0..1) */
  renderAt: (progress: number, palette?: WavePalette) => void;
  /** Cancels any active transition and resets visual layers */
  cancel: () => void;
  /** Returns latest FPS & phase telemetry */
  getStats: () => FrameStats;
  /** Whether a transition is currently running */
  isRunning: () => boolean;
  /** Whether WebGL2 initialized successfully */
  isWebGLReady: () => boolean;
  /** Programmatically overrides prefers-reduced-motion detection (null restores media query) */
  setReducedMotionOverride: (value: boolean | null) => void;
  /** Returns the underlying framework-agnostic controller */
  getController: () => DotWaveController | null;
}

export interface DotWaveProps extends Partial<DotWaveConfig> {
  /**
   * Changing this value triggers a DotWave transition.
   * Previous children remain mounted during the short halftone dissolve and swap
   * to the new children automatically at the hidden onSwap point (~0.095-0.105).
   */
  trigger?: unknown;
  /** Wave color palette (default: 'warm') */
  palette?: WavePalette;
  /** Card background color used for halftone screen-door & RGB bleed (CSS color or [r,g,b] 0..1) */
  bgColor?: string | Rgb01;
  /** Card border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
  /** Overscan bleed in px for SVG RGB chromatic refraction (default: 18) */
  bleedPx?: number;
  /**
   * Optional slot rendered crisp ABOVE the WebGL canvas overlay (unaffected by wave & RGB filter).
   * Also swaps in sync with `onSwap`. By default all children sit under the effect.
   */
  overlay?: ReactNode;
  /** Optional className for the overlay slot wrapper */
  overlayClassName?: string;
  /** Optional inline style for the overlay slot wrapper */
  overlayStyle?: CSSProperties;
  /** Class name for the outer card container */
  className?: string;
  /** Inline style for the outer card container */
  style?: CSSProperties;
  /** Class name for the inner content wrapper */
  contentClassName?: string;
  /** Inline style for the inner content wrapper */
  contentStyle?: CSSProperties;
  /** Optional aria-live attribute on the container */
  'aria-live'?: 'off' | 'polite' | 'assertive';
  /** Called right at the hidden swap point (~0.095-0.105) */
  onSwap?: () => void;
  /** Called on every animation frame with live FPS telemetry */
  onStats?: (stats: FrameStats) => void;
  /** Called when a transition finishes */
  onComplete?: (summary: FrameStats) => void;
  children: ReactNode;
}

const IDLE_STATS: FrameStats = {
  phase: 'idle',
  progress: 0,
  currentFps: 0,
  avgFps: 0,
  minFps: 0,
  p95FrameMs: 0,
  frameCount: 0,
  droppedFrames: 0,
};

function resolveCssBg(bgColor: string | Rgb01 | undefined): string | undefined {
  if (!bgColor) return undefined;
  return Array.isArray(bgColor) ? rgb01ToCss(bgColor) : bgColor;
}

export const DotWave = forwardRef<DotWaveHandle, DotWaveProps>(function DotWave(
  {
    trigger,
    palette = 'warm',
    reveal = DEFAULT_CONFIG.reveal,
    origin = DEFAULT_CONFIG.origin,
    durationMs = DEFAULT_CONFIG.durationMs,
    afterglow = DEFAULT_CONFIG.afterglow,
    cellSize = DEFAULT_CONFIG.cellSize,
    distortion = DEFAULT_CONFIG.distortion,
    intensity = DEFAULT_CONFIG.intensity,
    breathe = DEFAULT_CONFIG.breathe,
    bgColor,
    borderRadius,
    bleedPx = 18,
    overlay,
    overlayClassName,
    overlayStyle,
    className,
    style,
    contentClassName,
    contentStyle,
    'aria-live': ariaLive,
    onSwap,
    onStats,
    onComplete,
    children,
  },
  ref
) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<DotWaveController | null>(null);

  const callbacksRef = useRef({ onSwap, onStats, onComplete });
  callbacksRef.current = { onSwap, onStats, onComplete };

  const paletteRef = useRef<WavePalette>(palette);
  paletteRef.current = palette;

  // Hold previously committed children/overlay while dissolving until onSwap fires
  const [swappedTrigger, setSwappedTrigger] = useState<unknown>(trigger);
  const activeTriggerRef = useRef<unknown>(trigger);
  const lastCommittedChildrenRef = useRef<ReactNode>(children);
  const lastCommittedOverlayRef = useRef<ReactNode>(overlay);

  const hasTrigger = trigger !== undefined;
  const isPendingSwap = hasTrigger && !Object.is(trigger, swappedTrigger);

  const visibleChildren = isPendingSwap ? lastCommittedChildrenRef.current : children;
  const visibleOverlay = isPendingSwap ? lastCommittedOverlayRef.current : overlay;

  // 1. Mount & destroy the WebGL2 + SVG controller once
  useIsomorphicLayoutEffect(() => {
    const card = cardRef.current;
    const content = contentRef.current;
    const canvas = canvasRef.current;
    if (!card || !content || !canvas) return;

    const controller = new DotWaveController({
      card,
      content,
      canvas,
      palette: paletteRef.current,
      bgColor,
      borderRadius,
      reveal,
      origin,
      durationMs,
      afterglow,
      cellSize,
      distortion,
      intensity,
      breathe,
      onStats: (stats) => callbacksRef.current.onStats?.(stats),
      onComplete: (summary) => callbacksRef.current.onComplete?.(summary),
    });

    controllerRef.current = controller;

    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
    // Controller lifecycle is strictly mount/unmount; prop updates sync below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Sync live config, background, and radius updates BEFORE any trigger runs
  const bgKey = Array.isArray(bgColor) ? bgColor.join(',') : bgColor;
  useIsomorphicLayoutEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;

    controller.updateConfig({
      reveal,
      origin,
      durationMs,
      afterglow,
      cellSize,
      distortion,
      intensity,
      breathe,
    });
    controller.setBgColor(bgColor);
    controller.setBorderRadius(borderRadius);
  }, [
    reveal,
    origin,
    durationMs,
    afterglow,
    cellSize,
    distortion,
    intensity,
    breathe,
    bgKey,
    borderRadius,
  ]);

  // 3. Commit latest stable children and launch transition whenever `trigger` changes
  useIsomorphicLayoutEffect(() => {
    if (!isPendingSwap) {
      lastCommittedChildrenRef.current = children;
      lastCommittedOverlayRef.current = overlay;
    }

    if (!hasTrigger || Object.is(trigger, activeTriggerRef.current)) {
      return;
    }

    activeTriggerRef.current = trigger;
    const controller = controllerRef.current;

    if (Object.is(trigger, swappedTrigger)) {
      controller?.cancel();
      return;
    }

    const targetTrigger = trigger;
    if (!controller) {
      setSwappedTrigger(targetTrigger);
      callbacksRef.current.onSwap?.();
      return;
    }

    controller.trigger(palette, () => {
      setSwappedTrigger(targetTrigger);
      callbacksRef.current.onSwap?.();
    });
  }, [trigger, swappedTrigger, isPendingSwap, hasTrigger, palette, children, overlay]);

  useImperativeHandle(
    ref,
    () => ({
      trigger: (options) => {
        const controller = controllerRef.current;
        if (!controller) {
          options?.onSwap?.();
          callbacksRef.current.onSwap?.();
          return;
        }
        controller.trigger(options?.palette ?? paletteRef.current, () => {
          options?.onSwap?.();
          callbacksRef.current.onSwap?.();
        });
      },
      renderAt: (progress, forcedPalette) => {
        controllerRef.current?.renderAt(progress, forcedPalette ?? paletteRef.current);
      },
      cancel: () => {
        controllerRef.current?.cancel();
      },
      getStats: () => controllerRef.current?.getLastStats() ?? { ...IDLE_STATS },
      isRunning: () => controllerRef.current?.isRunning() ?? false,
      isWebGLReady: () => controllerRef.current?.isWebGLReady() ?? false,
      setReducedMotionOverride: (value) => {
        controllerRef.current?.setReducedMotionOverride(value);
      },
      getController: () => controllerRef.current,
    }),
    []
  );

  const cssBg = resolveCssBg(bgColor);
  const bleed = Math.max(0, bleedPx);

  return (
    <div
      ref={cardRef}
      className={className}
      aria-live={ariaLive}
      data-dotwave-root=""
      style={{
        position: 'relative',
        overflow: 'hidden',
        isolation: 'isolate',
        willChange: 'transform',
        ...(cssBg ? { backgroundColor: cssBg } : {}),
        ...(borderRadius !== undefined ? { borderRadius } : {}),
        ...style,
      }}
    >
      <div
        ref={contentRef}
        data-dotwave-content=""
        style={{
          position: 'relative',
          zIndex: 1,
          width: bleed > 0 ? `calc(100% + ${bleed * 2}px)` : '100%',
          height: bleed > 0 ? `calc(100% + ${bleed * 2}px)` : '100%',
          margin: bleed > 0 ? -bleed : 0,
          padding: bleed,
          boxSizing: 'border-box',
          backgroundColor: cssBg ?? 'inherit',
          willChange: 'filter, opacity',
        }}
      >
        <div
          className={contentClassName}
          style={{
            width: '100%',
            height: '100%',
            ...contentStyle,
          }}
        >
          {visibleChildren}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        data-dotwave-canvas=""
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 2,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          opacity: 0,
        }}
      />

      {visibleOverlay != null ? (
        <div
          data-dotwave-overlay=""
          className={overlayClassName}
          style={{
            position: 'absolute',
            zIndex: 3,
            ...overlayStyle,
          }}
        >
          {visibleOverlay}
        </div>
      ) : null}
    </div>
  );
});
