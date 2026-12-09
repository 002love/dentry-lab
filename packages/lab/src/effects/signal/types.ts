import type { FrameTelemetry, Rgb01 } from '../../engine/index.js';

export type SignalPalette = 'pvm' | 'amber' | 'phosphor' | 'vapor';

/**
 * - `loss`      — 0.00 → 0.24: ragged h-sync tear, false-start sag, collapse into a tilted, frayed beam
 * - `lock`      — 0.24 → 0.56: new content opens overexposed and hunts for sync in uneven hops
 * - `afterglow` — 0.56 → 1.00: degauss purity blotches settle; scanlines and grain dissolve in patches
 */
export type SignalPhase = 'idle' | 'loss' | 'lock' | 'afterglow';

export type SignalFrameStats = FrameTelemetry<SignalPhase>;

export interface SignalLockConfig {
  /** Total transition duration in ms (sync loss + lock-in + phosphor afterglow) */
  durationMs: number;
  /** Horizontal sync tear: ragged bands, row jitter and a rolling bend (0 = off, 1 = default, up to 2) */
  glitchStrength: number;
  /** CRT scanline & grain visibility over the card (0..1) */
  scanlines: number;
  /** R / B misconvergence that follows the tear, plus colour fringes at the beam tips (0 = off, up to 2) */
  rgbSplit: number;
  /** Lock-in hunting: uneven hops before the sync catches (0 = clean damped snap, 1 = default, up to 1.5) */
  snapBounce: number;
  /** Degauss "thump": the raster wobbles inside the still card while the purity blotches swirl */
  breathe: boolean;
}

export interface SignalLockCallbacks {
  onSwap?: () => void;
  onStats?: (stats: SignalFrameStats) => void;
  onComplete?: (summary: SignalFrameStats) => void;
}

export interface SignalLockOptions
  extends Partial<SignalLockConfig>,
    SignalLockCallbacks {
  /** Root card/modal container element (overflow: hidden, position: relative) */
  card: HTMLElement;
  /**
   * Live DOM content wrapper (opaque background + ~18px overscan bleed recommended)
   * that receives the SVG h-sync tear and the vertical collapse transform.
   */
  content: HTMLElement;
  /** Optional WebGL2 overlay canvas. If omitted, one is created and managed automatically. */
  canvas?: HTMLCanvasElement;
  /** Default phosphor palette used when trigger() is called without an explicit palette */
  palette?: SignalPalette;
  /** Container background color as CSS string (#hex / rgb()) or normalized [r, g, b] in 0..1 */
  bgColor?: string | Rgb01;
  /** Container border-radius in CSS px (auto-detected from computed style if omitted) */
  borderRadius?: number;
}

export const DEFAULT_SIGNAL_CONFIG: SignalLockConfig = {
  durationMs: 1450,
  glitchStrength: 1.0,
  scanlines: 0.75,
  rgbSplit: 1.0,
  snapBounce: 1.0,
  breathe: true,
};

export const SIGNAL_PALETTES: readonly SignalPalette[] = [
  'pvm',
  'amber',
  'phosphor',
  'vapor',
] as const;

export interface SignalLockPreset extends Partial<SignalLockConfig> {
  palette: SignalPalette;
}

export const SIGNAL_LOCK_PRESETS = {
  studioPvm: {
    palette: 'pvm',
    durationMs: 1450,
    glitchStrength: 1.0,
    scanlines: 0.75,
    rgbSplit: 1.0,
    snapBounce: 1.0,
    breathe: true,
  },
  amberTerminal: {
    palette: 'amber',
    durationMs: 1500,
    glitchStrength: 0.85,
    scanlines: 0.9,
    rgbSplit: 0.75,
    snapBounce: 0.85,
    breathe: true,
  },
  scopeTrace: {
    palette: 'phosphor',
    durationMs: 1400,
    glitchStrength: 0.9,
    scanlines: 0.85,
    rgbSplit: 0.8,
    snapBounce: 1.2,
    breathe: true,
  },
  vaporTape: {
    palette: 'vapor',
    durationMs: 1550,
    glitchStrength: 1.25,
    scanlines: 0.7,
    rgbSplit: 1.4,
    snapBounce: 1.1,
    breathe: true,
  },
  quickLock: {
    palette: 'pvm',
    durationMs: 900,
    glitchStrength: 0.8,
    scanlines: 0.6,
    rgbSplit: 0.8,
    snapBounce: 0.9,
    breathe: true,
  },
} as const satisfies Record<string, SignalLockPreset>;

export type SignalLockPresetName = keyof typeof SIGNAL_LOCK_PRESETS;
