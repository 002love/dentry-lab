import {
  createDisplacementMap,
  createHiddenSvgFilterHost,
  createSvgElement,
  XLINK_NS,
  type SvgFilterHost,
} from '../../engine/index.js';
import type { EmberOrigin } from './types.js';

let cachedBandHeatDataUrl: string | null = null;
let cachedRadialHeatDataUrl: string | null = null;

/**
 * Generates a 112x112 procedural thermal convection displacement map PNG.
 *
 * Models rising hot-air shimmer plumes (like summer heat above asphalt/coals):
 * - R channel: primary horizontal heat-wave shimmer (128 = 0)
 * - G channel: softer vertical buoyant distortion (128 = 0)
 * - A channel: smooth C-infinity Gaussian vertical & edge feathering into neutral rgb(128,128,128)
 */
function getBandHeatDisplacementDataUrl(width = 112, height = 112): string {
  if (cachedBandHeatDataUrl) return cachedBandHeatDataUrl;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const dv = (v - 0.5) / 0.24;
    const bandEnv = Math.exp(-(dv * dv));
    const edgeY = Math.min(1, y / 10) * Math.min(1, (height - 1 - y) / 10);

    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      const edgeX = Math.min(1, x / 8) * Math.min(1, (width - 1 - x) / 8);

      // Rising convective columns: multi-harmonic wavy thermal shimmer
      const plumeX =
        0.54 * Math.sin(u * Math.PI * 10.0 + v * Math.PI * 5.0) +
        0.30 * Math.cos(u * Math.PI * 18.0 - v * Math.PI * 7.5 + 1.1) +
        0.16 * Math.sin(u * Math.PI * 28.0 + v * Math.PI * 11.0 + 2.4);

      const plumeY =
        0.52 * Math.cos(u * Math.PI * 8.0 + v * Math.PI * 6.5 + 0.6) +
        0.32 * Math.sin(u * Math.PI * 16.0 - v * Math.PI * 9.0 + 1.9) +
        0.16 * Math.cos(u * Math.PI * 24.0 + v * Math.PI * 13.0);

      // Horizontal heat-haze distortion is stronger than vertical (authentic mirage waves)
      const nx = Math.max(-1, Math.min(1, plumeX * 0.96));
      const ny = Math.max(-1, Math.min(1, plumeY * 0.56));
      const alpha = Math.max(0, Math.min(1, bandEnv * edgeX * edgeY));

      const idx = (y * width + x) * 4;
      data[idx] = Math.round(128 + nx * 122);
      data[idx + 1] = Math.round(128 + ny * 122);
      data[idx + 2] = 128;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedBandHeatDataUrl = canvas.toDataURL('image/png');
  return cachedBandHeatDataUrl;
}

/**
 * Generates a 112x112 radial thermal shimmer ring PNG (ring centered at r = 0.36)
 * for center, corner, and custom-point burn fronts.
 */
function getRadialHeatDisplacementDataUrl(size = 112): string {
  if (cachedRadialHeatDataUrl) return cachedRadialHeatDataUrl;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const uy = y / (size - 1);
    const edgeY = Math.min(1, y / 8) * Math.min(1, (size - 1 - y) / 8);

    for (let x = 0; x < size; x++) {
      const ux = x / (size - 1);
      const edgeX = Math.min(1, x / 8) * Math.min(1, (size - 1 - x) / 8);

      const dx = ux - 0.5;
      const dy = uy - 0.5;
      const r = Math.sqrt(dx * dx + dy * dy + 1e-6);
      const ang = Math.atan2(dy, dx);

      const organicR =
        0.36 +
        0.022 * Math.sin(ang * 4.0 + 0.4) +
        0.015 * Math.cos(ang * 7.0 - 0.9);
      const dr = (r - organicR) / 0.088;
      const ringEnv = Math.exp(-(dr * dr));

      const waveX =
        0.58 * Math.sin(ang * 12.0 + r * 28.0) +
        0.42 * Math.cos(ang * 20.0 - r * 36.0 + 1.3);
      const waveY =
        0.55 * Math.cos(ang * 10.0 + r * 24.0 + 0.7) +
        0.45 * Math.sin(ang * 18.0 - r * 32.0 + 2.1);

      const nx = Math.max(-1, Math.min(1, waveX * 0.95));
      const ny = Math.max(-1, Math.min(1, waveY * 0.62));
      const alpha = Math.max(0, Math.min(1, ringEnv * edgeX * edgeY));

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(128 + nx * 122);
      data[idx + 1] = Math.round(128 + ny * 122);
      data[idx + 2] = 128;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedRadialHeatDataUrl = canvas.toDataURL('image/png');
  return cachedRadialHeatDataUrl;
}

export class SvgEmberHeatFilter {
  public readonly id: string;
  private host: SvgFilterHost;
  private feImage: SVGFEImageElement;
  private feOffset: SVGFEOffsetElement;
  private dispMap: SVGFEDisplacementMapElement;
  private width = 368;
  private height = 442;
  private currentMapKind: 'band' | 'radial' = 'band';
  private last: Record<string, string> = {};

  constructor(id = `eb-heat-filter-${Math.random().toString(36).slice(2, 8)}`) {
    this.id = id;
    this.host = createHiddenSvgFilterHost(id);

    // Neutral gray (128,128,128) = exact zero displacement outside the hot-air band
    const feFlood = createSvgElement('feFlood', {
      'flood-color': 'rgb(128,128,128)',
      'flood-opacity': '1',
      result: 'neutral',
    });

    const dataUrl = getBandHeatDisplacementDataUrl();
    const feImage = createSvgElement('feImage', {
      href: dataUrl,
      x: '0',
      y: '0',
      width: String(this.width),
      height: String(Math.round(this.height * 0.44)),
      preserveAspectRatio: 'none',
      result: 'heatImg',
    });
    feImage.setAttributeNS(XLINK_NS, 'xlink:href', dataUrl);

    const feOffset = createSvgElement('feOffset', {
      in: 'heatImg',
      dx: '0',
      dy: String(this.height),
      result: 'heatShifted',
    });

    const feCompMap = createSvgElement('feComposite', {
      in: 'heatShifted',
      in2: 'neutral',
      operator: 'over',
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      result: 'dispMap',
    });

    // Single unified thermal mirage displacement (no rainbow RGB split)
    const dispMap = createDisplacementMap('SourceGraphic', 'dispMap', 'heatOut', 'R', 'G', 0);

    this.host.filter.append(feFlood, feImage, feOffset, feCompMap, dispMap);

    this.feImage = feImage;
    this.feOffset = feOffset;
    this.dispMap = dispMap;
  }

  private setAttr(el: Element, key: string, attr: string, value: string): void {
    if (this.last[key] === value) return;
    el.setAttribute(attr, value);
    this.last[key] = value;
  }

  private ensureMapKind(kind: 'band' | 'radial'): void {
    if (this.currentMapKind === kind) return;
    this.currentMapKind = kind;
    const url =
      kind === 'radial'
        ? getRadialHeatDisplacementDataUrl()
        : getBandHeatDisplacementDataUrl();
    this.feImage.setAttribute('href', url);
    this.feImage.setAttributeNS(XLINK_NS, 'xlink:href', url);
  }

  public setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    if (this.currentMapKind === 'band') {
      this.setAttr(this.feImage, 'ix', 'x', '0');
      this.setAttr(this.feImage, 'iy', 'y', '0');
      this.setAttr(this.feImage, 'iw', 'width', String(w));
      this.setAttr(this.feImage, 'ih', 'height', String(Math.round(h * 0.44)));
    }
  }

  /**
   * Aligns the convective heat-haze band right onto the visible/translucent edge
   * of the incandescent burn front so live DOM typography shimmers as it emerges.
   */
  public update(
    frontPos: number,
    strength: number,
    timeSec: number,
    origin: EmberOrigin,
    originPoint?: readonly [number, number] | null
  ): void {
    if (!originPoint && (origin === 'bottom' || origin === 'top')) {
      this.ensureMapKind('band');
      const bandH = Math.round(this.height * 0.44);
      this.setAttr(this.feImage, 'ix', 'x', '0');
      this.setAttr(this.feImage, 'iy', 'y', '0');
      this.setAttr(this.feImage, 'iw', 'width', String(this.width));
      this.setAttr(this.feImage, 'ih', 'height', String(bandH));

      // Place heat haze overlapping the filament and trailing into newly revealed live text
      const shiftedFront = frontPos - 0.06;
      const yNorm = origin === 'bottom' ? 1.0 - shiftedFront : shiftedFront;
      const dy = yNorm * this.height - bandH * 0.5 + Math.cos(timeSec * 8.2) * 3.0;
      const dx = Math.sin(timeSec * 11.5) * 14.0 * Math.min(1.4, strength);

      this.setAttr(this.feOffset, 'odx', 'dx', dx.toFixed(1));
      this.setAttr(this.feOffset, 'ody', 'dy', dy.toFixed(1));
    } else {
      this.ensureMapKind('radial');

      let cx = this.width * 0.5;
      let cy = this.height * 0.5;
      let maxR = 0.5 * Math.hypot(this.width, this.height);

      if (originPoint) {
        cx = originPoint[0] * this.width;
        cy = (1.0 - originPoint[1]) * this.height;
        const maxDx = Math.max(cx, this.width - cx);
        const maxDy = Math.max(cy, this.height - cy);
        maxR = Math.max(40, Math.hypot(maxDx, maxDy));
      } else if (origin === 'corner') {
        cx = 0;
        cy = this.height;
        maxR = Math.hypot(this.width, this.height);
      }

      const targetR = Math.max(0.05, frontPos - 0.05) * maxR;
      // Ring in radial PNG sits at radius 0.36 of boxSize
      const boxSize = Math.max(56, Math.round(targetR / 0.36));
      const x = Math.round(cx - boxSize * 0.5);
      const y = Math.round(cy - boxSize * 0.5);

      this.setAttr(this.feImage, 'ix', 'x', String(x));
      this.setAttr(this.feImage, 'iy', 'y', String(y));
      this.setAttr(this.feImage, 'iw', 'width', String(boxSize));
      this.setAttr(this.feImage, 'ih', 'height', String(boxSize));

      const jitterX = Math.sin(timeSec * 10.5) * 5.0 * Math.min(1.4, strength);
      const jitterY = Math.cos(timeSec * 8.8) * 4.0 * Math.min(1.4, strength);
      this.setAttr(this.feOffset, 'odx', 'dx', jitterX.toFixed(1));
      this.setAttr(this.feOffset, 'ody', 'dy', jitterY.toFixed(1));
    }

    // Crisp hot-air shimmer amplitude (letters visibly waver like asphalt in heat while staying legible)
    const hazeScale = 12.5 * strength;
    this.setAttr(this.dispMap, 's', 'scale', hazeScale.toFixed(2));
  }

  public destroy(): void {
    this.host.destroy();
  }
}
