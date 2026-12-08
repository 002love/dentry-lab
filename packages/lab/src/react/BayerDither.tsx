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
  BayerDitherController,
  DEFAULT_DITHER_CONFIG,
  type BayerDitherConfig,
  type DitherFrameStats,
  type DitherPalette,
} from '../effects/dither/index.js';
import { rgb01ToCss, type Rgb01 } from '../engine/index.js';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface BayerDitherTriggerOptions {
  palette?: DitherPalette;
  onSwap?: () => void;
}

export interface BayerDitherHandle {
  /** Imperatively starts a Bayer Dither / E-Ink refresh transition */
  trigger: (options?: BayerDitherTriggerOptions) => void;
  /** Deterministically renders a specific progress frame (0..1) */
  renderAt: (progress: number, palette?: DitherPalette) => void;
  /** Cancels any active transition and resets visual layers */
  cancel: () => void;
  /** Returns latest FPS & phase telemetry */
  getStats: () => DitherFrameStats;
  /** Whether a transition is currently running */
  isRunning: () => boolean;
  /** Whether WebGL2 initialized successfully */
  isWebGLReady: () => boolean;
  /** Programmatically overrides prefers-reduced-motion detection (null restores media query) */
  setReducedMotionOverride: (value: boolean | null) => void;
  /** Returns the underlying framework-agnostic controller */
  getController: () => BayerDitherController | null;
}

export interface BayerDitherProps extends Partial<BayerDitherConfig> {
  /**
   * Changing this value triggers a dither refresh. Previous children stay mounted
   * while the ink clears and swap invisibly beneath the closed Bayer mask (~0.16).
   */
  trigger?: unknown;
  /** Surface background color used for the ink mask and SVG overscan bleed */
  bgColor?: string | Rgb01;
  /** Container border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
  /** Overscan bleed in px for the SVG line-shift filter (default: 18) */
  bleedPx?: number;
  /**
   * Optional slot rendered crisp ABOVE the WebGL dither overlay.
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
  /** Called right at the hidden ink-closed swap point (~0.16) */
  onSwap?: () => void;
  /** Called on every animation frame with live FPS telemetry */
  onStats?: (stats: DitherFrameStats) => void;
  /** Called when a transition finishes (after the residual pixels settle) */
  onComplete?: (summary: DitherFrameStats) => void;
  children: ReactNode;
}

const IDLE_STATS: DitherFrameStats = {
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

export const BayerDither = forwardRef<BayerDitherHandle, BayerDitherProps>(
  function BayerDither(
    {
      trigger,
      palette = DEFAULT_DITHER_CONFIG.palette,
      direction = DEFAULT_DITHER_CONFIG.direction,
      matrix = DEFAULT_DITHER_CONFIG.matrix,
      pixelSize = DEFAULT_DITHER_CONFIG.pixelSize,
      scanGlow = DEFAULT_DITHER_CONFIG.scanGlow,
      scanJitter = DEFAULT_DITHER_CONFIG.scanJitter,
      settleTail = DEFAULT_DITHER_CONFIG.settleTail,
      durationMs = DEFAULT_DITHER_CONFIG.durationMs,
      breathe = DEFAULT_DITHER_CONFIG.breathe,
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
    const controllerRef = useRef<BayerDitherController | null>(null);

    const callbacksRef = useRef({ onSwap, onStats, onComplete });
    callbacksRef.current = { onSwap, onStats, onComplete };

    const paletteRef = useRef<DitherPalette>(palette);
    paletteRef.current = palette;

    // Hold previously committed children/overlay during the ink clear until onSwap fires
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

      const controller = new BayerDitherController({
        card,
        content,
        canvas,
        palette: paletteRef.current,
        direction,
        matrix,
        pixelSize,
        scanGlow,
        scanJitter,
        settleTail,
        durationMs,
        breathe,
        bgColor,
        borderRadius,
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
        palette,
        direction,
        matrix,
        pixelSize,
        scanGlow,
        scanJitter,
        settleTail,
        durationMs,
        breathe,
      });
      controller.setBgColor(bgColor);
      controller.setBorderRadius(borderRadius);
    }, [
      palette,
      direction,
      matrix,
      pixelSize,
      scanGlow,
      scanJitter,
      settleTail,
      durationMs,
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
          setSwappedTrigger(activeTriggerRef.current);
          controllerRef.current?.renderAt(progress, forcedPalette ?? paletteRef.current);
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
        data-dither-root=""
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
        {/* Zero-jump bleed: opaque wrapper overscans the card by `bleed` px on every side */}
        <div
          ref={contentRef}
          data-dither-content=""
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
          data-dither-canvas=""
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            imageRendering: 'pixelated',
            opacity: 0,
          }}
        />

        {visibleOverlay != null ? (
          <div
            data-dither-overlay=""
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
