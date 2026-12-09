import type { FrameTelemetry, Rgb01 } from '../../engine/index.js';

/** Perceptually smooth Oklab spectral palette */
export type SpectralPalette = 'iridescent' | 'emerald' | 'azure' | 'aurora';
/** Wave launch geometry and travel direction */
export type SpectralOrigin = 'bottom' | 'top' | 'left' | 'center';
/** Choreography phase */
export type SpectralPhase = 'idle' | 'impulse' | 'sweep' | 'rim';

export type SpectralFrameStats = FrameTelemetry<SpectralPhase>;

export interface SpectralWaveConfig {
  /** Oklab spectral palette ('iridescent' | 'emerald' | 'azure' | 'aurora') */
  palette: SpectralPalette;
  /** Wave origin / sweep direction ('bottom' | 'top' | 'left' | 'center') */
  origin: SpectralOrigin;
  /**
   * Optional normalized DOM coordinate [x, y] in 0..1 for radial ('center') launches,
   * e.g. from a clicked button or pointer location.
   */
  originPoint: readonly [number, number] | null;
  /** Total transition duration in ms (including the impulse and lingering border rim) */
  durationMs: number;
  /** Overall spectral veil luminance, liquid refraction pull, and glow strength (0.4..1.8) */
  intensity: number;
  /** Live DOM RGB chromatic aberration split along the wave crest (0 = monochrome, up to 2) */
  dispersion: number;
  /** Localized progressive wave blur multiplier (0 = off, 1 = default, up to 2) */
  blur: number;
  /** Delicate procedural micro-sparkles / stardust inside the wave body (0..1) */
  sparkles: number;
  /** Lingering iridescent glow hugging the card's rounded border (0..1) */
  rimGlow: number;
  /** Subtle tactile pull/impulse on the container at launch */
  breathe: boolean;
}

export interface SpectralWaveCallbacks {
  onSwap?: () => void;
  onStats?: (stats: SpectralFrameStats) => void;
  onComplete?: (summary: SpectralFrameStats) => void;
}

export interface SpectralWaveOptions
  extends Partial<SpectralWaveConfig>,
    SpectralWaveCallbacks {
  /** Root card/container element (position: relative, overflow: hidden, isolation: isolate) */
  card: HTMLElement;
  /** Live DOM content wrapper refracted by the SVG chromatic wave filter */
  content: HTMLElement;
  /** Optional WebGL2 overlay canvas. If omitted, one is created and managed automatically. */
  canvas?: HTMLCanvasElement;
  /** Container background color as CSS string (#hex / rgb()) or normalized [r, g, b] in 0..1 */
  bgColor?: string | Rgb01;
  /** Container border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
}

export const DEFAULT_SPECTRAL_CONFIG: SpectralWaveConfig = {
  palette: 'iridescent',
  origin: 'bottom',
  originPoint: null,
  durationMs: 1650,
  intensity: 1.05,
  dispersion: 1.1,
  blur: 1.0,
  sparkles: 0.9,
  rimGlow: 0.92,
  breathe: true,
};

export const SPECTRAL_PALETTES: readonly SpectralPalette[] = [
  'iridescent',
  'emerald',
  'azure',
  'aurora',
] as const;

export const SPECTRAL_ORIGINS: readonly SpectralOrigin[] = [
  'bottom',
  'top',
  'left',
  'center',
] as const;

export type SpectralWavePreset = SpectralWaveConfig;

export const SPECTRAL_WAVE_PRESETS = {
  prismVeil: {
    palette: 'iridescent',
    origin: 'bottom',
    originPoint: null,
    durationMs: 1650,
    intensity: 1.05,
    dispersion: 1.1,
    blur: 1.0,
    sparkles: 0.9,
    rimGlow: 0.92,
    breathe: true,
  },
  emeraldPulse: {
    palette: 'emerald',
    origin: 'center',
    originPoint: null,
    durationMs: 1550,
    intensity: 1.0,
    dispersion: 0.85,
    blur: 1.05,
    sparkles: 0.82,
    rimGlow: 0.95,
    breathe: true,
  },
  azureSweep: {
    palette: 'azure',
    origin: 'left',
    originPoint: null,
    durationMs: 1350,
    intensity: 0.95,
    dispersion: 1.0,
    blur: 0.9,
    sparkles: 0.78,
    rimGlow: 0.86,
    breathe: true,
  },
  auroraMist: {
    palette: 'aurora',
    origin: 'top',
    originPoint: null,
    durationMs: 1850,
    intensity: 1.15,
    dispersion: 1.3,
    blur: 1.15,
    sparkles: 1.0,
    rimGlow: 0.9,
    breathe: true,
  },
} as const satisfies Record<string, SpectralWavePreset>;

export type SpectralWavePresetName = keyof typeof SPECTRAL_WAVE_PRESETS;
