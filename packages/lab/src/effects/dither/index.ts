export {
  BayerDitherController,
  computeDitherScanGeometry,
  createBayerDither,
  easeDitherScan,
  type DitherScanGeometry,
} from './controller.js';
export { DITHER_MAX_DPR, DitherCanvasRenderer, type DitherShaderState } from './shader.js';
export { SvgDitherScanFilter, type DitherJitterFrame } from './svgFilter.js';
export {
  BAYER_DITHER_PRESETS,
  DEFAULT_DITHER_CONFIG,
  DITHER_DIRECTIONS,
  DITHER_MATRICES,
  DITHER_PALETTES,
  DITHER_TIMELINE,
  type BayerDitherCallbacks,
  type BayerDitherConfig,
  type BayerDitherOptions,
  type BayerDitherPreset,
  type BayerDitherPresetName,
  type DitherDirection,
  type DitherFrameStats,
  type DitherMatrix,
  type DitherPalette,
  type DitherPhase,
} from './types.js';
