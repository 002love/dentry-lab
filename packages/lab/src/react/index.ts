'use client';

export {
  BayerDither,
  type BayerDitherHandle,
  type BayerDitherProps,
  type BayerDitherTriggerOptions,
} from './BayerDither.js';
export { useBayerDither, type UseBayerDitherResult } from './useBayerDither.js';
export {
  DotWave,
  type DotWaveHandle,
  type DotWaveProps,
  type DotWaveTriggerOptions,
} from './DotWave.js';
export { useDotWave, type UseDotWaveResult } from './useDotWave.js';
export {
  EmberBurn,
  type EmberBurnHandle,
  type EmberBurnProps,
  type EmberBurnTriggerOptions,
} from './EmberBurn.js';
export { useEmberBurn, type UseEmberBurnResult } from './useEmberBurn.js';
export {
  LiquidMercury,
  type LiquidMercuryHandle,
  type LiquidMercuryProps,
  type LiquidMercuryTriggerOptions,
} from './LiquidMercury.js';
export {
  useLiquidMercury,
  type UseLiquidMercuryResult,
} from './useLiquidMercury.js';
export {
  SignalLock,
  type SignalLockHandle,
  type SignalLockProps,
  type SignalLockTriggerOptions,
} from './SignalLock.js';
export { useSignalLock, type UseSignalLockResult } from './useSignalLock.js';
export {
  OpticalPrism,
  type OpticalPrismHandle,
  type OpticalPrismProps,
  type OpticalPrismTriggerOptions,
} from './OpticalPrism.js';
export {
  useOpticalPrism,
  type UseOpticalPrismResult,
} from './useOpticalPrism.js';
export {
  SpectralWave,
  type SpectralWaveHandle,
  type SpectralWaveProps,
  type SpectralWaveTriggerOptions,
} from './SpectralWave.js';
export {
  useSpectralWave,
  type UseSpectralWaveResult,
} from './useSpectralWave.js';
export {
  DEFAULT_EMBER_CONFIG,
  EMBER_BURN_PRESETS,
  EMBER_ORIGINS,
  EMBER_PALETTES,
  type EmberBurnConfig,
  type EmberBurnPreset,
  type EmberBurnPresetName,
  type EmberFrameStats,
  type EmberOrigin,
  type EmberPalette,
  type EmberPhase,
} from '../effects/ember/index.js';
export {
  DEFAULT_CONFIG,
  DEFAULT_DOTWAVE_CONFIG,
  DOTWAVE_ORIGINS,
  DOTWAVE_PALETTES,
  DOTWAVE_PRESETS,
  DOTWAVE_REVEAL_MODES,
  type DotWaveConfig,
  type DotWavePreset,
  type DotWavePresetName,
  type FrameStats,
  type TransitionPhase,
  type WaveOrigin,
  type WavePalette,
  type WaveRevealMode,
} from '../effects/dotwave/index.js';
export {
  DEFAULT_MERCURY_CONFIG,
  LIQUID_MERCURY_PRESETS,
  MERCURY_MATERIALS,
  MERCURY_MODES,
  MERCURY_ORIGINS,
  type LiquidMercuryConfig,
  type LiquidMercuryPreset,
  type LiquidMercuryPresetName,
  type MercuryFrameStats,
  type MercuryMaterial,
  type MercuryMode,
  type MercuryOrigin,
  type MercuryPhase,
} from '../effects/mercury/index.js';
export {
  BAYER_DITHER_PRESETS,
  DEFAULT_DITHER_CONFIG,
  DITHER_DIRECTIONS,
  DITHER_MATRICES,
  DITHER_PALETTES,
  type BayerDitherConfig,
  type BayerDitherPreset,
  type BayerDitherPresetName,
  type DitherDirection,
  type DitherFrameStats,
  type DitherMatrix,
  type DitherPalette,
  type DitherPhase,
} from '../effects/dither/index.js';
export {
  DEFAULT_SIGNAL_CONFIG,
  SIGNAL_LOCK_PRESETS,
  SIGNAL_PALETTES,
  type SignalFrameStats,
  type SignalLockConfig,
  type SignalLockPreset,
  type SignalLockPresetName,
  type SignalPalette,
  type SignalPhase,
} from '../effects/signal/index.js';
export {
  DEFAULT_PRISM_CONFIG,
  OPTICAL_PRISM_PRESETS,
  PRISM_GLASSES,
  PRISM_SHAPES,
  type OpticalPrismConfig,
  type OpticalPrismPreset,
  type OpticalPrismPresetName,
  type PrismFrameStats,
  type PrismGlass,
  type PrismPhase,
  type PrismShape,
} from '../effects/prism/index.js';
export {
  DEFAULT_SPECTRAL_CONFIG,
  SPECTRAL_ORIGINS,
  SPECTRAL_PALETTES,
  SPECTRAL_WAVE_PRESETS,
  type SpectralFrameStats,
  type SpectralOrigin,
  type SpectralPalette,
  type SpectralPhase,
  type SpectralWaveConfig,
  type SpectralWavePreset,
  type SpectralWavePresetName,
} from '../effects/spectral/index.js';
