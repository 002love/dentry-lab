export type WavePalette = 'warm' | 'prism';

export interface ShaderState {
  /** Overall normalized transition progress 0..1 */
  progress: number;
  /** Elapsed time in seconds for organic mesh drift */
  time: number;
  /** Palette preset */
  palette: WavePalette;
  /** Card background color [r, g, b] in 0..1 */
  bgColor: [number, number, number];
  /** Card border-radius in CSS px */
  borderRadius: number;
  /** Halftone dot cell pitch in CSS px */
  cellSize: number;
}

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
uniform vec3 uBgColor;
uniform float uRadius;
uniform float uCellSize;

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

float easeInOutCubic(float t) {
  t = clamp(t, 0.0, 1.0);
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
}

float easeOutCubic(float t) {
  t = clamp(t, 0.0, 1.0);
  return 1.0 - pow(1.0 - t, 3.0);
}

// Organic domain-warped 6-node liquid mesh gradient (zero dependencies)
// Returns rgb = color, a = local luminous energy (creates moody depth pockets + bright ridges)
vec4 sampleMeshGradient(vec2 uv, float t, float palette) {
  vec2 p = uv - 0.5;
  float r = length(p);
  float angle = 0.85 * sin(r * 3.8 - t * 1.1) + 0.42 * cos(p.x * 3.2 + t * 0.85);
  mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  vec2 w = rot * p;
  w += 0.16 * vec2(
    sin(w.y * 4.6 + t * 1.25 + cos(w.x * 3.0 - t * 0.75)),
    cos(w.x * 4.1 - t * 1.05 + sin(w.y * 3.2 + t * 0.95))
  );
  vec2 q = w + 0.5;

  // 6 drifting color lobes (including dark depth pockets for atmospheric halftone contrast)
  vec2 c0 = vec2(0.16 + 0.18 * sin(t * 0.72),        0.22 + 0.18 * cos(t * 0.61));
  vec2 c1 = vec2(0.84 + 0.15 * cos(t * 0.64 + 1.2),  0.28 + 0.16 * sin(t * 0.83));
  vec2 c2 = vec2(0.50 + 0.22 * sin(t * 0.53 + 2.4),  0.50 + 0.18 * cos(t * 0.77 + 0.9));
  vec2 c3 = vec2(0.22 + 0.16 * cos(t * 0.81 + 3.1),  0.80 + 0.14 * sin(t * 0.58 + 1.8));
  vec2 c4 = vec2(0.78 + 0.17 * sin(t * 0.69 + 4.3),  0.76 + 0.16 * cos(t * 0.71 + 2.5));
  vec2 c5 = vec2(0.48 + 0.19 * cos(t * 0.62 + 5.1),  0.30 + 0.20 * sin(t * 0.67 + 1.4));

  float w0 = exp(-4.8 * dot(q - c0, q - c0));
  float w1 = exp(-4.5 * dot(q - c1, q - c1));
  float w2 = exp(-4.2 * dot(q - c2, q - c2));
  float w3 = exp(-4.6 * dot(q - c3, q - c3));
  float w4 = exp(-4.4 * dot(q - c4, q - c4));
  float w5 = exp(-5.0 * dot(q - c5, q - c5));
  float wSum = w0 + w1 + w2 + w3 + w4 + w5 + 1e-5;

  // Palette 0: Solar Flare (deep crimson, burnt orange, glowing amber, dark ember pockets)
  vec3 warm0 = vec3(0.74, 0.11, 0.18); // rich crimson
  vec3 warm1 = vec3(0.95, 0.34, 0.11); // glowing vermilion
  vec3 warm2 = vec3(0.24, 0.08, 0.12); // dark smoky ember pocket
  vec3 warm3 = vec3(1.00, 0.66, 0.16); // warm amber
  vec3 warm4 = vec3(0.98, 0.84, 0.36); // luminous gold ridge
  vec3 warm5 = vec3(0.52, 0.10, 0.22); // ruby plum
  vec3 warmCol = (warm0 * w0 + warm1 * w1 + warm2 * w2 + warm3 * w3 + warm4 * w4 + warm5 * w5) / wSum;

  // Palette 1: Hologram Prism (deep indigo, vivid violet, cobalt, cyan, warm amber/coral oil-slick rim)
  vec3 cool0 = vec3(0.18, 0.12, 0.48); // deep cosmic indigo
  vec3 cool1 = vec3(0.62, 0.20, 0.92); // electric violet-magenta
  vec3 cool2 = vec3(0.10, 0.24, 0.42); // dark sapphire depth pocket
  vec3 cool3 = vec3(0.18, 0.72, 0.96); // luminous aqua-cyan
  vec3 cool4 = vec3(0.95, 0.56, 0.26); // iridescent warm coral-gold
  vec3 cool5 = vec3(0.32, 0.42, 0.98); // royal cobalt
  vec3 coolCol = (cool0 * w0 + cool1 * w1 + cool2 * w2 + cool3 * w3 + cool4 * w4 + cool5 * w5) / wSum;

  // Iridescent thin-film interference ribbon across cool palette
  float film = 0.5 + 0.5 * sin((q.x * 5.8 - q.y * 4.8) + t * 1.4);
  coolCol = mix(coolCol, vec3(0.92, 0.66, 0.36), smoothstep(0.68, 1.0, film) * 0.28);

  // Warm solar corona shimmer
  float corona = 0.5 + 0.5 * cos((q.x * 4.8 + q.y * 5.2) - t * 1.3);
  warmCol = mix(warmCol, vec3(1.00, 0.78, 0.30), smoothstep(0.65, 1.0, corona) * 0.22);

  vec3 col = mix(warmCol, coolCol, palette);
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  // Energy modulates halftone dot size so dark pockets have smaller dots & bright ridges fuller dots
  float energy = smoothstep(0.08, 0.68, luma);
  return vec4(col, energy);
}

void main() {
  vec2 cssSize = uResolution / uDpr;
  vec2 px = gl_FragCoord.xy / uDpr; // (0,0) = bottom-left, (W,H) = top-right

  // Fine square LED / halftone dot matrix
  float cellSize = max(uCellSize, 2.5);
  vec2 cellIdx = floor(px / cellSize);
  vec2 cellCenter = (cellIdx + 0.5) * cellSize;
  vec2 local = (px - cellCenter) / cellSize; // -0.5..0.5
  float distToDot = length(local);
  float aa = max(1.0 / (cellSize * uDpr), 0.05);

  vec2 uv = cellCenter / cssSize;
  float jitter = hash21(cellIdx);
  float jitter2 = hash21(cellIdx + 71.3);

  float p = uProgress;

  // =========================================================================
  // PHASE 1: Screen-door halftone dissolve & LED re-materialization (0..0.32)
  // =========================================================================
  float stagger = (1.0 - uv.y) * 0.05 + jitter * 0.075;
  float closeAmt = smoothstep(0.0, 0.13, p + stagger * 0.42);
  float openAmt = smoothstep(0.145, 0.31, p - (uv.y * 0.045 + jitter * 0.065));
  float screenClosure = closeAmt * (1.0 - openAmt);

  float holeRadius = mix(0.74, 0.0, pow(clamp(screenClosure, 0.0, 1.0), 0.85));
  float holeMask = 1.0 - smoothstep(holeRadius - aa, holeRadius + aa, distToDot);
  float screenDoorAlpha =
    (1.0 - holeMask) *
    smoothstep(0.0, 0.03, screenClosure) *
    (1.0 - smoothstep(0.30, 0.34, p));

  // Faint tactile LED matrix grid glimmer during the dark dip
  float ledDot = 1.0 - smoothstep(0.24 - aa, 0.24 + aa, distToDot);
  float dipPulse = sin(clamp(p / 0.29, 0.0, 1.0) * 3.14159265);
  float ledSubtle = ledDot * dipPulse * (0.04 + 0.035 * jitter2) * (1.0 - smoothstep(0.25, 0.33, p));

  // =========================================================================
  // PHASE 2: Rising circular dome arc wave with halftone mesh (0.20..0.79)
  // =========================================================================
  float waveT = clamp((p - 0.20) / 0.58, 0.0, 1.0);
  float waveEase = easeInOutCubic(waveT);

  // Stronger circular dome curvature rising from bottom-center
  vec2 domeOrigin = vec2(cssSize.x * 0.5, -cssSize.y * 0.10);
  vec2 rel = (cellCenter - domeOrigin) / cssSize.y;
  rel.x *= 1.06; // crisp rounded dome arch
  float rDome = length(rel);

  float waveR = mix(0.04, 1.56, waveEase);
  float dWave = rDome - waveR; // >0 ahead of dome crest, <0 inside/behind dome

  float waveActive = smoothstep(0.19, 0.24, p) * (1.0 - smoothstep(0.74, 0.82, p));

  // Asymmetric curved dome envelope: crisp arched crest + atmospheric hollow interior tail
  float leadingEdge = 1.0 - smoothstep(-0.02, 0.13, dWave);
  float trailingEdge = smoothstep(-0.68, -0.05, dWave);
  // Subtle hollowing in the deeper interior of the dome so content peeks through mysteriously
  float ringBoost = 0.58 + 0.42 * exp(-pow((dWave + 0.11) / 0.18, 2.0));
  float waveBody = leadingEdge * trailingEdge * ringBoost * waveActive;

  // Bright arched crest ridge
  float crestBand = exp(-pow((dWave + 0.03) / 0.095, 2.0)) * waveActive;

  // Subtle twinkling pinpoint dots ahead of the rising arc
  float aheadZone = smoothstep(-0.01, 0.05, dWave) * (1.0 - smoothstep(0.07, 0.28, dWave)) * waveActive;
  float sparkleTwinkle = 0.45 + 0.55 * sin(uTime * 11.0 + jitter * 42.0);
  float aheadSparkle = aheadZone * step(0.89, jitter) * sparkleTwinkle * 0.62;

  // =========================================================================
  // PHASE 3: Rounded-rectangle perimeter halftone glow (0.34..1.00)
  // =========================================================================
  float edgeDist = -sdRoundedBox(cellCenter - cssSize * 0.5, cssSize * 0.5, uRadius);
  // Organic uneven border depth so perimeter shimmers like a holographic frame
  float borderWaveVar = 0.5 + 0.5 * sin(uv.x * 5.5 - uv.y * 4.5 + uTime * 1.1);
  float borderBandWidth = 26.0 + 18.0 * borderWaveVar;
  float borderProfile = 1.0 - smoothstep(0.0, borderBandWidth, max(edgeDist, 0.0));
  borderProfile = pow(clamp(borderProfile, 0.0, 1.0), 1.65);

  // Border ignites smoothly behind the rising dome wave
  float behindWave = smoothstep(0.06, -0.16, dWave);
  float fadeT = clamp((p - 0.66) / 0.34, 0.0, 1.0);
  // Organic per-dot dissolve as perimeter fades away
  float dotDissolve = 1.0 - smoothstep(max(0.0, fadeT - 0.25), min(1.0, fadeT + 0.12), jitter * 0.55 + fadeT * 0.65);
  float borderFadeOut = (1.0 - easeOutCubic(fadeT)) * mix(1.0, dotDissolve, 0.45);
  float borderFadeIn = smoothstep(0.28, 0.44, p);
  float borderEnergy = borderProfile * behindWave * borderFadeIn * borderFadeOut;

  // =========================================================================
  // COMBINE MESH GRADIENT & HALFTONE DOT MATRIX
  // =========================================================================
  vec4 mesh = sampleMeshGradient(uv + vec2(0.0, -waveEase * 0.16), uTime * 1.15, uPalette);
  vec3 meshCol = mesh.rgb;
  float meshEnergy = mesh.a;

  // Modulate wave & perimeter intensity by mesh energy for rich depth pockets
  float waveField = waveBody * (0.48 + 0.58 * meshEnergy) + crestBand * (0.28 + 0.24 * meshEnergy);
  float borderField = borderEnergy * (0.55 + 0.60 * meshEnergy);

  float totalEnergy = clamp(max(waveField, borderField) + aheadSparkle, 0.0, 1.15);

  // Crisp circular halftone dot radius (never blown out into a solid block)
  float dotRadius = clamp(totalEnergy * 0.43 + (jitter - 0.5) * 0.035 * totalEnergy, 0.0, 0.42);
  float colorDotMask =
    (1.0 - smoothstep(dotRadius - aa, dotRadius + aa, distToDot)) *
    smoothstep(0.04, 0.12, totalEnergy);

  // Keep colors saturated & jewel-toned (avoid clipping to flat white)
  vec3 dotColor = meshCol * (1.08 + 0.28 * crestBand + 0.16 * borderEnergy);
  dotColor = mix(dotColor, mix(meshCol, vec3(1.0), 0.55), clamp(aheadSparkle, 0.0, 1.0));
  dotColor = clamp(dotColor, 0.0, 1.0);

  // Soft translucent dark halftone mist inside the wave body so live distorted text
  // remains legibly intertwined with the glowing dot wave
  float waveVeil = waveBody * 0.42 * (1.0 - colorDotMask * 0.55);

  // Composite layers into premultiplied RGBA
  vec3 outRgb = uBgColor;
  float outA = max(screenDoorAlpha, waveVeil);

  if (ledSubtle > 0.001) {
    vec3 ledTint = uBgColor + vec3(0.30, 0.32, 0.36);
    float aLed = ledSubtle;
    outRgb = mix(outRgb, ledTint, aLed / max(outA + aLed * (1.0 - outA), 1e-4));
    outA = outA + aLed * (1.0 - outA);
  }

  float dotAlpha = colorDotMask * clamp(totalEnergy * 0.92, 0.0, 0.88);
  if (dotAlpha > 0.001) {
    float newA = dotAlpha + outA * (1.0 - dotAlpha);
    outRgb = (dotColor * dotAlpha + outRgb * outA * (1.0 - dotAlpha)) / max(newA, 1e-4);
    outA = newA;
  }

  // Exact rounded card clip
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
      'uBgColor',
      'uRadius',
      'uCellSize',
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
    gl.uniform1f(this.uniforms.uPalette, state.palette === 'prism' ? 1.0 : 0.0);
    gl.uniform3f(
      this.uniforms.uBgColor,
      state.bgColor[0],
      state.bgColor[1],
      state.bgColor[2]
    );
    gl.uniform1f(this.uniforms.uRadius, state.borderRadius);
    gl.uniform1f(this.uniforms.uCellSize, state.cellSize);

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
