export const FULLSCREEN_TRIANGLE_VERT = `#version 300 es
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

export interface FullscreenQuadOptions {
  fragmentSource: string;
  vertexSource?: string;
  uniforms: readonly string[];
  maxDpr?: number;
  label?: string;
}

export interface FullscreenQuadDrawContext {
  gl: WebGL2RenderingContext;
  uniforms: Record<string, WebGLUniformLocation | null>;
  width: number;
  height: number;
  cssWidth: number;
  cssHeight: number;
  dpr: number;
}

/**
 * Shared WebGL2 fullscreen-triangle shader runner with DPR scaling and uniform caching.
 */
export class FullscreenQuadRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uniformMap: Record<string, WebGLUniformLocation | null> = {};
  private cssWidth = 0;
  private cssHeight = 0;
  private dpr = 1;
  private maxDpr: number;
  private label: string;

  constructor(canvas: HTMLCanvasElement, options: FullscreenQuadOptions) {
    this.canvas = canvas;
    this.maxDpr = options.maxDpr ?? 2;
    this.label = options.label ?? 'dentry-lab';
    this.init(
      options.vertexSource ?? FULLSCREEN_TRIANGLE_VERT,
      options.fragmentSource,
      options.uniforms
    );
  }

  private init(vertexSrc: string, fragmentSrc: string, uniformNames: readonly string[]): void {
    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      console.warn(`[${this.label}] WebGL2 unavailable; falling back to no-op canvas.`);
      return;
    }

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, vertexSrc);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, fragmentSrc);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(`[${this.label}] Shader link failed:`, gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    this.gl = gl;
    this.program = program;
    this.vao = gl.createVertexArray();

    for (const name of uniformNames) {
      this.uniformMap[name] = gl.getUniformLocation(program, name);
    }

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
  }

  private compileShader(
    gl: WebGL2RenderingContext,
    type: number,
    src: string
  ): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(`[${this.label}] Shader compile error:`, gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  public isReady(): boolean {
    return this.gl !== null && this.program !== null;
  }

  public resize(
    width: number,
    height: number,
    dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  ): void {
    const clampedDpr = Math.min(Math.max(dpr, 1), this.maxDpr);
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

  public draw(bindUniforms: (ctx: FullscreenQuadDrawContext) => void): void {
    const gl = this.gl;
    const program = this.program;
    if (!gl || !program) return;

    gl.useProgram(program);
    gl.bindVertexArray(this.vao);

    bindUniforms({
      gl,
      uniforms: this.uniformMap,
      width: this.canvas.width,
      height: this.canvas.height,
      cssWidth: this.cssWidth,
      cssHeight: this.cssHeight,
      dpr: this.dpr,
    });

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
    this.uniformMap = {};
  }
}

/**
 * Observes element size changes via ResizeObserver with SSR safety.
 */
export function observeElementSize(
  element: Element,
  onResize: () => void
): () => void {
  if (typeof ResizeObserver === 'undefined') {
    return () => {};
  }
  const observer = new ResizeObserver(() => onResize());
  observer.observe(element);
  return () => observer.disconnect();
}
