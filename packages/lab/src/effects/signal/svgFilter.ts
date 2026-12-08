import {
  createColorMatrix,
  createDisplacementMap,
  createHiddenSvgFilterHost,
  createSvgElement,
  XLINK_NS,
  type SvgFilterHost,
} from '../../engine/index.js';

/** Normalized horizontal reach of the band map: |R - 128| <= 110 -> |R / 255 - 0.5| <= ~0.431 */
export const SIGNAL_BAND_MAP_REACH = 110 / 255;

let cachedBandMapDataUrl: string | null = null;

/** Deterministic mulberry32 PRNG so the band map is identical on every page load. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a 64x128 procedural horizontal-sync tearing map PNG (built once, cached).
 *
 * - 14 horizontal bands of uneven height (thin hairlines next to tall slabs)
 * - R channel: per-band horizontal line shift (128 ± 110) with a slight per-row skew,
 *   about a third of the bands stay neutral so only some scan bands tear
 * - G channel: strictly 128 — pure horizontal sync loss, zero vertical smear
 * - A channel: fully opaque so the map never introduces transparency on its own
 */
function getSyncBandMapDataUrl(width = 64, height = 128): string {
  if (cachedBandMapDataUrl) return cachedBandMapDataUrl;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const rand = mulberry32(0x5eedc47);
  const bandCount = 14;

  // Uneven band heights: mix of hairlines (2-4 rows) and wider slabs (8-18 rows)
  const weights: number[] = [];
  for (let i = 0; i < bandCount; i++) {
    weights.push(rand() < 0.32 ? 0.25 + rand() * 0.3 : 0.8 + rand() * 1.6);
  }
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  const edges: number[] = [0];
  let acc = 0;
  for (let i = 0; i < bandCount; i++) {
    acc += weights[i];
    edges.push(Math.round((acc / totalWeight) * height));
  }
  edges[bandCount] = height;

  const shifts: number[] = [];
  const skews: number[] = [];
  let prevSign = rand() < 0.5 ? -1 : 1;
  for (let i = 0; i < bandCount; i++) {
    if (rand() < 0.34) {
      shifts.push(0);
      skews.push(0);
      continue;
    }
    // Alternate direction more often than not, so neighbouring slabs shear against each other
    const sign = rand() < 0.68 ? -prevSign : prevSign;
    prevSign = sign;
    shifts.push(sign * (0.28 + rand() * 0.72));
    skews.push((rand() - 0.5) * 0.24);
  }

  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let band = 0; band < bandCount; band++) {
    const y0 = edges[band];
    const y1 = Math.max(y0 + 1, edges[band + 1]);
    for (let y = y0; y < y1 && y < height; y++) {
      const local = y1 - y0 > 1 ? (y - y0) / (y1 - y0 - 1) - 0.5 : 0;
      const s = Math.max(-1, Math.min(1, shifts[band] + skews[band] * local));
      const r = Math.round(128 + s * 110);
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        data[idx] = r;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedBandMapDataUrl = canvas.toDataURL('image/png');
  return cachedBandMapDataUrl;
}

/**
 * Live-DOM analog sync-loss filter:
 *
 *   bands PNG ─ feOffset(dy jump) ─ over neutral ─┐
 *   SourceGraphic ──────────────── feDisplacementMap (single pass, horizontal only)
 *                                     ├─ R ─ feOffset(+rgbDx) ─┐
 *                                     ├─ G (anchor) ───────────┼─ feBlend screen ─ out
 *                                     └─ B ─ feOffset(−rgbDx) ─┘
 *
 * Because the content wrapper has an opaque background, screen-recombining the three
 * isolated channels reproduces the source exactly when offsets are 0 (no brightness jump).
 */
export class SvgSignalFilter {
  public readonly id: string;
  private host: SvgFilterHost;
  private feImage: SVGFEImageElement;
  private bandOffset: SVGFEOffsetElement;
  private dispMap: SVGFEDisplacementMapElement;
  private offsetR: SVGFEOffsetElement;
  private offsetB: SVGFEOffsetElement;
  private width = 368;
  private height = 442;
  private lastScale = '';
  private lastRgb = '';
  private lastDy = '';

  constructor(id = `sl-sync-filter-${Math.random().toString(36).slice(2, 8)}`) {
    this.id = id;
    this.host = createHiddenSvgFilterHost(id);

    // Neutral gray (128,128,128) = exact zero displacement where jumped bands expose the map edge
    const feFlood = createSvgElement('feFlood', {
      'flood-color': 'rgb(128,128,128)',
      'flood-opacity': '1',
      result: 'neutral',
    });

    const dataUrl = getSyncBandMapDataUrl();
    const feImage = createSvgElement('feImage', {
      href: dataUrl,
      x: '0',
      y: '0',
      width: String(this.width),
      height: String(this.height),
      preserveAspectRatio: 'none',
      result: 'bandsImg',
    });
    feImage.setAttributeNS(XLINK_NS, 'xlink:href', dataUrl);

    // Vertical jump of the band pattern so tears "live" and leap between scan regions
    const bandOffset = createSvgElement('feOffset', {
      in: 'bandsImg',
      dx: '0',
      dy: '0',
      result: 'bandsShifted',
    });

    const feCompMap = createSvgElement('feComposite', {
      in: 'bandsShifted',
      in2: 'neutral',
      operator: 'over',
      result: 'dispMap',
    });

    // One single horizontal-only displacement pass (G = 128 -> no vertical smear)
    const dispMap = createDisplacementMap('SourceGraphic', 'dispMap', 'torn', 'R', 'G', 0);

    // Isolate beams (alpha stays 1 thanks to the opaque content background)
    const matR = createColorMatrix('1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'beamR', 'torn');
    const matG = createColorMatrix('0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'beamG', 'torn');
    const matB = createColorMatrix('0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'beamB', 'torn');

    // R and B beams misconverge horizontally in opposite directions; G is the anchor
    const offsetR = createSvgElement('feOffset', {
      in: 'beamR',
      dx: '0',
      dy: '0',
      result: 'beamRs',
    });
    const offsetB = createSvgElement('feOffset', {
      in: 'beamB',
      dx: '0',
      dy: '0',
      result: 'beamBs',
    });

    const blendRG = createSvgElement('feBlend', {
      in: 'beamRs',
      in2: 'beamG',
      mode: 'screen',
      result: 'beamRG',
    });
    const blendRGB = createSvgElement('feBlend', {
      in: 'beamRG',
      in2: 'beamBs',
      mode: 'screen',
      result: 'beamRGB',
    });

    this.host.filter.append(
      feFlood,
      feImage,
      bandOffset,
      feCompMap,
      dispMap,
      matR,
      matG,
      matB,
      offsetR,
      offsetB,
      blendRG,
      blendRGB
    );

    this.feImage = feImage;
    this.bandOffset = bandOffset;
    this.dispMap = dispMap;
    this.offsetR = offsetR;
    this.offsetB = offsetB;
  }

  public setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.feImage.setAttribute('width', String(w));
    this.feImage.setAttribute('height', String(h));
  }

  public getHeight(): number {
    return this.height;
  }

  /**
   * @param displaceScale feDisplacementMap scale (px per full channel swing; signed)
   * @param rgbDx         horizontal R (+) / B (−) beam misconvergence in CSS px
   * @param bandDy        vertical jump of the tearing band pattern in CSS px
   */
  public update(displaceScale: number, rgbDx: number, bandDy: number): void {
    const scale = displaceScale.toFixed(2);
    if (scale !== this.lastScale) {
      this.dispMap.setAttribute('scale', scale);
      this.lastScale = scale;
    }

    const rgb = rgbDx.toFixed(2);
    if (rgb !== this.lastRgb) {
      this.offsetR.setAttribute('dx', rgb);
      this.offsetB.setAttribute('dx', (-rgbDx).toFixed(2));
      this.lastRgb = rgb;
    }

    const dy = bandDy.toFixed(1);
    if (dy !== this.lastDy) {
      this.bandOffset.setAttribute('dy', dy);
      this.lastDy = dy;
    }
  }

  public destroy(): void {
    this.host.destroy();
  }
}
