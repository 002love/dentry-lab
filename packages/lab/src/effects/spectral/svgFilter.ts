import {
  createColorMatrix,
  createDisplacementMap,
  createHiddenSvgFilterHost,
  createSvgElement,
  SVG_NS,
  XLINK_NS,
  type SvgFilterHost,
} from '../../engine/index.js';
import type { SpectralWaveGeometry } from './shader.js';
import type { SpectralOrigin } from './types.js';

/**
 * Shared baked displacement map layout constants so the SVG liquid-glass refraction
 * aligns tightly with the deep arched WebGL2 spectral dome.
 */
export const WAVE_ARCH_UNITS = 0.72;
export const WAVE_PAD_UNITS = 0.3;
/** Total vertical (or horizontal for 'left') box span in bandWidth units */
export const WAVE_BOX_UNITS = 3.2 + WAVE_ARCH_UNITS + 2 * WAVE_PAD_UNITS;
/** Radial ring normalized radius inside the square 'center' map */
export const RING_RADIUS_FRAC = 0.34;
/** Radial ring band half-width in normalized map units */
export const RING_BAND_FRAC = 0.14;

const mapCache = new Map<SpectralOrigin, string>();

function encode(v: number): number {
  return Math.round(128 + Math.max(-1, Math.min(1, v)) * 127);
}

/**
 * Smooth C1 liquid-glass lens profile:
 * - `slope` is the derivative of a convex dome h(u) = exp(-u^2 / 0.65), creating
 *   genuine pinch-in ahead of the crest and liquid magnification across the ridge.
 * - `crest` is the symmetric wave bell used for centripetal pull & crisp RGB split.
 * Strictly zero outside |u| >= 1.55 so DOM away from the wave stays 100% sharp.
 */
function liquidLensProfile(u: number): { crest: number; slope: number } {
  const au = Math.abs(u);
  if (au >= 1.6) return { crest: 0, slope: 0 };
  const fade = 1 - Math.max(0, (au - 1.15) / 0.45);
  const smoothFade = fade * fade * (3 - 2 * fade);
  const crest = Math.exp(-(u * u) / 0.58) * smoothFade;
  // Convex liquid-lens slope (normalized peak ~1.0)
  const slope = -1.65 * u * Math.exp(-(u * u) / 0.68) * smoothFade;
  return { crest, slope };
}

/**
 * Pre-bakes a cached liquid-glass wave displacement map PNG per origin.
 *
 * R = horizontal displacement around 128 (neutral)
 * G = vertical displacement around 128 (neutral)
 * B = 0, A = 255
 */
function getWaveMapDataUrl(origin: SpectralOrigin): string {
  const cached = mapCache.get(origin);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const isHorizontal = origin === 'left';
  const isRadial = origin === 'center';
  const w = isRadial ? 208 : isHorizontal ? 184 : 256;
  const h = isRadial ? 208 : isHorizontal ? 256 : 184;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y++) {
    const ny = (y + 0.5) / h;
    for (let x = 0; x < w; x++) {
      const nx = (x + 0.5) / w;
      let dx = 0;
      let dy = 0;

      if (origin === 'bottom' || origin === 'top') {
        const xn = nx * 2 - 1;
        const ripple =
          Math.sin(xn * 2.5 + 0.6) * 0.14 + Math.sin(xn * 4.8 - 0.8) * 0.06;
        const archOffset = WAVE_ARCH_UNITS * xn * xn + ripple;
        const yU = ny * WAVE_BOX_UNITS;
        const apexU =
          origin === 'bottom'
            ? WAVE_PAD_UNITS + 1.6
            : WAVE_BOX_UNITS - (WAVE_PAD_UNITS + 1.6);
        const signedS =
          origin === 'bottom'
            ? apexU + archOffset - yU
            : yU - (apexU - archOffset);

        const { crest, slope } = liquidLensProfile(signedS);
        const dirY = origin === 'bottom' ? -1 : 1;
        // Centripetal dome pull (gathers outer text toward the arch center) + convex lens bend
        const domeSlopeX = 0.52 * xn;
        const endFade = Math.min(1, Math.min(nx, 1 - nx) / 0.03);
        dx = (slope * domeSlopeX + crest * (0.36 + 0.32 * xn)) * endFade;
        dy = (slope * 0.85 * dirY + crest * 0.42 * dirY) * endFade;
      } else if (origin === 'left') {
        const yn = ny * 2 - 1;
        const ripple =
          Math.sin(yn * 2.6 + 0.5) * 0.14 + Math.sin(yn * 4.9 - 0.9) * 0.06;
        const archOffset = WAVE_ARCH_UNITS * yn * yn + ripple;
        const xU = nx * WAVE_BOX_UNITS;
        const apexU = WAVE_BOX_UNITS - (WAVE_PAD_UNITS + 1.6);
        const signedS = xU - (apexU - archOffset);

        const { crest, slope } = liquidLensProfile(signedS);
        const domeSlopeY = 0.48 * yn;
        const endFade = Math.min(1, Math.min(ny, 1 - ny) / 0.03);
        dx = (slope * 0.88 + crest * 0.46) * endFade;
        dy = (slope * domeSlopeY + crest * (0.24 + 0.28 * yn)) * endFade;
      } else {
        // Center radial liquid ring: pulls inward before crest, magnifies across crest
        const ox = nx - 0.5;
        const oy = ny - 0.5;
        const dist = Math.hypot(ox, oy);
        if (dist > 1e-4) {
          const angle = Math.atan2(oy, ox);
          const ripple =
            (Math.sin(angle * 3.0 + 0.4) * 0.42 + Math.cos(angle * 2.0 - 0.5) * 0.28) *
            RING_BAND_FRAC *
            0.22;
          const u = (dist - (RING_RADIUS_FRAC + ripple)) / RING_BAND_FRAC;
          const { crest, slope } = liquidLensProfile(u);
          const rx = ox / dist;
          const ry = oy / dist;
          const mag = slope * 0.88 + crest * 0.36;
          const edgeFade = Math.min(1, Math.max(0, (0.49 - dist) / 0.05));
          dx = rx * mag * edgeFade;
          dy = ry * mag * edgeFade;
        }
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
  mapCache.set(origin, url);
  return url;
}

/** Pre-bakes and caches a wave displacement map ahead of time so frame #1 never stalls. */
export function prebakeSpectralWaveMap(origin: SpectralOrigin): void {
  getWaveMapDataUrl(origin);
}

interface FilterVariant {
  filter: SVGFilterElement;
  id: string;
  feImage: SVGFEImageElement;
  feOffset: SVGFEOffsetElement;
  dispMaps: SVGFEDisplacementMapElement[];
  origin: SpectralOrigin | null;
  last: Record<string, string>;
}

export interface SpectralFilterFrame {
  wave: SpectralWaveGeometry;
  cardWidth: number;
  cardHeight: number;
  /** Signed liquid-glass refraction scale in px (negative = pinch/gather, positive = bloom/magnify) */
  refractPx: number;
  /** Independent RGB chromatic split delta in px */
  dispersionPx: number;
  /** Whether RGB dispersion mode is enabled for this transition (keeps filter id stable) */
  useRgb: boolean;
}

/**
 * Live-DOM liquid-glass dome refraction + crisp R/G/B chromatic aberration along the wave crest.
 *
 * Uses two lazily instantiated SVG filter variants (mono / rgb) with:
 * - Strict 100% subregion clamping on `waveMap` so downstream passes never inflate beyond card bounds.
 * - Fixed-size `feImage` + `feOffset` for directional sweeps so browsers cache the scaled bitmap.
 * - Attribute diffing so unchanged DOM attributes never trigger redundant filter rebuilds.
 */
export class SvgSpectralWaveFilter {
  private host: SvgFilterHost;
  private baseId: string;
  private variants = new Map<'mono' | 'rgb', FilterVariant>();
  private offsetX = 0;
  private offsetY = 0;
  private contentWidth = 0;
  private contentHeight = 0;

  constructor(id = `sw-wave-filter-${Math.random().toString(36).slice(2, 8)}`) {
    this.baseId = id;
    this.host = createHiddenSvgFilterHost(`${id}-rgb`);
    const v = this.buildVariant(this.host.filter, `${id}-rgb`, true);
    this.variants.set('rgb', v);
  }

  /** Card -> content wrapper bleed offset in CSS px */
  public setContentOffset(offsetX: number, offsetY: number): void {
    this.offsetX = offsetX;
    this.offsetY = offsetY;
  }

  /** Card -> content wrapper bleed offset and content wrapper size in CSS px */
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

  private getVariant(rgb: boolean): FilterVariant {
    const key = rgb ? 'rgb' : 'mono';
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
    const v = this.buildVariant(filter, id, rgb);
    this.variants.set(key, v);
    return v;
  }

  private buildVariant(
    filter: SVGFilterElement,
    id: string,
    rgb: boolean
  ): FilterVariant {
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
      result: 'waveImg',
    });
    const feOffset = createSvgElement('feOffset', {
      in: 'waveImg',
      dx: '0',
      dy: '0',
      result: 'waveShifted',
    });
    const feCompMap = createSvgElement('feComposite', {
      in: 'waveShifted',
      in2: 'neutral',
      operator: 'over',
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      result: 'waveMap',
    });
    filter.append(feFlood, feImage, feOffset, feCompMap);

    const dispMaps: SVGFEDisplacementMapElement[] = [];

    if (rgb) {
      const matR = createColorMatrix('1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'srcR');
      const matG = createColorMatrix('0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'srcG');
      const matB = createColorMatrix('0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'srcB');
      const dR = createDisplacementMap('srcR', 'waveMap', 'dR', 'R', 'G', 0);
      const dG = createDisplacementMap('srcG', 'waveMap', 'dG', 'R', 'G', 0);
      const dB = createDisplacementMap('srcB', 'waveMap', 'dB', 'R', 'G', 0);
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
        result: 'waveOut',
      });
      filter.append(matR, matG, matB, dR, dG, dB, blendRG, blendRGB);
      dispMaps.push(dR, dG, dB);
    } else {
      const d = createDisplacementMap('SourceGraphic', 'waveMap', 'waveOut', 'R', 'G', 0);
      filter.append(d);
      dispMaps.push(d);
    }

    return {
      filter,
      id,
      feImage,
      feOffset,
      dispMaps,
      origin: null,
      last: {},
    };
  }

  /**
   * Updates the active filter variant for this frame and returns its DOM id,
   * or `null` if the active wave band lies completely outside the content bounds.
   */
  public update(frame: SpectralFilterFrame): string | null {
    const rgb = frame.useRgb;
    const v = this.getVariant(rgb);
    const wave = frame.wave;

    if (v.origin !== wave.origin) {
      const url = getWaveMapDataUrl(wave.origin);
      v.feImage.setAttribute('href', url);
      v.feImage.setAttributeNS(XLINK_NS, 'xlink:href', url);
      v.origin = wave.origin;
    }

    const bw = Math.max(12, wave.bandWidth);
    const contentW =
      this.contentWidth > 0 ? this.contentWidth : frame.cardWidth + Math.max(0, this.offsetX * 2);
    const contentH =
      this.contentHeight > 0 ? this.contentHeight : frame.cardHeight + Math.max(0, this.offsetY * 2);

    let x = 0;
    let y = 0;
    let boxW = frame.cardWidth;
    let boxH = frame.cardHeight;

    const padTrim = Math.max(0, (WAVE_PAD_UNITS - 0.05) * bw);
    let activeX = 0;
    let activeY = 0;
    let activeW = contentW;
    let activeH = contentH;

    if (wave.origin === 'bottom') {
      boxW = frame.cardWidth;
      boxH = WAVE_BOX_UNITS * bw;
      x = 0;
      y = wave.cy - (WAVE_PAD_UNITS + 1.6) * bw;
      activeX = x + this.offsetX;
      activeY = y + this.offsetY + padTrim;
      activeW = boxW;
      activeH = Math.max(0, boxH - padTrim * 2);
    } else if (wave.origin === 'top') {
      boxW = frame.cardWidth;
      boxH = WAVE_BOX_UNITS * bw;
      x = 0;
      y = wave.cy - (WAVE_BOX_UNITS - (WAVE_PAD_UNITS + 1.6)) * bw;
      activeX = x + this.offsetX;
      activeY = y + this.offsetY + padTrim;
      activeW = boxW;
      activeH = Math.max(0, boxH - padTrim * 2);
    } else if (wave.origin === 'left') {
      boxW = WAVE_BOX_UNITS * bw;
      boxH = frame.cardHeight;
      x = wave.cx - (WAVE_BOX_UNITS - (WAVE_PAD_UNITS + 1.6)) * bw;
      y = 0;
      activeX = x + this.offsetX + padTrim;
      activeY = y + this.offsetY;
      activeW = Math.max(0, boxW - padTrim * 2);
      activeH = boxH;
    } else {
      const r = Math.max(18, wave.radius);
      const side = r / RING_RADIUS_FRAC;
      boxW = side;
      boxH = side;
      x = wave.cx - side * 0.5;
      y = wave.cy - side * 0.5;
      activeX = x + this.offsetX;
      activeY = y + this.offsetY;
      activeW = side;
      activeH = side;
    }

    // Disable filter completely whenever the active band is outside the card bounds
    if (
      activeX + activeW <= 0 ||
      activeX >= contentW ||
      activeY + activeH <= 0 ||
      activeY >= contentH
    ) {
      return null;
    }

    // For directional sweeps, keep feImage at fixed (0, 0, boxW, boxH) and move via feOffset
    // so the browser caches the scaled displacement bitmap across frames.
    if (wave.origin === 'center') {
      this.setAttr(v, v.feImage, 'ix', 'x', (x + this.offsetX).toFixed(1));
      this.setAttr(v, v.feImage, 'iy', 'y', (y + this.offsetY).toFixed(1));
      this.setAttr(v, v.feImage, 'iw', 'width', Math.max(1, boxW).toFixed(1));
      this.setAttr(v, v.feImage, 'ih', 'height', Math.max(1, boxH).toFixed(1));
      this.setAttr(v, v.feOffset, 'odx', 'dx', '0');
      this.setAttr(v, v.feOffset, 'ody', 'dy', '0');
    } else {
      this.setAttr(v, v.feImage, 'ix', 'x', '0');
      this.setAttr(v, v.feImage, 'iy', 'y', '0');
      this.setAttr(v, v.feImage, 'iw', 'width', Math.max(1, boxW).toFixed(1));
      this.setAttr(v, v.feImage, 'ih', 'height', Math.max(1, boxH).toFixed(1));
      this.setAttr(v, v.feOffset, 'odx', 'dx', (x + this.offsetX).toFixed(1));
      this.setAttr(v, v.feOffset, 'ody', 'dy', (y + this.offsetY).toFixed(1));
    }

    const rPx = frame.refractPx;
    if (rgb) {
      const dPx = frame.dispersionPx;
      this.setAttr(v, v.dispMaps[0], 's0', 'scale', (rPx + dPx).toFixed(1));
      this.setAttr(v, v.dispMaps[1], 's1', 'scale', rPx.toFixed(1));
      this.setAttr(v, v.dispMaps[2], 's2', 'scale', (rPx - dPx).toFixed(1));
    } else {
      this.setAttr(v, v.dispMaps[0], 's0', 'scale', rPx.toFixed(1));
    }

    return v.id;
  }

  public destroy(): void {
    this.variants.clear();
    this.host.destroy();
  }
}
