import { FullscreenQuadRenderer, type Rgb01 } from '../../engine/index.js';
import {
  DITHER_TIMELINE,
  type DitherDirection,
  type DitherMatrix,
  type DitherPalette,
} from './types.js';

/**
 * Max device pixel ratio for the dither overlay. Kept at 3 so phones render
 * cells natively instead of upscaling a 2x buffer (which would smear cell edges).
 */
export const DITHER_MAX_DPR = 3;

export interface DitherShaderState {
  /** Overall normalized transition progress 0..1 */
  progress: number;
  /** Elapsed time in seconds (paper micro-dot blink cadence) */
  time: number;
  /** Per-trigger seed so residual settle pixels differ on every run */
  seed: number;
  palette: DitherPalette;
  direction: DitherDirection;
  matrix: DitherMatrix;
  /** Dither cell size in whole device pixels */
  cellDev: number;
  /** Scan beam front position along the travel axis in CSS px */
  frontPx: number;
  /** Quantized trail length in cells */
  tailCells: number;
  /** Card background color [r, g, b] in 0..1 */
  bgColor: Rgb01;
  /** Card border-radius in CSS px */
  borderRadius: number;
  scanGlow: number;
  settleTail: number;
}

const PALETTE_INDEX: Record<DitherPalette, number> = {
  eink: 0,
  phosphor: 1,
  laser: 2,
  cyber: 3,
};

const DIRECTION_INDEX: Record<DitherDirection, number> = {
  top: 0,
  bottom: 1,
  left: 2,
  radial: 3,
};

const MATRIX_INDEX: Record<DitherMatrix, number> = {
  bayer8: 0,
  bayer4: 1,
  stochastic: 2,
};

const UNIFORM_NAMES = [
  'uResolution',
  'uDpr',
  'uProgress',
  'uTime',
  'uSeed',
  'uPalette',
  'uDirection',
  'uMatrix',
  'uCellDev',
  'uFrontPx',
  'uTailCells',
  'uBgColor',
  'uRadius',
  'uScanGlow',
  'uSettleTail',
] as const;

const FRAG_SRC = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform float uDpr;
uniform float uProgress;
uniform float uTime;
uniform float uSeed;
uniform float uPalette;
uniform float uDirection;
uniform float uMatrix;
uniform float uCellDev;
uniform float uFrontPx;
uniform float uTailCells;
uniform vec3 uBgColor;
uniform float uRadius;
uniform float uScanGlow;
uniform float uSettleTail;

out vec4 fragColor;

const float SCAN_START = ${DITHER_TIMELINE.scanStart.toFixed(3)};
const float SETTLE_START = ${DITHER_TIMELINE.settleStart.toFixed(3)};

// Classic ordered-dither index matrices (Bayer 1973). Thresholds are (v + 0.5) / N.
const float BAYER8[64] = float[64](
   0.0, 32.0,  8.0, 40.0,  2.0, 34.0, 10.0, 42.0,
  48.0, 16.0, 56.0, 24.0, 50.0, 18.0, 58.0, 26.0,
  12.0, 44.0,  4.0, 36.0, 14.0, 46.0,  6.0, 38.0,
  60.0, 28.0, 52.0, 20.0, 62.0, 30.0, 54.0, 22.0,
   3.0, 35.0, 11.0, 43.0,  1.0, 33.0,  9.0, 41.0,
  51.0, 19.0, 59.0, 27.0, 49.0, 17.0, 57.0, 25.0,
  15.0, 47.0,  7.0, 39.0, 13.0, 45.0,  5.0, 37.0,
  63.0, 31.0, 55.0, 23.0, 61.0, 29.0, 53.0, 21.0
);

const float BAYER4[16] = float[16](
   0.0,  8.0,  2.0, 10.0,
  12.0,  4.0, 14.0,  6.0,
   3.0, 11.0,  1.0,  9.0,
  15.0,  7.0, 13.0,  5.0
);

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Per-cell dither threshold in (0, 1). Bayer modes are strictly the ordered matrix.
float ditherThreshold(vec2 cell) {
  if (uMatrix < 0.5) {
    ivec2 m = ivec2(mod(cell, 8.0));
    return (BAYER8[m.y * 8 + m.x] + 0.5) / 64.0;
  } else if (uMatrix < 1.5) {
    ivec2 m = ivec2(mod(cell, 4.0));
    return (BAYER4[m.y * 4 + m.x] + 0.5) / 16.0;
  }
  // Interleaved gradient noise: low-discrepancy, blue-noise-like stochastic screen
  return fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715))));
}

void paletteColors(float id, out vec3 accent, out vec3 core) {
  if (id < 0.5) {
    // eink: strict monochrome, cold graphite trail -> #f4f4f6 beam
    accent = vec3(0.600, 0.630, 0.690);
    core = vec3(0.957, 0.957, 0.965);
  } else if (id < 1.5) {
    // phosphor: warm amber terminal #ffb020
    accent = vec3(1.000, 0.690, 0.125);
    core = vec3(1.000, 0.880, 0.640);
  } else if (id < 2.5) {
    // laser: red scanner #ff2e2e
    accent = vec3(1.000, 0.180, 0.180);
    core = vec3(1.000, 0.700, 0.660);
  } else {
    // cyber: cold mint-cyan #38f2c8
    accent = vec3(0.220, 0.949, 0.784);
    core = vec3(0.800, 1.000, 0.945);
  }
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  float p = uProgress;
  if (p <= 0.0 || p >= 1.0) {
    fragColor = vec4(0.0);
    return;
  }

  // Hard quantization into whole-device-pixel square cells (top-left aligned like the DOM).
  vec2 devPos = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y);
  vec2 cell = floor(devPos / uCellDev);
  float cellCss = uCellDev / uDpr;
  vec2 cssSize = uResolution / uDpr;
  vec2 cellCenter = (cell + 0.5) * cellCss;

  float t = ditherThreshold(cell);
  float glow = clamp(uScanGlow, 0.0, 1.6);

  vec3 accent;
  vec3 core;
  paletteColors(uPalette, accent, core);

  // Travel coordinate measured per cell (so the beam is a crisp row / pixel ring)
  float s;
  float span;
  if (uDirection < 0.5) {
    s = cellCenter.y;
    span = cssSize.y;
  } else if (uDirection < 1.5) {
    s = cssSize.y - cellCenter.y;
    span = cssSize.y;
  } else if (uDirection < 2.5) {
    s = cellCenter.x;
    span = cssSize.x;
  } else {
    s = length(cellCenter - cssSize * 0.5);
    span = length(cssSize * 0.5);
  }
  float sNorm = clamp(s / max(span, 1.0), 0.0, 1.0);

  // 0 = transparent (live DOM), 1 = ink (bg), 2 = lit pixel
  int state = 0;
  float litLevel = 0.0;
  vec3 litCol = accent;

  if (p < SCAN_START) {
    // ---------------------------------------------------------------
    // Ink clear: old DOM collapses through the ordered matrix into bg.
    // Coverage is stepped in 1/16 increments so every frame is a crisp
    // recognizable Bayer pattern (never a soft alpha fade).
    // ---------------------------------------------------------------
    float clearT = clamp(p / (SCAN_START - 0.015), 0.0, 1.0);
    float clearE = clearT * clearT * (3.0 - 2.0 * clearT);
    float coverage = clamp(clearE * 1.3 - 0.3 * sNorm, 0.0, 1.0);
    coverage = floor(coverage * 16.0 + 0.5) / 16.0;

    if (t < coverage) {
      state = 1;
    } else if (coverage > 0.0 && t < coverage + 0.09) {
      // Next-to-flip cells "pre-charge" with a faint ink flash
      state = 2;
      litLevel = 0.2;
    }
  } else {
    // ---------------------------------------------------------------
    // Scan beam pass + Bayer step reveal behind it.
    // ---------------------------------------------------------------
    float behind = uFrontPx - s;
    float k = floor(behind / cellCss);
    bool hasBeam = glow > 0.02;
    float beamRows = hasBeam ? 2.0 : 0.0;

    if (k < 0.0) {
      state = 1;
      // One quantized halo row directly ahead of the beam
      if (hasBeam && k > -1.5 && t < 0.2 * glow) {
        state = 2;
        litLevel = 0.42;
      }
    } else if (hasBeam && k < 1.0) {
      // Razor core row: crisp high-contrast "ink flip" flash
      state = 2;
      litLevel = 1.0;
      litCol = mix(accent, core, clamp(glow, 0.0, 1.0));
    } else if (hasBeam && k < 2.0) {
      // Second flash row: solid at normal glow, dithered when dim
      if (t < glow * 1.25) {
        state = 2;
        litLevel = 0.9;
      } else {
        state = 1;
      }
    } else {
      float u = (k - beamRows) / max(uTailCells, 1.0);
      if (u < 1.0) {
        // Five stepped reveal bands: rare matrix pixels -> 50% checker -> 100% DOM
        float band = floor(u * 5.0);
        float reveal = pow((band + 1.0) / 6.0, 1.45);
        float trail = glow * 0.5 * pow(1.0 - u, 2.2);

        if (t < reveal) {
          state = 0;
        } else if (t < reveal + trail) {
          state = 2;
          litLevel = band < 1.5 ? 0.85 : band < 3.5 ? 0.55 : 0.32;
        } else {
          state = 1;
        }
      }
    }
  }

  // -----------------------------------------------------------------
  // Residual e-ink settle: single pixels click on & off along the rounded
  // edge and in a few tiny ordered micro-clusters, then total silence.
  // -----------------------------------------------------------------
  if (state == 0 && uSettleTail > 0.001 && p > SETTLE_START) {
    float st = (p - SETTLE_START) / (1.0 - SETTLE_START);
    float stq = floor(st * 26.0) / 26.0;
    float edge = -sdRoundedBox(cellCenter - cssSize * 0.5, cssSize * 0.5, uRadius);
    float bandPx = 3.0 * cellCss + 5.0;

    float dens = 0.0;
    if (edge < bandPx) {
      dens = mix(0.05, 0.22, uSettleTail) * (1.0 - 0.6 * clamp(edge / bandPx, 0.0, 1.0));
    }

    vec2 block = floor(cell / 6.0);
    float hb = hash21(block + vec2(uSeed * 3.1, 7.7));
    if (edge < 44.0 && hb < 0.03 + 0.09 * uSettleTail && t < 0.3) {
      dens = max(dens, 0.55);
    }

    float hs = hash21(cell * 1.31 + vec2(uSeed, 2.7));
    if (dens > 0.0 && hs < dens) {
      float h2 = hash21(cell * 0.73 + vec2(3.3, uSeed));
      float h3 = hash21(cell * 2.17 + vec2(uSeed * 1.7, 9.1));
      float tOn = pow(h2, 1.6) * mix(0.45, 0.7, uSettleTail);
      float dur = mix(0.04, 0.11, h3);
      bool on = stq >= tOn && stq < tOn + dur;
      if (h3 > 0.62) {
        float t2 = tOn + dur + 0.05;
        on = on || (stq >= t2 && stq < t2 + dur * 0.6);
      }
      if (on) {
        state = 2;
        litLevel = h2 < 0.45 ? 0.95 : 0.5;
      }
    }
  }

  if (state == 0) {
    fragColor = vec4(0.0);
    return;
  }

  vec3 rgb;
  if (state == 1) {
    // Electronic paper: ordered sub-LSB grain + rare blinking micro-dots
    float h = hash21(cell + vec2(17.0, 3.0));
    rgb = uBgColor + (t - 0.5) * 0.014 + (h - 0.5) * 0.006;
    float hd = hash21(cell * 0.57 + vec2(41.3, 9.7));
    if (hd < 0.0045) {
      float tq = floor(uTime * 10.0) / 10.0;
      float blink = step(fract(tq * (0.6 + hd * 120.0) + hd * 211.0), 0.55);
      rgb = mix(rgb, accent, 0.06 + 0.12 * blink);
    }
  } else {
    rgb = mix(uBgColor, litCol, clamp(litLevel, 0.0, 1.0));
  }

  fragColor = vec4(clamp(rgb, 0.0, 0.97), 1.0);
}
`;

export class DitherCanvasRenderer {
  private quad: FullscreenQuadRenderer;

  constructor(
    canvas: HTMLCanvasElement,
    hooks?: { onContextLost?: () => void; onContextRestored?: () => void }
  ) {
    this.quad = new FullscreenQuadRenderer(canvas, {
      fragmentSource: FRAG_SRC,
      uniforms: UNIFORM_NAMES,
      label: 'bayer-dither',
      maxDpr: DITHER_MAX_DPR,
      onContextLost: hooks?.onContextLost,
      onContextRestored: hooks?.onContextRestored,
    });
  }

  public ensureReady(): boolean {
    return this.quad.ensureReady();
  }

  public isReady(): boolean {
    return this.quad.isReady();
  }

  public resize(width: number, height: number, dpr?: number): void {
    this.quad.resize(width, height, dpr);
  }

  public clear(): void {
    this.quad.clear();
  }

  public render(state: DitherShaderState): void {
    this.quad.draw(({ gl, uniforms, width, height, dpr }) => {
      gl.uniform2f(uniforms.uResolution, width, height);
      gl.uniform1f(uniforms.uDpr, dpr);
      gl.uniform1f(uniforms.uProgress, state.progress);
      gl.uniform1f(uniforms.uTime, state.time);
      gl.uniform1f(uniforms.uSeed, state.seed);
      gl.uniform1f(uniforms.uPalette, PALETTE_INDEX[state.palette]);
      gl.uniform1f(uniforms.uDirection, DIRECTION_INDEX[state.direction]);
      gl.uniform1f(uniforms.uMatrix, MATRIX_INDEX[state.matrix]);
      gl.uniform1f(uniforms.uCellDev, state.cellDev);
      gl.uniform1f(uniforms.uFrontPx, state.frontPx);
      gl.uniform1f(uniforms.uTailCells, state.tailCells);
      gl.uniform3f(uniforms.uBgColor, state.bgColor[0], state.bgColor[1], state.bgColor[2]);
      gl.uniform1f(uniforms.uRadius, state.borderRadius);
      gl.uniform1f(uniforms.uScanGlow, state.scanGlow);
      gl.uniform1f(uniforms.uSettleTail, state.settleTail);
    });
  }

  public destroy(): void {
    this.quad.destroy();
  }
}
