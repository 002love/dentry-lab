import { FullscreenQuadRenderer, type Rgb01 } from '../../engine/index.js';
import type { SignalPalette } from './types.js';

export interface SignalShaderState {
  /** Overall normalized transition progress 0..1 */
  progress: number;
  /** Elapsed time in seconds (drives analog grain, tracking streaks & hum bar) */
  time: number;
  /** Phosphor palette preset */
  palette: SignalPalette;
  /** Card background color [r, g, b] in 0..1 */
  bgColor: Rgb01;
  /** Card border-radius in CSS px */
  borderRadius: number;
  /** CRT scanline & grain visibility (0..1) */
  scanlines: number;
  /** Sync-loss glitch strength (0..2) — tracking streak density */
  glitch: number;
  /** Beam misconvergence (0..2) — chromatic fringe on the collapse beam */
  rgbSplit: number;
  /**
   * Vertical collapse of the live picture (0 = full raster, 1 = squeezed to the phosphor line).
   * Mirrors the controller's content `scaleY`, so the beam hugs the squeezed DOM exactly.
   */
  collapse: number;
  /** Per-trigger random seed so every relock tears differently */
  seed: number;
}

const PALETTE_INDEX: Record<SignalPalette, number> = {
  pvm: 0,
  amber: 1,
  phosphor: 2,
  vapor: 3,
};

const UNIFORM_NAMES = [
  'uResolution',
  'uDpr',
  'uProgress',
  'uTime',
  'uPalette',
  'uBgColor',
  'uRadius',
  'uScanlines',
  'uGlitch',
  'uRgbSplit',
  'uCollapse',
  'uSeed',
] as const;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uDpr;
uniform float uProgress;
uniform float uTime;
uniform float uPalette;
uniform vec3 uBgColor;
uniform float uRadius;
uniform float uScanlines;
uniform float uGlitch;
uniform float uRgbSplit;
uniform float uCollapse;
uniform float uSeed;

out vec4 fragColor;

const float PI = 3.14159265359;

float sq(float x) {
  return x * x;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Premultiplied "over" accumulation
void over(inout vec4 acc, vec3 premulRgb, float a) {
  acc.rgb = premulRgb + acc.rgb * (1.0 - a);
  acc.a = a + acc.a * (1.0 - a);
}

// Restrained studio phosphor palettes (tint = phosphor glow, core = beam core, never pure #ffffff)
void samplePalette(float id, vec2 uv, out vec3 tint, out vec3 core) {
  if (id < 0.5) {
    // 0: Sony PVM — cold clean white-blue P22 phosphor
    tint = vec3(0.62, 0.78, 1.00);
    core = vec3(0.90, 0.95, 1.00);
  } else if (id < 1.5) {
    // 1: Amber CRT terminal (#ffaa22)
    tint = vec3(1.00, 0.667, 0.133);
    core = vec3(1.00, 0.88, 0.66);
  } else if (id < 2.5) {
    // 2: P31 green oscilloscope phosphor (#38f278)
    tint = vec3(0.22, 0.949, 0.471);
    core = vec3(0.80, 1.00, 0.86);
  } else {
    // 3: Vapor — delicate analog magenta -> cyan
    vec3 magenta = vec3(1.00, 0.36, 0.80);
    vec3 cyan = vec3(0.32, 0.88, 1.00);
    tint = mix(magenta, cyan, smoothstep(0.08, 0.92, uv.x * 0.72 + (1.0 - uv.y) * 0.28));
    core = vec3(0.96, 0.92, 1.00);
  }
}

// Horizontal extent of the collapse beam with soft tapered ends
float beamSpan(float x, float cx, float halfW) {
  float d = abs(x - cx);
  return 1.0 - smoothstep(halfW - 34.0, halfW, d);
}

void main() {
  vec2 cssSize = uResolution / uDpr;
  vec2 px = gl_FragCoord.xy / uDpr;
  vec2 uv = px / cssSize;
  float yTop = cssSize.y - px.y;
  float yTopN = yTop / cssSize.y;

  float p = uProgress;
  float masterEnv = smoothstep(0.0, 0.012, p) * (1.0 - smoothstep(0.975, 1.0, p));
  if (masterEnv <= 0.0005) {
    fragColor = vec4(0.0);
    return;
  }

  vec3 tint;
  vec3 core;
  samplePalette(uPalette, uv, tint, core);

  float cardSdf = sdRoundedBox(px - cssSize * 0.5, cssSize * 0.5, uRadius);
  float cardClip = 1.0 - smoothstep(-0.75, 0.75, cardSdf);
  float edgeDist = max(-cardSdf, 0.0);

  float scanAmt = clamp(uScanlines, 0.0, 1.0);
  float glitch = clamp(uGlitch, 0.0, 2.0);
  float c = clamp(uCollapse, 0.0, 1.0);

  // =========================================================================
  // Timeline:
  // 0.00 -> 0.24  Loss of sync: scanlines, grain, tracking streaks, collapse to beam (swap @ 0.24)
  // 0.24 -> 0.56  Signal lock-in: picture springs open from the beam (SVG tear converges to 0)
  // 0.56 -> 1.00  Phosphor afterglow: scanlines melt, one V-sync sweep, rounded rim glow fades
  // =========================================================================
  float crtEnv = smoothstep(0.0, 0.07, p) * (1.0 - smoothstep(0.56, 0.985, p));
  float lossEnv = smoothstep(0.0, 0.04, p) * (1.0 - smoothstep(0.215, 0.26, p));

  // V-sync sweep (one soft raster pass top -> bottom during the afterglow)
  float sweepT = clamp((p - 0.545) / 0.40, 0.0, 1.0);
  float sweepPos = mix(-0.10, 1.10, 0.5 - 0.5 * cos(sweepT * PI));
  float sweepD = (yTopN - sweepPos) * cssSize.y; // CSS px; < 0 = already scanned
  float sweepEnv = smoothstep(0.0, 0.07, sweepT) * (1.0 - smoothstep(0.86, 1.0, sweepT));
  float scanned = (sweepT > 0.0) ? 1.0 - smoothstep(-6.0, 4.0, sweepD) : 0.0;

  vec4 acc = vec4(0.0);

  // -------------------------------------------------------------------------
  // 1. Screen-off veil while the raster is squeezed into the beam
  // -------------------------------------------------------------------------
  float veilA = 0.52 * smoothstep(0.18, 0.92, c);
  if (veilA > 0.001) {
    // Matte tube black derived from the card surface (never a flat #000 hole)
    over(acc, uBgColor * 0.28 * veilA, veilA);
  }

  // -------------------------------------------------------------------------
  // 2. Tube vignette: gentle darkening toward the rounded bezel
  // -------------------------------------------------------------------------
  float tubeA = (1.0 - smoothstep(0.0, 70.0, edgeDist)) * 0.16 * crtEnv * (0.5 + 0.5 * scanAmt);
  if (tubeA > 0.001) {
    over(acc, vec3(0.0), tubeA);
  }

  // -------------------------------------------------------------------------
  // 3. Rolling hum bar (sync loss only) — wide, soft, barely there
  // -------------------------------------------------------------------------
  if (lossEnv > 0.001) {
    float barPos = fract(uTime * 1.7 + uSeed * 0.37);
    float barD = yTopN - barPos;
    barD -= floor(barD + 0.5);
    float barA = exp(-sq(barD / 0.11)) * 0.075 * lossEnv * (0.6 + 0.4 * glitch);
    over(acc, vec3(0.0), barA);
  }

  // -------------------------------------------------------------------------
  // 4. CRT scanlines — sin(y * PI) on a device-pixel-snapped 2px pitch (no moire at any DPR)
  // -------------------------------------------------------------------------
  float pitch = max(2.0, floor(2.0 * uDpr + 0.5)); // device px per scanline pair
  float scanY = 2.0 * (floor(gl_FragCoord.y) + 0.5) / pitch;
  float scanWave = sin(scanY * PI);
  float darkRow = 0.5 - 0.5 * scanWave;
  float wipe = mix(1.0, 0.42, scanned);
  float scanA = 0.22 * scanAmt * crtEnv * wipe;
  if (scanA > 0.001) {
    over(acc, vec3(0.0), scanA * darkRow);
    // Faint phosphor tint on the lit rows gives each palette its glass identity
    float litA = 0.045 * scanAmt * crtEnv * wipe * (1.0 - darkRow);
    over(acc, tint * litA, litA);
  }

  // -------------------------------------------------------------------------
  // 5. Analog grain (~1 CSS px cells, 30 Hz)
  // -------------------------------------------------------------------------
  float grainAmt = (0.035 + 0.03 * lossEnv) * crtEnv * (0.45 + 0.55 * scanAmt);
  if (grainAmt > 0.001) {
    float cellPx = max(1.0, floor(uDpr + 0.5));
    vec2 cell = floor(gl_FragCoord.xy / cellPx);
    float frame = floor(uTime * 30.0);
    float n = hash21(cell + vec2(frame * 17.13 + uSeed * 31.7, frame * 9.71)) * 2.0 - 1.0;
    float g = n * grainAmt;
    if (g > 0.0) {
      over(acc, core * g, g);
    } else {
      over(acc, vec3(0.0), -g);
    }
  }

  // -------------------------------------------------------------------------
  // 6. Thin tracking-noise streaks (1px hairlines, sync loss only)
  // -------------------------------------------------------------------------
  float streakEnv = smoothstep(0.025, 0.06, p) * (1.0 - smoothstep(0.165, 0.21, p)) * glitch;
  if (streakEnv > 0.001) {
    float frame = floor(uTime * 24.0);
    float row = floor(yTop);
    float rowHash = hash21(vec2(row * 0.731 + uSeed, frame * 1.37 + 3.1));
    if (rowHash > 1.0 - 0.011 * glitch) {
      float x0 = hash21(vec2(row * 1.71, frame * 3.13 + uSeed)) * cssSize.x;
      float len = mix(16.0, 120.0, hash21(vec2(row * 2.39, frame * 1.29)));
      float sx = (px.x - x0) / len;
      float seg = smoothstep(0.0, 0.1, sx) * (1.0 - smoothstep(0.6, 1.0, sx));
      float sA = seg * 0.13 * min(streakEnv, 1.0);
      over(acc, core * sA, sA);
    }
  }

  // -------------------------------------------------------------------------
  // 7. Phosphor rim vignette tracing the rounded card edge (sdRoundedBox)
  // -------------------------------------------------------------------------
  float rimEnv =
    0.32 * smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.17, 0.24, p)) +
    smoothstep(0.25, 0.34, p) * (1.0 - smoothstep(0.58, 0.99, p));
  if (rimEnv > 0.001 && edgeDist < 48.0) {
    float rimLine = exp(-sq((edgeDist - 1.1) / 1.35)) * 0.26;
    float rimBleed = exp(-edgeDist / 11.0) * 0.085;
    float rimA = (rimLine + rimBleed) * rimEnv;
    over(acc, tint * rimA, rimA);
  }

  // -------------------------------------------------------------------------
  // 8. V-sync sweep — thin leading raster line + soft phosphor tail behind it
  // -------------------------------------------------------------------------
  if (sweepEnv > 0.001) {
    float lead = exp(-sq(sweepD / 1.5)) * 0.19;
    float tail = (sweepD < 0.0 ? exp(sweepD / 64.0) : exp(-sq(sweepD / 5.0))) * 0.07;
    float swA = (lead + tail) * sweepEnv * (0.55 + 0.45 * scanAmt);
    vec3 swCol = mix(tint, core, lead / max(lead + tail, 1e-4));
    over(acc, swCol * swA, swA);
  }

  // -------------------------------------------------------------------------
  // 9. Collapse beam — the raster squeezed into a 2-4px phosphor line (peak @ swap 0.24)
  // -------------------------------------------------------------------------
  if (c > 0.002) {
    float cy = cssSize.y * 0.5;
    float dy = px.y - cy;
    float ady = abs(dy);
    // Half height of the squeezed DOM (controller content scaleY = 1 - 0.988 c)
    float halfH = max(1.2, 0.5 * cssSize.y * (1.0 - 0.988 * c));

    float cx = cssSize.x * 0.5;
    float halfW = cssSize.x * mix(0.5, 0.41, smoothstep(0.86, 1.0, c));
    float fringe = 2.6 * clamp(uRgbSplit, 0.0, 2.0);
    vec3 span = vec3(
      beamSpan(px.x - fringe, cx, halfW),
      beamSpan(px.x, cx, halfW),
      beamSpan(px.x + fringe, cx, halfW)
    );
    float spanMax = max(max(span.r, span.g), span.b);

    // a) Compression wash: the squeezed raster brightens as its energy concentrates,
    //    confined to the squeezed band itself (never a full-card fog)
    float band = 1.0 - smoothstep(halfH * 0.55, halfH + 1.5, ady);
    float washA = band * 0.12 * c * c * span.g;
    if (washA > 0.001) {
      over(acc, tint * washA, washA);
    }

    // b) Razor phosphor beam: 2-4px core + tight halo, ignites in the last part of the squeeze
    float beamI = pow(smoothstep(0.42, 1.0, c), 1.6);
    if (beamI > 0.002) {
      float sigma = mix(2.4, 1.2, smoothstep(0.7, 1.0, c));
      float coreV = exp(-sq(dy / sigma));
      float haloV = exp(-sq(dy / 8.5)) * 0.36;
      float bloomV = exp(-ady / 22.0) * 0.12;

      float coreA = coreV * 0.9 * beamI;
      float haloA = haloV * beamI;
      float bloomA = bloomV * beamI * span.g;

      over(acc, tint * bloomA, bloomA);
      over(acc, tint * span * haloA, haloA * spanMax);
      over(acc, core * span * coreA, coreA * spanMax);
    }
  }

  acc *= cardClip * masterEnv;
  acc.a = clamp(acc.a, 0.0, 0.97);
  acc.rgb = min(acc.rgb, vec3(acc.a));
  fragColor = acc;
}
`;

export class SignalCanvasRenderer {
  private quad: FullscreenQuadRenderer;

  constructor(
    canvas: HTMLCanvasElement,
    hooks?: { onContextLost?: () => void; onContextRestored?: () => void }
  ) {
    this.quad = new FullscreenQuadRenderer(canvas, {
      fragmentSource: FRAG_SRC,
      uniforms: UNIFORM_NAMES,
      label: 'signal-lock',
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

  public render(state: SignalShaderState): void {
    this.quad.draw(({ gl, uniforms, width, height, dpr }) => {
      gl.uniform2f(uniforms.uResolution, width, height);
      gl.uniform1f(uniforms.uDpr, dpr);
      gl.uniform1f(uniforms.uProgress, state.progress);
      gl.uniform1f(uniforms.uTime, state.time);
      gl.uniform1f(uniforms.uPalette, PALETTE_INDEX[state.palette]);
      gl.uniform3f(
        uniforms.uBgColor,
        state.bgColor[0],
        state.bgColor[1],
        state.bgColor[2]
      );
      gl.uniform1f(uniforms.uRadius, state.borderRadius);
      gl.uniform1f(uniforms.uScanlines, state.scanlines);
      gl.uniform1f(uniforms.uGlitch, state.glitch);
      gl.uniform1f(uniforms.uRgbSplit, state.rgbSplit);
      gl.uniform1f(uniforms.uCollapse, state.collapse);
      gl.uniform1f(uniforms.uSeed, state.seed);
    });
  }

  public destroy(): void {
    this.quad.destroy();
  }
}
