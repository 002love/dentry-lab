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
  /** Optional callback invoked when the underlying WebGL2 context is lost. */
  onContextLost?: () => void;
  /** Optional callback invoked when the underlying WebGL2 context is restored. */
  onContextRestored?: () => void;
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

interface CachedProgram {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

/**
 * Checks whether WebGL2 is potentially available in the current environment (SSR-safe).
 */
export function isWebGL2Supported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof WebGL2RenderingContext !== 'undefined'
  );
}

/** Canvases at least this large (both sides, device px) may take Firefox's accelerated Canvas2D path. */
const ACCELERATED_CANVAS_MIN_PX = 128;
/** Upper bound of per-canvas readback probes (keeps browsers' readback heuristics quiet). */
const MAX_TARGET_SWAP_PROBES = 3;

const WEBGL2_CONTEXT_ATTRS: WebGLContextAttributes = {
  alpha: true,
  antialias: false,
  depth: false,
  stencil: false,
  premultipliedAlpha: true,
  powerPreference: 'high-performance',
};

/**
 * Cap on direct WebGL2 contexts held simultaneously across a page so we stay comfortably
 * under browser limits (8 on iOS Safari / WebKit, 16 on desktop Chromium/Firefox) while
 * leaving headroom for the 1 shared fallback context and any user canvases.
 */
function getMaxDirectContexts(): number {
  if (typeof navigator === 'undefined') return 6;
  const ua = navigator.userAgent || '';
  const isAppleWebKit =
    /iP(hone|ad|od)/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
    (/Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox|FxiOS/.test(ua));
  return isAppleWebKit ? 4 : 6;
}

function compileWebGLShader(
  gl: WebGL2RenderingContext,
  type: number,
  src: string,
  label: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(`[${label}] Shader compile error:`, gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function getOrCreateCachedProgram(
  gl: WebGL2RenderingContext,
  programs: Map<string, CachedProgram>,
  vertexSrc: string,
  fragmentSrc: string,
  uniformNames: readonly string[],
  label: string
): CachedProgram | null {
  const key = `${vertexSrc}\0${fragmentSrc}`;
  const existing = programs.get(key);
  if (existing) {
    for (const name of uniformNames) {
      if (!(name in existing.uniforms)) {
        existing.uniforms[name] = gl.getUniformLocation(existing.program, name);
      }
    }
    return existing;
  }

  const vs = compileWebGLShader(gl, gl.VERTEX_SHADER, vertexSrc, label);
  const fs = compileWebGLShader(gl, gl.FRAGMENT_SHADER, fragmentSrc, label);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(`[${label}] Shader link failed:`, gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.deleteShader(vs);
  gl.deleteShader(fs);

  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  for (const name of uniformNames) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }

  const cached: CachedProgram = { program, uniforms };
  programs.set(key, cached);
  return cached;
}

interface ContextListener {
  onLost?: () => void;
  onRestored?: () => void;
}

/**
 * Direct WebGL2 context bound to a single visible effect canvas.
 * Eliminates the per-frame `ctx2d.drawImage(webglCanvas)` GPU stall / readback.
 */
class DirectWebGL2Slot {
  public readonly canvas: HTMLCanvasElement;
  public readonly gl: WebGL2RenderingContext;
  public vao: WebGLVertexArrayObject | null = null;
  public readonly programs = new Map<string, CachedProgram>();
  public contextLost = false;
  public refCount = 0;
  public releaseTimer: ReturnType<typeof setTimeout> | null = null;
  public disposed = false;
  private listeners = new Set<ContextListener>();

  constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    this.initGlState();
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
  }

  private initGlState(): void {
    this.vao = this.gl.createVertexArray();
    this.gl.disable(this.gl.DEPTH_TEST);
    this.gl.disable(this.gl.BLEND);
    this.gl.enable(this.gl.SCISSOR_TEST);
  }

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.programs.clear();
    this.vao = null;
    for (const listener of this.listeners) {
      listener.onLost?.();
    }
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.programs.clear();
    this.initGlState();
    for (const listener of this.listeners) {
      listener.onRestored?.();
    }
  };

  public subscribe(listener: ContextListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getOrCreateProgram(
    vertexSrc: string,
    fragmentSrc: string,
    uniformNames: readonly string[],
    label: string
  ): CachedProgram | null {
    return getOrCreateCachedProgram(
      this.gl,
      this.programs,
      vertexSrc,
      fragmentSrc,
      uniformNames,
      label
    );
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.releaseTimer !== null) {
      clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.listeners.clear();
    if (!this.contextLost) {
      for (const cached of this.programs.values()) {
        this.gl.deleteProgram(cached.program);
      }
      if (this.vao) {
        this.gl.deleteVertexArray(this.vao);
      }
      this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.programs.clear();
    this.vao = null;
  }
}

const directSlotsByCanvas = new WeakMap<HTMLCanvasElement, DirectWebGL2Slot>();
const activeDirectSlots = new Set<DirectWebGL2Slot>();

function disposeDirectSlot(slot: DirectWebGL2Slot): void {
  if (slot.disposed) return;
  activeDirectSlots.delete(slot);
  if (directSlotsByCanvas.get(slot.canvas) === slot) {
    directSlotsByCanvas.delete(slot.canvas);
  }
  slot.dispose();
}

function acquireDirectSlot(canvas: HTMLCanvasElement): DirectWebGL2Slot | null {
  const existing = directSlotsByCanvas.get(canvas);
  if (existing && !existing.disposed) {
    if (existing.releaseTimer !== null) {
      clearTimeout(existing.releaseTimer);
      existing.releaseTimer = null;
    }
    existing.refCount++;
    return existing;
  }

  const maxSlots = getMaxDirectContexts();
  if (activeDirectSlots.size >= maxSlots) {
    // Reclaim any idle (refCount === 0) slot whose canvas was removed from the DOM
    for (const candidate of activeDirectSlots) {
      if (candidate.refCount <= 0 && !candidate.canvas.isConnected) {
        disposeDirectSlot(candidate);
        if (activeDirectSlots.size < maxSlots) break;
      }
    }
  }
  if (activeDirectSlots.size >= maxSlots) {
    return null;
  }

  const gl = canvas.getContext('webgl2', WEBGL2_CONTEXT_ATTRS);
  if (!gl) return null;

  const slot = new DirectWebGL2Slot(canvas, gl);
  slot.refCount = 1;
  directSlotsByCanvas.set(canvas, slot);
  activeDirectSlots.add(slot);
  return slot;
}

function releaseDirectSlot(slot: DirectWebGL2Slot): void {
  slot.refCount = Math.max(0, slot.refCount - 1);
  if (slot.refCount > 0 || slot.disposed) return;

  // Defer disposal by a macrotask so React StrictMode unmount->remount on the same
  // <canvas> reuses the live WebGL2 context instead of losing it.
  if (slot.releaseTimer !== null) {
    clearTimeout(slot.releaseTimer);
  }
  slot.releaseTimer = setTimeout(() => {
    slot.releaseTimer = null;
    if (slot.refCount <= 0 && !slot.canvas.isConnected) {
      disposeDirectSlot(slot);
    }
  }, 0);
}

/**
 * Wraps a fragment shader so its output is written as `.bgra`, cancelling a red/blue channel
 * swap introduced downstream by `drawImage(webglCanvas)`. Returns null if the shader layout
 * (single `out vec4` + `void main()`) cannot be safely rewritten.
 */
function createChannelSwappedFragmentSource(src: string): string | null {
  const outMatch = src.match(/\bout\s+(?:(?:highp|mediump|lowp)\s+)?vec4\s+(\w+)\s*;/);
  const mainPattern = /\bvoid\s+main\s*\(\s*(?:void\s*)?\)/g;
  const mainCount = (src.match(mainPattern) ?? []).length;
  if (!outMatch || mainCount !== 1) return null;
  const outName = outMatch[1];
  return (
    src.replace(mainPattern, 'void labMainUnswapped()') +
    `\nvoid main() {\n  labMainUnswapped();\n  ${outName} = ${outName}.bgra;\n}\n`
  );
}

/**
 * Single shared offscreen WebGL2 context pool used by all FullscreenQuadRenderer instances.
 *
 * Avoids the browser 8–16 WebGL context limit so pages with 20+ animated cards share
 * one lazily initialized WebGL2 context and one compiled shader program per effect.
 */
class SharedWebGL2Pool {
  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private programs = new Map<string, CachedProgram>();
  private contextLost = false;
  private initFailed = false;
  private warnedUnavailable = false;
  private drawImageSwapBug: boolean | null = null;
  private listeners = new Set<{
    onLost?: () => void;
    onRestored?: () => void;
  }>();

  public isAvailable(): boolean {
    if (this.initFailed || this.contextLost) return false;
    if (this.gl) return true;
    return isWebGL2Supported();
  }

  public isContextLost(): boolean {
    return this.contextLost;
  }

  public subscribe(listener: {
    onLost?: () => void;
    onRestored?: () => void;
  }): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public ensureContext(label: string): WebGL2RenderingContext | null {
    if (this.contextLost || this.initFailed) return null;
    if (this.gl) return this.gl;

    if (!isWebGL2Supported()) {
      this.initFailed = true;
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    const gl = canvas.getContext('webgl2', WEBGL2_CONTEXT_ATTRS);

    if (!gl) {
      canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
      this.initFailed = true;
      if (!this.warnedUnavailable) {
        this.warnedUnavailable = true;
        console.warn(`[${label}] WebGL2 unavailable; falling back gracefully.`);
      }
      return null;
    }

    this.canvas = canvas;
    this.gl = gl;
    this.initGlState(gl);
    return gl;
  }

  private initGlState(gl: WebGL2RenderingContext): void {
    this.vao = gl.createVertexArray();
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
  }

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.programs.clear();
    this.vao = null;
    for (const listener of this.listeners) {
      listener.onLost?.();
    }
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.programs.clear();
    if (this.gl) {
      this.initGlState(this.gl);
    }
    for (const listener of this.listeners) {
      listener.onRestored?.();
    }
  };

  public ensureSize(pxW: number, pxH: number): void {
    const canvas = this.canvas;
    if (!canvas) return;
    const nextW = Math.max(canvas.width, pxW);
    const nextH = Math.max(canvas.height, pxH);
    if (nextW !== canvas.width || nextH !== canvas.height) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
  }

  public getCanvas(): HTMLCanvasElement | null {
    return this.canvas;
  }

  /**
   * Copies one known pure-red WebGL pixel into `ctx2d` at (0, 0) and reports whether it
   * arrives with red/blue swapped. Restores the probed 2D pixel afterwards.
   */
  private probeSwap(gl: WebGL2RenderingContext, ctx2d: CanvasRenderingContext2D): boolean {
    const glCanvas = this.canvas;
    if (!glCanvas) return false;
    try {
      gl.viewport(0, 0, 1, 1);
      gl.scissor(0, 0, 1, 1);
      gl.clearColor(1, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      ctx2d.clearRect(0, 0, 1, 1);
      // WebGL (0, 0) is bottom-left; 2D drawImage source y is top-left
      ctx2d.drawImage(glCanvas, 0, glCanvas.height - 1, 1, 1, 0, 0, 1, 1);
      const px = ctx2d.getImageData(0, 0, 1, 1).data;
      ctx2d.clearRect(0, 0, 1, 1);
      return px[2] > 127 && px[0] < 128;
    } catch {
      return false;
    }
  }

  /**
   * One-time page-level check on a throwaway canvas: does `drawImage(webglCanvas)` into an
   * accelerated 2D canvas swap red/blue (seen in Firefox's accelerated Canvas2D)? Unaffected
   * browsers never read back from any effect canvas.
   */
  public hasDrawImageSwapBug(gl: WebGL2RenderingContext): boolean {
    if (this.drawImageSwapBug !== null) return this.drawImageSwapBug;
    this.drawImageSwapBug = false;
    if (typeof document === 'undefined') return false;
    const probe = document.createElement('canvas');
    probe.width = ACCELERATED_CANVAS_MIN_PX * 2;
    probe.height = ACCELERATED_CANVAS_MIN_PX * 2;
    const ctx2d = probe.getContext('2d');
    if (!ctx2d) return false;
    this.ensureSize(1, 1);
    this.drawImageSwapBug = this.probeSwap(gl, ctx2d);
    return this.drawImageSwapBug;
  }

  /** Probes a specific effect canvas (only called when the page-level bug is present). */
  public probeTargetSwap(gl: WebGL2RenderingContext, ctx2d: CanvasRenderingContext2D): boolean {
    return this.probeSwap(gl, ctx2d);
  }

  public getVao(): WebGLVertexArrayObject | null {
    return this.vao;
  }

  public getOrCreateProgram(
    gl: WebGL2RenderingContext,
    vertexSrc: string,
    fragmentSrc: string,
    uniformNames: readonly string[],
    label: string
  ): CachedProgram | null {
    return getOrCreateCachedProgram(gl, this.programs, vertexSrc, fragmentSrc, uniformNames, label);
  }
}

let sharedPool: SharedWebGL2Pool | null = null;

function getSharedPool(): SharedWebGL2Pool {
  if (!sharedPool) {
    sharedPool = new SharedWebGL2Pool();
  }
  return sharedPool;
}

/**
 * WebGL2 fullscreen-triangle shader runner with DPR scaling, uniform caching,
 * zero-copy direct WebGL2 rendering (up to a safe context cap), automatic fallback
 * to a shared offscreen WebGL2 pool for 20+ card pages, and context-loss recovery.
 */
export class FullscreenQuadRenderer {
  private canvas: HTMLCanvasElement;
  private mode: 'uninitialized' | 'direct' | 'shared' = 'uninitialized';
  private directSlot: DirectWebGL2Slot | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private vertexSrc: string;
  private fragmentSrc: string;
  private uniformNames: readonly string[];
  private cssWidth = 0;
  private cssHeight = 0;
  private pxWidth = 1;
  private pxHeight = 1;
  private dpr = 1;
  private maxDpr: number;
  private label: string;
  private shaderFailed = false;
  private destroyed = false;
  private contextListener: ContextListener;
  private unsubscribeContext: (() => void) | null = null;
  /** Lazily built `.bgra` output variant (null = shader layout not rewritable) */
  private swappedFragmentSrc: string | null | undefined = undefined;
  private swapRB = false;
  private swapProbeCount = 0;
  private probedLargeClass: boolean | null = null;

  constructor(canvas: HTMLCanvasElement, options: FullscreenQuadOptions) {
    this.canvas = canvas;
    this.vertexSrc = options.vertexSource ?? FULLSCREEN_TRIANGLE_VERT;
    this.fragmentSrc = options.fragmentSource;
    this.uniformNames = options.uniforms;
    this.maxDpr = options.maxDpr ?? 2;
    this.label = options.label ?? 'dentry-lab';
    this.contextListener = {
      onLost: options.onContextLost,
      onRestored: options.onContextRestored,
    };

    // If a live direct WebGL2 slot already exists on this canvas (e.g. React StrictMode
    // unmount -> remount), re-attach immediately so its deferred disposal is cancelled.
    const existing = directSlotsByCanvas.get(canvas);
    if (existing && !existing.disposed) {
      const slot = acquireDirectSlot(canvas);
      if (slot) {
        this.mode = 'direct';
        this.directSlot = slot;
        this.unsubscribeContext = slot.subscribe(this.contextListener);
      }
    }
  }

  private ensure2dContext(): CanvasRenderingContext2D | null {
    if (this.destroyed) return null;
    if (this.ctx2d) return this.ctx2d;
    this.ctx2d = this.canvas.getContext('2d');
    return this.ctx2d;
  }

  private getSwappedFragmentSource(): string | null {
    if (this.swappedFragmentSrc === undefined) {
      this.swappedFragmentSrc = createChannelSwappedFragmentSource(this.fragmentSrc);
    }
    return this.swappedFragmentSrc;
  }

  /**
   * Whether this canvas needs the `.bgra` output variant to cancel a red/blue swap in
   * `drawImage(webglCanvas)` (Firefox accelerated Canvas2D). Only probes the effect canvas
   * when the page-level check found the bug, and re-probes only if the canvas crosses the
   * accelerated-size threshold (bounded number of readbacks).
   */
  private resolveChannelSwap(
    pool: SharedWebGL2Pool,
    gl: WebGL2RenderingContext,
    ctx2d: CanvasRenderingContext2D
  ): boolean {
    if (!pool.hasDrawImageSwapBug(gl) || !this.getSwappedFragmentSource()) return false;
    const largeClass = Math.min(this.pxWidth, this.pxHeight) >= ACCELERATED_CANVAS_MIN_PX;
    if (this.probedLargeClass !== largeClass && this.swapProbeCount < MAX_TARGET_SWAP_PROBES) {
      this.swapRB = pool.probeTargetSwap(gl, ctx2d);
      this.swapProbeCount++;
      this.probedLargeClass = largeClass;
    }
    return this.swapRB;
  }

  private initMode(): boolean {
    if (this.mode !== 'uninitialized') return true;
    if (!isWebGL2Supported()) return false;

    const slot = acquireDirectSlot(this.canvas);
    if (slot) {
      this.mode = 'direct';
      this.directSlot = slot;
      this.unsubscribeContext = slot.subscribe(this.contextListener);
      return true;
    }

    this.mode = 'shared';
    this.unsubscribeContext = getSharedPool().subscribe(this.contextListener);
    return true;
  }

  /**
   * Lazily initializes a direct WebGL2 context (or falls back to the shared pool) and
   * compiles the shader program. Returns `true` when ready to draw.
   */
  public ensureReady(): boolean {
    if (this.destroyed || this.shaderFailed) return false;
    if (!this.initMode()) return false;

    if (this.mode === 'direct') {
      const slot = this.directSlot;
      if (!slot || slot.contextLost) return false;
      const cached = slot.getOrCreateProgram(
        this.vertexSrc,
        this.fragmentSrc,
        this.uniformNames,
        this.label
      );
      if (!cached) {
        this.shaderFailed = true;
        return false;
      }
      return true;
    }

    const pool = getSharedPool();
    const gl = pool.ensureContext(this.label);
    if (!gl) return false;
    const cached = pool.getOrCreateProgram(
      gl,
      this.vertexSrc,
      this.fragmentSrc,
      this.uniformNames,
      this.label
    );
    if (!cached) {
      this.shaderFailed = true;
      return false;
    }
    // Pre-compile the channel-swap variant up front where it may be needed (no first-frame hitch)
    if (pool.hasDrawImageSwapBug(gl)) {
      const swappedSrc = this.getSwappedFragmentSource();
      if (swappedSrc) {
        pool.getOrCreateProgram(gl, this.vertexSrc, swappedSrc, this.uniformNames, this.label);
      }
    }
    return this.ensure2dContext() !== null;
  }

  public isReady(): boolean {
    if (this.destroyed || this.shaderFailed) return false;
    if (this.mode === 'direct') {
      return this.directSlot !== null && !this.directSlot.contextLost;
    }
    if (this.mode === 'shared') {
      return getSharedPool().isAvailable();
    }
    return isWebGL2Supported();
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

    this.pxWidth = Math.max(1, Math.round(width * clampedDpr));
    this.pxHeight = Math.max(1, Math.round(height * clampedDpr));
    this.canvas.width = this.pxWidth;
    this.canvas.height = this.pxHeight;
  }

  public clear(): void {
    if (this.destroyed) return;
    if (this.mode === 'direct') {
      const slot = this.directSlot;
      if (slot && !slot.contextLost) {
        const gl = slot.gl;
        gl.viewport(0, 0, this.pxWidth, this.pxHeight);
        gl.scissor(0, 0, this.pxWidth, this.pxHeight);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      return;
    }
    if (this.ctx2d) {
      this.ctx2d.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  public draw(bindUniforms: (ctx: FullscreenQuadDrawContext) => void): void {
    if (this.destroyed || this.shaderFailed) return;
    if (this.mode === 'uninitialized' && !this.initMode()) return;

    const pxW = this.pxWidth;
    const pxH = this.pxHeight;

    if (this.mode === 'direct') {
      const slot = this.directSlot;
      if (!slot || slot.contextLost) return;
      const gl = slot.gl;
      const cached = slot.getOrCreateProgram(
        this.vertexSrc,
        this.fragmentSrc,
        this.uniformNames,
        this.label
      );
      if (!cached) {
        this.shaderFailed = true;
        return;
      }

      gl.viewport(0, 0, pxW, pxH);
      gl.scissor(0, 0, pxW, pxH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(cached.program);
      gl.bindVertexArray(slot.vao);

      bindUniforms({
        gl,
        uniforms: cached.uniforms,
        width: pxW,
        height: pxH,
        cssWidth: this.cssWidth,
        cssHeight: this.cssHeight,
        dpr: this.dpr,
      });

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }

    const pool = getSharedPool();
    if (pool.isContextLost()) return;

    const gl = pool.ensureContext(this.label);
    if (!gl) return;

    const ctx2d = this.ensure2dContext();
    const glCanvas = pool.getCanvas();
    if (!ctx2d || !glCanvas) return;

    pool.ensureSize(pxW, pxH);

    const swapRB = this.resolveChannelSwap(pool, gl, ctx2d);
    const swappedSrc = swapRB ? this.getSwappedFragmentSource() : null;
    let cached = swappedSrc
      ? pool.getOrCreateProgram(gl, this.vertexSrc, swappedSrc, this.uniformNames, this.label)
      : null;
    if (!cached) {
      cached = pool.getOrCreateProgram(
        gl,
        this.vertexSrc,
        this.fragmentSrc,
        this.uniformNames,
        this.label
      );
    }
    if (!cached) {
      this.shaderFailed = true;
      return;
    }

    gl.viewport(0, 0, pxW, pxH);
    gl.scissor(0, 0, pxW, pxH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(cached.program);
    gl.bindVertexArray(pool.getVao());

    bindUniforms({
      gl,
      uniforms: cached.uniforms,
      width: pxW,
      height: pxH,
      cssWidth: this.cssWidth,
      cssHeight: this.cssHeight,
      dpr: this.dpr,
    });

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // WebGL (0, 0) is bottom-left; 2D drawImage source y is top-left
    const srcY = glCanvas.height - pxH;
    ctx2d.clearRect(0, 0, pxW, pxH);
    ctx2d.drawImage(glCanvas, 0, srcY, pxW, pxH, 0, 0, pxW, pxH);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.clear();
    this.destroyed = true;
    this.unsubscribeContext?.();
    this.unsubscribeContext = null;
    if (this.directSlot) {
      releaseDirectSlot(this.directSlot);
      this.directSlot = null;
    }
    this.ctx2d = null;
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

/**
 * Observes whether an element intersects the viewport via IntersectionObserver (SSR-safe).
 */
export function observeElementVisibility(
  element: Element,
  onVisibilityChange: (isVisible: boolean) => void
): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    return () => {};
  }
  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[entries.length - 1];
      if (entry) {
        onVisibilityChange(entry.isIntersecting);
      }
    },
    { threshold: 0 }
  );
  observer.observe(element);
  return () => observer.disconnect();
}

/**
 * Observes document tab visibility via `visibilitychange` (SSR-safe).
 */
export function observeDocumentVisibility(
  onVisibilityChange: (isVisible: boolean) => void
): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }
  const handler = () => onVisibilityChange(!document.hidden);
  document.addEventListener('visibilitychange', handler);
  return () => document.removeEventListener('visibilitychange', handler);
}
