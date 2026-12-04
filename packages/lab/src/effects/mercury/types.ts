import type { FrameTelemetry, Rgb01 } from '../../engine/index.js';

export type MercuryMaterial = 'mercury' | 'obsidian' | 'gold' | 'cobalt';
export type MercuryMode = 'metaballs' | 'ink' | 'voronoi';
export type MercuryOrigin = 'bottom' | 'center' | 'top' | 'corners';
export type MercuryPhase = 'idle' | 'melt' | 'wave' | 'beads';

export type MercuryFrameStats = FrameTelemetry<MercuryPhase>;

export interface LiquidMercuryConfig {
  /** Organic liquid field topology: 'metaballs', 'ink' (domain-warped fBM), or 'voronoi' */
  mode: MercuryMode;
  /** Direction/origin of liquid flood and reveal */
  origin: MercuryOrigin;
  /** Total transition duration in ms */
  durationMs: number;
  /** Surface tension & organic smoothness (0..1) */
  viscosity: number;
  /** Live DOM glass-droplet feDisplacementMap refraction multiplier (0 = off, 1.15 = default, up to 2) */
  refraction: number;
  /** Specular sheen & studio reflection intensity (0.3..1.8) */
  specular: number;
  /** Spatial scale of metaballs, ink plumes, or Voronoi cells (0.5..2.0) */
  scale: number;
  /** Subtle tactile pressure breathe on the container */
  breathe: boolean;
}

export interface LiquidMercuryCallbacks {
  onSwap?: () => void;
  onStats?: (stats: MercuryFrameStats) => void;
  onComplete?: (summary: MercuryFrameStats) => void;
}

export interface LiquidMercuryOptions
  extends Partial<LiquidMercuryConfig>,
    LiquidMercuryCallbacks {
  /** Root card/modal container element (overflow: hidden, position: relative) */
  card: HTMLElement;
  /** Live DOM content wrapper affected by SVG glass-droplet refraction */
  content: HTMLElement;
  /** Optional WebGL2 overlay canvas. If omitted, one is created and managed automatically. */
  canvas?: HTMLCanvasElement;
  /** Default liquid material used when trigger() is called without an explicit material */
  material?: MercuryMaterial;
  /** Container background color as CSS string (#hex / rgb()) or normalized [r, g, b] in 0..1 */
  bgColor?: string | Rgb01;
  /** Container border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
}

export const DEFAULT_MERCURY_CONFIG: LiquidMercuryConfig = {
  mode: 'metaballs',
  origin: 'bottom',
  durationMs: 2200,
  viscosity: 0.56,
  refraction: 1.25,
  specular: 1.15,
  scale: 1.0,
  breathe: true,
};

export const MERCURY_MATERIALS: readonly MercuryMaterial[] = [
  'mercury',
  'obsidian',
  'gold',
  'cobalt',
] as const;

export const MERCURY_MODES: readonly MercuryMode[] = [
  'metaballs',
  'ink',
  'voronoi',
] as const;

export const MERCURY_ORIGINS: readonly MercuryOrigin[] = [
  'bottom',
  'center',
  'top',
  'corners',
] as const;

export interface LiquidMercuryPreset extends Partial<LiquidMercuryConfig> {
  material: MercuryMaterial;
}

export const LIQUID_MERCURY_PRESETS = {
  quicksilver: {
    material: 'mercury',
    mode: 'metaballs',
    origin: 'bottom',
    durationMs: 2200,
    viscosity: 0.56,
    refraction: 1.25,
    specular: 1.15,
    scale: 1.0,
    breathe: true,
  },
  obsidianInk: {
    material: 'obsidian',
    mode: 'ink',
    origin: 'center',
    durationMs: 2300,
    viscosity: 0.54,
    refraction: 1.35,
    specular: 1.1,
    scale: 1.05,
    breathe: true,
  },
  moltenGold: {
    material: 'gold',
    mode: 'voronoi',
    origin: 'bottom',
    durationMs: 2350,
    viscosity: 0.62,
    refraction: 1.2,
    specular: 1.3,
    scale: 0.98,
    breathe: true,
  },
  cobaltGlass: {
    material: 'cobalt',
    mode: 'metaballs',
    origin: 'corners',
    durationMs: 2150,
    viscosity: 0.48,
    refraction: 1.4,
    specular: 1.25,
    scale: 1.1,
    breathe: true,
  },
  quickMelt: {
    material: 'mercury',
    mode: 'metaballs',
    origin: 'bottom',
    durationMs: 950,
    viscosity: 0.52,
    refraction: 0.9,
    specular: 1.1,
    scale: 1.0,
    breathe: true,
  },
} as const satisfies Record<string, LiquidMercuryPreset>;

export type LiquidMercuryPresetName = keyof typeof LIQUID_MERCURY_PRESETS;
