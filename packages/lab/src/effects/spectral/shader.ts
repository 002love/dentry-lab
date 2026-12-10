import { FullscreenQuadRenderer, type Rgb01 } from '../../engine/index.js';
import type { SpectralOrigin, SpectralPalette } from './types.js';

/**
 * Per-frame wave geometry shared by the WebGL2 spectral overlay, the SVG liquid-glass
 * filter, and the localized progressive blur layer.
 * All spatial coordinates are CSS px in card DOM space (origin top-left, y down).
 */
export interface SpectralWaveGeometry {
  origin: SpectralOrigin;
  /** Wave apex / leading center X in card CSS px */
  cx: number;
  /** Wave apex / leading center Y in card CSS px */
  cy: number;
  /** Radial expansion radius in CSS px (used when origin === 'center') */
  radius: number;
  /** Half-width of the glowing spectral wave band in CSS px */
  bandWidth: number;
  /** Deep organic dome arch depth in CSS px (sides trail the leading apex) */
  arch: number;
  /** Wave body presence envelope 0..1 */
  presence: number;
  /**
   * Monotonic wave progression coordinate along the card axis:
   * ~-0.25 before entry -> 0.0 at launch edge -> 1.0 at far edge -> ~1.95 after exit.
   * Used directly to compute per-pixel arrival age for natural trailing edge wakes.
   */
  waveCoord: number;
}

export interface SpectralShaderState {
  progress: number;
  time: number;
  seed: number;
  palette: SpectralPalette;
  wave: SpectralWaveGeometry;
  /** Spectral luminance & glow multiplier (0.4..1.8) */
  intensity: number;
  /** Dispersion multiplier for RGB caustic split along the dome crest */
  dispersion: number;
  /** Micro-sparkle / stardust density (0..1) */
  sparkles: number;
  /** Living wave-textured edge wake amount (0..1) */
  rimGlow: number;
  /** Global tail fade-out envelope so everything settles cleanly to 0 at progress = 1 */
  tailFade: number;
  /** Initial launch glow gathering at the origin (0..1) */
  impulseGlow: number;
  /** Peak dome bloom pulse centered at onSwap (0..1) */
  swapPulse: number;
  bgColor: Rgb01;
  borderRadius: number;
}

const PALETTE_INDEX: Record<SpectralPalette, number> = {
  iridescent: 0,
  emerald: 1,
  azure: 2,
  aurora: 3,
};

const ORIGIN_INDEX: Record<SpectralOrigin, number> = {
  bottom: 0,
  top: 1,
  left: 2,
  center: 3,
};

const UNIFORM_NAMES = [
  'uResolution',
  'uDpr',
  'uProgress',
  'uTime',
  'uSeed',
  'uPalette',
  'uOrigin',
  'uCenter',
  'uWaveRadius',
  'uBandW',
  'uArch',
  'uPresence',
  'uWaveCoord',
  'uIntensity',
  'uDispersion',
  'uSparkles',
  'uRimGlow',
  'uTailFade',
  'uImpulse',
  'uSwapPulse',
  'uRadius',
  'uBgColor',
] as const;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uDpr;
uniform float uProgress;
uniform float uTime;
uniform float uSeed;
uniform float uPalette;    // 0 iridescent, 1 emerald, 2 azure, 3 aurora
uniform float uOrigin;     // 0 bottom, 1 top, 2 left, 3 center
uniform vec2 uCenter;      // CSS px (DOM space: origin top-left, y down)
uniform float uWaveRadius; // CSS px (radial origin radius)
uniform float uBandW;      // CSS px (wave band half-width)
uniform float uArch;       // CSS px (organic dome arch depth)
uniform float uPresence;
uniform float uWaveCoord;  // monotonic front position along [0..1] card coordinate
uniform float uIntensity;
uniform float uDispersion;
uniform float uSparkles;
uniform float uRimGlow;
uniform float uTailFade;
uniform float uImpulse;
uniform float uSwapPulse;
uniform float uRadius;
uniform vec3 uBgColor;

out vec4 fragColor;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float sq(float x) {
  return x * x;
}

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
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

float fbm2(vec2 p) {
  float v = 0.65 * vnoise(p);
  v += 0.35 * vnoise(p * 2.07 + vec2(13.7, 7.1));
  return v;
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Smooth minimum (C1) so inward edge glow rounds smoothly in the interior with zero miter crease
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// Premultiplied "over" compositing (never emits rgb > alpha)
void over(inout vec3 accRgb, inout float accA, vec3 col, float a) {
  float ca = clamp(a, 0.0, 1.0);
  accRgb = col * ca + accRgb * (1.0 - ca);
  accA = ca + accA * (1.0 - ca);
}

// ============================================================================
// Björn Ottosson Oklab -> sRGB (perceptually smooth, zero muddy gray midpoints)
// ============================================================================
vec3 oklabToSrgb(vec3 lab) {
  float l_ = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m_ = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s_ = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;

  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;

  vec3 lin = vec3(
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
  lin = clamp(lin, 0.0, 1.0);
  vec3 lo = lin * 12.92;
  vec3 hi = 1.055 * pow(lin, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), lin));
}

// Smooth 4-stop cyclic ramp interpolated directly in Oklab space
vec3 spectralRamp(float t, float palette) {
  vec3 c0, c1, c2, c3;
  if (palette < 0.5) {
    // Iridescent: rich indigo -> rose-magenta -> warm amber-gold -> glacial cyan
    c0 = vec3(0.56,  0.10, -0.22);
    c1 = vec3(0.68,  0.22, -0.05);
    c2 = vec3(0.82,  0.09,  0.15);
    c3 = vec3(0.80, -0.10, -0.11);
  } else if (palette < 1.5) {
    // Emerald: deep jade -> vivid emerald -> sunlit chartreuse-gold -> soft aqua
    c0 = vec3(0.56, -0.13, -0.03);
    c1 = vec3(0.76, -0.19,  0.12);
    c2 = vec3(0.86, -0.07,  0.15);
    c3 = vec3(0.79, -0.13, -0.06);
  } else if (palette < 2.5) {
    // Azure: deep cobalt -> luminous sapphire -> ice cyan -> soft periwinkle
    c0 = vec3(0.52, -0.01, -0.22);
    c1 = vec3(0.68, -0.06, -0.18);
    c2 = vec3(0.84, -0.10, -0.08);
    c3 = vec3(0.76,  0.05, -0.14);
  } else {
    // Aurora: royal ultraviolet -> radiant coral -> liquid champagne -> orchid mist
    c0 = vec3(0.54,  0.14, -0.21);
    c1 = vec3(0.70,  0.19,  0.10);
    c2 = vec3(0.85,  0.04,  0.12);
    c3 = vec3(0.73,  0.16, -0.12);
  }

  float x = fract(t) * 4.0;
  float k = fract(x);
  k = k * k * (3.0 - 2.0 * k);

  vec3 lab;
  if (x < 1.0) lab = mix(c0, c1, k);
  else if (x < 2.0) lab = mix(c1, c2, k);
  else if (x < 3.0) lab = mix(c2, c3, k);
  else lab = mix(c3, c0, k);

  return oklabToSrgb(lab);
}

// ============================================================================
// Unified wave travel field:
// Computes BOTH:
//   1. u          = signed distance from wave crest in band-width units
//                   (0 at crest, >0 ahead of wave, <0 behind wave)
//   2. arrivalPos = normalized coordinate [~0..~1.2] of when the organic dome
//                   arrives at pixel p (drives the living, asynchronous edge wake!)
// ============================================================================
void evalWaveField(
  vec2 p,
  vec2 cssSize,
  float flowNoise,
  out float u,
  out float arrivalPos,
  out float alongNorm,
  out vec2 flowDir
) {
  float bw = max(uBandW, 1.0);
  float tFlow = uTime * 0.52 + uSeed;

  if (uOrigin < 0.5) {
    // Bottom -> Top deep arched liquid dome
    float halfW = max(cssSize.x * 0.5, 1.0);
    float xn = (p.x - uCenter.x) / halfW;
    alongNorm = xn;
    flowDir = vec2(0.0, -1.0);

    float ripple =
      sin(xn * 2.5 + tFlow * 1.1) * 0.52 +
      sin(xn * 4.8 - tFlow * 0.8 + 1.3) * 0.26 +
      (flowNoise - 0.5) * 0.92;
    float archPx = uArch * xn * xn;
    float frontY = uCenter.y + archPx + ripple * bw * 0.24;
    u = (frontY - p.y) / bw;

    // Bottom edge is 0, top edge is 1; sides arrive slightly after the center apex
    float normY = clamp(1.0 - p.y / max(cssSize.y, 1.0), 0.0, 1.0);
    arrivalPos = normY + (archPx + ripple * bw * 0.24) / max(cssSize.y, 1.0);
    return;
  }

  if (uOrigin < 1.5) {
    // Top -> Bottom arched liquid dome
    float halfW = max(cssSize.x * 0.5, 1.0);
    float xn = (p.x - uCenter.x) / halfW;
    alongNorm = xn;
    flowDir = vec2(0.0, 1.0);

    float ripple =
      sin(xn * 2.5 - tFlow * 1.05 + 0.9) * 0.52 +
      sin(xn * 4.7 + tFlow * 0.78) * 0.26 +
      (flowNoise - 0.5) * 0.92;
    float archPx = uArch * xn * xn;
    float frontY = uCenter.y - archPx - ripple * bw * 0.24;
    u = (p.y - frontY) / bw;

    float normY = clamp(p.y / max(cssSize.y, 1.0), 0.0, 1.0);
    arrivalPos = normY + (archPx + ripple * bw * 0.24) / max(cssSize.y, 1.0);
    return;
  }

  if (uOrigin < 2.5) {
    // Left -> Right organic vertical dome (capsule / pill / banner sweep)
    float halfH = max(cssSize.y * 0.5, 1.0);
    float yn = (p.y - uCenter.y) / halfH;
    alongNorm = yn;
    flowDir = vec2(1.0, 0.0);

    float ripple =
      sin(yn * 2.6 + tFlow * 1.1) * 0.52 +
      sin(yn * 4.9 - tFlow * 0.8 + 1.9) * 0.26 +
      (flowNoise - 0.5) * 0.92;
    float archPx = uArch * yn * yn;
    float frontX = uCenter.x - archPx + ripple * bw * 0.24;
    u = (p.x - frontX) / bw;

    float normX = clamp(p.x / max(cssSize.x, 1.0), 0.0, 1.0);
    arrivalPos = normX + (archPx - ripple * bw * 0.24) / max(cssSize.x, 1.0);
    return;
  }

  // Center (or custom originPoint) -> organic radial liquid ring
  vec2 d = p - uCenter;
  float dist = length(d);
  float angle = atan(d.y, d.x);
  alongNorm = angle / PI;
  flowDir = dist > 0.001 ? d / dist : vec2(0.0, -1.0);

  float ripple =
    sin(angle * 3.0 + tFlow * 0.95) * 0.42 +
    sin(angle * 5.0 - tFlow * 0.72 + 1.1) * 0.22 +
    (flowNoise - 0.5) * 0.75;
  float frontR = uWaveRadius + ripple * bw * 0.18;
  u = (dist - frontR) / bw;

  float maxR = max(
    max(length(uCenter), length(vec2(cssSize.x - uCenter.x, uCenter.y))),
    max(length(vec2(uCenter.x, cssSize.y - uCenter.y)), length(cssSize - uCenter))
  );
  arrivalPos = (dist - ripple * bw * 0.18) / max(maxR, 1.0);
}

// ============================================================================
// Fine celestial micro-stardust in CSS pixel space (sharp at every DPR)
// ============================================================================
float sparkleLayer(
  vec2 p,
  float cellPx,
  float speed,
  vec2 flowDir,
  float seedOff,
  float radiusPx
) {
  vec2 drift = flowDir * (uTime * speed);
  vec2 sp = (p - drift) / cellPx;
  vec2 cell = floor(sp);
  vec2 local = fract(sp);

  float r2 = max(radiusPx * radiusPx, 0.16);
  float invR2 = 1.0 / r2;
  bool hasCross = radiusPx >= 1.05;
  // Beyond maxD2 both Gaussian core (< 0.0009) and cross arms (< 0.0003) are below 8-bit precision
  float maxD2 = hasCross ? 144.0 : (7.0 * r2);

  float acc = 0.0;
  for (int oy = -1; oy <= 1; oy++) {
    for (int ox = -1; ox <= 1; ox++) {
      vec2 nb = cell + vec2(float(ox), float(oy));
      vec2 rnd = hash22(nb + vec2(seedOff, seedOff * 1.37));
      vec2 pos = vec2(float(ox), float(oy)) + 0.16 + 0.68 * rnd;
      vec2 diff = (local - pos) * cellPx;
      float d2 = dot(diff, diff);
      if (d2 > maxD2) continue;

      if (hash21(nb + vec2(17.1, seedOff * 3.1)) < 0.26) continue;

      float phase = hash21(nb + vec2(seedOff * 2.1, 9.7)) * TAU;
      float freq = 2.8 + 4.8 * hash21(nb + vec2(4.3, seedOff));
      float twinkle = 0.20 + 0.80 * sq(0.5 + 0.5 * sin(uTime * freq + phase));

      float core = exp(-d2 * invR2);
      if (hasCross) {
        float ax = abs(diff.x);
        float ay = abs(diff.y);
        core += (exp(-ax * 1.65 - ay * 0.5) + exp(-ay * 1.65 - ax * 0.5)) * 0.12;
      }
      acc += core * twinkle;
    }
  }
  return min(acc, 1.4);
}

void main() {
  vec2 cssSize = uResolution / uDpr;
  vec2 glPx = gl_FragCoord.xy / uDpr;
  // DOM coordinates: top-left origin, y down
  vec2 p = vec2(glPx.x, cssSize.y - glPx.y);

  vec2 halfSize = cssSize * 0.5;
  vec2 pc = p - halfSize;
  float cardSdf = sdRoundedBox(pc, halfSize, uRadius);
  float cardClip = 1.0 - smoothstep(-0.75, 0.75, cardSdf);
  if (cardClip <= 0.0005) {
    fragColor = vec4(0.0);
    return;
  }

  float edgeDist = max(-cardSdf, 0.0);
  float intensity = clamp(uIntensity, 0.35, 1.85);
  float disp = clamp(uDispersion, 0.0, 2.0);
  float sparklesAmt = clamp(uSparkles, 0.0, 1.0);
  float rimAmt = clamp(uRimGlow, 0.0, 1.0);

  vec3 accRgb = vec3(0.0);
  float accA = 0.0;

  vec2 uv = p / max(cssSize, vec2(1.0));
  // Smooth organic turbulence shared by the wave veil and the trailing edge wake
  float flowNoise = fbm2(uv * 2.5 + vec2(uSeed * 0.37, -uTime * 0.22));

  float u = 10.0;
  float arrivalPos = 0.0;
  float alongNorm = 0.0;
  vec2 flowDir = vec2(0.0, -1.0);
  evalWaveField(p, cssSize, flowNoise, u, arrivalPos, alongNorm, flowDir);

  // Per-pixel wave age:
  //   age < 0 -> wave has not reached this point yet
  //   age = 0 -> wave crest is passing right now
  //   age > 0 -> wave passed this point (age) normalized units ago
  float age = uWaveCoord - arrivalPos;

  // ===========================================================================
  // 0. Early tactile gathering glow + faint stardust waking at the origin
  // ===========================================================================
  if (uImpulse > 0.003) {
    float impSpatial = 0.0;
    if (uOrigin < 0.5) {
      impSpatial = exp(-sq((cssSize.y - p.y) / (cssSize.y * 0.32)));
    } else if (uOrigin < 1.5) {
      impSpatial = exp(-sq(p.y / (cssSize.y * 0.32)));
    } else if (uOrigin < 2.5) {
      impSpatial = exp(-sq(p.x / (cssSize.x * 0.32)));
    } else {
      impSpatial = exp(-sq(length(p - uCenter) / (min(cssSize.x, cssSize.y) * 0.38)));
    }
    vec3 impCol = spectralRamp(uv.x * 0.55 + flowNoise * 0.4 + uSeed * 0.13, uPalette);
    float impA = impSpatial * uImpulse * 0.24 * intensity;
    if (impA > 0.002) {
      over(accRgb, accA, impCol, impA);
    }
  }

  // ===========================================================================
  // 1. Lush, full-bodied Oklab liquid dome wave, luminous crest & stardust
  // ===========================================================================
  float presence = clamp(uPresence, 0.0, 1.0);
  if (presence > 0.002) {
    // Rich asymmetric dome body:
    //   soft misty halo ahead (u > 0)
    //   full velvet spectral dome core around u = -0.25..+0.25
    //   deep luminous smoky-iridescent wake behind (u < 0) carrying stardust
    float domeBody = u >= 0.0
      ? exp(-sq(u / 0.72))
      : exp(-sq(u / 1.45));
    float mistHalo = u >= 0.0
      ? exp(-sq(u / 1.35))
      : exp(-sq(u / 2.25));

    // For the radial ring alongNorm = angle / PI wraps from +1 to -1 across the atan branch
    // cut (the ray pointing left from the center), so every along-wave term must be periodic
    // there: exactly one ramp cycle and one sine period per revolution, or that ray shows a seam.
    bool radialRing = uOrigin > 2.5;
    float alongHue = alongNorm * (radialRing ? 0.5 : 0.32);
    float alongPhase = alongNorm * (radialRing ? PI : 3.1);

    // Oklab hue sweeps smoothly across the wave thickness AND organically along its width
    float hueT = alongHue
               + 0.38 * u
               + 0.46 * flowNoise
               + uTime * 0.12
               + uSeed * 0.17;
    vec3 bandCol = spectralRamp(hueT, uPalette);
    vec3 deepWakeCol = spectralRamp(hueT - 0.22, uPalette) * 0.72;

    float silk = 0.84 + 0.16 * sin(alongPhase + flowNoise * 5.2 - uTime * 1.25);

    // 1a. Deep velvety trailing mist behind the dome (holds the starry night-sky feel)
    float wakeMist = smoothstep(0.4, -0.3, u) * mistHalo;
    float mistA = wakeMist * (0.24 + 0.08 * uSwapPulse) * intensity * presence;
    if (mistA > 0.002) {
      over(accRgb, accA, mix(deepWakeCol, bandCol, 0.45), min(mistA, 0.42));
    }

    // 1b. Main luminous Oklab iridescent dome band
    float bandA = domeBody * (0.36 + 0.12 * uSwapPulse) * silk * intensity * presence;
    if (bandA > 0.002) {
      over(accRgb, accA, bandCol, min(bandA, 0.62));
    }

    // 1c. Pearlescent chromatic caustic crest (softly split R/G/B along the dome ridge)
    float crestShift = 0.10 * disp;
    float cR = exp(-sq((u - (0.08 + crestShift)) / 0.28));
    float cG = exp(-sq((u - 0.08) / 0.28));
    float cB = exp(-sq((u - (0.08 - crestShift)) / 0.28));
    vec3 causticRgb = vec3(cR, cG, cB);
    vec3 crestCol = mix(bandCol * 1.12, vec3(0.98, 0.97, 1.0), 0.54) * (0.58 + 0.42 * causticRgb);
    float crestPeak = max(max(cR, cG), cB);
    float crestA = crestPeak * (0.30 + 0.10 * uSwapPulse) * intensity * presence;
    if (crestA > 0.002) {
      over(accRgb, accA, clamp(crestCol, 0.0, 0.99), min(crestA, 0.58));
    }

    // 1d. Delicate pinpoint micro-stardust shimmering through the wave body & wake
    if (sparklesAmt > 0.01 && mistHalo > 0.04) {
      float dustMask = smoothstep(0.05, 0.48, domeBody * 0.72 + wakeMist * 0.68);
      float fineDust = sparkleLayer(p, 13.0, 14.0, flowDir, uSeed * 3.1 + 1.0, 0.68);
      float midDust  = sparkleLayer(p, 24.0, 20.0, flowDir, uSeed * 5.7 + 11.3, 1.05);
      float dustEnergy = (fineDust * 0.85 + midDust * 0.80) * dustMask * sparklesAmt * presence;
      if (dustEnergy > 0.003) {
        vec3 dustTint = mix(bandCol, vec3(1.0, 0.99, 0.97), 0.80);
        over(accRgb, accA, dustTint, min(dustEnergy * (0.68 + 0.18 * intensity), 0.88));
      }
    }
  }

  // ===========================================================================
  // 2. Living wave-textured edge wake:
  //    NO thin uniform wireframe, NO miter crease, NO hard inner cutoff!
  //    Uses exact rounded SDF right at the bevel and transitions smoothly into a
  //    C1 rounded interior distance so the chromatic cloud dissolves seamlessly
  //    to 0.0 well before the card center, fading in the exact order the wave passed.
  // ===========================================================================
  if (rimAmt > 0.01 && uTailFade > 0.002) {
    // Only illuminate a border region once the wave actually reaches it (age >= -0.18)
    float wakeRise = smoothstep(-0.20, 0.06, age);
    float wakeNoise = wakeRise > 0.001
      ? fbm2(uv * 3.6 + vec2(-uTime * 0.18, uSeed * 0.71))
      : 0.5;
    // Natural per-pixel exponential decay depending on how long ago the wave left this spot
    float decaySpan = 0.78 + 0.24 * (wakeNoise - 0.5);
    float wakeDecay = age > 0.0 ? exp(-age / decaySpan) : 1.0;
    float localWake = wakeRise * wakeDecay * uTailFade;

    if (localWake > 0.003) {
      // Smooth interior edge distance: exact rounded border at edgeDist = 0, smoothly
      // rounded (no 45-deg picture-frame crease) as the glow spills inward.
      float dxEdge = max(halfSize.x - abs(pc.x), 0.0);
      float dyEdge = max(halfSize.y - abs(pc.y), 0.0);
      float smoothInner = max(smin(dxEdge, dyEdge, max(uRadius * 1.9, 44.0)), 0.0);
      float cloudDist = mix(edgeDist, smoothInner, smoothstep(4.0, 32.0, edgeDist));

      // Plush organic width modulated by wave turbulence, fading cleanly to strict 0
      float widthBreath = (11.0 + 19.0 * localWake) * (0.76 + 0.44 * wakeNoise);
      float maxReach = min(min(halfSize.x, halfSize.y) * 0.92, widthBreath * 3.1 + 18.0);
      float zeroGuard = 1.0 - smoothstep(maxReach * 0.45, maxReach, cloudDist);

      if (zeroGuard > 0.001) {
        // Soft Gaussian cloud + subtle wispy tail, both smoothly tapered to 0 by zeroGuard
        float softCloud = exp(-sq(cloudDist / max(widthBreath, 1.0))) * zeroGuard;
        float outerMist = exp(-sq(cloudDist / max(widthBreath * 1.65, 1.0))) * 0.26 * zeroGuard;
        // Velvety inner bevel lip (follows exact rounded SDF border)
        float bevelGlow = exp(-sq(edgeDist / 5.2)) * 0.54;

        // Strictly continuous periodic Oklab hue around the perimeter (integer 1.0 * theta/TAU => zero seam!)
        float theta = atan(pc.y, pc.x);
        float rimHue = theta / TAU
                     + flowNoise * 0.42
                     + wakeNoise * 0.22
                     + uTime * 0.11
                     + uSeed * 0.19;
        vec3 rimCol = spectralRamp(rimHue, uPalette);
        vec3 bevelCol = mix(rimCol, vec3(0.98, 0.97, 1.0), 0.24 * bevelGlow);

        // Organic cloud density modulation matching the silky wave texture
        float textureMod = 0.76 + 0.24 * fbm2(p * 0.022 + vec2(uTime * 0.22, -uTime * 0.18));
        float wakeAlpha = (softCloud * 0.46 + outerMist + bevelGlow)
                        * textureMod
                        * localWake
                        * rimAmt
                        * intensity;

        if (wakeAlpha > 0.002) {
          over(accRgb, accA, clamp(bevelCol, 0.0, 0.98), min(wakeAlpha, 0.80));
        }

        // Faint trailing stardust dissolving seamlessly inside the lingering edge wake
        if (sparklesAmt > 0.01) {
          float rimDustMask = exp(-sq(cloudDist / 20.0)) * zeroGuard * localWake * sparklesAmt * 0.42;
          if (rimDustMask > 0.004) {
            float rimDust = sparkleLayer(p, 19.0, 7.0, flowDir, uSeed * 4.3 + 23.0, 0.72);
            float rda = rimDust * rimDustMask;
            if (rda > 0.003) {
              over(accRgb, accA, mix(rimCol, vec3(1.0), 0.76), min(rda, 0.58));
            }
          }
        }
      }
    }
  }

  accA *= cardClip;
  accRgb *= cardClip;
  accA = clamp(accA, 0.0, 0.92);
  accRgb = min(accRgb, vec3(accA * 0.97));
  fragColor = vec4(accRgb, accA);
}
`;

export class SpectralCanvasRenderer {
  private quad: FullscreenQuadRenderer;

  constructor(
    canvas: HTMLCanvasElement,
    hooks?: { onContextLost?: () => void; onContextRestored?: () => void }
  ) {
    this.quad = new FullscreenQuadRenderer(canvas, {
      fragmentSource: FRAG_SRC,
      uniforms: UNIFORM_NAMES,
      label: 'spectral-wave',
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

  public render(state: SpectralShaderState): void {
    const w = state.wave;
    this.quad.draw(({ gl, uniforms, width, height, dpr }) => {
      gl.uniform2f(uniforms.uResolution, width, height);
      gl.uniform1f(uniforms.uDpr, dpr);
      gl.uniform1f(uniforms.uProgress, state.progress);
      gl.uniform1f(uniforms.uTime, state.time);
      gl.uniform1f(uniforms.uSeed, state.seed);
      gl.uniform1f(uniforms.uPalette, PALETTE_INDEX[state.palette]);
      gl.uniform1f(uniforms.uOrigin, ORIGIN_INDEX[w.origin]);
      gl.uniform2f(uniforms.uCenter, w.cx, w.cy);
      gl.uniform1f(uniforms.uWaveRadius, w.radius);
      gl.uniform1f(uniforms.uBandW, w.bandWidth);
      gl.uniform1f(uniforms.uArch, w.arch);
      gl.uniform1f(uniforms.uPresence, w.presence);
      gl.uniform1f(uniforms.uWaveCoord, w.waveCoord);
      gl.uniform1f(uniforms.uIntensity, state.intensity);
      gl.uniform1f(uniforms.uDispersion, state.dispersion);
      gl.uniform1f(uniforms.uSparkles, state.sparkles);
      gl.uniform1f(uniforms.uRimGlow, state.rimGlow);
      gl.uniform1f(uniforms.uTailFade, state.tailFade);
      gl.uniform1f(uniforms.uImpulse, state.impulseGlow);
      gl.uniform1f(uniforms.uSwapPulse, state.swapPulse);
      gl.uniform1f(uniforms.uRadius, state.borderRadius);
      gl.uniform3f(
        uniforms.uBgColor,
        state.bgColor[0],
        state.bgColor[1],
        state.bgColor[2]
      );
    });
  }

  public destroy(): void {
    this.quad.destroy();
  }
}
