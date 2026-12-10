import { FullscreenQuadRenderer, type Rgb01 } from '../../engine/index.js';
import type { EmberOrigin, EmberPalette } from './types.js';

export interface EmberShaderState {
  /** Overall normalized transition progress 0..1 */
  progress: number;
  /** Elapsed time in seconds for live smoldering drift, flicker & rising sparks */
  time: number;
  /** Color palette preset */
  palette: EmberPalette;
  /** Burn front launch origin */
  origin: EmberOrigin;
  /** Optional custom normalized ignition point [x, y] in 0..1 (WebGL uv space; negative = use origin preset) */
  originPoint?: readonly [number, number] | null;
  /** Card background color [r, g, b] in 0..1 */
  bgColor: Rgb01;
  /** Card border-radius in CSS px */
  borderRadius: number;
  /** Amount & longevity of procedural floating micro-sparks & rim embers (0..1) */
  sparks: number;
  /** Organic raggedness of the burn front (0..1) */
  roughness: number;
  /** Incandescent filament & heat glow intensity multiplier (0.4..1.8) */
  glow: number;
}

const PALETTE_INDEX: Record<EmberPalette, number> = {
  ember: 0,
  plasma: 1,
  violet: 2,
  ash: 3,
};

const ORIGIN_INDEX: Record<EmberOrigin, number> = {
  bottom: 0,
  corner: 1,
  center: 2,
  top: 3,
};

const UNIFORM_NAMES = [
  'uResolution',
  'uDpr',
  'uProgress',
  'uTime',
  'uPalette',
  'uOrigin',
  'uOriginPoint',
  'uBgColor',
  'uRadius',
  'uSparks',
  'uRoughness',
  'uGlow',
] as const;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uDpr;
uniform float uProgress;
uniform float uTime;
uniform float uPalette;
uniform float uOrigin;
uniform vec2 uOriginPoint;
uniform vec3 uBgColor;
uniform float uRadius;
uniform float uSparks;
uniform float uRoughness;
uniform float uGlow;

out vec4 fragColor;

const mat2 ROT_OCT = mat2(0.80, -0.60, 0.60, 0.80);

float sq(float x) {
  return x * x;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Quintic C2 value noise: smooth organic paper-burn contours without grid artifacts
float qnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// 3-octave organic fBM for smoldering carbon edge and patchy cooling embers
float fbm3(vec2 p) {
  float v = 0.55 * qnoise(p);
  p = ROT_OCT * p * 2.04 + vec2(5.7, 9.2);
  v += 0.30 * qnoise(p);
  p = ROT_OCT * p * 2.11 + vec2(13.1, 4.3);
  v += 0.15 * qnoise(p);
  return v;
}

// Three-beat energetic burn surge: brisk ignition acceleration, graceful organic sweep
float easeBurnFront(float t) {
  t = clamp(t, 0.0, 1.0);
  float s = t * t * (3.0 - 2.0 * t);
  float inv = 1.0 - t;
  float fastOut = 1.0 - inv * inv * sqrt(max(inv, 0.0));
  return mix(s, fastOut, 0.52);
}

// Normalized directional travel coordinate in [0..1]
float computeDirCoord(vec2 uv, vec2 aspectNorm) {
  if (uOriginPoint.x >= 0.0) {
    vec2 d = (uv - uOriginPoint) * aspectNorm;
    float maxDx = max(uOriginPoint.x, 1.0 - uOriginPoint.x) * aspectNorm.x;
    float maxDy = max(uOriginPoint.y, 1.0 - uOriginPoint.y) * aspectNorm.y;
    float maxR = max(sqrt(maxDx * maxDx + maxDy * maxDy), 0.15);
    return clamp(sqrt(dot(d, d) + 0.0001) / maxR, 0.0, 1.0);
  }

  if (uOrigin < 0.5) {
    // Bottom-center ignition with natural subtle convective center lead
    float arch = 0.055 * sq((uv.x - 0.5) * 2.0);
    return clamp(uv.y * 0.945 + arch, 0.0, 1.0);
  } else if (uOrigin < 1.5) {
    // Bottom-left paper corner burn sweeping diagonally across
    vec2 d = uv * aspectNorm;
    float maxR = max(length(aspectNorm), 0.15);
    return clamp(sqrt(dot(d, d) + 0.0001) / maxR, 0.0, 1.0);
  } else if (uOrigin < 2.5) {
    // Center pinhole ignition burning radially outward
    vec2 d = (uv - 0.5) * aspectNorm;
    float maxR = max(length(vec2(0.5) * aspectNorm), 0.15);
    return clamp(sqrt(dot(d, d) + 0.0001) / maxR, 0.0, 1.0);
  } else {
    // Top edge smoldering downward
    float arch = 0.05 * sq((uv.x - 0.5) * 2.0);
    return clamp((1.0 - uv.y) * 0.95 + arch, 0.0, 1.0);
  }
}

// Restrained high-contrast ember palette ramp (heat in 0..1; never clips dead #ffffff)
vec3 sampleHeatRamp(float heat, float palId) {
  float h = clamp(heat, 0.0, 1.0);

  vec3 cDeep;
  vec3 cMid;
  vec3 cBright;
  vec3 cCore;

  if (palId < 0.5) {
    // 0: Ember — charred carbon -> crimson -> molten amber -> warm ivory core
    cDeep   = vec3(0.30, 0.030, 0.012);
    cMid    = vec3(0.80, 0.155, 0.032);
    cBright = vec3(1.00, 0.490, 0.095);
    cCore   = vec3(0.98, 0.915, 0.720);
  } else if (palId < 1.5) {
    // 1: Plasma — deep arc navy -> electric cobalt -> welding cyan -> pale arc core
    cDeep   = vec3(0.025, 0.075, 0.240);
    cMid    = vec3(0.085, 0.340, 0.860);
    cBright = vec3(0.240, 0.760, 0.980);
    cCore   = vec3(0.830, 0.945, 0.985);
  } else if (palId < 2.5) {
    // 2: Violet — obsidian plum -> arcane violet -> glowing orchid -> pale rose core
    cDeep   = vec3(0.145, 0.022, 0.220);
    cMid    = vec3(0.550, 0.115, 0.780);
    cBright = vec3(0.940, 0.290, 0.660);
    cCore   = vec3(0.975, 0.855, 0.955);
  } else {
    // 3: Ash — matte slate -> warm graphite -> silver cinder -> white-hot silver
    cDeep   = vec3(0.110, 0.115, 0.135);
    cMid    = vec3(0.380, 0.405, 0.465);
    cBright = vec3(0.715, 0.750, 0.820);
    cCore   = vec3(0.915, 0.935, 0.965);
  }

  vec3 col = mix(cDeep, cMid, smoothstep(0.05, 0.40, h));
  col = mix(col, cBright, smoothstep(0.36, 0.74, h));
  col = mix(col, cCore, smoothstep(0.72, 0.98, h));
  return col;
}

// Procedural cellular micro-spark layer (3x3 neighborhood = zero cell boundary clipping)
void evalSparkLayer(
  vec2 px,
  vec2 cssSize,
  vec2 aspectNorm,
  float cellSize,
  float riseSpeed,
  float windAmp,
  float windFreq,
  float occupancy,
  float layerSeed,
  float frontPos,
  float p,
  float t,
  float sparksAmt,
  out vec3 accumRgb,
  out float accumAlpha
) {
  accumRgb = vec3(0.0);
  accumAlpha = 0.0;

  // Drift coordinate upward (WebGL y grows upward -> subtract rise from y to move sparks up)
  float globalSway = sin(t * windFreq + layerSeed) * windAmp;
  vec2 driftPx = px - vec2(globalSway, t * riseSpeed);
  vec2 grid = driftPx / cellSize;
  vec2 baseCell = floor(grid);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 cell = baseCell + vec2(float(i), float(j));
      vec2 h1 = hash22(cell + vec2(layerSeed * 13.7, layerSeed * 7.3));
      vec2 h2 = hash22(cell * 1.37 + vec2(layerSeed * 3.1, 19.4));

      // Probabilistic spark occupancy scaled by uSparks
      if (h1.x > occupancy * mix(0.25, 1.0, sparksAmt)) continue;

      // Individual horizontal wind sway & organic jitter inside cell
      float sway = sin(t * (windFreq * 1.4 + h2.x * 1.8) + h1.y * 6.2831) * 0.22;
      vec2 cellPos = cell + vec2(0.18 + 0.64 * h1.y + sway, 0.18 + 0.64 * h2.x);
      vec2 sparkPx = cellPos * cellSize + vec2(globalSway, t * riseSpeed);

      // Early distance reject before evaluating lifecycle, flicker, and exponentials
      vec2 delta = px - sparkPx;
      delta.y *= 0.62; // slight vertical motion streak as spark rises
      float d2 = dot(delta, delta);
      if (d2 > 64.0) continue;

      // Determine spark screen UV so sparks awaken cleanly behind/near the burn front
      vec2 sparkUv = sparkPx / cssSize;
      float sparkDir = computeDirCoord(clamp(sparkUv, 0.0, 1.0), aspectNorm);

      // Sparks detach right near/behind the passing burn front
      float born = smoothstep(sparkDir - 0.14, sparkDir + 0.05, frontPos) * smoothstep(0.10, 0.17, p);

      // Each spark fades out individually across the long 0.50..1.00 residual tail
      float deathP = mix(0.52, 0.985, h2.y * mix(0.65, 1.0, sparksAmt));
      float alive = 1.0 - smoothstep(deathP - 0.18, deathP, p);
      float finalFade = 1.0 - smoothstep(0.955, 1.0, p);

      float life = born * alive * finalFade;
      if (life <= 0.005) continue;

      // Individual lively ember flicker
      float flickWave = 0.5 + 0.5 * sin(t * (6.2 + 8.5 * h1.x) + h2.y * 25.13);
      float flicker = mix(0.38, 1.0, flickWave * flickWave);

      // Smooth Gaussian micro-ember dot with subtle upward motion elongation (crisp cinder, not blurry bokeh)
      float radius = mix(0.95, 1.95, h2.x) * mix(0.55, 1.0, sqrt(life));
      float core = exp(-d2 / max(radius * radius * 0.42, 0.25));
      float halo = exp(-d2 / max(radius * radius * 2.15, 1.1)) * 0.28;

      float intensity = (core * 1.15 + halo) * life * flicker;
      if (intensity <= 0.005) continue;

      // Spark cools individually from bright amber-gold core -> deep crimson halo as it dies
      float sparkHeat = clamp(life * (0.42 + 0.38 * flicker) + core * 0.48, 0.0, 0.96);
      vec3 sparkCol = sampleHeatRamp(sparkHeat, uPalette) * clamp(uGlow, 0.4, 1.8);

      float contribA = clamp(intensity * 0.96, 0.0, 0.96);
      accumRgb += sparkCol * contribA;
      accumAlpha = max(accumAlpha, contribA);
    }
  }
}

void main() {
  vec2 cssSize = uResolution / uDpr;
  vec2 px = gl_FragCoord.xy / uDpr;
  vec2 uv = px / cssSize;

  float minDim = min(cssSize.x, cssSize.y);
  float maxDim = max(cssSize.x, cssSize.y);
  vec2 aspectNorm = cssSize / maxDim;

  float p = uProgress;
  float masterEnv =
    smoothstep(0.0, 0.015, p) *
    (1.0 - smoothstep(0.975, 1.0, p));

  if (masterEnv <= 0.0005) {
    fragColor = vec4(0.0);
    return;
  }

  float rough = clamp(uRoughness, 0.0, 1.0);
  float sparksAmt = clamp(uSparks, 0.0, 1.0);
  float glowMult = clamp(uGlow, 0.4, 1.8);

  float cardSdf = sdRoundedBox(px - cssSize * 0.5, cssSize * 0.5, uRadius);
  float cardClip = 1.0 - smoothstep(-0.75, 0.75, cardSdf);
  float edgeDist = max(-cardSdf, 0.0);

  // Directional travel coordinate in [0..1]
  float dCoord = computeDirCoord(uv, aspectNorm);

  // Smooth 3-octave upward-drifting fBM so the smoldering paper edge breathes organically
  vec2 noiseCoord = (uv - 0.5) * (cssSize / minDim);
  float fbmMacro = fbm3(noiseCoord * 3.1 - vec2(0.0, uTime * 0.25));
  float fbmDetail = fbm3(noiseCoord * 8.4 - vec2(uTime * 0.08, uTime * 0.42));
  float ashGrain = fbm3(noiseCoord * 13.5 + vec2(3.7, 1.9));

  float roughAmp = mix(0.07, 0.30, rough);
  float organicWarp = (fbmMacro - 0.5) * roughAmp + (fbmDetail - 0.5) * (roughAmp * 0.34);

  // =========================================================================
  // Timeline:
  // 0.00 -> 0.14: Ignition ember at origin + rapid dark carbon char collapse (DOM swaps at 0.14)
  // 0.11 -> 0.56: Razor-thin incandescent burn front sweeps across & unveils new UI
  // 0.48 -> 1.00: Patchy cooling perimeter rim embers + 25-40 drifting micro-sparks
  // =========================================================================
  float burnT = easeBurnFront(clamp((p - 0.11) / 0.45, 0.0, 1.0));
  float frontPos = mix(-0.15, 1.26, burnT);

  // signedDist > 0: charred dark carbon ahead of front (hides swapped DOM until burned away)
  // signedDist = 0: razor-thin incandescent filament
  // signedDist < 0: revealed crisp new DOM behind the front
  float signedDist = dCoord - frontPos + organicWarp;

  vec3 outRgb = vec3(0.0);
  float outA = 0.0;

  // =========================================================================
  // 1. Dark Matte Charcoal Ash Veil (Phase 1 collapse + ahead of burn front)
  // =========================================================================
  float veilClose = smoothstep(0.0, 0.132, p + (fbmMacro - 0.5) * 0.06);
  float veilStillClosed = smoothstep(-0.005, 0.015, signedDist);
  float veilFadeEnd = 1.0 - smoothstep(0.52, 0.59, p);
  float veilAlpha = veilClose * veilStillClosed * veilFadeEnd * 0.996;

  if (veilAlpha > 0.001) {
    // Noble dark carbon paper texture (restrained matte charcoal, never noisy orange fill)
    vec3 darkCarbon = mix(uBgColor * 0.34, uBgColor * 0.58, ashGrain);

    // Subtle singed dark scorch band immediately ahead of the glowing filament for high contrast
    float scorchLip = exp(-sq((signedDist - 0.018) / 0.032));
    darkCarbon *= mix(1.0, 0.25, scorchLip * 0.88);

    // Very sparse, subtle dim smoldering charcoal veins only near the approaching front
    float frontProximity = exp(-sq(max(signedDist, 0.0) / 0.18));
    float coalVein = pow(smoothstep(0.64, 0.92, fbmDetail), 2.4) * frontProximity * 0.28 * glowMult;
    vec3 veilCol = darkCarbon + sampleHeatRamp(0.28, uPalette) * coalVein;

    outRgb = veilCol;
    outA = veilAlpha;
  }

  // =========================================================================
  // 2. Localized Ignition Pinpoint Ember (0.00 -> 0.17 at exact origin point)
  // =========================================================================
  float igniteEnv = smoothstep(0.0, 0.035, p) * (1.0 - smoothstep(0.10, 0.18, p));
  if (igniteEnv > 0.002) {
    vec2 ignOrigin;
    if (uOriginPoint.x >= 0.0) {
      ignOrigin = uOriginPoint;
    } else if (uOrigin < 0.5) {
      ignOrigin = vec2(0.5, 0.03);
    } else if (uOrigin < 1.5) {
      ignOrigin = vec2(0.04, 0.04);
    } else if (uOrigin < 2.5) {
      ignOrigin = vec2(0.5, 0.5);
    } else {
      ignOrigin = vec2(0.5, 0.97);
    }

    vec2 dIgnVec = (uv - ignOrigin) * aspectNorm;
    float dIgn = sqrt(dot(dIgnVec, dIgnVec) + 0.0001) + (fbmDetail - 0.5) * 0.04;
    float ignR = mix(0.028, 0.15, clamp(p / 0.13, 0.0, 1.0));
    float ignCore = exp(-sq(max(dIgn, 0.0) / (ignR * 0.36)));
    float ignHalo = exp(-sq(max(dIgn, 0.0) / (ignR * 1.05))) * 0.52;
    float ignMask = (ignCore + ignHalo) * igniteEnv;

    if (ignMask > 0.003) {
      float ignHeat = clamp(ignCore * 0.94 + ignHalo * 0.44, 0.0, 0.96);
      vec3 ignCol = sampleHeatRamp(ignHeat, uPalette) * glowMult;
      ignCol = ignCol / (1.0 + ignCol * 0.22);
      float ignA = clamp(ignMask * 0.95, 0.0, 0.95);

      float newA = ignA + outA * (1.0 - ignA);
      outRgb = (ignCol * ignA + outRgb * outA * (1.0 - ignA)) / max(newA, 1e-4);
      outA = newA;
    }
  }

  // =========================================================================
  // 3. Razor-Thin Incandescent Burn Front (0.10 -> 0.58)
  // =========================================================================
  float frontEnv =
    smoothstep(0.08, 0.15, p) *
    (1.0 - smoothstep(0.51, 0.59, p));

  if (frontEnv > 0.002 && abs(signedDist) < 0.22) {
    // Organic hot-spot flickering along the jagged filament (never a flat uniform stripe)
    float hotMod = 0.58 + 0.62 * smoothstep(0.24, 0.84, fbmDetail);
    float flicker = 0.90 + 0.10 * sin(uTime * 11.0 + fbmMacro * 14.0);

    // Razor-thin ~3-6px incandescent core (exp(-(d / 0.010)^2))
    float corePeak = exp(-sq(signedDist / 0.0105)) * hotMod * flicker;

    // Tight ~14-22px crimson/amber smoldering heat halo hugging the charred lip
    float heatHalo = exp(-sq((signedDist - 0.016) / 0.044)) * (0.72 + 0.35 * fbmMacro);

    // Subtle translucent wisp of warm dark smoke trailing briefly over the newly unveiled edge
    float smokeBand = exp(-sq((signedDist + 0.032) / 0.055)) * smoothstep(0.28, 0.78, fbmMacro);
    float smokeA = smokeBand * 0.24 * frontEnv * (1.0 - smoothstep(-0.002, 0.012, signedDist));

    if (smokeA > 0.002) {
      vec3 smokeCol = uBgColor * 0.42 + sampleHeatRamp(0.18, uPalette) * 0.12;
      float newA = smokeA + outA * (1.0 - smokeA);
      outRgb = (smokeCol * smokeA + outRgb * outA * (1.0 - smokeA)) / max(newA, 1e-4);
      outA = newA;
    }

    float flameEnergy = (corePeak * 1.05 + heatHalo * 0.62) * frontEnv;
    if (flameEnergy > 0.003) {
      // Map heat smoothly into palette ramp with soft shoulder so core never clips flat #ffffff
      float rawHeat = clamp(corePeak * 0.95 + heatHalo * 0.46, 0.0, 1.25);
      float heat = rawHeat / (1.0 + rawHeat * 0.18);
      vec3 flameCol = sampleHeatRamp(heat, uPalette) * glowMult;
      // Soft filmic compression keeps highlights jewel-like and below pure #ffffff clipping
      flameCol = flameCol / (1.0 + flameCol * 0.22);

      float flameA = clamp(flameEnergy * 0.98, 0.0, 0.97);
      float newA = flameA + outA * (1.0 - flameA);
      outRgb = (flameCol * flameA + outRgb * outA * (1.0 - flameA)) / max(newA, 1e-4);
      outA = newA;
    }
  }

  // =========================================================================
  // 4. Patchy Cooling Perimeter Embers along Rounded Border (0.14 -> 1.00)
  // =========================================================================
  if (edgeDist < 16.0 && p > 0.13) {
    float rimAwakened = smoothstep(dCoord - 0.03, dCoord + 0.08, frontPos);
    float coolField = fbm3(px * 0.020 + vec2(3.1, 7.4));
    float coolDetail = fbm3(px * 0.068 - vec2(uTime * 0.16, uTime * 0.22));
    // Strong organic patchiness so the perimeter never reads as a uniform neon frame
    float patchPattern = smoothstep(0.24, 0.78, coolField * 0.68 + coolDetail * 0.32);

    // Patchy staggered cooling across 0.40..0.99 (amber -> deep crimson -> charred black -> gone)
    float coolT = clamp((p - 0.38) / 0.60, 0.0, 1.0);
    float patchLife = mix(0.08, 0.98, patchPattern) * mix(0.65, 1.04, sparksAmt);

    float heatLevel = clamp((patchLife - coolT) / 0.34, 0.0, 1.0);
    // Modulate intensity by patchPattern so cool segments stay dark char even right after front passes
    heatLevel *= mix(0.22, 1.0, patchPattern) * rimAwakened * (1.0 - smoothstep(0.94, 1.0, p));

    // Gentle living ember breathing flicker
    float rimFlicker = 0.78 + 0.22 * sin(uTime * 5.4 + coolField * 19.0);
    heatLevel *= rimFlicker;

    if (heatLevel > 0.01) {
      float rimCore = exp(-sq((edgeDist - 0.9) / 1.45));
      float rimBleed = exp(-sq((edgeDist - 1.2) / 5.4)) * 0.26;
      float rimStrength = (rimCore + rimBleed) * smoothstep(0.0, 0.35, heatLevel);

      // Subtle charred dark lip underneath cooling coal
      float coalHeat = clamp(heatLevel * 0.84 + rimCore * heatLevel * 0.22, 0.0, 0.90);
      vec3 rimCol = sampleHeatRamp(coalHeat, uPalette) * glowMult;
      rimCol = mix(uBgColor * 0.32, rimCol, smoothstep(0.06, 0.34, heatLevel));

      float rimA = clamp(rimStrength * 0.86, 0.0, 0.88);
      float newA = rimA + outA * (1.0 - rimA);
      outRgb = (rimCol * rimA + outRgb * outA * (1.0 - rimA)) / max(newA, 1e-4);
      outA = newA;
    }
  }

  // =========================================================================
  // 5. Procedural Drifting Micro-Sparks (2 cellular layers, 100% GPU)
  // =========================================================================
  if (sparksAmt > 0.01 && p > 0.11) {
    vec3 sRgb1, sRgb2;
    float sA1, sA2;

    // Layer 1: Fine nimble rising sparks (~25-30 across card)
    evalSparkLayer(
      px, cssSize, aspectNorm,
      44.0, 82.0, 12.0, 1.85, 0.34, 1.3,
      frontPos, p, uTime, sparksAmt,
      sRgb1, sA1
    );

    // Layer 2: Slower, slightly larger glowing embers (~12-15 across card)
    evalSparkLayer(
      px, cssSize, aspectNorm,
      68.0, 48.0, 16.0, 1.25, 0.38, 4.7,
      frontPos, p, uTime, sparksAmt,
      sRgb2, sA2
    );

    vec3 sparkPremul = sRgb1 + sRgb2;
    float sparkA = clamp(max(sA1, sA2) + min(sA1, sA2) * 0.5, 0.0, 0.96);

    if (sparkA > 0.003) {
      vec3 sparkRgb = sparkPremul / max(sparkA, 1e-4);
      // Soft tone cap so overlapping sparks glow warmly without harsh clipping
      sparkRgb = sparkRgb / (1.0 + sparkRgb * 0.24);

      float newA = sparkA + outA * (1.0 - sparkA);
      outRgb = (sparkRgb * sparkA + outRgb * outA * (1.0 - sparkA)) / max(newA, 1e-4);
      outA = newA;
    }
  }

  outA *= cardClip * masterEnv;
  outRgb = clamp(outRgb, 0.0, 0.97);
  fragColor = vec4(outRgb * outA, outA);
}
`;

export class EmberCanvasRenderer {
  private quad: FullscreenQuadRenderer;

  constructor(
    canvas: HTMLCanvasElement,
    hooks?: { onContextLost?: () => void; onContextRestored?: () => void }
  ) {
    this.quad = new FullscreenQuadRenderer(canvas, {
      fragmentSource: FRAG_SRC,
      uniforms: UNIFORM_NAMES,
      label: 'ember-burn',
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

  public render(state: EmberShaderState): void {
    this.quad.draw(({ gl, uniforms, width, height, dpr }) => {
      gl.uniform2f(uniforms.uResolution, width, height);
      gl.uniform1f(uniforms.uDpr, dpr);
      gl.uniform1f(uniforms.uProgress, state.progress);
      gl.uniform1f(uniforms.uTime, state.time);
      gl.uniform1f(uniforms.uPalette, PALETTE_INDEX[state.palette]);
      gl.uniform1f(uniforms.uOrigin, ORIGIN_INDEX[state.origin]);
      if (state.originPoint) {
        gl.uniform2f(uniforms.uOriginPoint, state.originPoint[0], state.originPoint[1]);
      } else {
        gl.uniform2f(uniforms.uOriginPoint, -1.0, -1.0);
      }
      gl.uniform3f(
        uniforms.uBgColor,
        state.bgColor[0],
        state.bgColor[1],
        state.bgColor[2]
      );
      gl.uniform1f(uniforms.uRadius, state.borderRadius);
      gl.uniform1f(uniforms.uSparks, state.sparks);
      gl.uniform1f(uniforms.uRoughness, state.roughness);
      gl.uniform1f(uniforms.uGlow, state.glow);
    });
  }

  public destroy(): void {
    this.quad.destroy();
  }
}
