import { FullscreenQuadRenderer, type Rgb01 } from '../../engine/index.js';
import type { PrismGlass, PrismShape } from './types.js';

/**
 * Per-frame lens geometry shared by the WebGL2 overlay and the SVG lens filter.
 * All coordinates are CSS px in DOM space of the card (origin top-left, y down).
 */
export interface PrismLensGeometry {
  shape: PrismShape;
  /** Lens center (bar), arch apex (dome) or sphere center (orb) */
  cx: number;
  cy: number;
  /** Unit sweep direction (bar / dome) */
  dirX: number;
  dirY: number;
  /** Band half width (bar / dome) or sphere radius (orb) in CSS px */
  halfWidth: number;
  /** Dome arch in CSS px (sides lag behind the apex) */
  arch: number;
  /** Lens presence envelope 0..1 */
  presence: number;
}

export interface PrismShaderState {
  /** Overall normalized transition progress 0..1 */
  progress: number;
  /** Elapsed time in seconds (sliding studio sheen, frosted grain, dichroic drift) */
  time: number;
  glass: PrismGlass;
  lens: PrismLensGeometry;
  /** Refraction multiplier (drives rim darkening / highlight energy) */
  refraction: number;
  /** Dispersion amount (0..2) for the RGB caustic fringe and corner glint */
  dispersion: number;
  /** Border glint amount (0..1) */
  borderGlint: number;
  /** Border comet travel 0..1 (negative = inactive) */
  glintTravel: number;
  /** Border comet envelope 0..1 */
  glintEnvelope: number;
  /** Comet start direction relative to the card center (DOM space, card half-size normalized) */
  glintOrigin: readonly [number, number];
  /** 1 = comets start from origin and the opposite point (orb) */
  glintMirror: boolean;
  /** 0..1 pulse centered at the hidden DOM swap */
  swapPulse: number;
  bgColor: Rgb01;
  borderRadius: number;
}

const GLASS_INDEX: Record<PrismGlass, number> = {
  crystal: 0,
  smoked: 1,
  dichroic: 2,
  frosted: 3,
};

const SHAPE_INDEX: Record<PrismShape, number> = {
  bar: 0,
  dome: 1,
  orb: 2,
};

const UNIFORM_NAMES = [
  'uResolution',
  'uDpr',
  'uProgress',
  'uTime',
  'uShape',
  'uGlass',
  'uCenter',
  'uDir',
  'uHalfW',
  'uArch',
  'uPresence',
  'uRefraction',
  'uDispersion',
  'uRadius',
  'uBgColor',
  'uGlint',
  'uGlintT',
  'uGlintEnv',
  'uGlintOrigin',
  'uGlintMirror',
  'uSwapPulse',
] as const;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uDpr;
uniform float uProgress;
uniform float uTime;
uniform float uShape;      // 0 bar, 1 dome, 2 orb
uniform float uGlass;      // 0 crystal, 1 smoked, 2 dichroic, 3 frosted
uniform vec2 uCenter;      // DOM CSS px (origin top-left, y down)
uniform vec2 uDir;         // unit sweep direction (DOM space)
uniform float uHalfW;      // band half width / sphere radius (CSS px)
uniform float uArch;       // dome arch (CSS px)
uniform float uPresence;
uniform float uRefraction;
uniform float uDispersion;
uniform float uRadius;
uniform vec3 uBgColor;
uniform float uGlint;
uniform float uGlintT;
uniform float uGlintEnv;
uniform vec2 uGlintOrigin;
uniform float uGlintMirror;
uniform float uSwapPulse;

out vec4 fragColor;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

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

// Premultiplied "over" accumulation: never emits rgb > alpha.
void over(inout vec3 accRgb, inout float accA, vec3 col, float a) {
  float ca = clamp(a, 0.0, 1.0);
  accRgb = col * ca + accRgb * (1.0 - ca);
  accA = ca + accA * (1.0 - ca);
}

// Smooth thin-film dichroic ramp: teal -> violet -> champagne -> teal (cyclic, C1)
vec3 dichroicRamp(float t) {
  vec3 teal = vec3(0.22, 0.80, 0.78);
  vec3 violet = vec3(0.58, 0.44, 0.96);
  vec3 champagne = vec3(0.97, 0.84, 0.62);
  float x = fract(t) * 3.0;
  float k = fract(x);
  k = k * k * (3.0 - 2.0 * k);
  if (x < 1.0) return mix(teal, violet, k);
  if (x < 2.0) return mix(violet, champagne, k);
  return mix(champagne, teal, k);
}

// Analytic convex lens field.
// nxy  = horizontal part of the surface normal (linear in position => no cone artifacts)
// unrm = unit across-lens direction (direction of increasing u)
// along = coordinate along the lens axis (for the sliding studio sheen)
// returns |u| (0 at crest, 1 at the rim)
float lensField(vec2 p, vec2 cssSize, out vec2 nxy, out vec2 unrm, out float along) {
  float hw = max(uHalfW, 1.0);
  if (uShape < 0.5) {
    // Diagonal cylinder prism
    vec2 d = p - uCenter;
    float u = dot(d, uDir) / hw;
    unrm = uDir;
    nxy = uDir * u;
    along = dot(d, vec2(-uDir.y, uDir.x));
    return abs(u);
  } else if (uShape < 1.5) {
    // Arched wave-lens: centerline y = apex + arch * xn^2 (sides lag behind the apex)
    float halfW = max(cssSize.x * 0.5, 1.0);
    float xn = (p.x - uCenter.x) / halfW;
    float slope = 2.0 * uArch * xn / halfW;
    float s = (uCenter.y - p.y) + uArch * xn * xn;
    float g = sqrt(1.0 + slope * slope);
    float u = s / (hw * g);
    unrm = vec2(slope, -1.0) / g;
    nxy = unrm * u;
    along = p.x - uCenter.x;
    return abs(u);
  }
  // Spherical drop-loupe
  vec2 d = (p - uCenter) / hw;
  nxy = d;
  float r2 = dot(d, d);
  unrm = d * inversesqrt(max(r2, 1e-6));
  along = (p.x - uCenter.x);
  return sqrt(r2);
}

void main() {
  vec2 cssSize = uResolution / uDpr;
  vec2 glPx = gl_FragCoord.xy / uDpr;
  // DOM space: origin top-left, y down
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

  float disp = clamp(uDispersion, 0.0, 2.0);
  float refr = clamp(uRefraction, 0.0, 2.0);
  float glass = uGlass;

  vec3 accRgb = vec3(0.0);
  float accA = 0.0;

  // Key light: studio softbox from the direction the lens travels toward
  vec3 L = uShape < 0.5
    ? normalize(vec3(0.46, -0.56, 0.69))
    : normalize(vec3(-0.34, -0.62, 0.71));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));

  // ===========================================================================
  // 1. Optical lens body (translucent glass, contact shadow, rim, caustic, spec)
  // ===========================================================================
  float presence = clamp(uPresence, 0.0, 1.0);
  if (presence > 0.002) {
    vec2 nxy;
    vec2 unrm;
    float along;
    float au = lensField(p, cssSize, nxy, unrm, along);
    float hw = max(uHalfW, 1.0);
    float aaU = 1.1 / hw;

    // ---- 1a. Soft contact shadow just beneath the hovering glass ----
    vec2 shNxy;
    vec2 shN;
    float shAlong;
    float auSh = lensField(p - vec2(0.0, 6.5), cssSize, shNxy, shN, shAlong);
    float shadowFoot = 1.0 - smoothstep(0.78, 1.32, auSh);
    float inside = 1.0 - smoothstep(1.0 - aaU, 1.0, au);
    float shadowA = 0.22 * shadowFoot * (1.0 - inside * 0.82) * presence;
    if (shadowA > 0.002) {
      over(accRgb, accA, uBgColor * 0.12, shadowA);
    }

    if (inside > 0.001) {
      float h = sqrt(max(0.0, 1.0 - min(dot(nxy, nxy), 1.0)));
      vec3 N = normalize(vec3(nxy, h + 1e-4));
      float ndl = dot(N, L);
      float ndh = max(dot(N, H), 1e-4);
      float rimT = max(1.0 - h, 1e-4);

      // Dichroic thin-film hue drifting across the glass
      vec3 film = dichroicRamp(0.42 * (nxy.x - nxy.y) + along * 0.0021 + uTime * 0.07);

      // ---- 1b. Glass body tint (alpha 0.10..0.30, text always visible) ----
      vec3 bodyCol;
      float bodyA;
      // Light-facing flank picks up a faint cool reflection, far flank stays deep
      float facingLight = clamp(dot(unrm, normalize(L.xy)) * au, -1.0, 1.0);
      float lift = 0.5 + 0.5 * facingLight;
      if (glass < 0.5) {
        // Crystal: nearly clear, faint cool body that thickens toward the crest
        bodyCol = mix(vec3(0.30, 0.34, 0.40), vec3(0.70, 0.78, 0.90), lift);
        bodyA = 0.085 + 0.045 * h;
      } else if (glass < 1.5) {
        // Smoked: dark absorbing glass, deeper in the thick center
        bodyCol = vec3(0.020, 0.022, 0.028) + vec3(0.06, 0.065, 0.075) * lift;
        bodyA = 0.18 + 0.10 * h;
      } else if (glass < 2.5) {
        bodyCol = mix(vec3(0.20, 0.22, 0.28), film * 0.85, 0.35 + 0.35 * lift);
        bodyA = 0.075 + 0.05 * h;
      } else {
        // Frosted satin: milky but restrained, static-ish micro grain (12 Hz)
        float grain = hash21(floor(p * uDpr * 0.5) + floor(uTime * 12.0) * vec2(7.13, 3.71)) - 0.5;
        bodyCol = mix(vec3(0.46, 0.47, 0.50), vec3(0.80, 0.81, 0.84), lift) + grain * 0.08;
        bodyA = 0.15 + 0.06 * h + grain * 0.05;
      }
      bodyA = clamp(bodyA + 0.04 * uSwapPulse, 0.0, 0.30);
      over(accRgb, accA, clamp(bodyCol, 0.0, 0.95), bodyA * inside * presence);

      // ---- 1c. Thick-glass inner rim shade (total internal reflection band) ----
      float tirIn = uShape > 1.5 ? 0.80 : 0.62;
      float tirBand = smoothstep(tirIn, 0.92, au) * (1.0 - smoothstep(0.92, 1.0, au));
      float tirA = tirBand * (glass > 0.5 && glass < 1.5 ? 0.15 : 0.10) * (0.6 + 0.4 * refr);
      over(accRgb, accA, uBgColor * 0.18, tirA * inside * presence);

      // ---- 1d. Prismatic caustic: three shifted R/G/B curves on the steep flanks ----
      float facing = 0.22 + 0.78 * smoothstep(-0.6, 0.9, dot(unrm, normalize(L.xy)));
      // Keep the fringe 2-4 px wide in CSS px regardless of lens size
      float pxU = 1.0 / hw;
      float spread = min(0.020 * disp, 1.6 * disp * pxU);
      float cw = clamp(1.25 * pxU, 0.012, 0.030);
      float cPos = 0.9;
      float cR = exp(-sq((au - (cPos + spread)) / cw));
      float cG = exp(-sq((au - cPos) / cw));
      float cB = exp(-sq((au - (cPos - spread)) / cw));
      // Noble, not acid: blend the split channels toward their common white core
      vec3 fringe = mix(vec3(max(cG, max(cR, cB)) * 0.85), vec3(cR, cG, cB), 0.62);
      vec3 causticTint;
      float causticI;
      if (glass < 0.5) {
        causticTint = vec3(0.93, 0.96, 1.0);
        causticI = 0.34;
      } else if (glass < 1.5) {
        causticTint = vec3(0.80, 0.85, 0.92);
        causticI = 0.28;
      } else if (glass < 2.5) {
        causticTint = mix(vec3(0.9), film * 1.1, 0.6);
        causticI = 0.42;
      } else {
        causticTint = vec3(0.90, 0.90, 0.92);
        causticI = 0.20;
      }
      vec3 causticCol = fringe * causticTint;
      float causticA = max(max(causticCol.r, causticCol.g), causticCol.b);
      if (causticA > 0.002) {
        float k = causticI * facing * (0.75 + 0.25 * refr) * presence * inside;
        over(accRgb, accA, clamp(causticCol / causticA, 0.0, 0.95), causticA * k);
      }

      // ---- 1e. Delicate Fresnel rim ----
      float fres = pow(rimT, 4.5);
      vec3 fresCol = glass > 0.5 && glass < 1.5
        ? vec3(0.70, 0.75, 0.84)
        : (glass > 1.5 && glass < 2.5 ? mix(vec3(0.85), film, 0.5) : vec3(0.88, 0.92, 0.98));
      over(accRgb, accA, fresCol, fres * 0.26 * (0.45 + 0.55 * facing) * inside * presence);

      // ---- 1f. Soft sliding studio sheen across the crest ----
      float slidePos = mix(-0.75, 0.75, fract(uTime * 0.32)) * max(cssSize.x, cssSize.y);
      float slide = uShape > 1.5
        ? 1.0
        : 0.45 + 0.55 * exp(-sq((along - slidePos) / (0.55 * max(cssSize.x, cssSize.y))));
      float sheen = pow(ndh, 18.0) * 0.07 * slide;
      if (glass > 2.5) sheen *= 1.6;
      over(accRgb, accA, vec3(0.90, 0.93, 0.98), sheen * inside * presence);

      // ---- 1g. Thin crisp specular line (softbox-limited along the lens axis) ----
      float softbox = uShape > 1.5
        ? 0.55
        : 0.22 + 0.78 * exp(-sq((along - slidePos * 0.6) / (0.42 * max(cssSize.x, cssSize.y))));
      float spec = (pow(ndh, 96.0) * 0.24 + pow(ndh, 420.0) * 0.30) * softbox;
      vec3 specCol = glass > 0.5 && glass < 1.5 ? vec3(0.80, 0.85, 0.93) : vec3(0.95, 0.96, 0.97);
      if (glass > 0.5 && glass < 1.5) spec *= 0.8;
      if (glass > 2.5) spec *= 0.6;
      over(accRgb, accA, specCol, spec * inside * presence * (1.0 + 0.25 * uSwapPulse));
    }

    // ---- 1h. Frame contact sparkle where the glass rim crosses the border ----
    if (uGlint > 0.001 && edgeDist < 6.0) {
      float contact = exp(-sq((au - 0.92) / 0.07)) + 0.08 * inside;
      float line = exp(-sq((edgeDist - 1.0) / 0.75));
      float k = contact * line * 0.45 * uGlint * presence;
      over(accRgb, accA, vec3(0.93, 0.95, 0.98), k);
    }
  }

  // ===========================================================================
  // 2. Crystal border glint: comets running along the rounded frame
  // ===========================================================================
  if (uGlint > 0.001 && uGlintEnv > 0.002 && uGlintT >= 0.0 && edgeDist < 6.0) {
    vec2 bHalf = max(halfSize, vec2(1.0));
    vec2 qn = pc / bHalf;
    float theta = atan(qn.y, qn.x);
    float theta0 = atan(uGlintOrigin.y, uGlintOrigin.x);
    float span = uGlintMirror > 0.5 ? 0.5 * PI : PI;
    float headTravel = span * uGlintT;

    float comet = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      if (fi > 1.5 && uGlintMirror < 0.5) break;
      float base = theta0 + (fi > 1.5 ? PI : 0.0);
      float dirSign = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
      float head = base + dirSign * headTravel;
      // Signed angular distance along travel (positive = ahead of the head)
      float dTheta = mod(theta - head + PI, TAU) - PI;
      float ahead = dTheta * dirSign;
      float headGlow = exp(-sq(ahead / 0.09));
      float tail = ahead < 0.0 ? exp(ahead / 0.85) * 0.55 : 0.0;
      // Tail never wraps past the comet start point
      float travelled = ahead + headTravel;
      tail *= smoothstep(-0.05, 0.12, travelled);
      comet = max(comet, headGlow + tail);
    }

    // Corner micro-dispersion: split R/B across the frame where curvature lives
    vec2 cq = abs(pc) - (halfSize - vec2(uRadius));
    float corner = smoothstep(0.0, max(uRadius * 0.45, 1.0), min(cq.x, cq.y) + uRadius * 0.2);
    float shift = (0.45 + 0.55 * corner) * 0.65 * disp;
    float bloom = exp(-sq((edgeDist - 1.0) / 3.2)) * 0.16;
    float lineR = exp(-sq((edgeDist - 1.05 - shift) / 0.95)) + bloom;
    float lineG = exp(-sq((edgeDist - 1.05) / 0.95)) + bloom;
    float lineB = exp(-sq((edgeDist - 1.05 + shift) / 0.95)) + bloom;
    vec3 lineRgb = vec3(lineR, lineG, lineB);

    vec3 tint;
    if (glass < 0.5) {
      tint = vec3(0.93, 0.96, 1.0);
    } else if (glass < 1.5) {
      tint = vec3(0.80, 0.85, 0.92);
    } else if (glass < 2.5) {
      tint = mix(vec3(0.92), dichroicRamp(theta / TAU + 0.15), 0.7);
    } else {
      tint = vec3(0.92, 0.91, 0.89);
    }

    vec3 gCol = lineRgb * tint;
    float gA = max(max(gCol.r, gCol.g), gCol.b);
    float k = comet * uGlintEnv * uGlint * 0.9;
    if (gA * k > 0.002) {
      over(accRgb, accA, clamp(gCol / max(gA, 1e-4), 0.0, 0.95), min(gA * k, 0.82));
    }
  }

  accA *= cardClip;
  accRgb *= cardClip;
  accA = clamp(accA, 0.0, 0.9);
  accRgb = min(accRgb, vec3(accA * 0.96));
  fragColor = vec4(accRgb, accA);
}
`;

export class PrismCanvasRenderer {
  private quad: FullscreenQuadRenderer;

  constructor(
    canvas: HTMLCanvasElement,
    hooks?: { onContextLost?: () => void; onContextRestored?: () => void }
  ) {
    this.quad = new FullscreenQuadRenderer(canvas, {
      fragmentSource: FRAG_SRC,
      uniforms: UNIFORM_NAMES,
      label: 'optical-prism',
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

  public render(state: PrismShaderState): void {
    const lens = state.lens;
    this.quad.draw(({ gl, uniforms, width, height, dpr }) => {
      gl.uniform2f(uniforms.uResolution, width, height);
      gl.uniform1f(uniforms.uDpr, dpr);
      gl.uniform1f(uniforms.uProgress, state.progress);
      gl.uniform1f(uniforms.uTime, state.time);
      gl.uniform1f(uniforms.uShape, SHAPE_INDEX[lens.shape]);
      gl.uniform1f(uniforms.uGlass, GLASS_INDEX[state.glass]);
      gl.uniform2f(uniforms.uCenter, lens.cx, lens.cy);
      gl.uniform2f(uniforms.uDir, lens.dirX, lens.dirY);
      gl.uniform1f(uniforms.uHalfW, lens.halfWidth);
      gl.uniform1f(uniforms.uArch, lens.arch);
      gl.uniform1f(uniforms.uPresence, lens.presence);
      gl.uniform1f(uniforms.uRefraction, state.refraction);
      gl.uniform1f(uniforms.uDispersion, state.dispersion);
      gl.uniform1f(uniforms.uRadius, state.borderRadius);
      gl.uniform3f(
        uniforms.uBgColor,
        state.bgColor[0],
        state.bgColor[1],
        state.bgColor[2]
      );
      gl.uniform1f(uniforms.uGlint, state.borderGlint);
      gl.uniform1f(uniforms.uGlintT, state.glintTravel);
      gl.uniform1f(uniforms.uGlintEnv, state.glintEnvelope);
      gl.uniform2f(uniforms.uGlintOrigin, state.glintOrigin[0], state.glintOrigin[1]);
      gl.uniform1f(uniforms.uGlintMirror, state.glintMirror ? 1 : 0);
      gl.uniform1f(uniforms.uSwapPulse, state.swapPulse);
    });
  }

  public destroy(): void {
    this.quad.destroy();
  }
}
