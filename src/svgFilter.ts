const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/**
 * Generates a compact 64x80 procedural PNG displacement map representing a curved
 * rising wave band.
 * - R channel: horizontal wavy shear + skew (128 = 0)
 * - G channel: vertical chromatic prism split along the dome arc (128 = 0, 255 = max)
 * - A channel: feathered wave-band mask (0 outside -> composited over rgb(128,128,128) = exact zero)
 */
function createArcWaveDisplacementDataUrl(width = 64, height = 80): string {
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
  return canvas.toDataURL('image/png');
}

export class SvgWaveFilter {
  public readonly id: string;
  private svg: SVGSVGElement;
  private feImage: SVGFEImageElement;
  private feOffset: SVGFEOffsetElement;
  private dispR: SVGFEDisplacementMapElement;
  private dispB: SVGFEDisplacementMapElement;
  private width = 368;
  private height = 442;

  constructor(id = `dw-rgb-filter-${Math.random().toString(36).slice(2, 8)}`) {
    this.id = id;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.style.width = '0';
    svg.style.height = '0';
    svg.style.pointerEvents = 'none';
    svg.style.overflow = 'hidden';

    const defs = document.createElementNS(SVG_NS, 'defs');
    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', this.id);
    filter.setAttribute('x', '0%');
    filter.setAttribute('y', '0%');
    filter.setAttribute('width', '100%');
    filter.setAttribute('height', '100%');
    filter.setAttribute('color-interpolation-filters', 'sRGB');

    // Neutral gray (128,128,128) = zero displacement outside the moving wave band
    const feFlood = document.createElementNS(SVG_NS, 'feFlood');
    feFlood.setAttribute('flood-color', 'rgb(128,128,128)');
    feFlood.setAttribute('flood-opacity', '1');
    feFlood.setAttribute('result', 'neutral');

    const dataUrl = createArcWaveDisplacementDataUrl(64, 80);
    const feImage = document.createElementNS(SVG_NS, 'feImage');
    feImage.setAttribute('href', dataUrl);
    feImage.setAttributeNS(XLINK_NS, 'xlink:href', dataUrl);
    feImage.setAttribute('x', '0');
    feImage.setAttribute('y', '0');
    feImage.setAttribute('width', String(this.width));
    feImage.setAttribute('height', String(Math.round(this.height * 0.72)));
    feImage.setAttribute('preserveAspectRatio', 'none');
    feImage.setAttribute('result', 'waveImg');

    const feOffset = document.createElementNS(SVG_NS, 'feOffset');
    feOffset.setAttribute('in', 'waveImg');
    feOffset.setAttribute('dx', '0');
    feOffset.setAttribute('dy', String(this.height));
    feOffset.setAttribute('result', 'waveShifted');

    const feCompMap = document.createElementNS(SVG_NS, 'feComposite');
    feCompMap.setAttribute('in', 'waveShifted');
    feCompMap.setAttribute('in2', 'neutral');
    feCompMap.setAttribute('operator', 'over');
    feCompMap.setAttribute('result', 'dispMap');

    // Isolate R, G, B channels (alpha = 1 everywhere from solid opaque content background)
    const matR = this.makeColorMatrix(
      '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
      'srcR'
    );
    const matG = this.makeColorMatrix(
      '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
      'srcG'
    );
    const matB = this.makeColorMatrix(
      '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
      'srcB'
    );

    // Anchor G (no 3rd displacement pass -> 33% faster in Firefox & tighter rainbow core!)
    // Displace R (+scale) and B (-scale) with opposite chromatic prism shear
    const dispR = this.makeDisp('srcR', 'dispR');
    const dispB = this.makeDisp('srcB', 'dispB');

    const blendRG = document.createElementNS(SVG_NS, 'feBlend');
    blendRG.setAttribute('in', 'dispR');
    blendRG.setAttribute('in2', 'srcG');
    blendRG.setAttribute('mode', 'screen');
    blendRG.setAttribute('result', 'rg');

    const blendRGB = document.createElementNS(SVG_NS, 'feBlend');
    blendRGB.setAttribute('in', 'rg');
    blendRGB.setAttribute('in2', 'dispB');
    blendRGB.setAttribute('mode', 'screen');
    blendRGB.setAttribute('result', 'rgb');

    filter.append(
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
    defs.appendChild(filter);
    svg.appendChild(defs);
    document.body.appendChild(svg);

    this.svg = svg;
    this.feImage = feImage;
    this.feOffset = feOffset;
    this.dispR = dispR;
    this.dispB = dispB;
  }

  private makeColorMatrix(values: string, result: string): SVGFEColorMatrixElement {
    const el = document.createElementNS(SVG_NS, 'feColorMatrix');
    el.setAttribute('in', 'SourceGraphic');
    el.setAttribute('type', 'matrix');
    el.setAttribute('values', values);
    el.setAttribute('result', result);
    return el;
  }

  private makeDisp(input: string, result: string): SVGFEDisplacementMapElement {
    const el = document.createElementNS(SVG_NS, 'feDisplacementMap');
    el.setAttribute('in', input);
    el.setAttribute('in2', 'dispMap');
    el.setAttribute('xChannelSelector', 'R');
    el.setAttribute('yChannelSelector', 'G');
    el.setAttribute('scale', '0');
    el.setAttribute('result', result);
    return el;
  }

  public setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    const bandH = Math.round(h * 0.72);
    this.feImage.setAttribute('width', String(w));
    this.feImage.setAttribute('height', String(bandH));
  }

  /**
   * Updates the wave distortion position and chromatic split strength,
   * tightly synchronized to the WebGL wave front with gentle living shimmer.
   */
  public update(
    waveEase: number,
    intensity: number,
    timeSec = 0,
    origin: 'bottom' | 'center' | 'top' = 'bottom'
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
    this.feOffset.setAttribute('dx', dx.toFixed(1));
    this.feOffset.setAttribute('dy', dy.toFixed(1));

    const maxShift = 18.0 * intensity;
    this.dispR.setAttribute('scale', (maxShift * 1.0).toFixed(2));
    this.dispB.setAttribute('scale', (-maxShift * 1.1).toFixed(2));
  }

  public destroy(): void {
    this.svg.remove();
  }
}
