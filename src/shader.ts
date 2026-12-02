export type WavePalette = 'warm' | 'prism' | 'aurora' | 'mono';
export type WaveRevealMode = 'dissolve' | 'wave';
export type WaveOrigin = 'bottom' | 'center' | 'top';

export interface ShaderState {
  /** Overall normalized transition progress 0..1 */
  progress: number;
  /** Elapsed time in seconds for organic mesh drift & particle twinkle */
  time: number;
  /** Palette preset */
  palette: WavePalette;
  /** Reveal choreography mode */
  reveal: WaveRevealMode;
  /** Wave launch origin */
  origin: WaveOrigin;
  /** Card background color [r, g, b] in 0..1 */
  bgColor: [number, number, number];
  /** Card border-radius in CSS px */
  borderRadius: number;
  /** Halftone dot cell pitch in CSS px */
  cellSize: number;
  /** Lingering perimeter particle afterglow amount (0..1) */
  afterglow: number;
  /** Wave glow intensity multiplier (0.4..1.6) */
  intensity: number;
}

const PALETTE_INDEX: Record<WavePalette, number> = {
  warm: 0,
  prism: 1,
  aurora: 2,
  mono: 3,
};

const ORIGIN_INDEX: Record<WaveOrigin, number> = {
  bottom: 0,
  center: 1,
  top: 2,
};

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
void main() {
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uDpr;
uniform float uProgress;
uniform float uTime;
uniform float uPalette;
uniform float uRevealMode;
uniform float uOrigin;
uniform vec3 uBgColor;
uniform float uRadius;
uniform float uCellSize;
uniform float uAfterglow;
uniform float uIntensity;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// Signed distance to rounded box centered at origin; negative inside, 0 on border
float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Juicy energetic surge curve: brisk launch, lush expansive deceleration
float easeWaveSurge(float t) {
  t = clamp(t, 0.0, 1.0);
  float s = t * t * (3.0 - 2.0 * t);
  float expOut = 1.0 - pow(1.0 - t, 2.35);
  return mix(s, expOut, 0.58);
}

// Organic domain-warped 6-node liquid mesh gradient (zero dependencies)
vec4 sampleMeshGradient(vec2 uv, float t, float paletteId) {
  vec2 p = uv - 0.5;
  float r = length(p);
  float angle = 0.88 * sin(r * 3.7 - t * 0.95) + 0.44 * cos(p.x * 3.1 + t * 0.72);
  mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  vec2 w = rot * p;
  w += 0.16 * vec2(
    sin(w.y * 4.5 + t * 1.05 + cos(w.x * 2.9 - t * 0.65)),
    cos(w.x * 4.0 - t * 0.92 + sin(w.y * 3.1 + t * 0.82))
  );
  vec2 q = w + 0.5;

  vec2 c0 = vec2(0.16 + 0.18 * sin(t * 0.62),        0.22 + 0.18 * cos(t * 0.54));
  vec2 c1 = vec2(0.84 + 0.15 * cos(t * 0.58 + 1.2),  0.28 + 0.16 * sin(t * 0.74));
  vec2 c2 = vec2(0.50 + 0.22 * sin(t * 0.48 + 2.4),  0.50 + 0.18 * cos(t * 0.68 + 0.9));
  vec2 c3 = vec2(0.22 + 0.16 * cos(t * 0.71 + 3.1),  0.80 + 0.14 * sin(t * 0.52 + 1.8));
  vec2 c4 = vec2(0.78 + 0.17 * sin(t * 0.61 + 4.3),  0.76 + 0.16 * cos(t * 0.64 + 2.5));
  vec2 c5 = vec2(0.48 + 0.19 * cos(t * 0.56 + 5.1),  0.30 + 0.20 * sin(t * 0.60 + 1.4));

  float w0 = exp(-4.8 * dot(q - c0, q - c0));
  float w1 = exp(-4.5 * dot(q - c1, q - c1));
  float w2 = exp(-4.1 * dot(q - c2, q - c2));
  float w3 = exp(-4.6 * dot(q - c3, q - c3));
  float w4 = exp(-4.4 * dot(q - c4, q - c4));
  float w5 = exp(-5.0 * dot(q - c5, q - c5));
  float wSum = w0 + w1 + w2 + w3 + w4 + w5 + 1e-5;

  vec3 col;
  if (paletteId < 0.5) {
    // 0: Solar Flare
    vec3 k0 = vec3(0.76, 0.11, 0.19);
    vec3 k1 = vec3(0.97, 0.35, 0.12);
    vec3 k2 = vec3(0.26, 0.08, 0.14);
    vec3 k3 = vec3(1.00, 0.67, 0.17);
    vec3 k4 = vec3(0.99, 0.86, 0.38);
    vec3 k5 = vec3(0.56, 0.11, 0.24);
    col = (k0 * w0 + k1 * w1 + k2 * w2 + k3 * w3 + k4 * w4 + k5 * w5) / wSum;
    float corona = 0.5 + 0.5 * cos((q.x * 4.8 + q.y * 5.2) - t * 1.15);
    col = mix(col, vec3(1.00, 0.80, 0.32), smoothstep(0.64, 1.0, corona) * 0.24);
  } else if (paletteId < 1.5) {
    // 1: Hologram Prism
    vec3 k0 = vec3(0.20, 0.12, 0.52);
    vec3 k1 = vec3(0.66, 0.22, 0.96);
    vec3 k2 = vec3(0.11, 0.24, 0.44);
    vec3 k3 = vec3(0.18, 0.76, 0.98);
    vec3 k4 = vec3(0.96, 0.56, 0.28);
    vec3 k5 = vec3(0.32, 0.44, 0.99);
    col = (k0 * w0 + k1 * w1 + k2 * w2 + k3 * w3 + k4 * w4 + k5 * w5) / wSum;
    float film = 0.5 + 0.5 * sin((q.x * 5.8 - q.y * 4.8) + t * 1.25);
    col = mix(col, vec3(0.95, 0.70, 0.38), smoothstep(0.66, 1.0, film) * 0.30);
  } else if (paletteId < 2.5) {
    // 2: Aurora Emerald
    vec3 k0 = vec3(0.05, 0.34, 0.32);
    vec3 k1 = vec3(0.10, 0.86, 0.56);
    vec3 k2 = vec3(0.06, 0.16, 0.26);
    vec3 k3 = vec3(0.18, 0.92, 0.90);
    vec3 k4 = vec3(0.62, 0.98, 0.46);
    vec3 k5 = vec3(0.14, 0.48, 0.86);
    col = (k0 * w0 + k1 * w1 + k2 * w2 + k3 * w3 + k4 * w4 + k5 * w5) / wSum;
    float shimmer = 0.5 + 0.5 * sin((q.x * 5.0 + q.y * 4.4) + t * 1.2);
    col = mix(col, vec3(0.76, 1.00, 0.86), smoothstep(0.68, 1.0, shimmer) * 0.24);
  } else {
    // 3: Silver Mono / Ice
    vec3 k0 = vec3(0.34, 0.38, 0.46);
    vec3 k1 = vec3(0.84, 0.88, 0.96);
    vec3 k2 = vec3(0.18, 0.20, 0.25);
    vec3 k3 = vec3(0.64, 0.74, 0.88);
    vec3 k4 = vec3(0.96, 0.97, 1.00);
    vec3 k5 = vec3(0.46, 0.52, 0.62);
    col = (k0 * w0 + k1 * w1 + k2 * w2 + k3 * w3 + k4 * w4 + k5 * w5) / wSum;
  }

  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  float energy = smoothstep(0.08, 0.66, luma);
  return vec4(col, energy);
}

void main() {
  vec2 cssSize = uResolution / uDpr;
  vec2 px = gl_FragCoord.xy / uDpr; // (0,0) = bottom-left, (W,H) = top-right

  float cellSize = max(uCellSize, 2.2);
  vec2 cellIdx = floor(px / cellSize);
  vec2 cellCenter = (cellIdx + 0.5) * cellSize;
  vec2 local = (px - cellCenter) / cellSize;
  float distToDot = length(local);
  float aa = max(1.0 / (cellSize * uDpr), 0.05);

  vec2 uv = cellCenter / cssSize;
  float jitter = hash21(cellIdx);
  float jitter2 = hash21(cellIdx + 71.3);
  float jitter3 = hash21(cellIdx * 1.37 + 19.7);

  float p = uProgress;
  float ag = clamp(uAfterglow, 0.0, 1.0);
  bool isWaveReveal = uRevealMode > 0.5;

  // Dynamic timeline allocation based on afterglow so there is zero dead air
  float waveStartP = isWaveReveal ? 0.105 : 0.16;
  float waveEndP = mix(0.92, 0.48, ag);
  float waveSpan = max(0.18, waveEndP - waveStartP);

  // =========================================================================
  // WAVE GEOMETRY (supports Bottom, Center, Top origins)
  // =========================================================================
  float waveT = clamp((p - waveStartP) / waveSpan, 0.0, 1.0);
  float waveEase = easeWaveSurge(waveT);

  vec2 domeOrigin;
  float maxWaveR;
  vec2 relScale = vec2(1.06, 1.0);
  vec2 ignitionUv;

  if (uOrigin < 0.5) {
    // Bottom-center dome rising upward
    domeOrigin = vec2(cssSize.x * 0.5, -cssSize.y * 0.10);
    maxWaveR = 1.62;
    ignitionUv = vec2(0.5, 0.02);
  } else if (uOrigin < 1.5) {
    // Center radial shockwave
    domeOrigin = cssSize * 0.5;
    relScale = vec2(1.0, 1.0);
    maxWaveR = 1.02;
    ignitionUv = vec2(0.5, 0.5);
  } else {
    // Top-center dome cascading downward
    domeOrigin = vec2(cssSize.x * 0.5, cssSize.y * 1.10);
    maxWaveR = 1.62;
    ignitionUv = vec2(0.5, 0.98);
  }

  vec2 rel = (cellCenter - domeOrigin) / cssSize.y;
  rel *= relScale;
  float domeAngle = atan(rel.y, rel.x);

  float organicRipple =
    0.022 * sin(domeAngle * 5.0 + uTime * 2.8) +
    0.012 * cos(domeAngle * 9.0 - uTime * 3.6);
  float rDome = length(rel) + organicRipple;

  float waveR = mix(0.01, maxWaveR, waveEase);
  float dWave = rDome - waveR; // >0 ahead of crest, <0 behind crest

  // =========================================================================
  // PHASE 1: Screen-door halftone dissolve & reveal (mode-dependent!)
  // =========================================================================
  float screenDoorAlpha = 0.0;
  float ledSubtle = 0.0;

  if (!isWaveReveal) {
    // Mode A ('dissolve'): whole-card dissolves to dots, swaps, reveals, then wave sweeps
    float radialFromCenter = length((uv - vec2(0.5, 0.45)) * vec2(0.9, 1.1));
    float closeStagger = radialFromCenter * 0.032 + jitter * 0.045;
    float openStagger = uv.y * 0.038 + jitter2 * 0.042;

    float closeAmt = smoothstep(0.0, 0.095, p + closeStagger * 0.55);
    float openAmt = smoothstep(0.115, 0.235, p - openStagger * 0.55);
    float screenClosure = closeAmt * (1.0 - openAmt);

    float holeRadius = mix(0.75, 0.0, pow(clamp(screenClosure, 0.0, 1.0), 0.82));
    float holeMask = 1.0 - smoothstep(holeRadius - aa, holeRadius + aa, distToDot);
    screenDoorAlpha =
      (1.0 - holeMask) *
      smoothstep(0.0, 0.02, screenClosure) *
      (1.0 - smoothstep(0.225, 0.26, p));

    float ledDot = 1.0 - smoothstep(0.23 - aa, 0.23 + aa, distToDot);
    float dipPulse = sin(clamp(p / 0.23, 0.0, 1.0) * 3.14159265);
    float ledTwinkle = 0.65 + 0.35 * sin(uTime * 16.0 + jitter3 * 30.0);
    ledSubtle =
      ledDot *
      dipPulse *
      (0.045 + 0.055 * jitter2 * ledTwinkle) *
      (1.0 - smoothstep(0.20, 0.26, p));
  } else {
    // Mode B ('wave'): fast dissolve -> dark LED matrix -> WAVE ITSELF reveals new content!
    float closeStagger = jitter * 0.038;
    float closeAmt = smoothstep(0.0, 0.088, p + closeStagger * 0.5);

    // Behind the rising wave crest (dWave < 0), halftone holes bloom open to unveil new UI!
    float waveJitter = (jitter2 - 0.5) * 0.09;
    float waveRevealed = smoothstep(0.07, -0.22, dWave + waveJitter);
    // Ensure full open once wave finishes
    waveRevealed = max(waveRevealed, smoothstep(waveEndP - 0.05, waveEndP + 0.02, p));

    float screenClosure = closeAmt * (1.0 - waveRevealed);

    float holeRadius = mix(0.75, 0.0, pow(clamp(screenClosure, 0.0, 1.0), 0.85));
    float holeMask = 1.0 - smoothstep(holeRadius - aa, holeRadius + aa, distToDot);
    screenDoorAlpha = (1.0 - holeMask) * smoothstep(0.0, 0.02, screenClosure);

    // Subtle dark LED grid shimmer over the not-yet-revealed area ahead of the wave
    float ledDot = 1.0 - smoothstep(0.23 - aa, 0.23 + aa, distToDot);
    float ledTwinkle = 0.65 + 0.35 * sin(uTime * 15.0 + jitter3 * 30.0);
    ledSubtle = ledDot * screenClosure * (0.04 + 0.055 * jitter2 * ledTwinkle);
  }

  // =========================================================================
  // PHASE 2: Living rising dome wave + ignition bloom
  // =========================================================================
  float waveActive =
    smoothstep(waveStartP - 0.02, waveStartP + 0.03, p) *
    (1.0 - smoothstep(waveEndP - 0.04, waveEndP + 0.03, p));

  float leadingEdge = 1.0 - smoothstep(-0.02, 0.135, dWave);
  float trailingEdge = smoothstep(-0.62, -0.04, dWave);
  float ringBoost = 0.56 + 0.44 * exp(-pow((dWave + 0.10) / 0.18, 2.0));
  float waveBody = leadingEdge * trailingEdge * ringBoost * waveActive;

  float crestBand = exp(-pow((dWave + 0.025) / 0.095, 2.0)) * waveActive;

  // Ignition spark bloom at launch origin
  float ignitionEnv =
    smoothstep(waveStartP - 0.025, waveStartP + 0.02, p) *
    (1.0 - smoothstep(waveStartP + 0.05, waveStartP + 0.14, p));
  float ignitionDist = length((uv - ignitionUv) * vec2(1.4, 2.2));
  float ignitionGlow = exp(-ignitionDist * ignitionDist * 3.4) * ignitionEnv * 0.65;

  // Twinkling stardust micro-particles ahead of the rising crest
  float aheadZone = smoothstep(-0.01, 0.055, dWave) * (1.0 - smoothstep(0.075, 0.34, dWave)) * waveActive;
  float sparkleTwinkle = 0.42 + 0.58 * sin(uTime * 13.0 + jitter * 44.0);
  float aheadSparkle = aheadZone * step(0.86, jitter) * sparkleTwinkle * 0.72;

  // =========================================================================
  // PHASE 3: Configurable lingering magical perimeter particles
  // =========================================================================
  float edgeDist = -sdRoundedBox(cellCenter - cssSize * 0.5, cssSize * 0.5, uRadius);
  float edgeNorm = clamp(edgeDist / 44.0, 0.0, 1.0);

  float borderWaveVar =
    0.5 + 0.5 * sin(uv.x * 5.2 - uv.y * 4.4 + uTime * 0.95 + cos(uv.y * 3.2 + uTime * 0.6));
  float borderBandWidth = (22.0 + 22.0 * borderWaveVar) * mix(0.55, 1.15, ag);

  float behindWave = smoothstep(0.07, -0.15, dWave);
  float borderFadeIn = smoothstep(waveStartP + 0.05, waveStartP + 0.15, p);

  float afterglowStart = waveEndP - 0.02;
  float afterglowSpan = max(0.05, 1.0 - afterglowStart);
  float afterglowT = clamp((p - afterglowStart) / afterglowSpan, 0.0, 1.0);

  float dynamicBandWidth = mix(borderBandWidth, 11.0, pow(afterglowT, 0.9));
  float borderProfile = 1.0 - smoothstep(0.0, dynamicBandWidth, max(edgeDist, 0.0));
  borderProfile = pow(clamp(borderProfile, 0.0, 1.0), 1.55);

  float rimBonus = (1.0 - edgeNorm) * 0.34;
  float particleLifetime = clamp(0.18 + jitter * 0.62 + rimBonus, 0.15, 0.98);
  float particleAlive = 1.0 - smoothstep(
    particleLifetime - 0.24,
    particleLifetime + 0.06,
    afterglowT
  );

  float twinkleSpeed = 4.2 + jitter2 * 6.5;
  float twinkleWave = 0.5 + 0.5 * sin(uTime * twinkleSpeed + jitter3 * 42.0);
  float shimmerMod = mix(1.0, 0.42 + 0.85 * pow(twinkleWave, 1.4), smoothstep(0.0, 0.35, afterglowT));

  float dyingGlint =
    exp(-pow((afterglowT - (particleLifetime - 0.10)) / 0.055, 2.0)) *
    step(0.55, jitter2) *
    (1.0 - edgeNorm * 0.75) *
    smoothstep(0.05, 0.20, afterglowT) *
    0.58;

  float finalZero = 1.0 - smoothstep(0.93, 1.0, p);
  float agPresence = smoothstep(0.0, 0.18, ag);

  float borderEnergy =
    borderProfile *
    behindWave *
    borderFadeIn *
    particleAlive *
    shimmerMod *
    finalZero *
    agPresence;

  float rimSparkles =
    (1.0 - smoothstep(0.0, 22.0, max(edgeDist, 0.0))) *
    behindWave *
    borderFadeIn *
    dyingGlint *
    finalZero *
    agPresence;

  // =========================================================================
  // COMBINE MESH GRADIENT & HALFTONE PARTICLE MATRIX
  // =========================================================================
  float driftSign = uOrigin > 1.5 ? 1.0 : -1.0;
  vec4 mesh = sampleMeshGradient(uv + vec2(0.0, driftSign * waveEase * 0.18), uTime * 1.05, uPalette);
  vec3 meshCol = mesh.rgb;
  float meshEnergy = mesh.a;

  float waveField =
    (waveBody * (0.50 + 0.58 * meshEnergy) +
     crestBand * (0.30 + 0.24 * meshEnergy) +
     ignitionGlow) * uIntensity;
  float borderField =
    (borderEnergy * (0.62 + 0.56 * meshEnergy) + rimSparkles) *
    mix(0.75, 1.15, clamp(uIntensity * 0.7, 0.0, 1.0));

  float totalEnergy = clamp(max(waveField, borderField) + aheadSparkle * uIntensity, 0.0, 1.25);

  float dotRadius = clamp(totalEnergy * 0.43 + (jitter - 0.5) * 0.035 * totalEnergy, 0.0, 0.42);
  float colorDotMask =
    (1.0 - smoothstep(dotRadius - aa, dotRadius + aa, distToDot)) *
    smoothstep(0.035, 0.11, totalEnergy);

  vec3 dotColor = meshCol * (1.10 + 0.30 * crestBand + 0.22 * borderEnergy);
  float starWhiten = clamp(aheadSparkle * 0.75 + rimSparkles * 0.85, 0.0, 0.78);
  dotColor = mix(dotColor, mix(meshCol, vec3(1.0), 0.72), starWhiten);
  dotColor = clamp(dotColor, 0.0, 1.0);

  // Translucent dark halftone veil inside the sweeping dome wave
  float waveVeil = waveBody * 0.44 * (1.0 - colorDotMask * 0.55);

  vec3 outRgb = uBgColor;
  float outA = max(screenDoorAlpha, waveVeil);

  if (ledSubtle > 0.001) {
    vec3 ledTint = uBgColor + vec3(0.32, 0.34, 0.38);
    float aLed = ledSubtle;
    outRgb = mix(outRgb, ledTint, aLed / max(outA + aLed * (1.0 - outA), 1e-4));
    outA = outA + aLed * (1.0 - outA);
  }

  float dotAlpha = colorDotMask * clamp(totalEnergy * 0.94, 0.0, 0.90);
  if (dotAlpha > 0.001) {
    float newA = dotAlpha + outA * (1.0 - dotAlpha);
    outRgb = (dotColor * dotAlpha + outRgb * outA * (1.0 - dotAlpha)) / max(newA, 1e-4);
    outA = newA;
  }

  float cardSdf = sdRoundedBox(px - cssSize * 0.5, cssSize * 0.5, uRadius);
  float cardClip = 1.0 - smoothstep(-0.75, 0.75, cardSdf);
  outA *= cardClip;

  fragColor = vec4(outRgb * outA, outA);
}
`;

export class WaveCanvasRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private cssWidth = 0;
  private cssHeight = 0;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.initWebGL();
  }

  private initWebGL(): void {
    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      console.warn('[dotwave] WebGL2 unavailable; falling back to no-op canvas.');
      return;
    }

    const vs = this.compile(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('[dotwave] Shader link failed:', gl.getProgramInfoLog(prog));
      gl.deleteProgram(prog);
      return;
    }

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    this.gl = gl;
    this.program = prog;
    this.vao = gl.createVertexArray();

    const names = [
      'uResolution',
      'uDpr',
      'uProgress',
      'uTime',
      'uPalette',
      'uRevealMode',
      'uOrigin',
      'uBgColor',
      'uRadius',
      'uCellSize',
      'uAfterglow',
      'uIntensity',
    ];
    for (const name of names) {
      this.uniforms[name] = gl.getUniformLocation(prog, name);
    }

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
  }

  private compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('[dotwave] Shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  public isReady(): boolean {
    return this.gl !== null && this.program !== null;
  }

  public resize(width: number, height: number, dpr = window.devicePixelRatio || 1): void {
    const clampedDpr = Math.min(Math.max(dpr, 1), 2);
    if (
      Math.abs(width - this.cssWidth) < 0.5 &&
      Math.abs(height - this.cssHeight) < 0.5 &&
      Math.abs(clampedDpr - this.dpr) < 0.01
    ) {
      return;
    }

    this.cssWidth = width;
    this.cssHeight = height;
    this.dpr = clampedDpr;

    const pxW = Math.max(1, Math.round(width * clampedDpr));
    const pxH = Math.max(1, Math.round(height * clampedDpr));
    this.canvas.width = pxW;
    this.canvas.height = pxH;
    this.gl?.viewport(0, 0, pxW, pxH);
  }

  public clear(): void {
    const gl = this.gl;
    if (!gl) return;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  public render(state: ShaderState): void {
    const gl = this.gl;
    const prog = this.program;
    if (!gl || !prog) return;

    gl.useProgram(prog);
    gl.bindVertexArray(this.vao);

    gl.uniform2f(this.uniforms.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uniforms.uDpr, this.dpr);
    gl.uniform1f(this.uniforms.uProgress, state.progress);
    gl.uniform1f(this.uniforms.uTime, state.time);
    gl.uniform1f(this.uniforms.uPalette, PALETTE_INDEX[state.palette]);
    gl.uniform1f(this.uniforms.uRevealMode, state.reveal === 'wave' ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uOrigin, ORIGIN_INDEX[state.origin]);
    gl.uniform3f(
      this.uniforms.uBgColor,
      state.bgColor[0],
      state.bgColor[1],
      state.bgColor[2]
    );
    gl.uniform1f(this.uniforms.uRadius, state.borderRadius);
    gl.uniform1f(this.uniforms.uCellSize, state.cellSize);
    gl.uniform1f(this.uniforms.uAfterglow, state.afterglow);
    gl.uniform1f(this.uniforms.uIntensity, state.intensity);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  public destroy(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.program) gl.deleteProgram(this.program);
    this.gl = null;
    this.program = null;
    this.vao = null;
  }
}
