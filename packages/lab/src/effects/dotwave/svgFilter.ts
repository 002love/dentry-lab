import {
  createColorMatrix,
  createDisplacementMap,
  createHiddenSvgFilterHost,
  createSvgElement,
  XLINK_NS,
  type SvgFilterHost,
} from '../../engine/index.js';
import type { WaveOrigin } from './types.js';

let cachedArcDisplacementDataUrl: string | null = null;

/**
 * Generates a compact 64x80 procedural PNG displacement map representing a curved
 * rising wave band.
 * - R channel: horizontal wavy shear + skew (128 = 0)
 * - G channel: vertical chromatic prism split along the dome arc (128 = 0, 255 = max)
 * - A channel: feathered wave-band mask (0 outside -> composited over rgb(128,128,128) = exact zero)
 */
function getArcWaveDisplacementDataUrl(width = 64, height = 80): string {
  if (cachedArcDisplacementDataUrl) return cachedArcDisplacementDataUrl;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1); // 0 = top, 1 = bottom
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1); // 0 = left, 1 = right
      const dx = (u - 0.5) * 2.0; // -1..+1

      // Dome arch curvature matching WebGL rising dome
      const archCenterY = 0.42 + 0.18 * (dx * dx);
      const dist = v - archCenterY;

      // Crisp leading front above crest, gentle tail below
      const sigma = dist < 0 ? 0.14 : 0.22;
      const env = Math.exp(-(dist * dist) / (2 * sigma * sigma));

      // Smooth fade at edges so map blends seamlessly into neutral 128 flood
      const edgeY = Math.min(1, y / 6) * Math.min(1, (height - 1 - y) / 6);
      const edgeX = Math.min(1, x / 5) * Math.min(1, (width - 1 - x) / 5);
      const alpha = Math.max(0, Math.min(1, env * edgeY * edgeX));

      // Tight chromatic vertical split (G) so text stays connected in a continuous rainbow fringe
      const verticalPush = 0.62 * Math.exp(-(dist * dist) / (2 * 0.16 * 0.16));

      // Stronger horizontal shear & refractive sideways smear (R)
      const shear =
        Math.sin(dist * 11.0 + dx * 2.4) * 0.58 +
        dx * 0.48 * Math.exp(-(dist * dist) / (2 * 0.20 * 0.20)) +
        Math.sin(v * 26.0 + u * 6.0) * 0.14;

      const rVal = Math.round(Math.max(0, Math.min(255, 128 + shear * 124)));
      const gVal = Math.round(Math.max(0, Math.min(255, 128 + verticalPush * 124)));

      const idx = (y * width + x) * 4;
      data[idx] = rVal;
      data[idx + 1] = gVal;
      data[idx + 2] = 128;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedArcDisplacementDataUrl = canvas.toDataURL('image/png');
  return cachedArcDisplacementDataUrl;
}

export class SvgWaveFilter {
  public readonly id: string;
  private host: SvgFilterHost;
  private feImage: SVGFEImageElement;
  private feOffset: SVGFEOffsetElement;
  private dispR: SVGFEDisplacementMapElement;
  private dispB: SVGFEDisplacementMapElement;
  private width = 368;
  private height = 442;
  private last: Record<string, string> = {};

  constructor(id = `dw-rgb-filter-${Math.random().toString(36).slice(2, 8)}`) {
    this.id = id;
    this.host = createHiddenSvgFilterHost(id);

    // Neutral gray (128,128,128) = zero displacement outside the moving wave band
    const feFlood = createSvgElement('feFlood', {
      'flood-color': 'rgb(128,128,128)',
      'flood-opacity': '1',
      result: 'neutral',
    });

    const dataUrl = getArcWaveDisplacementDataUrl(64, 80);
    const feImage = createSvgElement('feImage', {
      href: dataUrl,
      x: '0',
      y: '0',
      width: String(this.width),
      height: String(Math.round(this.height * 0.72)),
      preserveAspectRatio: 'none',
      result: 'waveImg',
    });
    feImage.setAttributeNS(XLINK_NS, 'xlink:href', dataUrl);

    const feOffset = createSvgElement('feOffset', {
      in: 'waveImg',
      dx: '0',
      dy: String(this.height),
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
      result: 'dispMap',
    });

    // Isolate R, G, B channels (alpha = 1 everywhere from solid opaque content background)
    const matR = createColorMatrix('1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'srcR');
    const matG = createColorMatrix('0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'srcG');
    const matB = createColorMatrix('0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'srcB');

    // Anchor G (no 3rd displacement pass -> 33% faster in Firefox & tighter rainbow core!)
    // Displace R (+scale) and B (-scale) with opposite chromatic prism shear
    const dispR = createDisplacementMap('srcR', 'dispMap', 'dispR', 'R', 'G', 0);
    const dispB = createDisplacementMap('srcB', 'dispMap', 'dispB', 'R', 'G', 0);

    const blendRG = createSvgElement('feBlend', {
      in: 'dispR',
      in2: 'srcG',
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
      dispB,
      blendRG,
      blendRGB
    );

    this.feImage = feImage;
    this.feOffset = feOffset;
    this.dispR = dispR;
    this.dispB = dispB;
  }

  private setAttr(el: Element, key: string, attr: string, value: string): void {
    if (this.last[key] === value) return;
    el.setAttribute(attr, value);
    this.last[key] = value;
  }

  public setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    const bandH = Math.round(h * 0.72);
    this.setAttr(this.feImage, 'iw', 'width', String(w));
    this.setAttr(this.feImage, 'ih', 'height', String(bandH));
  }

  /**
   * Updates the wave distortion position and chromatic split strength,
   * tightly synchronized to the WebGL wave front with gentle living shimmer.
   */
  public update(
    waveEase: number,
    intensity: number,
    timeSec = 0,
    origin: WaveOrigin = 'bottom'
  ): void {
    let dy: number;
    if (origin === 'bottom') {
      const startY = this.height * 0.86;
      const endY = -this.height * 0.74;
      dy = startY + (endY - startY) * waveEase;
    } else if (origin === 'top') {
      const startY = -this.height * 0.74;
      const endY = this.height * 0.86;
      dy = startY + (endY - startY) * waveEase;
    } else {
      // Center origin: hover smoothly around the middle and breathe outward
      dy = this.height * 0.14 + Math.sin(waveEase * Math.PI) * -this.height * 0.08;
    }

    const dx = Math.sin(timeSec * 8.5) * 4.5 * intensity;
    this.setAttr(this.feOffset, 'odx', 'dx', dx.toFixed(1));
    this.setAttr(this.feOffset, 'ody', 'dy', dy.toFixed(1));

    const maxShift = 18.0 * intensity;
    this.setAttr(this.dispR, 'sr', 'scale', (maxShift * 1.0).toFixed(2));
    this.setAttr(this.dispB, 'sb', 'scale', (-maxShift * 1.1).toFixed(2));
  }

  public destroy(): void {
    this.host.destroy();
  }
}
