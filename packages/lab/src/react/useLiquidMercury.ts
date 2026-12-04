'use client';

import { useCallback, useMemo, useRef, type RefObject } from 'react';
import type {
  MercuryFrameStats,
  MercuryMaterial,
} from '../effects/mercury/index.js';
import type {
  LiquidMercuryHandle,
  LiquidMercuryTriggerOptions,
} from './LiquidMercury.js';

export interface UseLiquidMercuryResult {
  ref: RefObject<LiquidMercuryHandle | null>;
  trigger: (options?: LiquidMercuryTriggerOptions) => void;
  renderAt: (progress: number, material?: MercuryMaterial) => void;
  cancel: () => void;
  getStats: () => MercuryFrameStats | null;
  isRunning: () => boolean;
  isWebGLReady: () => boolean;
}

/**
 * Convenience hook for imperative control of a `<LiquidMercury ref={ref} />` instance.
 */
export function useLiquidMercury(): UseLiquidMercuryResult {
  const ref = useRef<LiquidMercuryHandle | null>(null);

  const trigger = useCallback((options?: LiquidMercuryTriggerOptions) => {
    ref.current?.trigger(options);
  }, []);

  const renderAt = useCallback(
    (progress: number, material?: MercuryMaterial) => {
      ref.current?.renderAt(progress, material);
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
