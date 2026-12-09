import {
  createColorMatrix,
  createDisplacementMap,
  createHiddenSvgFilterHost,
  createSvgElement,
  XLINK_NS,
  type SvgFilterHost,
} from '../../engine/index.js';

/** Normalized horizontal reach of both maps: |R - 128| <= 110 -> |R / 255 - 0.5| <= ~0.431 */
export const SIGNAL_BAND_MAP_REACH = 110 / 255;

let cachedBandMapDataUrl: string | null = null;
let cachedWaveMapDataUrl: string | null = null;

/** Deterministic mulberry32 PRNG so the maps are identical on every page load. */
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

function writeRows(
  width: number,
  height: number,
  rowValue: (y: number) => number
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(width, height);
  const data = img.data;
  for (let y = 0; y < height; y++) {
    const s = Math.max(-1, Math.min(1, rowValue(y)));
    const r = Math.round(128 + s * 110);
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = 128;
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * 16x256 horizontal-sync tearing map (built once, cached).
 *
 * - 15 bands of uneven height (hairlines next to tall slabs); about a third stay neutral
 * - every row also carries its own small time-base jitter, so torn edges come out ragged
 *   and even the "calm" bands shiver instead of sitting perfectly still
 * - G is strictly 128 (no vertical smear), A is opaque
 */
function getSyncBandMapDataUrl(): string {
  if (cachedBandMapDataUrl) return cachedBandMapDataUrl;

  const height = 256;
  const rand = mulberry32(0x5eedc47);
  const bandCount = 15;

  const weights: number[] = [];
  for (let i = 0; i < bandCount; i++) {
    weights.push(rand() < 0.32 ? 0.2 + rand() * 0.3 : 0.7 + rand() * 1.8);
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
    // Neighbouring slabs mostly shear against each other
    const sign = rand() < 0.68 ? -prevSign : prevSign;
    prevSign = sign;
    shifts.push(sign * (0.25 + rand() * 0.6));
    skews.push((rand() - 0.5) * 0.5);
  }

  const rowJitter: number[] = [];
  let drift = 0;
  for (let y = 0; y < height; y++) {
    // Correlated random walk + white jitter: rows wander together, then snap apart
    drift = drift * 0.72 + (rand() - 0.5) * 0.16;
    rowJitter.push(drift + (rand() - 0.5) * 0.1);
  }

  const rowBand: number[] = [];
  for (let band = 0; band < bandCount; band++) {
    for (let y = edges[band]; y < Math.max(edges[band] + 1, edges[band + 1]); y++) {
      rowBand[y] = band;
    }
  }

  cachedBandMapDataUrl = writeRows(16, height, (y) => {
    const band = rowBand[y] ?? 0;
    const y0 = edges[band];
    const y1 = Math.max(y0 + 1, edges[band + 1]);
    const local = y1 - y0 > 1 ? (y - y0) / (y1 - y0 - 1) - 0.5 : 0;
    const torn = shifts[band] !== 0;
    return shifts[band] + skews[band] * local + rowJitter[y] * (torn ? 1 : 0.55);
  });
  return cachedBandMapDataUrl;
}

/**
 * 8x512 smooth horizontal-bend map covering exactly two periods (built once, cached).
 * Sliding it vertically rolls a soft S-shaped "hook" through the picture, so vertical
 * edges bend and sway instead of breaking only into perfect rectangles.
 */
function getBendWaveMapDataUrl(): string {
  if (cachedWaveMapDataUrl) return cachedWaveMapDataUrl;

  const height = 512;
  const period = height / 2;
  const rand = mulberry32(0x7a11ed);
  const phases = [rand(), rand(), rand(), rand()].map((v) => v * Math.PI * 2);

  cachedWaveMapDataUrl = writeRows(8, height, (y) => {
    const v = (y / period) * Math.PI * 2;
    // Integer cycles per period keep the map seamless when it wraps
    const w =
      0.58 * Math.sin(v + phases[0]) +
      0.27 * Math.sin(2 * v + phases[1]) +
      0.17 * Math.sin(5 * v + phases[2]) +
      0.08 * Math.sin(11 * v + phases[3]);
    // Sharpen the crests a little so the bend reads as a hook, not a sine
    return Math.sign(w) * Math.pow(Math.min(1, Math.abs(w)), 0.8);
  });
  return cachedWaveMapDataUrl;
}

export interface SignalFilterState {
  /** feDisplacementMap scale for the G (anchor) beam, px per full channel swing; signed */
  scale: number;
  /** Extra R (+) / B (−) displacement ratio — colour fringes appear only where the picture tears */
  chroma: number;
  /** Uniform horizontal R (+) / B (−) misconvergence in CSS px */
  rgbDx: number;
  /** Vertical jump of the tear band pattern in CSS px */
  bandDy: number;
  /** Weight of the band map vs. the bend wave (0..1) */
  bandMix: number;
  /** Bend wave roll position (0..1, wraps) */
  wavePhase: number;
}

/**
 * Live-DOM analog sync-loss filter:
 *
 *   bands PNG ─ feOffset(dy jump) ─ over neutral ─┐
 *                                                  ├─ arithmetic mix ─ dispMap
 *   bend PNG (rolled via y) ───── over neutral ───┘
 *
 *   SourceGraphic ─ displace × (1 + chroma) ─ R ─ feOffset(+rgbDx) ─┐
 *   SourceGraphic ─ displace × 1 ──────────── G ────────────────────┼─ screen ─ out
 *   SourceGraphic ─ displace × (1 − chroma) ─ B ─ feOffset(−rgbDx) ─┘
 *
 * Because the content wrapper has an opaque background, screen-recombining the three
 * isolated channels reproduces the source exactly when every offset is 0.
 */
export class SvgSignalFilter {
  public readonly id: string;
  private host: SvgFilterHost;
  private bandImage: SVGFEImageElement;
  private waveImage: SVGFEImageElement;
  private bandOffset: SVGFEOffsetElement;
  private mixer: SVGFECompositeElement;
  private dispG: SVGFEDisplacementMapElement;
  private dispR: SVGFEDisplacementMapElement;
  private dispB: SVGFEDisplacementMapElement;
  private offsetR: SVGFEOffsetElement;
  private offsetB: SVGFEOffsetElement;
  private width = 368;
  private height = 442;
  private last: Record<string, string> = {};

  constructor(id = `sl-sync-filter-${Math.random().toString(36).slice(2, 8)}`) {
    this.id = id;
    this.host = createHiddenSvgFilterHost(id);

    // Neutral gray (128,128,128) = exact zero displacement wherever a map leaves a gap
    const feFlood = createSvgElement('feFlood', {
      'flood-color': 'rgb(128,128,128)',
      'flood-opacity': '1',
      result: 'neutral',
    });

    const bandUrl = getSyncBandMapDataUrl();
    const bandImage = createSvgElement('feImage', {
      href: bandUrl,
      x: '0',
      y: '0',
      width: String(this.width),
      height: String(this.height),
      preserveAspectRatio: 'none',
      result: 'bandsImg',
    });
    bandImage.setAttributeNS(XLINK_NS, 'xlink:href', bandUrl);

    const bandOffset = createSvgElement('feOffset', {
      in: 'bandsImg',
      dx: '0',
      dy: '0',
      result: 'bandsShifted',
    });
    const bandComp = createSvgElement('feComposite', {
      in: 'bandsShifted',
      in2: 'neutral',
      operator: 'over',
      result: 'bandsMap',
    });

    // The bend map is two periods tall and slides through `y`, so it always covers the content
    const waveUrl = getBendWaveMapDataUrl();
    const waveImage = createSvgElement('feImage', {
      href: waveUrl,
      x: '0',
      y: '0',
      width: String(this.width),
      height: String(this.height * 2),
      preserveAspectRatio: 'none',
      result: 'waveImg',
    });
    waveImage.setAttributeNS(XLINK_NS, 'xlink:href', waveUrl);
    const waveComp = createSvgElement('feComposite', {
      in: 'waveImg',
      in2: 'neutral',
      operator: 'over',
      result: 'waveMap',
    });

    // k2 + k3 = 1 keeps alpha at exactly 1 (both maps are opaque)
    const mixer = createSvgElement('feComposite', {
      in: 'bandsMap',
      in2: 'waveMap',
      operator: 'arithmetic',
      k1: '0',
      k2: '0.5',
      k3: '0.5',
      k4: '0',
      result: 'dispMap',
    });

    const dispG = createDisplacementMap('SourceGraphic', 'dispMap', 'tornG', 'R', 'G', 0);
    const dispR = createDisplacementMap('SourceGraphic', 'dispMap', 'tornR', 'R', 'G', 0);
    const dispB = createDisplacementMap('SourceGraphic', 'dispMap', 'tornB', 'R', 'G', 0);

    // Isolate beams (alpha stays 1 thanks to the opaque content background)
    const matR = createColorMatrix('1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'beamR', 'tornR');
    const matG = createColorMatrix('0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'beamG', 'tornG');
    const matB = createColorMatrix('0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'beamB', 'tornB');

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
      bandImage,
      bandOffset,
      bandComp,
      waveImage,
      waveComp,
      mixer,
      dispG,
      dispR,
      dispB,
      matR,
      matG,
      matB,
      offsetR,
      offsetB,
      blendRG,
      blendRGB
    );

    this.bandImage = bandImage;
    this.waveImage = waveImage;
    this.bandOffset = bandOffset;
    this.mixer = mixer;
    this.dispG = dispG;
    this.dispR = dispR;
    this.dispB = dispB;
    this.offsetR = offsetR;
    this.offsetB = offsetB;
  }

  public setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.bandImage.setAttribute('width', String(w));
    this.bandImage.setAttribute('height', String(h));
    this.waveImage.setAttribute('width', String(w));
    this.waveImage.setAttribute('height', String(h * 2));
  }

  public getHeight(): number {
    return this.height;
  }

  private set(el: Element, key: string, attr: string, value: string): void {
    if (this.last[key] === value) return;
    el.setAttribute(attr, value);
    this.last[key] = value;
  }

  public update(state: SignalFilterState): void {
    const chroma = Math.max(0, Math.min(0.95, state.chroma));
    this.set(this.dispG, 'sg', 'scale', state.scale.toFixed(2));
    this.set(this.dispR, 'sr', 'scale', (state.scale * (1 + chroma)).toFixed(2));
    this.set(this.dispB, 'sb', 'scale', (state.scale * (1 - chroma)).toFixed(2));

    const rgb = state.rgbDx.toFixed(2);
    this.set(this.offsetR, 'rx', 'dx', rgb);
    this.set(this.offsetB, 'bx', 'dx', (-state.rgbDx).toFixed(2));

    this.set(this.bandOffset, 'dy', 'dy', state.bandDy.toFixed(1));

    const mix = Math.max(0, Math.min(1, state.bandMix));
    this.set(this.mixer, 'k2', 'k2', mix.toFixed(3));
    this.set(this.mixer, 'k3', 'k3', (1 - mix).toFixed(3));

    const phase = state.wavePhase - Math.floor(state.wavePhase);
    this.set(this.waveImage, 'wy', 'y', (-phase * this.height).toFixed(1));
  }

  public destroy(): void {
    this.host.destroy();
  }
}
