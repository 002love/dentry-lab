import type { FrameTelemetry, Rgb01 } from '../../engine/index.js';

export type EmberPalette = 'ember' | 'plasma' | 'violet' | 'ash';
export type EmberOrigin = 'bottom' | 'corner' | 'center' | 'top';
export type EmberPhase = 'idle' | 'ignite' | 'burn' | 'embers';

export type EmberFrameStats = FrameTelemetry<EmberPhase>;

export interface EmberBurnConfig {
  /** Origin geometry where ignition starts and the burn front sweeps from */
  origin: EmberOrigin;
  /** Total transition duration in ms (including lingering cooling embers & drifting sparks) */
  durationMs: number;
  /** Amount and longevity of procedural floating micro-sparks & rim coals (0..1) */
  sparks: number;
  /** Organic irregularity / raggedness of the smoldering burn front (0..1) */
  roughness: number;
  /** Live DOM SVG heat-haze thermal mirage multiplier (0 = off, 1 = default, up to 2) */
  heatHaze: number;
  /** Incandescent filament & glowing char intensity multiplier (0.4..1.8) */
  glow: number;
  /** Subtle tactile pressure inhale on the container during ignition */
  breathe: boolean;
}

export interface EmberBurnCallbacks {
  onSwap?: () => void;
  onStats?: (stats: EmberFrameStats) => void;
  onComplete?: (summary: EmberFrameStats) => void;
}

export interface EmberBurnOptions
  extends Partial<EmberBurnConfig>,
    EmberBurnCallbacks {
  /** Root card/modal container element (overflow: hidden, position: relative) */
  card: HTMLElement;
  /** Live DOM content wrapper affected by SVG heat-haze displacement */
  content: HTMLElement;
  /** Optional WebGL2 overlay canvas. If omitted, one is created and managed automatically. */
  canvas?: HTMLCanvasElement;
  /** Default ember palette used when trigger() is called without an explicit palette */
  palette?: EmberPalette;
  /** Container background color as CSS string (#hex / rgb()) or normalized [r, g, b] in 0..1 */
  bgColor?: string | Rgb01;
  /** Container border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
}

export const DEFAULT_EMBER_CONFIG: EmberBurnConfig = {
  origin: 'bottom',
  durationMs: 2600,
  sparks: 0.82,
  roughness: 0.62,
  heatHaze: 1.0,
  glow: 1.05,
  breathe: true,
};

export const EMBER_PALETTES: readonly EmberPalette[] = [
  'ember',
  'plasma',
  'violet',
  'ash',
] as const;

export const EMBER_ORIGINS: readonly EmberOrigin[] = [
  'bottom',
  'corner',
  'center',
  'top',
] as const;

export interface EmberBurnPreset extends Partial<EmberBurnConfig> {
  palette: EmberPalette;
}

export const EMBER_BURN_PRESETS = {
  carbonEmber: {
    palette: 'ember',
    origin: 'bottom',
    durationMs: 2600,
    sparks: 0.82,
    roughness: 0.62,
    heatHaze: 1.0,
    glow: 1.05,
    breathe: true,
  },
  arcWeld: {
    palette: 'plasma',
    origin: 'corner',
    durationMs: 2450,
    sparks: 0.88,
    roughness: 0.54,
    heatHaze: 1.15,
    glow: 1.15,
    breathe: true,
  },
  arcaneAsh: {
    palette: 'violet',
    origin: 'center',
    durationMs: 2650,
    sparks: 0.85,
    roughness: 0.68,
    heatHaze: 1.05,
    glow: 1.1,
    breathe: true,
  },
  silverCinder: {
    palette: 'ash',
    origin: 'top',
    durationMs: 2400,
    sparks: 0.74,
    roughness: 0.58,
    heatHaze: 0.85,
    glow: 0.95,
    breathe: true,
  },
  quickScorch: {
    palette: 'ember',
    origin: 'bottom',
    durationMs: 950,
    sparks: 0.55,
    roughness: 0.55,
    heatHaze: 0.85,
    glow: 1.0,
    breathe: true,
  },
} as const satisfies Record<string, EmberBurnPreset>;

export type EmberBurnPresetName = keyof typeof EMBER_BURN_PRESETS;
