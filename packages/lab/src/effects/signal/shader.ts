import { FullscreenQuadRenderer, type Rgb01 } from '../../engine/index.js';
import type { SignalPalette } from './types.js';

export interface SignalShaderState {
  /** Overall normalized transition progress 0..1 */
  progress: number;
  /** Elapsed time in seconds (drives analog grain, tracking streaks, beam flicker & degauss swirl) */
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
  /** Beam misconvergence (0..2) — colour fringes at the tips of the collapse beam */
  rgbSplit: number;
  /**
   * Vertical collapse of the live picture (0 = full raster, 1 = squeezed to the phosphor line).
   * Mirrors the controller's content `scaleY`, so the beam hugs the squeezed DOM.
   */
  collapse: number;
  /** Per-trigger random seed so every relock tears, collapses and degausses differently */
  seed: number;
  /**
   * Beam geometry in CSS px (card space, y from the top):
   * [center x, center y, current slope dy/dx, slope at full collapse]
   */
  beam: readonly [number, number, number, number];
  /** Squeezed raster extent [above, below] the beam line in CSS px */
  band: readonly [number, number];
  /** False-start sag 0..1 (the picture dims while the deflection hiccups) */
  sag: number;
  /** 0..1 impulse fired on every lock-in hop */
  jolt: number;
  /** Per-corner degauss weights [top-left, top-right, bottom-left, bottom-right] */
  corners: readonly [number, number, number, number];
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
  'uBeam',
  'uBand',
  'uSag',
  'uJolt',
  'uCorners',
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
uniform vec4 uBeam;
uniform vec2 uBand;
uniform float uSag;
uniform float uJolt;
uniform vec4 uCorners;

out vec4 fragColor;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;
// Timeline shapes are authored against the 1450 ms nominal duration
const float NOMINAL = 1.45;
const float OPEN_START = 0.252;
const float DEGAUSS_START = 0.34;

float sq(float x) {
  return x * x;
}

vec4 sq(vec4 x) {
  return x * x;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.3);
    a *= 0.5;
  }
  return s / 0.875;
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

// Restrained phosphor palettes (tint = glow, core = beam core, never pure #ffffff).
// rainbow = how far degauss purity blotches wander from the tint into full hue.
void samplePalette(float id, vec2 uv, out vec3 tint, out vec3 core, out float rainbow) {
  if (id < 0.5) {
    // 0: Sony PVM — cold P22 phosphor; shadow-mask tube, so degauss goes full rainbow
    tint = vec3(0.62, 0.78, 1.00);
    core = vec3(0.90, 0.95, 1.00);
    rainbow = 0.9;
  } else if (id < 1.5) {
    // 1: Amber CRT terminal (#ffaa22)
    tint = vec3(1.00, 0.667, 0.133);
    core = vec3(1.00, 0.88, 0.66);
    rainbow = 0.28;
  } else if (id < 2.5) {
    // 2: P31 green oscilloscope phosphor (#38f278)
    tint = vec3(0.22, 0.949, 0.471);
    core = vec3(0.80, 1.00, 0.86);
    rainbow = 0.28;
  } else {
    // 3: Vapor — delicate analog magenta -> cyan
    vec3 magenta = vec3(1.00, 0.36, 0.80);
    vec3 cyan = vec3(0.32, 0.88, 1.00);
    tint = mix(magenta, cyan, smoothstep(0.08, 0.92, uv.x * 0.72 + (1.0 - uv.y) * 0.28));
    core = vec3(0.96, 0.92, 1.00);
    rainbow = 0.7;
  }
}

void main() {
  vec2 cssSize = uResolution / uDpr;
  vec2 px = gl_FragCoord.xy / uDpr;
  vec2 uv = px / cssSize;
  float yTop = cssSize.y - px.y;
  float yTopN = yTop / cssSize.y;
  // Top-left origin CSS px (matches DOM space)
  vec2 q = vec2(px.x, yTop);
  float minDim = max(1.0, min(cssSize.x, cssSize.y));

  float p = uProgress;
  float masterEnv = smoothstep(0.0, 0.012, p) * (1.0 - smoothstep(0.975, 1.0, p));
  if (masterEnv <= 0.0005) {
    fragColor = vec4(0.0);
    return;
  }

  vec3 tint;
  vec3 core;
  float rainbow;
  samplePalette(uPalette, uv, tint, core, rainbow);

  float cardSdf = sdRoundedBox(px - cssSize * 0.5, cssSize * 0.5, uRadius);
  float cardClip = 1.0 - smoothstep(-0.75, 0.75, cardSdf);

  float scanAmt = clamp(uScanlines, 0.0, 1.0);
  float glitch = clamp(uGlitch, 0.0, 2.0);
  float split = clamp(uRgbSplit, 0.0, 2.0);
  float c = clamp(uCollapse, 0.0, 1.0);
  // Per-trigger bow of the beam (the yoke never deflects a perfectly straight line)
  float bow = (hash21(vec2(uSeed * 31.0, 3.7)) - 0.5) * 3.2;

  // =========================================================================
  // Timeline:
  // 0.00 -> 0.24  Loss of sync: tear, false-start sag, collapse into a ragged beam (swap @ 0.24)
  // 0.24 -> 0.56  Lock-in: picture opens overexposed, hunts for sync in uneven hops
  // 0.34 -> 0.97  Degauss: purity blotches swirl near the corners and dissolve in patches
  // =========================================================================
  float crtEnv = smoothstep(0.0, 0.07, p) * (1.0 - smoothstep(0.56, 0.985, p));
  float lossEnv = smoothstep(0.0, 0.04, p) * (1.0 - smoothstep(0.215, 0.26, p));

  // The CRT texture melts away in uneven blotches instead of one global fade
  float dissolveN = fbm(q / 130.0 + uSeed * 13.7);
  float dissolve = mix(-0.25, 1.15, smoothstep(0.54, 0.95, p));
  float texVis = smoothstep(dissolve - 0.12, dissolve + 0.12, dissolveN) * smoothstep(0.0, 0.07, p);

  vec4 acc = vec4(0.0);

  // -------------------------------------------------------------------------
  // 1. Screen-off veil while the raster is squeezed into the beam (uneven matte black)
  // -------------------------------------------------------------------------
  float veilA = 0.52 * smoothstep(0.18, 0.92, c);
  if (veilA > 0.001) {
    float va = min(veilA * (0.82 + 0.36 * vnoise(q / 70.0 + uSeed * 5.0)), 0.9);
    over(acc, uBgColor * 0.28 * va, va);
  }

  // -------------------------------------------------------------------------
  // 2. False-start sag: the deflection hiccups and the top of the raster dims first
  // -------------------------------------------------------------------------
  if (uSag > 0.001) {
    float sagA = uSag * 0.2 * (1.15 - 0.6 * yTopN) * (0.8 + 0.4 * vnoise(q / 60.0 + uTime * 4.0));
    over(acc, vec3(0.0), sagA);
  }

  // -------------------------------------------------------------------------
  // 3. Tube shading: lopsided corner falloff (different every relock), no even vignette
  // -------------------------------------------------------------------------
  vec4 cornerR = vec4(
    length(q),
    length(vec2(cssSize.x - q.x, q.y)),
    length(vec2(q.x, cssSize.y - q.y)),
    length(cssSize - q)
  ) / minDim;
  float tubeA = dot(exp(-cornerR / 0.3), 0.25 + 0.75 * uCorners) * 0.12 * crtEnv * (0.5 + 0.5 * scanAmt);
  if (tubeA > 0.001) {
    over(acc, vec3(0.0), min(tubeA, 0.3));
  }

  // -------------------------------------------------------------------------
  // 4. Rolling hum bar (sync loss only) — wide, soft, barely there
  // -------------------------------------------------------------------------
  if (lossEnv > 0.001) {
    float barPos = fract(uTime * 1.7 + uSeed * 0.37);
    float barD = yTopN - barPos;
    barD -= floor(barD + 0.5);
    float barA = exp(-sq(barD / 0.11)) * 0.075 * lossEnv * (0.6 + 0.4 * glitch);
    over(acc, vec3(0.0), barA);
  }

  // -------------------------------------------------------------------------
  // 5. CRT scanlines on a device-pixel-snapped 2px pitch, with uneven depth and hot rows
  // -------------------------------------------------------------------------
  float pitch = max(2.0, floor(2.0 * uDpr + 0.5));
  float scanY = 2.0 * (floor(gl_FragCoord.y) + 0.5) / pitch;
  float darkRow = 0.5 - 0.5 * sin(scanY * PI);
  float scanMod = 0.62 + 0.76 * vnoise(vec2(q.x / 260.0, q.y / 75.0) + vec2(uTime * 0.35, -uTime * 0.6) + uSeed * 9.0);
  float rowHot = 0.75 + 0.5 * hash21(vec2(floor(gl_FragCoord.y / pitch), floor(uTime * 20.0) + uSeed));
  float scanA = 0.22 * scanAmt * texVis * scanMod;
  if (scanA > 0.001) {
    over(acc, vec3(0.0), scanA * darkRow);
    float litA = 0.05 * scanAmt * texVis * scanMod * rowHot * (1.0 - darkRow);
    over(acc, tint * litA, litA);
  }

  // -------------------------------------------------------------------------
  // 6. Analog grain: horizontally smeared cells with a little chroma noise, 30 Hz
  // -------------------------------------------------------------------------
  float grainAmt = (0.035 + 0.03 * lossEnv) * texVis * (0.45 + 0.55 * scanAmt);
  if (grainAmt > 0.001) {
    float cellPx = max(1.0, floor(uDpr + 0.5));
    vec2 cell = floor(gl_FragCoord.xy / vec2(cellPx * 2.0, cellPx));
    float frame = floor(uTime * 30.0);
    vec2 k = cell + vec2(frame * 17.13 + uSeed * 31.7, frame * 9.71);
    float n = hash21(k) * 2.0 - 1.0;
    vec3 chroma = vec3(hash21(k + 1.7), hash21(k + 5.3), hash21(k + 9.1));
    float g = n * grainAmt;
    if (g > 0.0) {
      over(acc, mix(core, chroma, 0.4) * g, g);
    } else {
      over(acc, vec3(0.0), -g);
    }
  }

  // -------------------------------------------------------------------------
  // 7. Tracking-noise streaks (1px hairlines of uneven brightness, sync loss only)
  // -------------------------------------------------------------------------
  float streakEnv = smoothstep(0.025, 0.06, p) * (1.0 - smoothstep(0.165, 0.21, p)) * glitch;
  if (streakEnv > 0.001) {
    float frame = floor(uTime * 24.0);
    float row = floor(yTop);
    float rowHash = hash21(vec2(row * 0.731 + uSeed, frame * 1.37 + 3.1));
    if (rowHash > 1.0 - 0.011 * glitch) {
      float x0 = hash21(vec2(row * 1.71, frame * 3.13 + uSeed)) * cssSize.x;
      float len = mix(16.0, 140.0, hash21(vec2(row * 2.39, frame * 1.29)));
      float sx = (px.x - x0) / len;
      float seg = smoothstep(0.0, 0.1, sx) * (1.0 - smoothstep(0.6, 1.0, sx));
      seg *= 0.55 + 0.45 * hash21(vec2(floor(px.x / 3.0), row + frame));
      float sA = seg * 0.15 * min(streakEnv, 1.0);
      over(acc, core * sA, sA);
    }
  }

  // -------------------------------------------------------------------------
  // 8. Collapse beam — ragged, tilted, flickering phosphor line (peak @ swap 0.24)
  // -------------------------------------------------------------------------
  if (c > 0.002) {
    float cx = uBeam.x;
    float xr = px.x - cx;
    // Each tip retracts on its own and jitters (the yoke current is never clean)
    float side = xr < 0.0 ? 0.0 : 1.0;
    float baseHalf = cssSize.x * mix(0.5, 0.4, smoothstep(0.86, 1.0, c));
    float tipJit = vnoise(vec2(side * 7.3 + uSeed * 11.0, uTime * 14.0));
    float tipBias = hash21(vec2(side + 2.0, uSeed * 13.0));
    float halfW = baseHalf * (1.0 - (0.04 + 0.08 * tipBias + 0.05 * tipJit) * smoothstep(0.55, 1.0, c));
    float xn = abs(xr) / max(halfW, 1.0);

    // Centerline: tilted, bowed, with a fine wobble that crawls along the line
    float wob = (vnoise(vec2(px.x / 23.0, uTime * 38.0 + uSeed * 3.0)) - 0.5) * 1.2 * smoothstep(0.5, 1.0, c);
    float yc = uBeam.y + uBeam.z * xr + bow * sq(min(xn, 1.2)) + wob;
    float dy = yTop - yc;
    float ady = abs(dy);

    // a) Compression wash confined to the squeezed raster band
    float ext = dy < 0.0 ? uBand.x : uBand.y;
    float bandMask = 1.0 - smoothstep(ext * 0.55, ext + 1.5, ady);
    float washSpan = 1.0 - smoothstep(0.8, 1.02, xn);
    float washA = bandMask * washSpan * 0.13 * c * c * (0.7 + 0.6 * vnoise(q / 40.0 + uTime * 3.0));
    if (washA > 0.001) {
      over(acc, tint * washA, washA);
    }

    // b) The beam itself ignites in the last part of the squeeze
    float beamI = pow(smoothstep(0.42, 1.0, c), 1.6);
    if (beamI > 0.002) {
      // Frayed tips: the core breaks into flickering fragments near each end, while the
      // glow around it just thins out (fragments only ever touch the thin core)
      float tip = smoothstep(0.68, 1.0, xn);
      float frag = hash21(vec2(floor(px.x / 3.0), floor(uTime * 45.0) + uSeed * 17.0));
      float glowSpan = 1.0 - smoothstep(0.86, 1.04, xn);
      float span = (1.0 - smoothstep(0.96, 1.08, xn)) * mix(1.0, step(tip * 0.85, frag), tip);
      // A few stray sparks thrown past the tips
      float spark = step(0.955, frag) * (1.0 - smoothstep(1.0, 1.2, xn)) * step(1.0, xn);
      span = max(span, spark * 0.9);

      // Uneven brightness along the line + a hot spot that drifts + mains flicker
      float along = 0.3 + 1.0 * sq(fbm(vec2(px.x / 48.0 + uSeed * 4.0, uTime * 2.5)));
      along *= 0.75 + 0.5 * vnoise(vec2(px.x / 9.0, uTime * 30.0));
      float hotX = cx + halfW * 0.5 * sin(uTime * 7.0 + uSeed * 19.0);
      float hot = exp(-sq((px.x - hotX) / 55.0)) * 0.7;
      float flick = 0.86 + 0.14 * hash21(vec2(floor(uTime * 60.0), uSeed));
      float lineI = (along + hot) * flick;

      // Thickness breathes along x
      float sigma = mix(2.4, 1.2, smoothstep(0.7, 1.0, c)) * (0.7 + 0.6 * vnoise(vec2(px.x / 31.0, uSeed * 7.0)));
      // Convergence error grows toward the tips: R rides above, B below
      float conv = (0.2 + 1.7 * sq(min(xn, 1.2))) * split * 0.9;
      vec3 coreV = vec3(
        exp(-sq((dy + conv) / sigma)),
        exp(-sq(dy / sigma)),
        exp(-sq((dy - conv) / sigma))
      );
      float coreMax = max(max(coreV.r, coreV.g), coreV.b);
      float haloV = exp(-sq(dy / (7.0 + 3.0 * along))) * 0.34;
      float bloomV = exp(-ady / 22.0) * 0.12;

      float coreA = min(coreMax * 0.95 * beamI * span * lineI, 1.0);
      float haloA = haloV * beamI * glowSpan * min(lineI, 1.0);
      float bloomA = bloomV * beamI * washSpan * min(lineI, 1.0);

      over(acc, tint * bloomA, bloomA);
      over(acc, tint * haloA, haloA);
      over(acc, core * (coreV / max(coreMax, 1e-4)) * coreA, coreA);
    }
  }

  // -------------------------------------------------------------------------
  // 9. Phosphor persistence + overexposed raster right after the picture reopens
  // -------------------------------------------------------------------------
  float tOpen = (p - OPEN_START) * NOMINAL;
  if (tOpen > 0.0 && tOpen < 0.4) {
    float xr = px.x - uBeam.x;
    float xn = abs(xr) / max(cssSize.x * 0.4, 1.0);
    float yc = uBeam.y + uBeam.w * xr + bow * sq(min(xn, 1.2));
    float dy = yTop - yc;

    // The burnt-in line lingers where the beam was and smears as it fades
    float ghost = exp(-tOpen / 0.07);
    float line = exp(-sq(dy / (1.6 + tOpen * 28.0))) * (1.0 - smoothstep(0.92, 1.06, xn));
    float ghostA = line * ghost * 0.3 * (0.65 + 0.7 * fbm(vec2(px.x / 40.0, uSeed * 3.0)));
    over(acc, tint * ghostA, ghostA);

    // HV still recovering: the fresh raster is overbright near the line, spreading out
    float flash = exp(-tOpen / 0.11) * smoothstep(0.0, 0.015, tOpen);
    float spread = exp(-abs(dy) / (30.0 + 520.0 * tOpen));
    float flashA = flash * spread * 0.14 * (0.7 + 0.6 * vnoise(q / 50.0 + uSeed * 3.0));
    over(acc, mix(tint, core, 0.4) * flashA, flashA);
  }

  // -------------------------------------------------------------------------
  // 10. Lock-in hops: every jump of the hunting sync flickers the raster unevenly
  // -------------------------------------------------------------------------
  if (uJolt > 0.001) {
    float jA = uJolt * 0.06 * (0.4 + 1.2 * vnoise(vec2(q.x / 120.0, q.y / 18.0) + uTime * 9.0));
    over(acc, tint * jA, jA);
  }

  // -------------------------------------------------------------------------
  // 11. Degauss: colour-purity blotches cluster near some corners, swing with the
  //     decaying AC field, and dissolve in patches
  // -------------------------------------------------------------------------
  float dgEnv = smoothstep(DEGAUSS_START, 0.43, p) * (1.0 - smoothstep(0.9, 0.99, p));
  if (dgEnv > 0.001) {
    float tD = max(0.0, (p - DEGAUSS_START) * NOMINAL);
    float field = exp(-tD * 2.1);
    float swing = sin(tD * TAU * 5.5 + uSeed * 6.0) * field;

    vec2 sn = q / minDim;
    vec2 w = sn * 1.7 + uSeed * 4.0;
    vec2 warp = vec2(
      fbm(w + vec2(0.0, tD * 0.5)),
      fbm(w + vec2(5.2, 1.3) - tD * 0.35)
    ) - 0.5;
    vec2 wq = sn + warp * (0.22 + 0.3 * swing);

    // Magnetised spots: each corner's patch is a set of warped rainbow rings
    // (strongest corner wins), squeezed and released by the swinging field
    // Spots sit a little inside each corner (never hugging the edge like a rim light)
    vec2 aspect = cssSize / minDim;
    vec2 mid = aspect * 0.5;
    vec4 hIn = vec4(
      hash21(vec2(uSeed, 1.0)),
      hash21(vec2(uSeed, 2.0)),
      hash21(vec2(uSeed, 3.0)),
      hash21(vec2(uSeed, 4.0))
    );
    vec2 cTL = normalize(mid) * (0.16 + 0.2 * hIn.x);
    vec2 cTR = vec2(aspect.x, 0.0) + normalize(mid - vec2(aspect.x, 0.0)) * (0.16 + 0.2 * hIn.y);
    vec2 cBL = vec2(0.0, aspect.y) + normalize(mid - vec2(0.0, aspect.y)) * (0.16 + 0.2 * hIn.z);
    vec2 cBR = aspect + normalize(mid - aspect) * (0.16 + 0.2 * hIn.w);
    vec4 cr = vec4(length(wq - cTL), length(wq - cTR), length(wq - cBL), length(wq - cBR));
    vec4 radius = (0.2 + 0.34 * uCorners) * (1.0 + 0.12 * swing);
    vec4 m = uCorners * (1.0 - smoothstep(radius * 0.2, radius, cr));
    float mask = max(max(m.x, m.y), max(m.z, m.w));
    vec4 ringR = cr / radius;
    float ring = m.x >= mask ? ringR.x : m.y >= mask ? ringR.y : m.z >= mask ? ringR.z : ringR.w;

    // Oil-slick hue: rings around the spot, broken up by the warp, drifting slowly
    float hue = ring * 1.35 + fbm(wq * 3.1 + vec2(uSeed * 7.0, tD * 0.4)) * 0.55 + tD * 0.22 + uSeed;
    vec3 rb = 0.58 + 0.42 * cos(TAU * (hue + vec3(0.0, 0.33, 0.67)));
    rb = mix(vec3(dot(rb, vec3(0.333))), rb, 1.35);
    vec3 blot = clamp(mix(tint * (0.75 + 0.5 * sin(hue * TAU)), rb, rainbow), 0.0, 1.0);

    // Islands, not a smooth fog
    mask *= smoothstep(0.3, 0.62, fbm(wq * 2.6 + vec2(2.0, uSeed * 5.0)));

    // Each patch lets go at its own moment
    float dgDis = mix(-0.25, 1.1, smoothstep(0.52, 0.95, p));
    float dgKeep = smoothstep(dgDis - 0.14, dgDis + 0.14, fbm(wq * 1.7 + vec2(4.4, uSeed * 2.0)));

    float dgA = mask * dgEnv * dgKeep * 0.3 * (0.6 + 0.4 * scanAmt);
    if (dgA > 0.001) {
      over(acc, blot * dgA, dgA);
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
      gl.uniform4f(
        uniforms.uBeam,
        state.beam[0],
        state.beam[1],
        state.beam[2],
        state.beam[3]
      );
      gl.uniform2f(uniforms.uBand, state.band[0], state.band[1]);
      gl.uniform1f(uniforms.uSag, state.sag);
      gl.uniform1f(uniforms.uJolt, state.jolt);
      gl.uniform4f(
        uniforms.uCorners,
        state.corners[0],
        state.corners[1],
        state.corners[2],
        state.corners[3]
      );
    });
  }

  public destroy(): void {
    this.quad.destroy();
  }
}
