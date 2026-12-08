import type { FrameTelemetry, Rgb01 } from '../../engine/index.js';

/** Optical glass material of the sweeping lens */
export type PrismGlass = 'crystal' | 'smoked' | 'dichroic' | 'frosted';
/** Lens geometry: diagonal cylinder bar, arched wave-lens, or spherical drop-loupe from the center */
export type PrismShape = 'bar' | 'dome' | 'orb';
export type PrismPhase = 'idle' | 'enter' | 'lens' | 'glint';

export type PrismFrameStats = FrameTelemetry<PrismPhase>;

export interface OpticalPrismConfig {
  /** Glass material preset (crystal, smoked, dichroic, frosted) */
  glass: PrismGlass;
  /** Lens geometry: 'bar' (diagonal prism), 'dome' (arched wave-lens), 'orb' (spherical drop-loupe) */
  shape: PrismShape;
  /** Total transition duration in ms (including the crystal border glint tail) */
  durationMs: number;
  /** Live DOM convex SVG lens magnification multiplier (0 = off, 1 = default, up to 2) */
  refraction: number;
  /** Cauchy RGB dispersion on the steep lens flanks (0 = monochrome lens, up to 2) */
  dispersion: number;
  /** Lens band width relative to the card height (0.18..0.55) */
  thickness: number;
  /** Crystal specular glint running along the rounded border after the pass (0..1) */
  borderGlint: number;
  /** Subtle tactile "inhale" of the container while the lens enters */
  breathe: boolean;
}

export interface OpticalPrismCallbacks {
  onSwap?: () => void;
  onStats?: (stats: PrismFrameStats) => void;
  onComplete?: (summary: PrismFrameStats) => void;
}

export interface OpticalPrismOptions
  extends Partial<OpticalPrismConfig>,
    OpticalPrismCallbacks {
  /** Root card/modal container element (overflow: hidden, position: relative) */
  card: HTMLElement;
  /** Live DOM content wrapper refracted by the SVG lens filter (opaque background + bleed recommended) */
  content: HTMLElement;
  /** Optional WebGL2 overlay canvas. If omitted, one is created and managed automatically. */
  canvas?: HTMLCanvasElement;
  /** Container background color as CSS string (#hex / rgb()) or normalized [r, g, b] in 0..1 */
  bgColor?: string | Rgb01;
  /** Container border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
}

export const DEFAULT_PRISM_CONFIG: OpticalPrismConfig = {
  glass: 'crystal',
  shape: 'dome',
  durationMs: 1800,
  refraction: 1.0,
  dispersion: 0.9,
  thickness: 0.32,
  borderGlint: 0.85,
  breathe: true,
};

export const PRISM_GLASSES: readonly PrismGlass[] = [
  'crystal',
  'smoked',
  'dichroic',
  'frosted',
] as const;

export const PRISM_SHAPES: readonly PrismShape[] = ['bar', 'dome', 'orb'] as const;

export type OpticalPrismPreset = OpticalPrismConfig;

export const OPTICAL_PRISM_PRESETS = {
  crystalSweep: {
    glass: 'crystal',
    shape: 'dome',
    durationMs: 1800,
    refraction: 1.0,
    dispersion: 0.9,
    thickness: 0.32,
    borderGlint: 0.85,
    breathe: true,
  },
  smokedLoupe: {
    glass: 'smoked',
    shape: 'bar',
    durationMs: 1900,
    refraction: 1.1,
    dispersion: 0.55,
    thickness: 0.34,
    borderGlint: 0.7,
    breathe: true,
  },
  dichroicOrb: {
    glass: 'dichroic',
    shape: 'orb',
    durationMs: 2000,
    refraction: 1.15,
    dispersion: 1.1,
    thickness: 0.36,
    borderGlint: 0.9,
    breathe: true,
  },
  frostedSatin: {
    glass: 'frosted',
    shape: 'dome',
    durationMs: 1900,
    refraction: 0.8,
    dispersion: 0.35,
    thickness: 0.3,
    borderGlint: 0.6,
    breathe: true,
  },
  quickLens: {
    glass: 'crystal',
    shape: 'bar',
    durationMs: 950,
    refraction: 0.9,
    dispersion: 0.7,
    thickness: 0.28,
    borderGlint: 0.6,
    breathe: true,
  },
} as const satisfies Record<string, OpticalPrismPreset>;

export type OpticalPrismPresetName = keyof typeof OPTICAL_PRISM_PRESETS;
