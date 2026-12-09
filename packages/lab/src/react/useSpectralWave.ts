'use client';

import { useCallback, useMemo, useRef, type RefObject } from 'react';
import type { SpectralFrameStats, SpectralPalette } from '../effects/spectral/index.js';
import type {
  SpectralWaveHandle,
  SpectralWaveTriggerOptions,
} from './SpectralWave.js';

export interface UseSpectralWaveResult {
  ref: RefObject<SpectralWaveHandle | null>;
  trigger: (options?: SpectralWaveTriggerOptions) => void;
  renderAt: (progress: number, palette?: SpectralPalette) => void;
  cancel: () => void;
  getStats: () => SpectralFrameStats | null;
  isRunning: () => boolean;
  isWebGLReady: () => boolean;
}

/**
 * Convenience hook for imperative control of a `<SpectralWave ref={ref} />` instance.
 */
export function useSpectralWave(): UseSpectralWaveResult {
  const ref = useRef<SpectralWaveHandle | null>(null);

  const trigger = useCallback((options?: SpectralWaveTriggerOptions) => {
    ref.current?.trigger(options);
  }, []);

  const renderAt = useCallback((progress: number, palette?: SpectralPalette) => {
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
