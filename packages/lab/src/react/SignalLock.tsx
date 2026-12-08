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
  DEFAULT_SIGNAL_CONFIG,
  SignalLockController,
  type SignalFrameStats,
  type SignalLockConfig,
  type SignalPalette,
} from '../effects/signal/index.js';
import { rgb01ToCss, type Rgb01 } from '../engine/index.js';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface SignalLockTriggerOptions {
  palette?: SignalPalette;
  onSwap?: () => void;
}

export interface SignalLockHandle {
  /** Imperatively starts a CRT Signal Lock transition */
  trigger: (options?: SignalLockTriggerOptions) => void;
  /** Deterministically renders a specific progress frame (0..1) */
  renderAt: (progress: number, palette?: SignalPalette) => void;
  /** Cancels any active transition and resets visual layers */
  cancel: () => void;
  /** Returns latest FPS & phase telemetry */
  getStats: () => SignalFrameStats;
  /** Whether a transition is currently running */
  isRunning: () => boolean;
  /** Whether WebGL2 initialized successfully */
  isWebGLReady: () => boolean;
  /** Programmatically overrides prefers-reduced-motion detection (null restores media query) */
  setReducedMotionOverride: (value: boolean | null) => void;
  /** Returns the underlying framework-agnostic controller */
  getController: () => SignalLockController | null;
}

export interface SignalLockProps extends Partial<SignalLockConfig> {
  /**
   * Changing this value triggers a Signal Lock transition.
   * Previous children stay mounted while the picture loses sync and collapses into the
   * phosphor beam, then swap invisibly at ~0.24 before the new content snaps into focus.
   */
  trigger?: unknown;
  /** Phosphor palette (default: 'pvm') */
  palette?: SignalPalette;
  /** Surface background color used for the opaque overscan bleed & matte tube veil */
  bgColor?: string | Rgb01;
  /** Container border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
  /** Overscan bleed in px for the SVG horizontal tear & R/B misconvergence (default: 18) */
  bleedPx?: number;
  /**
   * Optional slot rendered crisp ABOVE the WebGL CRT overlay.
   * Swaps in sync with `onSwap`.
   */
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
  /** Called right at the hidden phosphor-beam swap point (~0.24) */
  onSwap?: () => void;
  /** Called on every animation frame with live FPS telemetry */
  onStats?: (stats: SignalFrameStats) => void;
  /** Called when a transition finishes */
  onComplete?: (summary: SignalFrameStats) => void;
  children: ReactNode;
}

const IDLE_STATS: SignalFrameStats = {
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

export const SignalLock = forwardRef<SignalLockHandle, SignalLockProps>(
  function SignalLock(
    {
      trigger,
      palette = 'pvm',
      durationMs = DEFAULT_SIGNAL_CONFIG.durationMs,
      glitchStrength = DEFAULT_SIGNAL_CONFIG.glitchStrength,
      scanlines = DEFAULT_SIGNAL_CONFIG.scanlines,
      rgbSplit = DEFAULT_SIGNAL_CONFIG.rgbSplit,
      snapBounce = DEFAULT_SIGNAL_CONFIG.snapBounce,
      breathe = DEFAULT_SIGNAL_CONFIG.breathe,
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
    const controllerRef = useRef<SignalLockController | null>(null);

    const callbacksRef = useRef({ onSwap, onStats, onComplete });
    callbacksRef.current = { onSwap, onStats, onComplete };

    const paletteRef = useRef<SignalPalette>(palette);
    paletteRef.current = palette;

    // Hold previously committed children/overlay while the old signal collapses, until onSwap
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

    // 1. Mount & destroy the WebGL2 + SVG controller once
    useIsomorphicLayoutEffect(() => {
      const card = cardRef.current;
      const content = contentRef.current;
      const canvas = canvasRef.current;
      if (!card || !content || !canvas) return;

      const controller = new SignalLockController({
        card,
        content,
        canvas,
        palette: paletteRef.current,
        bgColor,
        borderRadius,
        durationMs,
        glitchStrength,
        scanlines,
        rgbSplit,
        snapBounce,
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
        durationMs,
        glitchStrength,
        scanlines,
        rgbSplit,
        snapBounce,
        breathe,
      });
      controller.setBgColor(bgColor);
      controller.setBorderRadius(borderRadius);
    }, [
      durationMs,
      glitchStrength,
      scanlines,
      rgbSplit,
      snapBounce,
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
    }, [
      trigger,
      swappedTrigger,
      isPendingSwap,
      hasTrigger,
      palette,
      children,
      overlay,
    ]);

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
          controllerRef.current?.renderAt(progress, forcedPalette ?? paletteRef.current);
        },
        cancel: () => {
          setSwappedTrigger(activeTriggerRef.current);
          controllerRef.current?.cancel();
        },
        getStats: () =>
          controllerRef.current?.getLastStats() ?? { ...IDLE_STATS },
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
        data-signal-root=""
        style={{
          position: 'relative',
          overflow: 'hidden',
          isolation: 'isolate',
          ...(cssBg ? { backgroundColor: cssBg } : {}),
          ...(borderRadius !== undefined ? { borderRadius } : {}),
          ...style,
        }}
      >
        <div
          ref={contentRef}
          data-signal-content=""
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
            willChange: 'filter, opacity, transform',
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
          data-signal-canvas=""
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
            data-signal-overlay=""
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
  }
);
