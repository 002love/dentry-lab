import {
  createColorMatrix,
  createDisplacementMap,
  createHiddenSvgFilterHost,
  createSvgElement,
  XLINK_NS,
  type SvgFilterHost,
} from '../../engine/index.js';
import type { MercuryOrigin } from './types.js';

let cachedBandLensDataUrl: string | null = null;
let cachedRadialLensDataUrl: string | null = null;

/**
 * Generates a compact 96x96 procedural normal map PNG encoding a cluster of
 * smooth C-infinity Gaussian convex glass droplets along an organic ribbon.
 *
 * Unlike a uniform linear stripe, overlapping Gaussian droplet domes bend each
 * letter of live DOM text radially like looking through thick beads of water/glass:
 * - R channel: horizontal convex lens refraction gradient (128 = 0)
 * - G channel: vertical convex lens magnification gradient (128 = 0)
 * - A channel: feathered envelope blending seamlessly into neutral rgb(128,128,128)
 */
function getBandLensDisplacementDataUrl(width = 96, height = 96): string {
  if (cachedBandLensDataUrl) return cachedBandLensDataUrl;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(width, height);
  const data = img.data;

  // 7 smooth Gaussian convex droplets forming an organic lens ribbon centered at v = 0.5
  const drops: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.10, 0.52, 0.15, 0.18],
    [0.24, 0.44, 0.17, 0.21],
    [0.40, 0.55, 0.19, 0.22],
    [0.56, 0.46, 0.18, 0.21],
    [0.72, 0.54, 0.17, 0.20],
    [0.86, 0.47, 0.16, 0.19],
    [0.50, 0.50, 0.46, 0.14], // subtle continuous liquid bridge
  ];

  const sampleHeight = (u: number, v: number): number => {
    let sum = 0;
    for (let i = 0; i < drops.length; i++) {
      const [cx, cy, rx, ry] = drops[i];
      const dx = (u - cx) / rx;
      const dy = (v - cy) / ry;
      sum += Math.exp(-(dx * dx + dy * dy));
    }
    return 1.0 - Math.exp(-sum * 1.15);
  };

  const eps = 1.5 / width;

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const edgeY = Math.min(1, y / 9) * Math.min(1, (height - 1 - y) / 9);
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      const edgeX = Math.min(1, x / 5) * Math.min(1, (width - 1 - x) / 5);

      const hC = sampleHeight(u, v);
      const dhdu = (sampleHeight(u + eps, v) - sampleHeight(u - eps, v)) / (2 * eps);
      const dhdv = (sampleHeight(u, v + eps) - sampleHeight(u, v - eps)) / (2 * eps);

      // Strong, clean convex water-drop lensing slopes normalized into [-1, 1]
      const nx = Math.max(-1, Math.min(1, dhdu * 0.22));
      const ny = Math.max(-1, Math.min(1, dhdv * 0.22));

      const env = Math.min(1, Math.pow(hC, 0.48) * 1.35);
      const alpha = Math.max(0, Math.min(1, env * edgeY * edgeX));

      const idx = (y * width + x) * 4;
      data[idx] = Math.round(128 + nx * 124);
      data[idx + 1] = Math.round(128 + ny * 124);
      data[idx + 2] = 128;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedBandLensDataUrl = canvas.toDataURL('image/png');
  return cachedBandLensDataUrl;
}

/**
 * Generates a compact 112x112 procedural radial multi-droplet ring normal map PNG
 * for center-outward and corners-inward convex optical lensing.
 */
function getRadialLensDisplacementDataUrl(size = 112): string {
  if (cachedRadialLensDataUrl) return cachedRadialLensDataUrl;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(size, size);
  const data = img.data;

  const sampleRingHeight = (ux: number, uy: number): number => {
    const dx = ux - 0.5;
    const dy = uy - 0.5;
    const r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    const organicR =
      0.34 +
      0.03 * Math.sin(ang * 3.0 + 0.5) +
      0.02 * Math.cos(ang * 5.0 - 0.8);
    const dr = r - organicR;
    const ring = Math.exp(-(dr * dr) / (2 * 0.08 * 0.08));

    // Smooth beaded droplet modulations around the ring
    const beads = 0.72 + 0.28 * Math.cos(ang * 6.0 + 0.4);
    return 1.0 - Math.exp(-ring * beads * 1.45);
  };

  const eps = 1.5 / size;

  for (let y = 0; y < size; y++) {
    const uy = y / (size - 1);
    const edgeY = Math.min(1, y / 8) * Math.min(1, (size - 1 - y) / 8);
    for (let x = 0; x < size; x++) {
      const ux = x / (size - 1);
      const edgeX = Math.min(1, x / 8) * Math.min(1, (size - 1 - x) / 8);

      const hC = sampleRingHeight(ux, uy);
      const dhdx =
        (sampleRingHeight(ux + eps, uy) - sampleRingHeight(ux - eps, uy)) / (2 * eps);
      const dhdy =
        (sampleRingHeight(ux, uy + eps) - sampleRingHeight(ux, uy - eps)) / (2 * eps);

      const nx = Math.max(-1, Math.min(1, dhdx * 0.16));
      const ny = Math.max(-1, Math.min(1, dhdy * 0.16));

      const env = Math.min(1, Math.pow(hC, 0.48) * 1.35);
      const alpha = Math.max(0, Math.min(1, env * edgeX * edgeY));

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(128 + nx * 124);
      data[idx + 1] = Math.round(128 + ny * 124);
      data[idx + 2] = 128;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedRadialLensDataUrl = canvas.toDataURL('image/png');
  return cachedRadialLensDataUrl;
}

export class SvgMercuryFilter {
  public readonly id: string;
  private host: SvgFilterHost;
  private feImage: SVGFEImageElement;
  private feOffset: SVGFEOffsetElement;
  private dispR: SVGFEDisplacementMapElement;
  private dispG: SVGFEDisplacementMapElement;
  private dispB: SVGFEDisplacementMapElement;
  private width = 368;
  private height = 442;
  private currentMapKind: 'band' | 'radial' = 'band';
  private last: Record<string, string> = {};

  constructor(id = `lm-glass-filter-${Math.random().toString(36).slice(2, 8)}`) {
    this.id = id;
    this.host = createHiddenSvgFilterHost(id);

    // Neutral gray (128,128,128) = exact zero displacement outside the droplet ribbon
    const feFlood = createSvgElement('feFlood', {
      'flood-color': 'rgb(128,128,128)',
      'flood-opacity': '1',
      result: 'neutral',
    });

    const dataUrl = getBandLensDisplacementDataUrl();
    const feImage = createSvgElement('feImage', {
      href: dataUrl,
      x: '0',
      y: '0',
      width: String(this.width),
      height: String(Math.round(this.height * 0.56)),
      preserveAspectRatio: 'none',
      result: 'lensImg',
    });
    feImage.setAttributeNS(XLINK_NS, 'xlink:href', dataUrl);

    const feOffset = createSvgElement('feOffset', {
      in: 'lensImg',
      dx: '0',
      dy: String(this.height),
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
      result: 'dispMap',
    });

    // Isolate R, G, B so the thick convex glass droplets magnify/curve ALL channels together
    // with authentic optical crown-glass dispersion (R: 1.09x, G: 1.00x, B: 0.91x)
    const matR = createColorMatrix('1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'srcR');
    const matG = createColorMatrix('0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'srcG');
    const matB = createColorMatrix('0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'srcB');

    const dispR = createDisplacementMap('srcR', 'dispMap', 'dispR', 'R', 'G', 0);
    const dispG = createDisplacementMap('srcG', 'dispMap', 'dispG', 'R', 'G', 0);
    const dispB = createDisplacementMap('srcB', 'dispMap', 'dispB', 'R', 'G', 0);

    const blendRG = createSvgElement('feBlend', {
      in: 'dispR',
      in2: 'dispG',
      mode: 'screen',
      result: 'rg',
    });

    const blendRGB = createSvgElement('feBlend', {
      in: 'rg',
      in2: 'dispB',
      mode: 'screen',
      result: 'rgb',
    });

    this.host.filter.append(
      feFlood,
      feImage,
      feOffset,
      feCompMap,
      matR,
      matG,
      matB,
      dispR,
      dispG,
      dispB,
      blendRG,
      blendRGB
    );

    this.feImage = feImage;
    this.feOffset = feOffset;
    this.dispR = dispR;
    this.dispG = dispG;
    this.dispB = dispB;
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
        ? getRadialLensDisplacementDataUrl()
        : getBandLensDisplacementDataUrl();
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
      this.setAttr(this.feImage, 'ih', 'height', String(Math.round(h * 0.56)));
    }
  }

  /**
   * Locks the multi-droplet convex glass lens directly onto the translucent
   * WebGL liquid-chrome droplet ribbon so live DOM text visibly bends and
   * magnifies right through the drops.
   */
  public update(
    waveCenter: number,
    strength: number,
    timeSec: number,
    origin: MercuryOrigin
  ): void {
    if (origin === 'bottom' || origin === 'top') {
      this.ensureMapKind('band');
      const bandH = Math.round(this.height * 0.56);
      this.setAttr(this.feImage, 'ix', 'x', '0');
      this.setAttr(this.feImage, 'iy', 'y', '0');
      this.setAttr(this.feImage, 'iw', 'width', String(this.width));
      this.setAttr(this.feImage, 'ih', 'height', String(bandH));

      // WebGL uv.y=0 is bottom, DOM y=0 is top; shift slightly trailing into the revealed glass belly
      const yNorm = origin === 'bottom' ? 1.0 - (waveCenter - 0.03) : waveCenter - 0.03;
      const dy = yNorm * this.height - bandH * 0.5;
      const dx = Math.sin(timeSec * 3.2) * 10.0 * Math.min(1.25, strength);

      this.setAttr(this.feOffset, 'odx', 'dx', dx.toFixed(1));
      this.setAttr(this.feOffset, 'ody', 'dy', dy.toFixed(1));
    } else {
      this.ensureMapKind('radial');
      const maxDim = Math.max(this.width, this.height);
      const radialNorm = origin === 'center' ? waveCenter : 1.0 - waveCenter;
      const clampedR = Math.max(0.06, radialNorm);
      const boxSize = Math.max(48, Math.round(clampedR * maxDim * 2.05));
      const x = Math.round((this.width - boxSize) * 0.5);
      const y = Math.round((this.height - boxSize) * 0.5);

      this.setAttr(this.feImage, 'ix', 'x', String(x));
      this.setAttr(this.feImage, 'iy', 'y', String(y));
      this.setAttr(this.feImage, 'iw', 'width', String(boxSize));
      this.setAttr(this.feImage, 'ih', 'height', String(boxSize));

      const jitterX = Math.sin(timeSec * 3.0) * 3.5 * Math.min(1.2, strength);
      const jitterY = Math.cos(timeSec * 2.5) * 3.5 * Math.min(1.2, strength);
      this.setAttr(this.feOffset, 'odx', 'dx', jitterX.toFixed(1));
      this.setAttr(this.feOffset, 'ody', 'dy', jitterY.toFixed(1));
    }

    // Tactile convex water/glass lens magnification + subtle Cauchy dispersion
    const baseLens = 32.0 * strength;
    this.setAttr(this.dispR, 'sr', 'scale', (baseLens * 1.09).toFixed(2));
    this.setAttr(this.dispG, 'sg', 'scale', (baseLens * 1.0).toFixed(2));
    this.setAttr(this.dispB, 'sb', 'scale', (baseLens * 0.91).toFixed(2));
  }

  public destroy(): void {
    this.host.destroy();
  }
}
