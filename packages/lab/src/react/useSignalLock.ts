'use client';

import { useCallback, useMemo, useRef, type RefObject } from 'react';
import type {
  SignalFrameStats,
  SignalPalette,
} from '../effects/signal/index.js';
import type {
  SignalLockHandle,
  SignalLockTriggerOptions,
} from './SignalLock.js';

export interface UseSignalLockResult {
  ref: RefObject<SignalLockHandle | null>;
  trigger: (options?: SignalLockTriggerOptions) => void;
  renderAt: (progress: number, palette?: SignalPalette) => void;
  cancel: () => void;
  getStats: () => SignalFrameStats | null;
  isRunning: () => boolean;
  isWebGLReady: () => boolean;
}

/**
 * Convenience hook for imperative control of a `<SignalLock ref={ref} />` instance.
 */
export function useSignalLock(): UseSignalLockResult {
  const ref = useRef<SignalLockHandle | null>(null);

  const trigger = useCallback((options?: SignalLockTriggerOptions) => {
    ref.current?.trigger(options);
  }, []);

  const renderAt = useCallback((progress: number, palette?: SignalPalette) => {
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
