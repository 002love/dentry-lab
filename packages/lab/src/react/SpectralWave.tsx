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
  DEFAULT_SPECTRAL_CONFIG,
  SpectralWaveController,
  type SpectralFrameStats,
  type SpectralPalette,
  type SpectralWaveConfig,
} from '../effects/spectral/index.js';
import { rgb01ToCss, type Rgb01 } from '../engine/index.js';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface SpectralWaveTriggerOptions {
  palette?: SpectralPalette;
  onSwap?: () => void;
}

export interface SpectralWaveHandle {
  /** Imperatively starts a Spectral Wave transition */
  trigger: (options?: SpectralWaveTriggerOptions) => void;
  /** Deterministically renders a specific progress frame (0..1) */
  renderAt: (progress: number, palette?: SpectralPalette) => void;
  /** Cancels any active transition and resets visual layers */
  cancel: () => void;
  /** Returns latest FPS & phase telemetry */
  getStats: () => SpectralFrameStats;
  /** Whether a transition is currently running */
  isRunning: () => boolean;
  /** Whether WebGL2 initialized successfully */
  isWebGLReady: () => boolean;
  /** Programmatically overrides prefers-reduced-motion detection (null restores media query) */
  setReducedMotionOverride: (value: boolean | null) => void;
  /** Normalized progress at which children swap (peak wave + blur + dispersion) */
  getSwapPoint: () => number;
  /** Returns the underlying framework-agnostic controller */
  getController: () => SpectralWaveController | null;
}

export interface SpectralWaveProps extends Partial<SpectralWaveConfig> {
  /**
   * Changing this value triggers a Spectral Wave transition.
   * Previous children stay mounted until the wave core + progressive blur peak
   * (~0.41), then swap seamlessly beneath the spectral veil.
   */
  trigger?: unknown;
  /** Surface background color of the card (also used for the opaque content bleed) */
  bgColor?: string | Rgb01;
  /** Container border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
  /**
   * Overscan bleed in px around the content wrapper so the SVG chromatic refraction
   * never samples transparent edges (default: 18)
   */
  bleedPx?: number;
  /** Optional slot rendered crisp ABOVE the spectral overlay (swaps in sync with `onSwap`). */
  overlay?: ReactNode;
  /** Optional className for the overlay slot wrapper */
  overlayClassName?: string;
  /** Optional inline style for the overlay slot wrapper */
  overlayStyle?: CSSProperties;
  /** Class name for the outer container */
  className?: string;
  /** Inline style for the outer container */
  style?: CSSProperties;
  /** Class name for the inner content wrapper */
  contentClassName?: string;
  /** Inline style for the inner content wrapper */
  contentStyle?: CSSProperties;
  /** Optional aria-live attribute on the container */
  'aria-live'?: 'off' | 'polite' | 'assertive';
  /** Called at the peak of the wave & blur (~0.41) when content swaps */
  onSwap?: () => void;
  /** Called on every animation frame with live FPS telemetry */
  onStats?: (stats: SpectralFrameStats) => void;
  /** Called when a transition finishes */
  onComplete?: (summary: SpectralFrameStats) => void;
  children: ReactNode;
}

const IDLE_STATS: SpectralFrameStats = {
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

export const SpectralWave = forwardRef<SpectralWaveHandle, SpectralWaveProps>(
  function SpectralWave(
    {
      trigger,
      palette = DEFAULT_SPECTRAL_CONFIG.palette,
      origin = DEFAULT_SPECTRAL_CONFIG.origin,
      originPoint = DEFAULT_SPECTRAL_CONFIG.originPoint,
      durationMs = DEFAULT_SPECTRAL_CONFIG.durationMs,
      intensity = DEFAULT_SPECTRAL_CONFIG.intensity,
      dispersion = DEFAULT_SPECTRAL_CONFIG.dispersion,
      blur = DEFAULT_SPECTRAL_CONFIG.blur,
      sparkles = DEFAULT_SPECTRAL_CONFIG.sparkles,
      rimGlow = DEFAULT_SPECTRAL_CONFIG.rimGlow,
      breathe = DEFAULT_SPECTRAL_CONFIG.breathe,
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
    const controllerRef = useRef<SpectralWaveController | null>(null);

    const callbacksRef = useRef({ onSwap, onStats, onComplete });
    callbacksRef.current = { onSwap, onStats, onComplete };

    const paletteRef = useRef<SpectralPalette>(palette);
    paletteRef.current = palette;

    // Hold previously committed children/overlay until the wave core peaks
    const [swappedTrigger, setSwappedTrigger] = useState<unknown>(trigger);
    const activeTriggerRef = useRef<unknown>(trigger);
    const lastCommittedChildrenRef = useRef<ReactNode>(children);
    const lastCommittedOverlayRef = useRef<ReactNode>(overlay);

    const hasTrigger = trigger !== undefined;
    const isPendingSwap = hasTrigger && !Object.is(trigger, swappedTrigger);

    const visibleChildren = isPendingSwap
      ? lastCommittedChildrenRef.current
      : children;
    const visibleOverlay = isPendingSwap
      ? lastCommittedOverlayRef.current
      : overlay;

    // 1. Mount & destroy the WebGL2 + SVG + localized blur controller once
    useIsomorphicLayoutEffect(() => {
      const card = cardRef.current;
      const content = contentRef.current;
      const canvas = canvasRef.current;
      if (!card || !content || !canvas) return;

      const controller = new SpectralWaveController({
        card,
        content,
        canvas,
        bgColor,
        borderRadius,
        palette: paletteRef.current,
        origin,
        originPoint,
        durationMs,
        intensity,
        dispersion,
        blur,
        sparkles,
        rimGlow,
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
    const originPointKey = originPoint ? `${originPoint[0]},${originPoint[1]}` : '';
    useIsomorphicLayoutEffect(() => {
      const controller = controllerRef.current;
      if (!controller) return;

      controller.updateConfig({
        palette,
        origin,
        originPoint,
        durationMs,
        intensity,
        dispersion,
        blur,
        sparkles,
        rimGlow,
        breathe,
      });
      controller.setBgColor(bgColor);
      controller.setBorderRadius(borderRadius);
    }, [
      palette,
      origin,
      originPointKey,
      durationMs,
      intensity,
      dispersion,
      blur,
      sparkles,
      rimGlow,
      breathe,
      bgKey,
      borderRadius,
    ]);

    // 3. Commit latest stable children and launch the wave whenever `trigger` changes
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
          setSwappedTrigger(activeTriggerRef.current);
          controllerRef.current?.renderAt(
            progress,
            forcedPalette ?? paletteRef.current
          );
        },
        cancel: () => {
          setSwappedTrigger(activeTriggerRef.current);
          controllerRef.current?.cancel();
        },
        getStats: () => controllerRef.current?.getLastStats() ?? { ...IDLE_STATS },
        isRunning: () => controllerRef.current?.isRunning() ?? false,
        isWebGLReady: () => controllerRef.current?.isWebGLReady() ?? false,
        setReducedMotionOverride: (value) => {
          controllerRef.current?.setReducedMotionOverride(value);
        },
        getSwapPoint: () => controllerRef.current?.getSwapPoint() ?? 0.41,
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
        data-spectral-root=""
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
          data-spectral-content=""
          style={{
            position: 'relative',
            zIndex: 1,
            width: bleed > 0 ? `calc(100% + ${bleed * 2}px)` : '100%',
            height: bleed > 0 ? `calc(100% + ${bleed * 2}px)` : '100%',
            margin: bleed > 0 ? -bleed : 0,
            padding: bleed,
            boxSizing: 'border-box',
            backgroundColor: cssBg ?? 'inherit',
            transformOrigin: '50% 50%',
            willChange: 'filter, transform, opacity',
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
          data-spectral-canvas=""
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 3,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            opacity: 0,
          }}
        />

        {visibleOverlay != null ? (
          <div
            data-spectral-overlay=""
            className={overlayClassName}
            style={{
              position: 'absolute',
              zIndex: 4,
              ...overlayStyle,
            }}
          >
            {visibleOverlay}
          </div>
        ) : null}
      </div>
    );
  }
);
