'use client';

import { useCallback, useMemo, useRef, type RefObject } from 'react';
import type { PrismFrameStats, PrismGlass } from '../effects/prism/index.js';
import type {
  OpticalPrismHandle,
  OpticalPrismTriggerOptions,
} from './OpticalPrism.js';

export interface UseOpticalPrismResult {
  ref: RefObject<OpticalPrismHandle | null>;
  trigger: (options?: OpticalPrismTriggerOptions) => void;
  renderAt: (progress: number, glass?: PrismGlass) => void;
  cancel: () => void;
  getStats: () => PrismFrameStats | null;
  isRunning: () => boolean;
  isWebGLReady: () => boolean;
}

/**
 * Convenience hook for imperative control of an `<OpticalPrism ref={ref} />` instance.
 */
export function useOpticalPrism(): UseOpticalPrismResult {
  const ref = useRef<OpticalPrismHandle | null>(null);

  const trigger = useCallback((options?: OpticalPrismTriggerOptions) => {
    ref.current?.trigger(options);
  }, []);

  const renderAt = useCallback((progress: number, glass?: PrismGlass) => {
    ref.current?.renderAt(progress, glass);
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
