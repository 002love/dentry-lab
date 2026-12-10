import {
  createColorMatrix,
  createDisplacementMap,
  createHiddenSvgFilterHost,
  createSvgElement,
  SVG_NS,
  XLINK_NS,
  type SvgFilterHost,
} from '../../engine/index.js';
import type { PrismLensGeometry } from './shader.js';
import type { PrismShape } from './types.js';

/**
 * Baked map layout constants (shared with the controller so WebGL and SVG agree).
 *
 * bar:  square map, band along the box diagonal; band half-width = BAR_HALF_FRAC * boxSide
 * dome: wide map, arched band; box height = DOME_BOX_UNITS * halfWidth
 * orb:  square map, sphere radius = ORB_RADIUS_FRAC * boxSide
 */
export const BAR_HALF_FRAC = 0.085;
export const DOME_PAD_UNITS = 0.16;
export const DOME_ARCH_UNITS = 0.62;
export const DOME_BOX_UNITS = 2 + DOME_ARCH_UNITS + 2 * DOME_PAD_UNITS;
export const ORB_RADIUS_FRAC = 0.46;

/** Nominal box aspect (width / height) used to compute the dome map gradient */
const DOME_NOMINAL_ASPECT = 1.85;

/** Peak slope of the smooth dome h(u) = (1 - u^2)^2 -> |dh/du| max = 8 / (3 * sqrt(3)) */
const DOME_MAX_SLOPE = 8 / (3 * Math.sqrt(3));

/**
 * Normalized convex lens slope for the C1-smooth dome profile h(u) = (1 - u^2)^2.
 * Returns dh/du / max|dh/du| in [-1, 1]; exactly 0 at the crest and at the rim.
 */
function domeSlope(u: number): number {
  const au = Math.abs(u);
  if (au >= 1) return 0;
  return (-4 * u * (1 - u * u)) / DOME_MAX_SLOPE;
}

/** Soft glass presence (scales the frosted satin micro-scatter toward the rim) */
function glassMask(au: number): number {
  if (au >= 1) return 0;
  const t = Math.min(1, Math.max(0, (1 - au) / 0.16));
  return t * t * (3 - 2 * t);
}

const cache = new Map<string, string>();

/** Deterministic lattice hash in [-1, 1] (frosted satin micro-scatter) */
function texelNoise(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h & 0xffff) / 0xffff) * 2 - 1;
}

/**
 * Smooth value noise with a SATIN_CELL texel lattice: a soft satin ripple instead of
 * per-texel speckle (which reads as digital crunch on text once magnified).
 */
const SATIN_CELL = 2.5;
function satinNoise(x: number, y: number, seed: number): number {
  const fx = x / SATIN_CELL;
  const fy = y / SATIN_CELL;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  let tx = fx - ix;
  let ty = fy - iy;
  tx = tx * tx * (3 - 2 * tx);
  ty = ty * ty * (3 - 2 * ty);
  const a = texelNoise(ix + seed, iy);
  const b = texelNoise(ix + 1 + seed, iy);
  const c = texelNoise(ix + seed, iy + 1);
  const d = texelNoise(ix + 1 + seed, iy + 1);
  return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
}

function encode(v: number): number {
  return Math.round(128 + Math.max(-1, Math.min(1, v)) * 127);
}

/**
 * Bakes the displacement map once per shape (cached for the page lifetime).
 *
 * R / G = horizontal / vertical displacement encoded around 128 (neutral),
 * derived from the analytic derivative of the smooth lens dome, so every
 * channel samples toward the lens axis like a convex magnifier.
 * B = 0 (unused), A = 255 inside the box.
 */
function getLensMapDataUrl(shape: PrismShape, frosted: boolean): string {
  const key = `${shape}${frosted ? '-frosted' : ''}`;
  const cached = cache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const w = shape === 'dome' ? 384 : shape === 'bar' ? 384 : 256;
  const h = shape === 'dome' ? 208 : w;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const invSqrt2 = Math.SQRT1_2;

  for (let y = 0; y < h; y++) {
    const ny = (y + 0.5) / h;
    for (let x = 0; x < w; x++) {
      const nx = (x + 0.5) / w;
      let dx = 0;
      let dy = 0;
      let mask = 0;

      if (shape === 'bar') {
        // Band axis along (1, 1); sweep normal (1, -1) / sqrt(2) in DOM space (toward top-right)
        const v = ((nx - 0.5) - (ny - 0.5)) * invSqrt2;
        const u = v / BAR_HALF_FRAC;
        const n = domeSlope(u);
        dx = n * invSqrt2;
        dy = -n * invSqrt2;
        mask = glassMask(Math.abs(u));
      } else if (shape === 'dome') {
        // Units of the lens half width; box height = DOME_BOX_UNITS
        const yU = ny * DOME_BOX_UNITS;
        const xn = nx * 2 - 1;
        const halfWU = (DOME_BOX_UNITS * DOME_NOMINAL_ASPECT) / 2;
        const apex = DOME_PAD_UNITS + 1;
        const s = apex + DOME_ARCH_UNITS * xn * xn - yU;
        const slope = (2 * DOME_ARCH_UNITS * xn) / halfWU;
        const g = Math.sqrt(1 + slope * slope);
        const u = s / g;
        const n = domeSlope(u);
        // Unit normal toward increasing s (ahead / up): (slope, -1) / g
        dx = (n * slope) / g;
        dy = -n / g;
        // Fade horizontally at the very ends so the arch never pinches at the box border
        const endFade = Math.min(1, Math.min(nx, 1 - nx) / 0.02);
        dx *= endFade;
        dy *= endFade;
        mask = glassMask(Math.abs(u)) * endFade;
      } else {
        const ox = (nx - 0.5) / ORB_RADIUS_FRAC;
        const oy = (ny - 0.5) / ORB_RADIUS_FRAC;
        const r2 = ox * ox + oy * oy;
        if (r2 < 1) {
          // Radial slope of h(r) = (1 - r^2)^2 is -4 r (1 - r^2); times the unit radial vector
          // gives -4 (1 - r^2) * (ox, oy): smooth and cone-free at the sphere center.
          const k = (-4 * (1 - r2)) / DOME_MAX_SLOPE;
          dx = k * ox;
          dy = k * oy;
          mask = glassMask(Math.sqrt(r2));
        }
      }

      if (frosted && mask > 0) {
        // Satin: a fine smooth micro-ripple inside the glass, moving with the lens.
        // Free compared to a blur pass (no extra filter primitive at all).
        const j = 0.055 * mask;
        dx += satinNoise(x, y, 0) * j;
        dy += satinNoise(x, y, 7919) * j;
      }

      const idx = (y * w + x) * 4;
      data[idx] = encode(dx);
      data[idx + 1] = encode(dy);
      data[idx + 2] = 0;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

/** Bakes (and caches) a lens map ahead of time so the first animated frame never stalls. */
export function prebakePrismLensMap(shape: PrismShape, frosted = false): void {
  getLensMapDataUrl(shape, frosted);
}

interface FilterVariant {
  filter: SVGFilterElement;
  id: string;
  feImage: SVGFEImageElement;
  feOffset: SVGFEOffsetElement;
  dispMaps: SVGFEDisplacementMapElement[];
  blur: SVGFEGaussianBlurElement | null;
  mapKey: string | null;
  last: Record<string, string>;
}

export interface PrismFilterFrame {
  /** Lens geometry in card DOM px */
  lens: PrismLensGeometry;
  /** Card size in CSS px */
  cardWidth: number;
  cardHeight: number;
  /** Displacement scale in px (feDisplacementMap `scale`) */
  scale: number;
  /** Cauchy dispersion amount (0..2) */
  dispersion: number;
  /** Swap refocus micro-blur stdDeviation in px (0 disables) */
  lensBlur: number;
  /** Frosted satin micro-scatter baked into the lens map */
  frosted: boolean;
}

/**
 * Live DOM optical lens: feImage (baked convex slope map) composited over neutral gray,
 * then feDisplacementMap on all channels together (optionally split R/G/B with subtle
 * Cauchy dispersion), plus an optional single-pass refocus micro-blur around onSwap.
 *
 * Four lazily built variants (mono / rgb) x (sharp / blur) keep the per-frame filter
 * graph as small as possible, while fixed-size `feImage` + `feOffset` + attribute diffing
 * let browsers reuse the decoded/scaled lens bitmap across frames.
 */
export class SvgPrismLensFilter {
  private host: SvgFilterHost;
  private baseId: string;
  private variants = new Map<string, FilterVariant>();
  private activeKey: string | null = null;
  private offsetX = 0;
  private offsetY = 0;
  private contentWidth = 0;
  private contentHeight = 0;

  constructor(id = `op-lens-filter-${Math.random().toString(36).slice(2, 8)}`) {
    this.baseId = id;
    // The host filter element is reused as the "mono-sharp" variant
    this.host = createHiddenSvgFilterHost(`${id}-mono`);
    const v = this.buildVariant(this.host.filter, `${id}-mono`, false, false);
    this.variants.set('mono', v);
  }

  /** Card -> content coordinate offset (content wrapper bleed) in CSS px */
  public setContentOffset(offsetX: number, offsetY: number): void {
    this.offsetX = offsetX;
    this.offsetY = offsetY;
  }

  /** Card -> content coordinate offset and content wrapper size in CSS px */
  public setContentGeometry(
    offsetX: number,
    offsetY: number,
    contentWidth: number,
    contentHeight: number
  ): void {
    this.offsetX = offsetX;
    this.offsetY = offsetY;
    this.contentWidth = Math.max(0, contentWidth);
    this.contentHeight = Math.max(0, contentHeight);
  }

  private setAttr(v: FilterVariant, el: Element, key: string, attr: string, value: string): void {
    if (v.last[key] === value) return;
    el.setAttribute(attr, value);
    v.last[key] = value;
  }

  private variantKey(rgb: boolean, blur: boolean): string {
    return `${rgb ? 'rgb' : 'mono'}${blur ? '-blur' : ''}`;
  }

  private getVariant(rgb: boolean, blur: boolean): FilterVariant {
    const key = this.variantKey(rgb, blur);
    const existing = this.variants.get(key);
    if (existing) return existing;
    const id = `${this.baseId}-${key}`;
    const filter = document.createElementNS(SVG_NS, 'filter') as SVGFilterElement;
    filter.setAttribute('id', id);
    filter.setAttribute('x', '0%');
    filter.setAttribute('y', '0%');
    filter.setAttribute('width', '100%');
    filter.setAttribute('height', '100%');
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    this.host.defs.appendChild(filter);
    const v = this.buildVariant(filter, id, rgb, blur);
    this.variants.set(key, v);
    return v;
  }

  private buildVariant(
    filter: SVGFilterElement,
    id: string,
    rgb: boolean,
    blur: boolean
  ): FilterVariant {
    // Neutral (128,128) = zero displacement
    const feFlood = createSvgElement('feFlood', {
      'flood-color': 'rgb(128,128,0)',
      'flood-opacity': '1',
      result: 'neutral',
    });
    const feImage = createSvgElement('feImage', {
      x: '0',
      y: '0',
      width: '1',
      height: '1',
      preserveAspectRatio: 'none',
      result: 'lensImg',
    });
    const feOffset = createSvgElement('feOffset', {
      in: 'lensImg',
      dx: '0',
      dy: '0',
      result: 'lensShifted',
    });
    const feCompMap = createSvgElement('feComposite', {
      in: 'lensShifted',
      in2: 'neutral',
      operator: 'over',
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      result: 'lensMap',
    });
    filter.append(feFlood, feImage, feOffset, feCompMap);

    const dispMaps: SVGFEDisplacementMapElement[] = [];

    if (rgb) {
      // Coherent convex magnification on all three channels, with subtle Cauchy dispersion
      const matR = createColorMatrix('1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'srcR');
      const matG = createColorMatrix('0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'srcG');
      const matB = createColorMatrix('0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'srcB');
      const dR = createDisplacementMap('srcR', 'lensMap', 'dR', 'R', 'G', 0);
      const dG = createDisplacementMap('srcG', 'lensMap', 'dG', 'R', 'G', 0);
      const dB = createDisplacementMap('srcB', 'lensMap', 'dB', 'R', 'G', 0);
      const blendRG = createSvgElement('feBlend', {
        in: 'dR',
        in2: 'dG',
        mode: 'screen',
        result: 'dRG',
      });
      const blendRGB = createSvgElement('feBlend', {
        in: 'dRG',
        in2: 'dB',
        mode: 'screen',
        result: 'lensOut',
      });
      filter.append(matR, matG, matB, dR, dG, dB, blendRG, blendRGB);
      dispMaps.push(dR, dG, dB);
    } else {
      // Pure monochrome lens: a single displacement pass (fastest path, esp. Firefox)
      const d = createDisplacementMap('SourceGraphic', 'lensMap', 'lensOut', 'R', 'G', 0);
      filter.append(d);
      dispMaps.push(d);
    }

    let feBlur: SVGFEGaussianBlurElement | null = null;
    if (blur) {
      // One unmasked blur pass on the lens output: a brief whole-card refocus at the swap.
      feBlur = createSvgElement('feGaussianBlur', {
        in: 'lensOut',
        stdDeviation: '0',
        result: 'prismOut',
      });
      filter.append(feBlur);
    }

    return {
      filter,
      id,
      feImage,
      feOffset,
      dispMaps,
      blur: feBlur,
      mapKey: null,
      last: {},
    };
  }

  /**
   * Returns the filter id to apply for the given frame (and updates that variant),
   * or `null` if the lens is completely outside content bounds and no blur is active.
   */
  public update(frame: PrismFilterFrame): string | null {
    const rgb = frame.dispersion > 0.01;
    const blur = frame.lensBlur > 0.05;
    const v = this.getVariant(rgb, blur);
    this.activeKey = this.variantKey(rgb, blur);

    const lens = frame.lens;
    const mapKey = `${lens.shape}${frame.frosted ? '-frosted' : ''}`;
    if (v.mapKey !== mapKey) {
      const url = getLensMapDataUrl(lens.shape, frame.frosted);
      v.feImage.setAttribute('href', url);
      v.feImage.setAttributeNS(XLINK_NS, 'xlink:href', url);
      v.mapKey = mapKey;
    }

    const contentW =
      this.contentWidth > 0 ? this.contentWidth : frame.cardWidth + Math.max(0, this.offsetX * 2);
    const contentH =
      this.contentHeight > 0 ? this.contentHeight : frame.cardHeight + Math.max(0, this.offsetY * 2);

    let x = 0;
    let y = 0;
    let bw = 1;
    let bh = 1;
    const hw = Math.max(1, lens.halfWidth);

    if (lens.shape === 'bar') {
      const side = hw / BAR_HALF_FRAC;
      x = lens.cx - side / 2;
      y = lens.cy - side / 2;
      bw = side;
      bh = side;
    } else if (lens.shape === 'dome') {
      bw = frame.cardWidth;
      bh = DOME_BOX_UNITS * hw;
      x = 0;
      y = lens.cy - (DOME_PAD_UNITS + 1) * hw;
    } else {
      const side = hw / ORB_RADIUS_FRAC;
      x = lens.cx - side / 2;
      y = lens.cy - side / 2;
      bw = side;
      bh = side;
    }

    const activeX = x + this.offsetX;
    const activeY = y + this.offsetY;
    const offCard =
      activeX + bw <= 0 || activeX >= contentW || activeY + bh <= 0 || activeY >= contentH;

    if (offCard && !blur) {
      return null;
    }

    // Keep feImage anchored at (0, 0) with constant width/height and shift via feOffset so
    // browsers reuse the scaled bitmap cache across frames when lens size stays constant.
    this.setAttr(v, v.feImage, 'iw', 'width', Math.max(1, bw).toFixed(1));
    this.setAttr(v, v.feImage, 'ih', 'height', Math.max(1, bh).toFixed(1));
    this.setAttr(v, v.feOffset, 'odx', 'dx', activeX.toFixed(1));
    this.setAttr(v, v.feOffset, 'ody', 'dy', activeY.toFixed(1));

    const s = offCard ? 0 : frame.scale;
    if (rgb) {
      const d = Math.min(2, Math.max(0, frame.dispersion));
      this.setAttr(v, v.dispMaps[0], 's0', 'scale', (s * (1 + 0.14 * d)).toFixed(2));
      this.setAttr(v, v.dispMaps[1], 's1', 'scale', s.toFixed(2));
      this.setAttr(v, v.dispMaps[2], 's2', 'scale', (s * (1 - 0.14 * d)).toFixed(2));
    } else {
      this.setAttr(v, v.dispMaps[0], 's0', 'scale', s.toFixed(2));
    }

    if (v.blur) {
      this.setAttr(v, v.blur, 'bl', 'stdDeviation', Math.max(0, frame.lensBlur).toFixed(2));
    }

    return v.id;
  }

  public getActiveId(): string | null {
    if (!this.activeKey) return null;
    return this.variants.get(this.activeKey)?.id ?? null;
  }

  public destroy(): void {
    this.variants.clear();
    this.host.destroy();
  }
}
