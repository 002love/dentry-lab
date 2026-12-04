'use client';

export {
  DotWave,
  type DotWaveHandle,
  type DotWaveProps,
  type DotWaveTriggerOptions,
} from './DotWave.js';
export { useDotWave, type UseDotWaveResult } from './useDotWave.js';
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
