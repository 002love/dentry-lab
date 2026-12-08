import type { FrameTelemetry, Rgb01 } from '../../engine/index.js';

export type DitherPalette = 'eink' | 'phosphor' | 'laser' | 'cyber';
export type DitherDirection = 'top' | 'bottom' | 'left' | 'radial';
export type DitherMatrix = 'bayer8' | 'bayer4' | 'stochastic';
export type DitherPhase = 'idle' | 'clear' | 'scan' | 'settle';

export type DitherFrameStats = FrameTelemetry<DitherPhase>;

export interface BayerDitherConfig {
  /** Accent palette of the scan beam, dither trail and settling pixels */
  palette: DitherPalette;
  /** Direction the scan beam travels across the container */
  direction: DitherDirection;
  /** Threshold matrix: ordered Bayer 8×8, ordered Bayer 4×4, or low-discrepancy stochastic noise */
  matrix: DitherMatrix;
  /** Dither cell size in CSS px (2..6). Snapped to whole device pixels for razor-sharp cells. */
  pixelSize: number;
  /** Scan beam core flash & quantized trail intensity (0 = pure dither reveal, up to 1.6) */
  scanGlow: number;
  /** Live DOM stepped row-shift amplitude along the beam via SVG (0 = filter off, up to 2) */
  scanJitter: number;
  /** Density of residual e-ink pixels that click and fade along the rounded edge (0..1) */
  settleTail: number;
  /** Total transition duration in ms (ink clear + scan + residual settle) */
  durationMs: number;
  /** Subtle tactile container inhale (~0.992 scale) during the ink clear */
  breathe: boolean;
}

export interface BayerDitherCallbacks {
  onSwap?: () => void;
  onStats?: (stats: DitherFrameStats) => void;
  onComplete?: (summary: DitherFrameStats) => void;
}

export interface BayerDitherOptions extends Partial<BayerDitherConfig>, BayerDitherCallbacks {
  /** Root card/modal container element (overflow: hidden, position: relative) */
  card: HTMLElement;
  /** Live DOM content wrapper affected by the SVG row-shift filter */
  content: HTMLElement;
  /** Optional WebGL2 overlay canvas. If omitted, one is created and managed automatically. */
  canvas?: HTMLCanvasElement;
  /** Container background color as CSS string (#hex / rgb()) or normalized [r, g, b] in 0..1 */
  bgColor?: string | Rgb01;
  /** Container border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
}

/** Normalized timeline beats shared by the controller, shader and SVG filter. */
export const DITHER_TIMELINE = {
  /** Live DOM swap beneath the fully closed dither mask */
  swap: 0.16,
  /** Scan beam enters */
  scanStart: 0.16,
  /** Scan beam and its quantized trail have fully left the container */
  scanEnd: 0.64,
  /** Residual pixel settle begins (slightly overlapping the trail exit) */
  settleStart: 0.6,
} as const;

export const DEFAULT_DITHER_CONFIG: BayerDitherConfig = {
  palette: 'eink',
  direction: 'top',
  matrix: 'bayer8',
  pixelSize: 3,
  scanGlow: 1.0,
  scanJitter: 1.0,
  settleTail: 0.7,
  durationMs: 1900,
  breathe: true,
};

export const DITHER_PALETTES: readonly DitherPalette[] = [
  'eink',
  'phosphor',
  'laser',
  'cyber',
] as const;

export const DITHER_DIRECTIONS: readonly DitherDirection[] = [
  'top',
  'bottom',
  'left',
  'radial',
] as const;

export const DITHER_MATRICES: readonly DitherMatrix[] = [
  'bayer8',
  'bayer4',
  'stochastic',
] as const;

export type BayerDitherPreset = BayerDitherConfig;

export const BAYER_DITHER_PRESETS = {
  einkRefresh: {
    palette: 'eink',
    direction: 'top',
    matrix: 'bayer8',
    pixelSize: 3,
    scanGlow: 1.0,
    scanJitter: 1.0,
    settleTail: 0.7,
    durationMs: 1900,
    breathe: true,
  },
  amberTerminal: {
    palette: 'phosphor',
    direction: 'bottom',
    matrix: 'bayer4',
    pixelSize: 4,
    scanGlow: 1.2,
    scanJitter: 1.2,
    settleTail: 0.8,
    durationMs: 2000,
    breathe: true,
  },
  redScanner: {
    palette: 'laser',
    direction: 'left',
    matrix: 'bayer8',
    pixelSize: 3,
    scanGlow: 1.35,
    scanJitter: 1.5,
    settleTail: 0.6,
    durationMs: 1800,
    breathe: true,
  },
  cyberPulse: {
    palette: 'cyber',
    direction: 'radial',
    matrix: 'bayer8',
    pixelSize: 3,
    scanGlow: 1.15,
    scanJitter: 0.8,
    settleTail: 0.85,
    durationMs: 2100,
    breathe: true,
  },
  quickRefresh: {
    palette: 'eink',
    direction: 'top',
    matrix: 'bayer4',
    pixelSize: 3,
    scanGlow: 0.9,
    scanJitter: 0.6,
    settleTail: 0.35,
    durationMs: 900,
    breathe: true,
  },
} as const satisfies Record<string, BayerDitherPreset>;

export type BayerDitherPresetName = keyof typeof BAYER_DITHER_PRESETS;
