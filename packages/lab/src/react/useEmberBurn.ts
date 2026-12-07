'use client';

import { useCallback, useMemo, useRef, type RefObject } from 'react';
import type {
  EmberFrameStats,
  EmberPalette,
} from '../effects/ember/index.js';
import type {
  EmberBurnHandle,
  EmberBurnTriggerOptions,
} from './EmberBurn.js';

export interface UseEmberBurnResult {
  ref: RefObject<EmberBurnHandle | null>;
  trigger: (options?: EmberBurnTriggerOptions) => void;
  renderAt: (
    progress: number,
    palette?: EmberPalette,
    originPoint?: readonly [number, number] | null
  ) => void;
  cancel: () => void;
  getStats: () => EmberFrameStats | null;
  isRunning: () => boolean;
  isWebGLReady: () => boolean;
}

/**
 * Convenience hook for imperative control of an `<EmberBurn ref={ref} />` instance.
 */
export function useEmberBurn(): UseEmberBurnResult {
  const ref = useRef<EmberBurnHandle | null>(null);

  const trigger = useCallback((options?: EmberBurnTriggerOptions) => {
    ref.current?.trigger(options);
  }, []);

  const renderAt = useCallback(
    (
      progress: number,
      palette?: EmberPalette,
      originPoint?: readonly [number, number] | null
    ) => {
      ref.current?.renderAt(progress, palette, originPoint);
    },
    []
  );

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
