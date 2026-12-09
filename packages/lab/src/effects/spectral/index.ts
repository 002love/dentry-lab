export { createSpectralWave, SpectralWaveController } from './controller.js';
export {
  SpectralCanvasRenderer,
  type SpectralShaderState,
  type SpectralWaveGeometry,
} from './shader.js';
export {
  prebakeSpectralWaveMap,
  SvgSpectralWaveFilter,
  type SpectralFilterFrame,
} from './svgFilter.js';
export {
  DEFAULT_SPECTRAL_CONFIG,
  SPECTRAL_ORIGINS,
  SPECTRAL_PALETTES,
  SPECTRAL_WAVE_PRESETS,
  type SpectralFrameStats,
  type SpectralOrigin,
  type SpectralPalette,
  type SpectralPhase,
  type SpectralWaveCallbacks,
  type SpectralWaveConfig,
  type SpectralWaveOptions,
  type SpectralWavePreset,
  type SpectralWavePresetName,
} from './types.js';
