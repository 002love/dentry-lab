'use client';

import { useCallback, useMemo, useRef, type RefObject } from 'react';
import type { DitherFrameStats, DitherPalette } from '../effects/dither/index.js';
import type { BayerDitherHandle, BayerDitherTriggerOptions } from './BayerDither.js';

export interface UseBayerDitherResult {
  ref: RefObject<BayerDitherHandle | null>;
  trigger: (options?: BayerDitherTriggerOptions) => void;
  renderAt: (progress: number, palette?: DitherPalette) => void;
  cancel: () => void;
  getStats: () => DitherFrameStats | null;
  isRunning: () => boolean;
  isWebGLReady: () => boolean;
}

/**
 * Convenience hook for imperative control of a `<BayerDither ref={ref} />` instance.
 */
export function useBayerDither(): UseBayerDitherResult {
  const ref = useRef<BayerDitherHandle | null>(null);

  const trigger = useCallback((options?: BayerDitherTriggerOptions) => {
    ref.current?.trigger(options);
  }, []);

  const renderAt = useCallback((progress: number, palette?: DitherPalette) => {
    ref.current?.renderAt(progress, palette);
  }, []);

  const cancel = useCallback(() => {
    ref.current?.cancel();
  }, []);

  const getStats = useCallback(() => {
    return ref.current ? ref.current.getStats() : null;
  }, []);

  const isRunning = useCallback(() => {
    return ref.current?.isRunning() ?? false;
  }, []);

  const isWebGLReady = useCallback(() => {
    return ref.current?.isWebGLReady() ?? false;
  }, []);

  return useMemo(
    () => ({
      ref,
      trigger,
      renderAt,
      cancel,
      getStats,
      isRunning,
      isWebGLReady,
    }),
    [trigger, renderAt, cancel, getStats, isRunning, isWebGLReady]
  );
}
