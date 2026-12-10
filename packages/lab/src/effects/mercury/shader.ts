import { FullscreenQuadRenderer, type Rgb01 } from '../../engine/index.js';
import type { MercuryMaterial, MercuryMode, MercuryOrigin } from './types.js';

export interface MercuryShaderState {
  /** Overall normalized transition progress 0..1 */
  progress: number;
  /** Elapsed time in seconds for organic liquid drift & studio reflections */
  time: number;
  /** Liquid material preset */
  material: MercuryMaterial;
  /** Organic field topology */
  mode: MercuryMode;
  /** Liquid wave launch origin */
  origin: MercuryOrigin;
  /** Card background color [r, g, b] in 0..1 */
  bgColor: Rgb01;
  /** Card border-radius in CSS px */
  borderRadius: number;
  /** Surface tension & droplet cohesion (0..1) */
  viscosity: number;
  /** Studio Fresnel rim & specular sheen multiplier (0.3..1.8) */
  specular: number;
  /** Spatial scale of liquid droplets/plumes (0.5..2.0) */
  scale: number;
}

const MATERIAL_INDEX: Record<MercuryMaterial, number> = {
  mercury: 0,
  obsidian: 1,
  gold: 2,
  cobalt: 3,
};

const MODE_INDEX: Record<MercuryMode, number> = {
  metaballs: 0,
  ink: 1,
  voronoi: 2,
};

const ORIGIN_INDEX: Record<MercuryOrigin, number> = {
  bottom: 0,
  center: 1,
  top: 2,
  corners: 3,
};

const UNIFORM_NAMES = [
  'uResolution',
  'uDpr',
  'uProgress',
  'uTime',
  'uMaterial',
  'uMode',
  'uOrigin',
  'uBgColor',
  'uRadius',
  'uViscosity',
  'uSpecular',
  'uScale',
] as const;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uDpr;
uniform float uProgress;
uniform float uTime;
uniform float uMaterial;
uniform float uMode;
uniform float uOrigin;
uniform vec3 uBgColor;
uniform float uRadius;
uniform float uViscosity;
uniform float uSpecular;
uniform float uScale;

out vec4 fragColor;

const mat2 ROT_OCT = mat2(0.80, -0.60, 0.60, 0.80);

float sq(float x) {
  return x * x;
}

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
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

// Quintic C2 value noise: continuous 2nd derivatives -> silky specular reflections, zero crinkles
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

// Ultra-smooth 2-octave liquid fBM (no high-frequency crumpled plastic noise)
float silkyFbm(vec2 p) {
  float v = 0.65 * qnoise(p);
  p = ROT_OCT * p * 1.92 + vec2(7.3, 11.9);
  v += 0.35 * qnoise(p);
  return v;
}

// Juicy liquid surge curve: brisk launch, smooth gliding deceleration (NaN-free)
float easeLiquidWave(float t) {
  t = clamp(t, 0.0, 1.0);
  float s = t * t * (3.0 - 2.0 * t);
  float inv = 1.0 - t;
  float expOut = 1.0 - inv * inv * sqrt(max(inv, 0.0));
  return mix(s, expOut, 0.45);
}

// Directional travel coordinate in [0..1]
float computeDirCoord(vec2 uv, vec2 aspectNorm) {
  if (uOrigin < 0.5) {
    return uv.y;
  } else if (uOrigin < 1.5) {
    return clamp(length((uv - 0.5) * aspectNorm) * 1.46, 0.0, 1.0);
  } else if (uOrigin < 2.5) {
    return 1.0 - uv.y;
  } else {
    return 1.0 - clamp(length((uv - 0.5) * aspectNorm) * 1.46, 0.0, 1.0);
  }
}

// ============================================================================
// C-infinity smooth Gaussian potential fields (ZERO length() cones / cusps!)
// ============================================================================

// Mode 0: Living cluster of coalescing & detaching Gaussian metaballs riding the wave
float evalMetaballRibbon(
  vec2 uv,
  vec2 cssSize,
  float minDim,
  vec2 aspectNorm,
  float waveCenter,
  float t,
  float visc,
  float sc
) {
  vec2 aspectRatio = cssSize / minDim;
  float rScale = mix(1.22, 0.72, clamp((sc - 0.5) / 1.5, 0.0, 1.0));
  float potential = 0.0;

  // 14 smooth Gaussian droplets: leading scouts, coalescing main ridge, trailing beads
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    float h0 = hash11(fi * 3.17 + 1.1);
    float h1 = hash11(fi * 7.31 + 2.7);
    float h2 = hash11(fi * 11.13 + 5.3);

    // Staggered along-wave offsets so droplets lead, coalesce in the crest, and pinch off behind
    float alongOff;
    float baseR;
    if (i < 4) {
      // Leading detached scout beads ahead of the wave
      alongOff = 0.08 + 0.11 * h0 + 0.03 * sin(t * 2.1 + fi * 1.9);
      baseR = (0.058 + 0.042 * h1) * rScale;
    } else if (i < 10) {
      // Core coalescing mercury lobes forming the sinuous living wave ribbon
      alongOff = (h0 - 0.5) * 0.12 + 0.035 * sin(t * 1.8 + fi * 2.3);
      baseR = (0.095 + 0.055 * h1) * rScale;
    } else {
      // Trailing droplets stretching surface-tension necks & detaching behind the crest
      alongOff = -0.09 - 0.14 * h0 + 0.03 * cos(t * 1.9 + fi * 1.7);
      baseR = (0.052 + 0.046 * h1) * rScale;
    }

    vec2 centerUv;
    if (uOrigin < 0.5 || (uOrigin > 1.5 && uOrigin < 2.5)) {
      // Bottom or Top sweep
      float lane = (fi + 0.5) / 14.0;
      float across = fract(lane * 1.6180339 + 0.17) * 0.96 + 0.02;
      across += 0.065 * sin(t * (1.1 + 0.4 * h2) + fi * 2.4);
      float yPos = waveCenter + alongOff;
      centerUv = uOrigin < 0.5 ? vec2(across, yPos) : vec2(across, 1.0 - yPos);
    } else {
      // Center outward or Corners inward radial ring of droplets
      float ang = fi * 2.399963 + t * (0.28 + 0.12 * (h2 - 0.5));
      float targetR = uOrigin < 1.5
        ? (waveCenter + alongOff)
        : ((1.0 - waveCenter) - alongOff);
      float ringR = max(0.01, targetR) / 1.46;
      centerUv = vec2(0.5) + vec2(cos(ang), sin(ang)) * (ringR / max(aspectNorm, vec2(0.25)));
    }

    vec2 delta = (uv - centerUv) * aspectRatio;
    float d2 = dot(delta, delta);
    // Smooth Gaussian potential: gradient is 0 at center -> perfect rounded pillow dome!
    float rEff = baseR * mix(0.88, 1.18, visc);
    float rEff2 = max(rEff * rEff, 1e-4);
    if (d2 < rEff2 * 8.5) {
      potential += exp(-d2 / rEff2);
    }
  }

  // Subtle fluid connecting bridge along the wave spine controlled by viscosity
  float dCoord = computeDirCoord(uv, aspectNorm);
  vec2 pSilky = (uv - 0.5) * aspectRatio * (1.6 * sc);
  float ridgeWarp = (silkyFbm(pSilky + vec2(t * 0.35, -t * 0.42)) - 0.5) * 0.16;
  float distToSpine = dCoord - waveCenter + ridgeWarp;
  float spineSigma = mix(0.065, 0.105, visc);
  float spineBridge = exp(-sq(distToSpine / spineSigma)) * mix(0.28, 0.56, visc);

  return potential + spineBridge;
}

// Mode 1: Silky low-frequency domain-warped liquid ink ribbon (zero crumpled plastic!)
float evalInkRibbon(
  vec2 uv,
  vec2 cssSize,
  float minDim,
  vec2 aspectNorm,
  float waveCenter,
  float t,
  float visc,
  float sc
) {
  float dCoord = computeDirCoord(uv, aspectNorm);
  if (abs(dCoord - waveCenter) > 0.72) return 0.0;

  vec2 p = (uv - 0.5) * (cssSize / minDim) * (1.75 * sc);
  vec2 flow = uOrigin < 0.5 ? vec2(0.0, -t * 0.42) : vec2(0.0, t * 0.42);

  // Single gentle low-frequency quintic fluid warp -> smooth poured-lacquer lobes
  vec2 warp = vec2(
    silkyFbm(p * 0.92 + flow + vec2(1.4, 3.7)) - 0.5,
    silkyFbm(p * 0.92 + flow + vec2(8.1, 2.3)) - 0.5
  ) * mix(0.95, 0.48, visc);

  float fluid = silkyFbm(p + warp + flow * 0.65);
  float secondary = silkyFbm(p * 1.45 - warp * 0.6 + vec2(4.2, -t * 0.32));

  float organicEdge = (fluid - 0.5) * 0.30 + (secondary - 0.5) * 0.12;
  float dist = dCoord - waveCenter + organicEdge;

  float bandSigma = mix(0.115, 0.155, visc);
  float ribbon = exp(-sq(dist / bandSigma));

  // Add smooth ink-drop islands slightly ahead/behind for organic breakup
  float islands = smoothstep(0.46, 0.82, fluid) * exp(-sq((dist - 0.04) / (bandSigma * 1.45))) * 0.55;
  return ribbon * (0.68 + 0.62 * fluid) + islands;
}

// Mode 2: Smooth Gaussian Voronoi droplets (strictly dot(r,r), zero cones!)
float evalVoronoiRibbon(
  vec2 uv,
  vec2 cssSize,
  float minDim,
  vec2 aspectNorm,
  float waveCenter,
  float t,
  float visc,
  float sc
) {
  float dCoord = computeDirCoord(uv, aspectNorm);
  float dist = dCoord - waveCenter;
  float bandSigma = mix(0.13, 0.17, visc);
  float bandEnv = exp(-sq(dist / bandSigma));
  if (bandEnv < 0.001) return 0.0;

  vec2 p = (uv - 0.5) * (cssSize / minDim) * (3.1 * sc);
  vec2 flow = uOrigin < 0.5 ? vec2(0.0, -t * 0.38) : vec2(0.0, t * 0.38);
  vec2 q = p + flow;

  vec2 n = floor(q);
  vec2 f = fract(q);

  float sigma = mix(0.32, 0.46, visc);
  float invSigma2 = 1.0 / (sigma * sigma);

  float cellSum = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      vec2 seed = 0.5 + 0.34 * sin(t * 0.95 + 6.2831 * o + vec2(0.0, 1.57));
      vec2 r = g + seed - f;
      float r2 = dot(r, r) * invSigma2;
      if (r2 < 8.5) {
        // Gaussian kernel on squared distance -> perfectly smooth rounded mercury beads!
        cellSum += exp(-r2);
      }
    }
  }

  // Coalesce smoothly in center of ribbon, break into discrete round Voronoi beads at edges
  return cellSum * bandEnv * 1.25;
}

// ============================================================================
// Phase 3: Lingering perimeter micro-droplets clinging to the rounded card rim
// ============================================================================
float evalPerimeterDroplets(
  vec2 px,
  vec2 cssSize,
  float edgeDist,
  float waveCenter,
  vec2 aspectNorm,
  float p,
  float t
) {
  // Fast early-out across the entire card interior (> 40px from border)
  if (edgeDist > 42.0 || p < 0.20) return 0.0;

  float afterglowT = clamp((p - 0.54) / 0.46, 0.0, 1.0);
  vec2 halfSize = cssSize * 0.5;
  float potential = 0.0;

  for (int k = 0; k < 14; k++) {
    float fk = float(k);
    float hk0 = hash11(fk * 5.71 + 0.3);
    float hk1 = hash11(fk * 9.13 + 4.1);
    float hk2 = hash11(fk * 13.37 + 1.9);

    // Parameterize droplet anchor smoothly around the rounded-box inner perimeter
    float ang = (fk + 0.25 + 0.5 * hk0) * (6.2831853 / 14.0);
    vec2 dir = vec2(cos(ang), sin(ang));

    float inset = 9.0 + 13.0 * hk1;
    vec2 boxHalf = max(halfSize - vec2(inset), vec2(12.0));
    float trackR = max(2.0, uRadius - inset * 0.65);

    float tBox = min(
      boxHalf.x / max(abs(dir.x), 1e-4),
      boxHalf.y / max(abs(dir.y), 1e-4)
    );
    vec2 relPt = dir * tBox;

    // Project onto rounded corner arc so corner droplets hug the curve organically
    vec2 cornerInner = max(boxHalf - vec2(trackR), vec2(0.0));
    vec2 q = abs(relPt) - cornerInner;
    if (q.x > 0.0 && q.y > 0.0) {
      relPt = sign(relPt) * (cornerInner + normalize(q) * trackR);
    }

    // Gentle living surface-tension drift along the rim
    relPt += vec2(sin(t * 1.4 + fk * 2.1), cos(t * 1.2 + fk * 1.7)) * 2.2;
    vec2 dropPx = halfSize + relPt;
    vec2 dropUv = dropPx / cssSize;

    // Each droplet awakens right as the main wave sweeps past its position
    float dropDir = computeDirCoord(dropUv, aspectNorm);
    float awakened = smoothstep(dropDir - 0.06, dropDir + 0.10, waveCenter);

    // Staggered surface-tension shrink-out during afterglow phase
    float lifetime = 0.28 + 0.66 * hk2;
    float alive = 1.0 - smoothstep(lifetime - 0.32, lifetime, afterglowT);
    float finalFade = 1.0 - smoothstep(0.92, 1.0, p);
    float lifeScale = awakened * alive * finalFade;

    if (lifeScale <= 0.01) continue;

    float radiusPx = (5.2 + 5.8 * hk0) * sqrt(lifeScale);
    vec2 dPx = px - dropPx;
    float d2 = dot(dPx, dPx);
    potential += exp(-d2 / max(radiusPx * radiusPx, 1.0)) * 0.98 * smoothstep(0.0, 0.25, lifeScale);
  }

  return potential;
}

// Combined C-infinity smooth potential for both sweeping liquid ribbon and rim micro-droplets
float evalTotalPotential(
  vec2 px,
  vec2 uv,
  vec2 cssSize,
  float minDim,
  vec2 aspectNorm,
  float edgeDist,
  float waveCenter,
  float waveEnv,
  float p,
  float t,
  float visc,
  float sc
) {
  float ribbonPot = 0.0;
  if (waveEnv > 0.002) {
    if (uMode < 0.5) {
      ribbonPot = evalMetaballRibbon(uv, cssSize, minDim, aspectNorm, waveCenter, t, visc, sc);
    } else if (uMode < 1.5) {
      ribbonPot = evalInkRibbon(uv, cssSize, minDim, aspectNorm, waveCenter, t, visc, sc);
    } else {
      ribbonPot = evalVoronoiRibbon(uv, cssSize, minDim, aspectNorm, waveCenter, t, visc, sc);
    }
    ribbonPot *= waveEnv;
  }

  float rimPot = evalPerimeterDroplets(px, cssSize, edgeDist, waveCenter, aspectNorm, p, t);
  return ribbonPot + rimPot;
}

// Smooth C-infinity convex liquid dome height from potential excess (field > 0)
// Slope is steep at the rim (sharp Fresnel highlight) and 0 at every blob peak (zero cones!)
float potentialToDomeHeight(float field) {
  float f = 0.5 * (field + sqrt(field * field + 0.0004));
  return 1.0 - exp(-f * 3.8);
}

// Dark studio HDRI reflection: 80% deep dark obsidian/graphite, razor-sharp specular filaments only
vec3 sampleDarkChromeEnv(vec3 R, float t, float matId) {
  float ang = 0.18 * sin(t * 0.55);
  mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec2 rxy = rot * R.xy;

  // Razor-thin overhead studio light strip (narrow Gaussian -> crisp chrome edge, never white sheet)
  float arcCoord = rxy.y - 0.42 - 0.16 * sq(rxy.x);
  float topFilament = exp(-sq(arcCoord * 7.2)) * smoothstep(-0.2, 0.6, R.z);

  // Thin diagonal accent reflection line
  float diagCoord = rxy.x * 0.68 + rxy.y * 0.73 - 0.34;
  float diagFilament = exp(-sq(diagCoord * 9.5)) * 0.72;

  // Subtle cool under-bounce glow
  float lowerBounce = exp(-sq((rxy.y + 0.58) * 3.6)) * 0.24;

  // High-contrast dark studio ambient
  float envIntensity = clamp(topFilament * 0.95 + diagFilament * 0.65 + lowerBounce, 0.0, 1.35);

  if (matId < 0.5) {
    // 0: Dark Liquid Chrome / Quicksilver Glass
    vec3 core = vec3(0.055, 0.060, 0.072);
    vec3 gunmetal = vec3(0.24, 0.27, 0.33);
    vec3 chromeEdge = vec3(0.92, 0.95, 1.00);
    vec3 col = mix(core, gunmetal, smoothstep(0.05, 0.55, envIntensity));
    col = mix(col, chromeEdge, smoothstep(0.68, 1.25, envIntensity));
    return col;
  } else if (matId < 1.5) {
    // 1: Smoked Obsidian Ink Glass
    vec3 core = vec3(0.018, 0.019, 0.026);
    vec3 inkMid = vec3(0.085, 0.092, 0.120);
    vec3 wetEdge = vec3(0.76, 0.81, 0.92);
    vec3 col = mix(core, inkMid, smoothstep(0.08, 0.62, envIntensity));
    col = mix(col, wetEdge, smoothstep(0.76, 1.30, envIntensity) * 0.78);
    return col;
  } else if (matId < 2.5) {
    // 2: Smoked Bronze / Liquid 24k Gold
    vec3 core = vec3(0.075, 0.046, 0.018);
    vec3 satinGold = vec3(0.56, 0.38, 0.13);
    vec3 champagneRim = vec3(1.00, 0.90, 0.60);
    vec3 col = mix(core, satinGold, smoothstep(0.06, 0.58, envIntensity));
    col = mix(col, champagneRim, smoothstep(0.72, 1.28, envIntensity));
    return col;
  } else {
    // 3: Liquid Cobalt / Sapphire Glass
    vec3 core = vec3(0.022, 0.040, 0.095);
    vec3 sapphire = vec3(0.14, 0.38, 0.82);
    vec3 iceEdge = vec3(0.76, 0.94, 1.00);
    vec3 col = mix(core, sapphire, smoothstep(0.06, 0.58, envIntensity));
    col = mix(col, iceEdge, smoothstep(0.72, 1.28, envIntensity));
    return col;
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
    smoothstep(0.0, 0.02, p) *
    (1.0 - smoothstep(0.97, 1.0, p));

  if (masterEnv <= 0.0005) {
    fragColor = vec4(0.0);
    return;
  }

  float visc = clamp(uViscosity, 0.0, 1.0);
  float sc = clamp(uScale, 0.5, 2.0);
  float specMult = clamp(uSpecular, 0.3, 1.8);

  // Timeline:
  // 0.00 -> 0.14: quick dark organic veil melt (swaps DOM invisibly at p = 0.145)
  // 0.11 -> 0.72: narrow living liquid-glass droplet ribbon sweeps across & unveils new UI
  // 0.54 -> 1.00: delicate lingering chrome micro-droplets on the rounded card rim
  float waveT = easeLiquidWave(clamp((p - 0.11) / 0.61, 0.0, 1.0));
  float waveCenter = mix(-0.20, 1.24, waveT);
  float waveEnv =
    smoothstep(0.06, 0.16, p) *
    (1.0 - smoothstep(0.67, 0.77, p));

  float cardSdf = sdRoundedBox(px - cssSize * 0.5, cssSize * 0.5, uRadius);
  float cardClip = 1.0 - smoothstep(-0.75, 0.75, cardSdf);
  if (cardClip <= 0.0005) {
    fragColor = vec4(0.0);
    return;
  }
  float edgeDist = max(-cardSdf, 0.0);

  // =========================================================================
  // 1. Subtle card-toned dark liquid veil (NEVER a blinding white curtain!)
  // =========================================================================
  float dCoord = computeDirCoord(uv, aspectNorm);
  vec2 veilNoiseUv = (uv - 0.5) * (cssSize / minDim) * 1.9;
  float veilOrganic = (silkyFbm(veilNoiseUv + vec2(uTime * 0.25, -uTime * 0.2)) - 0.5) * 0.14;

  // Phase 1 quick fade-in before swap at 0.145
  float veilClose = smoothstep(0.0, 0.135, p + veilOrganic * 0.18);
  // Veil opens right at the leading edge of the translucent droplet ribbon
  // so live refracted DOM text emerges clearly THROUGH the dark glass droplets!
  float veilOpen = smoothstep(0.14, -0.02, (dCoord - waveCenter) + veilOrganic * 0.72);
  veilOpen = max(veilOpen, smoothstep(0.68, 0.76, p));

  float veilAlpha = veilClose * (1.0 - veilOpen) * 0.94;
  vec3 veilRgb = uBgColor * 0.88;

  // =========================================================================
  // 2. Smooth C-infinity liquid chrome & optical glass droplet potential
  // =========================================================================
  float potC = evalTotalPotential(
    px, uv, cssSize, minDim, aspectNorm, edgeDist,
    waveCenter, waveEnv, p, uTime, visc, sc
  );

  float iso = uMode < 0.5
    ? mix(0.66, 0.50, visc)
    : (uMode < 1.5 ? 0.52 : mix(0.64, 0.48, visc));

  float field = potC - iso;

  vec3 outRgb = veilRgb;
  float outA = veilAlpha;

  if (field > -0.14) {
    // Smooth finite-difference 3D surface normal on C-infinity Gaussian dome
    float epsPx = 2.0;
    vec2 epsUvX = vec2(epsPx / cssSize.x, 0.0);
    vec2 epsUvY = vec2(0.0, epsPx / cssSize.y);

    float hC = potentialToDomeHeight(field);
    float potX = evalTotalPotential(
      px + vec2(epsPx, 0.0), uv + epsUvX, cssSize, minDim, aspectNorm, edgeDist,
      waveCenter, waveEnv, p, uTime, visc, sc
    );
    float potY = evalTotalPotential(
      px + vec2(0.0, epsPx), uv + epsUvY, cssSize, minDim, aspectNorm, edgeDist,
      waveCenter, waveEnv, p, uTime, visc, sc
    );

    float hX = potentialToDomeHeight(potX - iso);
    float hY = potentialToDomeHeight(potY - iso);

    // Scale derivatives cleanly to CSS-pixel independent slope for crisp liquid chrome rim bevels
    float gradScale = minDim / epsPx;
    float dhdx = (hX - hC) * gradScale * 0.11;
    float dhdy = (hY - hC) * gradScale * 0.11;

    vec3 N = normalize(vec3(-dhdx, -dhdy, 1.0));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 R = reflect(-V, N);

    // Deep dark studio reflection (80% dark chrome/glass, zero flat white wash)
    vec3 envCol = sampleDarkChromeEnv(R, uTime, uMaterial);

    // Razor-sharp curved edge specular highlights (tight exponents!)
    vec3 L1 = normalize(vec3(-0.42, 0.65, 0.63));
    vec3 H1 = normalize(L1 + V);
    float ndh1 = max(dot(N, H1), 1e-4);
    float specRazor = pow(ndh1, 110.0) * 1.15 * specMult;

    vec3 L2 = normalize(vec3(0.58, -0.38, 0.72));
    vec3 H2 = normalize(L2 + V);
    float ndh2 = max(dot(N, H2), 1e-4);
    float specAccent = pow(ndh2, 58.0) * 0.42 * specMult;

    // Grazing Fresnel rim illumination (concentrated strictly along curved droplet edges!)
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float f1 = 1.0 - ndotv;
    float fresnel = f1 * f1 * f1 * sqrt(max(f1, 0.0)); // pow(1-ndotv, 3.5)

    // Thin curved meniscus band right along the droplet lip
    float rimLip = exp(-sq((field - 0.035) / 0.045));

    // Delicate iridescent thin-film prism shimmer strictly on the curved Fresnel rim
    float filmPhase = fresnel * 5.8 + dot(N.xy, vec2(2.2, -1.7)) + uTime * 0.5;
    vec3 thinFilm = 0.5 + 0.5 * cos(filmPhase + vec3(0.0, 2.094, 4.188));

    vec3 specTint = vec3(0.95, 0.98, 1.00);
    vec3 rimTint = vec3(0.84, 0.90, 1.00);
    float filmWeight = 0.18;
    float interiorGlassAlpha = 0.34;

    if (uMaterial < 0.5) {
      // Mercury / Liquid Chrome Glass
      specTint = vec3(0.96, 0.98, 1.00);
      rimTint = vec3(0.86, 0.92, 1.00);
      filmWeight = 0.20;
      interiorGlassAlpha = 0.34;
    } else if (uMaterial < 1.5) {
      // Obsidian Ink Glass (richer dark ink belly, still lets bright refracted text gleam)
      specTint = vec3(0.88, 0.92, 1.00);
      rimTint = vec3(0.62, 0.68, 0.84);
      filmWeight = 0.22;
      interiorGlassAlpha = 0.56;
    } else if (uMaterial < 2.5) {
      // Molten 24k Gold Glass
      specTint = vec3(1.00, 0.92, 0.68);
      rimTint = vec3(0.98, 0.78, 0.38);
      filmWeight = 0.09;
      interiorGlassAlpha = 0.38;
    } else {
      // Liquid Cobalt / Sapphire Glass
      specTint = vec3(0.80, 0.95, 1.00);
      rimTint = vec3(0.38, 0.76, 1.00);
      filmWeight = 0.18;
      interiorGlassAlpha = 0.38;
    }

    vec3 dropRgb =
      envCol +
      specTint * (specRazor + specAccent) +
      rimTint * (fresnel * 0.72 + rimLip * fresnel * 0.45) * specMult +
      thinFilm * fresnel * rimLip * filmWeight * specMult;

    // Subtle rim darkening at the outermost 1px lip for physical liquid thickness
    dropRgb *= mix(0.68, 1.0, smoothstep(0.0, 0.025, field));
    dropRgb = clamp(dropRgb, 0.0, 1.0);

    // Anti-aliased droplet silhouette
    float aa = 0.028;
    float bodyMask = smoothstep(-aa, aa, field);

    // Optical glass transparency:
    // Translucent dark glass in the droplet belly -> refracted live DOM text shines THROUGH!
    // Crisp high opacity on the Fresnel chrome rim & specular glints!
    float specOpacity = clamp((specRazor + specAccent) * 0.72 + fresnel * 0.68, 0.0, 0.64);
    float dropAlpha = bodyMask * clamp(interiorGlassAlpha + specOpacity, 0.0, 0.94);

    // Soft physical contact drop-shadow hugging the outer edge of each droplet
    float shadowAlpha = 0.0;
    if (bodyMask < 0.99) {
      float shadowZone = (1.0 - bodyMask) * smoothstep(-0.12, -0.004, field);
      shadowAlpha = shadowZone * 0.38;
    }

    // Composite contact shadow over veil
    if (shadowAlpha > 0.001) {
      float newA = shadowAlpha + outA * (1.0 - shadowAlpha);
      outRgb = (vec3(0.02) * shadowAlpha + outRgb * outA * (1.0 - shadowAlpha)) / max(newA, 1e-4);
      outA = newA;
    }

    // Composite translucent liquid chrome/glass droplet over veil + shadow
    if (dropAlpha > 0.001) {
      float newA = dropAlpha + outA * (1.0 - dropAlpha);
      outRgb = (dropRgb * dropAlpha + outRgb * outA * (1.0 - dropAlpha)) / max(newA, 1e-4);
      outA = newA;
    }
  }

  outA *= cardClip * masterEnv;
  fragColor = vec4(outRgb * outA, outA);
}
`;

export class MercuryCanvasRenderer {
  private quad: FullscreenQuadRenderer;

  constructor(
    canvas: HTMLCanvasElement,
    hooks?: { onContextLost?: () => void; onContextRestored?: () => void }
  ) {
    this.quad = new FullscreenQuadRenderer(canvas, {
      fragmentSource: FRAG_SRC,
      uniforms: UNIFORM_NAMES,
      label: 'liquid-mercury',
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

  public render(state: MercuryShaderState): void {
    this.quad.draw(({ gl, uniforms, width, height, dpr }) => {
      gl.uniform2f(uniforms.uResolution, width, height);
      gl.uniform1f(uniforms.uDpr, dpr);
      gl.uniform1f(uniforms.uProgress, state.progress);
      gl.uniform1f(uniforms.uTime, state.time);
      gl.uniform1f(uniforms.uMaterial, MATERIAL_INDEX[state.material]);
      gl.uniform1f(uniforms.uMode, MODE_INDEX[state.mode]);
      gl.uniform1f(uniforms.uOrigin, ORIGIN_INDEX[state.origin]);
      gl.uniform3f(
        uniforms.uBgColor,
        state.bgColor[0],
        state.bgColor[1],
        state.bgColor[2]
      );
      gl.uniform1f(uniforms.uRadius, state.borderRadius);
      gl.uniform1f(uniforms.uViscosity, state.viscosity);
      gl.uniform1f(uniforms.uSpecular, state.specular);
      gl.uniform1f(uniforms.uScale, state.scale);
    });
  }

  public destroy(): void {
    this.quad.destroy();
  }
}
