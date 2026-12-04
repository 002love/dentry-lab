'use client';

import { useCallback, useMemo, useRef, type RefObject } from 'react';
import type { FrameStats, WavePalette } from '../effects/dotwave/index.js';
import type { DotWaveHandle, DotWaveTriggerOptions } from './DotWave.js';

export interface UseDotWaveResult {
  ref: RefObject<DotWaveHandle | null>;
  trigger: (options?: DotWaveTriggerOptions) => void;
  renderAt: (progress: number, palette?: WavePalette) => void;
  cancel: () => void;
  getStats: () => FrameStats | null;
  isRunning: () => boolean;
  isWebGLReady: () => boolean;
}

/**
 * Convenience hook for imperative control of a `<DotWave ref={ref} />` instance.
 */
export function useDotWave(): UseDotWaveResult {
  const ref = useRef<DotWaveHandle | null>(null);

  const trigger = useCallback((options?: DotWaveTriggerOptions) => {
    ref.current?.trigger(options);
  }, []);

  const renderAt = useCallback((progress: number, palette?: WavePalette) => {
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
