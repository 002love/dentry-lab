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
  DEFAULT_PRISM_CONFIG,
  OpticalPrismController,
  type OpticalPrismConfig,
  type PrismFrameStats,
  type PrismGlass,
} from '../effects/prism/index.js';
import { rgb01ToCss, type Rgb01 } from '../engine/index.js';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface OpticalPrismTriggerOptions {
  glass?: PrismGlass;
  onSwap?: () => void;
}

export interface OpticalPrismHandle {
  /** Imperatively starts an Optical Prism lens sweep */
  trigger: (options?: OpticalPrismTriggerOptions) => void;
  /** Deterministically renders a specific progress frame (0..1) */
  renderAt: (progress: number, glass?: PrismGlass) => void;
  /** Cancels any active transition and resets visual layers */
  cancel: () => void;
  /** Returns latest FPS & phase telemetry */
  getStats: () => PrismFrameStats;
  /** Whether a transition is currently running */
  isRunning: () => boolean;
  /** Whether WebGL2 initialized successfully */
  isWebGLReady: () => boolean;
  /** Programmatically overrides prefers-reduced-motion detection (null restores media query) */
  setReducedMotionOverride: (value: boolean | null) => void;
  /** Normalized progress at which children swap (lens crest at the card center) */
  getSwapPoint: () => number;
  /** Returns the underlying framework-agnostic controller */
  getController: () => OpticalPrismController | null;
}

export interface OpticalPrismProps extends Partial<OpticalPrismConfig> {
  /**
   * Changing this value triggers an Optical Prism lens wipe.
   * The new children render immediately; the previous children stay on top in a masked
   * snapshot layer and are wiped away exactly where the glass has passed.
   */
  trigger?: unknown;
  /** Surface background color of the card (also used for the opaque content bleed) */
  bgColor?: string | Rgb01;
  /** Container border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
  /**
   * Overscan bleed in px around the content wrapper so the SVG displacement never samples
   * transparent edges (default: 18)
   */
  bleedPx?: number;
  /** Optional slot rendered crisp ABOVE the glass overlay (crossfades along the lens seam). */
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
  /** Called when the lens crest crosses the card center (~0.44); informational only */
  onSwap?: () => void;
  /** Called on every animation frame with live FPS telemetry */
  onStats?: (stats: PrismFrameStats) => void;
  /** Called when a transition finishes */
  onComplete?: (summary: PrismFrameStats) => void;
  children: ReactNode;
}

const IDLE_STATS: PrismFrameStats = {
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

export const OpticalPrism = forwardRef<OpticalPrismHandle, OpticalPrismProps>(
  function OpticalPrism(
    {
      trigger,
      glass = DEFAULT_PRISM_CONFIG.glass,
      shape = DEFAULT_PRISM_CONFIG.shape,
      durationMs = DEFAULT_PRISM_CONFIG.durationMs,
      refraction = DEFAULT_PRISM_CONFIG.refraction,
      dispersion = DEFAULT_PRISM_CONFIG.dispersion,
      thickness = DEFAULT_PRISM_CONFIG.thickness,
      borderGlint = DEFAULT_PRISM_CONFIG.borderGlint,
      breathe = DEFAULT_PRISM_CONFIG.breathe,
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
    const controllerRef = useRef<OpticalPrismController | null>(null);

    const callbacksRef = useRef({ onSwap, onStats, onComplete });
    callbacksRef.current = { onSwap, onStats, onComplete };

    const glassRef = useRef<PrismGlass>(glass);
    glassRef.current = glass;

    // Lens wipe: the new children render live right away; the previous children stay on top
    // in an opaque "ghost" layer that the controller masks away exactly where the glass passed.
    const ghostRef = useRef<HTMLDivElement | null>(null);
    const ghostOverlayRef = useRef<HTMLDivElement | null>(null);
    const overlayRef = useRef<HTMLDivElement | null>(null);
    const [ghost, setGhost] = useState<{ children: ReactNode; overlay: ReactNode } | null>(
      null
    );
    const lastTriggerRef = useRef<unknown>(trigger);
    const lastChildrenRef = useRef<ReactNode>(children);
    const lastOverlayRef = useRef<ReactNode>(overlay);

    const hasTrigger = trigger !== undefined;
    const triggerChanged = hasTrigger && !Object.is(trigger, lastTriggerRef.current);

    // On the very render where `trigger` changes, the ghost already shows the outgoing state
    const ghostChildren = triggerChanged ? lastChildrenRef.current : ghost?.children;
    const ghostOverlay = triggerChanged ? lastOverlayRef.current : ghost?.overlay;
    const showGhost = triggerChanged || ghost !== null;

    // 1. Mount & destroy the WebGL2 + SVG controller once
    useIsomorphicLayoutEffect(() => {
      const card = cardRef.current;
      const content = contentRef.current;
      const canvas = canvasRef.current;
      if (!card || !content || !canvas) return;

      const controller = new OpticalPrismController({
        card,
        content,
        canvas,
        bgColor,
        borderRadius,
        glass: glassRef.current,
        shape,
        durationMs,
        refraction,
        dispersion,
        thickness,
        borderGlint,
        breathe,
        onStats: (stats) => callbacksRef.current.onStats?.(stats),
        onComplete: (summary) => {
          setGhost(null);
          callbacksRef.current.onComplete?.(summary);
        },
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
        glass,
        shape,
        durationMs,
        refraction,
        dispersion,
        thickness,
        borderGlint,
        breathe,
      });
      controller.setBgColor(bgColor);
      controller.setBorderRadius(borderRadius);
    }, [
      glass,
      shape,
      durationMs,
      refraction,
      dispersion,
      thickness,
      borderGlint,
      breathe,
      bgKey,
      borderRadius,
    ]);

    // 3. Remember the latest children and launch the wipe whenever `trigger` changes
    useIsomorphicLayoutEffect(() => {
      if (triggerChanged) {
        const outgoing = { children: lastChildrenRef.current, overlay: lastOverlayRef.current };
        lastTriggerRef.current = trigger;
        const controller = controllerRef.current;

        if (!controller || !ghostRef.current) {
          setGhost(null);
          callbacksRef.current.onSwap?.();
        } else {
          setGhost(outgoing);
          const outgoingLayers = [ghostRef.current];
          const incomingLayers: HTMLElement[] = [];
          // The floating overlay has no opaque backdrop, so it needs a two-sided crossfade
          if (ghostOverlayRef.current) outgoingLayers.push(ghostOverlayRef.current);
          if (overlayRef.current) incomingLayers.push(overlayRef.current);
          controller.setWipeLayers(outgoingLayers, incomingLayers);
          // onSwap is informational now: it fires when the crest crosses the card center
          controller.trigger(glass, () => callbacksRef.current.onSwap?.());
        }
      }

      lastChildrenRef.current = children;
      lastOverlayRef.current = overlay;
    });

    useImperativeHandle(
      ref,
      () => ({
        trigger: (options) => {
          const controller = controllerRef.current;
          setGhost(null);
          controller?.clearWipeLayers();
          if (!controller) {
            options?.onSwap?.();
            callbacksRef.current.onSwap?.();
            return;
          }
          controller.trigger(options?.glass ?? glassRef.current, () => {
            options?.onSwap?.();
            callbacksRef.current.onSwap?.();
          });
        },
        renderAt: (progress, forcedGlass) => {
          setGhost(null);
          controllerRef.current?.renderAt(progress, forcedGlass ?? glassRef.current);
        },
        cancel: () => {
          setGhost(null);
          controllerRef.current?.cancel();
        },
        getStats: () => controllerRef.current?.getLastStats() ?? { ...IDLE_STATS },
        isRunning: () => controllerRef.current?.isRunning() ?? false,
        isWebGLReady: () => controllerRef.current?.isWebGLReady() ?? false,
        setReducedMotionOverride: (value) => {
          controllerRef.current?.setReducedMotionOverride(value);
        },
        getSwapPoint: () => controllerRef.current?.getSwapPoint() ?? 0.44,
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
        data-prism-root=""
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
          data-prism-content=""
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
              // Own stacking context so the ghost always paints above the live content
              isolation: 'isolate',
              ...contentStyle,
            }}
          >
            {children}
          </div>

          {showGhost ? (
            <div
              ref={ghostRef}
              data-prism-ghost=""
              aria-hidden="true"
              inert
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 1,
                padding: bleed,
                boxSizing: 'border-box',
                backgroundColor: cssBg ?? 'inherit',
                pointerEvents: 'none',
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
                {ghostChildren}
              </div>
            </div>
          ) : null}
        </div>

        <canvas
          ref={canvasRef}
          data-prism-canvas=""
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

        {overlay != null ? (
          <div
            ref={overlayRef}
            data-prism-overlay=""
            className={overlayClassName}
            style={{
              position: 'absolute',
              zIndex: 3,
              ...overlayStyle,
            }}
          >
            {overlay}
          </div>
        ) : null}

        {showGhost && ghostOverlay != null ? (
          <div
            ref={ghostOverlayRef}
            data-prism-overlay-ghost=""
            aria-hidden="true"
            inert
            className={overlayClassName}
            style={{
              position: 'absolute',
              zIndex: 3,
              pointerEvents: 'none',
              ...overlayStyle,
            }}
          >
            {ghostOverlay}
          </div>
        ) : null}
      </div>
    );
  }
);
