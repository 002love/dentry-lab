import type { FrameTelemetry, Rgb01 } from '../../engine/index.js';

export type WavePalette = 'warm' | 'prism' | 'aurora' | 'mono';
export type WaveRevealMode = 'dissolve' | 'wave';
export type WaveOrigin = 'bottom' | 'center' | 'top';
export type TransitionPhase = 'idle' | 'dissolve' | 'wave' | 'afterglow';

export type FrameStats = FrameTelemetry<TransitionPhase>;

export interface DotWaveConfig {
  /** Reveal choreography: 'dissolve' (classic 3-phase) or 'wave' (wave unveils new content) */
  reveal: WaveRevealMode;
  /** Wave launch origin */
  origin: WaveOrigin;
  /** Total duration in ms (including lingering edge particles) */
  durationMs: number;
  /** Lingering perimeter particle afterglow (0..1) */
  afterglow: number;
  /** Halftone dot pitch in CSS px */
  cellSize: number;
  /** RGB chromatic refraction strength multiplier (0 = disabled, 1 = default, up to 2) */
  distortion: number;
  /** Wave brightness & glow multiplier (0.4..1.6) */
  intensity: number;
  /** Subtle tactile breathing scale on the card */
  breathe: boolean;
}

export interface DotWaveCallbacks {
  onSwap?: () => void;
  onStats?: (stats: FrameStats) => void;
  onComplete?: (summary: FrameStats) => void;
}

export interface DotWaveOptions extends Partial<DotWaveConfig>, DotWaveCallbacks {
  /** Root card/container element (overflow: hidden, position: relative) */
  card: HTMLElement;
  /** Live DOM content wrapper affected by opacity dip & SVG RGB refraction */
  content: HTMLElement;
  /** Optional WebGL2 overlay canvas. If omitted, one is created and managed automatically. */
  canvas?: HTMLCanvasElement;
  /** Default wave palette used when trigger() is called without an explicit palette */
  palette?: WavePalette;
  /** Card background color as CSS string (#hex / rgb()) or normalized [r, g, b] in 0..1 */
  bgColor?: string | Rgb01;
  /** Card border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
}

export const DEFAULT_CONFIG: DotWaveConfig = {
  reveal: 'wave',
  origin: 'bottom',
  durationMs: 2900,
  afterglow: 0.78,
  cellSize: 3.9,
  distortion: 1.0,
  intensity: 1.0,
  breathe: true,
};

export const DEFAULT_DOTWAVE_CONFIG: DotWaveConfig = DEFAULT_CONFIG;

export const DOTWAVE_PALETTES: readonly WavePalette[] = [
  'warm',
  'prism',
  'aurora',
  'mono',
] as const;

export const DOTWAVE_ORIGINS: readonly WaveOrigin[] = [
  'bottom',
  'center',
  'top',
] as const;

export const DOTWAVE_REVEAL_MODES: readonly WaveRevealMode[] = [
  'wave',
  'dissolve',
] as const;

export interface DotWavePreset extends Partial<DotWaveConfig> {
  palette: WavePalette;
}

export const DOTWAVE_PRESETS = {
  solarWave: {
    palette: 'warm',
    reveal: 'wave',
    origin: 'bottom',
    durationMs: 2900,
    afterglow: 0.78,
    cellSize: 3.9,
    distortion: 1.0,
    intensity: 1.0,
    breathe: true,
  },
  prismDissolve: {
    palette: 'prism',
    reveal: 'dissolve',
    origin: 'bottom',
    durationMs: 2600,
    afterglow: 0.72,
    cellSize: 3.8,
    distortion: 1.15,
    intensity: 1.05,
    breathe: true,
  },
  auroraBurst: {
    palette: 'aurora',
    reveal: 'wave',
    origin: 'center',
    durationMs: 2500,
    afterglow: 0.82,
    cellSize: 3.6,
    distortion: 0.9,
    intensity: 1.1,
    breathe: true,
  },
  monoMinimal: {
    palette: 'mono',
    reveal: 'wave',
    origin: 'top',
    durationMs: 2100,
    afterglow: 0.45,
    cellSize: 3.4,
    distortion: 0.45,
    intensity: 0.9,
    breathe: true,
  },
  quickSwitch: {
    palette: 'mono',
    reveal: 'wave',
    origin: 'bottom',
    durationMs: 900,
    afterglow: 0.25,
    cellSize: 3.4,
    distortion: 0.55,
    intensity: 0.95,
    breathe: true,
  },
} as const satisfies Record<string, DotWavePreset>;

export type DotWavePresetName = keyof typeof DOTWAVE_PRESETS;
