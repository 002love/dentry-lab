import {
  createDisplacementMap,
  createHiddenSvgFilterHost,
  createSvgElement,
  XLINK_NS,
  type SvgFilterHost,
} from '../../engine/index.js';
import type { DitherDirection } from './types.js';

/** Half-height of the displaced strip around the scan beam (CSS px). */
export const DITHER_JITTER_HALF_BAND = 14;
/** Height of one shifted "display line" in the displacement map (CSS px). */
const STRIP_PX = 2;

type MapKind = 'row' | 'column' | 'ring';

const mapCache: Partial<Record<MapKind, string>> = {};

/** Deterministic tiny PRNG so every page load gets the same crisp line pattern. */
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

/** Quantized per-line shift: ~40% of lines stay still, the rest snap to a few discrete offsets. */
function makeLineValues(count: number, seed: number): Float32Array {
  const rand = mulberry32(seed);
  const levels = [-1, -0.62, -0.3, 0.3, 0.62, 1];
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    out[i] = rand() < 0.4 ? 0 : levels[Math.floor(rand() * levels.length)];
  }
  return out;
}

/** Stepped (not smooth) envelope: full shift at the core, half at the fringe. */
function steppedEnvelope(d: number): number {
  const a = Math.abs(d);
  if (a <= 0.45) return 1;
  if (a <= 0.8) return 0.55;
  if (a <= 1) return 0.25;
  return 0;
}

function encode(data: Uint8ClampedArray, idx: number, v: number, alpha: number): void {
  data[idx] = Math.round(128 + Math.max(-1, Math.min(1, v)) * 127);
  data[idx + 1] = 128;
  data[idx + 2] = 128;
  data[idx + 3] = alpha;
}

function buildMap(kind: MapKind): string {
  const cached = mapCache[kind];
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const canvas = document.createElement('canvas');
  let width: number;
  let height: number;
  if (kind === 'row') {
    width = 4;
    height = DITHER_JITTER_HALF_BAND * 2;
  } else if (kind === 'column') {
    width = DITHER_JITTER_HALF_BAND * 2;
    height = 512;
  } else {
    width = 256;
    height = 256;
  }
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(width, height);
  const data = img.data;
  const lines = makeLineValues(Math.ceil(height / STRIP_PX), kind === 'ring' ? 0x5eed3 : 0xd17e8);

  for (let y = 0; y < height; y++) {
    const line = lines[Math.floor(y / STRIP_PX)];
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (kind === 'row') {
        const d = (y + 0.5 - height / 2) / (height / 2);
        encode(data, idx, line * steppedEnvelope(d), 255);
      } else if (kind === 'column') {
        const d = (x + 0.5 - width / 2) / (width / 2);
        encode(data, idx, line * steppedEnvelope(d), 255);
      } else {
        // Thin ring at r = 0.42 of the box (half-width 0.03 of the box size)
        const dx = (x + 0.5) / width - 0.5;
        const dy = (y + 0.5) / height - 0.5;
        const r = Math.sqrt(dx * dx + dy * dy);
        const d = (r - 0.42) / 0.03;
        const env = steppedEnvelope(d);
        encode(data, idx, line * env, env > 0 ? 255 : 0);
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/png');
  mapCache[kind] = url;
  return url;
}

export interface DitherJitterFrame {
  /** Beam front along the travel axis in card CSS px */
  frontPx: number;
  /** Distance behind the beam (CSS px) where the strip is centered */
  lagPx: number;
  /** 0..1 envelope of the row-shift effect */
  strength: number;
  /** Max horizontal line shift in CSS px */
  maxShiftPx: number;
  timeSec: number;
  direction: DitherDirection;
}

/**
 * Crisp "display line re-read" filter: a single feDisplacementMap that shifts
 * 2px display lines horizontally by discrete offsets inside a ±14px strip
 * that rides with the scan beam. No RGB channel split (one pass, Firefox-friendly).
 */
export class SvgDitherScanFilter {
  public readonly id: string;
  private host: SvgFilterHost;
  private feImage: SVGFEImageElement;
  private dispMap: SVGFEDisplacementMapElement;
  private cardWidth = 332;
  private cardHeight = 406;
  private offsetX = 18;
  private offsetY = 18;
  private currentKind: MapKind | null = null;
  private last: Record<string, string> = {};

  constructor(id = `bd-scan-filter-${Math.random().toString(36).slice(2, 8)}`) {
    this.id = id;
    this.host = createHiddenSvgFilterHost(id);

    const feFlood = createSvgElement('feFlood', {
      'flood-color': 'rgb(128,128,128)',
      'flood-opacity': '1',
      result: 'neutral',
    });

    const feImage = createSvgElement('feImage', {
      x: '0',
      y: '0',
      width: '1',
      height: '1',
      preserveAspectRatio: 'none',
      result: 'lineMap',
    });

    const feComposite = createSvgElement('feComposite', {
      in: 'lineMap',
      in2: 'neutral',
      operator: 'over',
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      result: 'dispMap',
    });

    const dispMap = createDisplacementMap('SourceGraphic', 'dispMap', 'scanOut', 'R', 'G', 0);

    this.host.filter.append(feFlood, feImage, feComposite, dispMap);
    this.feImage = feImage;
    this.dispMap = dispMap;
  }

  private setAttr(el: Element, key: string, attr: string, value: string): void {
    if (this.last[key] === value) return;
    el.setAttribute(attr, value);
    this.last[key] = value;
  }

  /**
   * @param cardWidth  card width in CSS px
   * @param cardHeight card height in CSS px
   * @param offsetX    card left edge inside the (bleed-enlarged) content wrapper
   * @param offsetY    card top edge inside the (bleed-enlarged) content wrapper
   */
  public setGeometry(cardWidth: number, cardHeight: number, offsetX: number, offsetY: number): void {
    this.cardWidth = Math.max(1, cardWidth);
    this.cardHeight = Math.max(1, cardHeight);
    this.offsetX = offsetX;
    this.offsetY = offsetY;
  }

  private ensureKind(kind: MapKind): void {
    if (this.currentKind === kind) return;
    this.currentKind = kind;
    const url = buildMap(kind);
    this.feImage.setAttribute('href', url);
    this.feImage.setAttributeNS(XLINK_NS, 'xlink:href', url);
  }

  private setImageRect(x: number, y: number, w: number, h: number): void {
    this.setAttr(this.feImage, 'ix', 'x', x.toFixed(1));
    this.setAttr(this.feImage, 'iy', 'y', y.toFixed(1));
    this.setAttr(this.feImage, 'iw', 'width', Math.max(1, w).toFixed(1));
    this.setAttr(this.feImage, 'ih', 'height', Math.max(1, h).toFixed(1));
  }

  public update(frame: DitherJitterFrame): void {
    const { direction, frontPx, lagPx, strength, maxShiftPx, timeSec } = frame;
    const band = DITHER_JITTER_HALF_BAND;
    const center = frontPx - lagPx;

    // ~20 Hz quantized "line re-read" cadence: lines snap between offsets, never glide
    const tick = Math.floor(timeSec * 20);
    const sign = tick % 2 === 0 ? 1 : -1;
    const lineHop = ((tick * 7) % 3) - 1;

    if (direction === 'top' || direction === 'bottom') {
      this.ensureKind('row');
      const yCard = direction === 'top' ? center : this.cardHeight - center;
      const y = this.offsetY + yCard - band + lineHop * STRIP_PX;
      this.setImageRect(0, y, this.cardWidth + this.offsetX * 2, band * 2);
    } else if (direction === 'left') {
      this.ensureKind('column');
      const x = this.offsetX + center - band;
      const y = this.offsetY + lineHop * STRIP_PX;
      this.setImageRect(x, y, band * 2, this.cardHeight);
    } else {
      this.ensureKind('ring');
      const radius = Math.max(4, center);
      const box = radius / 0.42;
      const cx = this.offsetX + this.cardWidth * 0.5;
      const cy = this.offsetY + this.cardHeight * 0.5 + lineHop * STRIP_PX;
      this.setImageRect(cx - box * 0.5, cy - box * 0.5, box, box);
    }

    // feDisplacementMap shifts by scale * (R - 0.5) -> ±scale/2 at full-range lines
    const scale = 2 * maxShiftPx * strength * sign;
    this.setAttr(this.dispMap, 's', 'scale', scale.toFixed(2));
  }

  public reset(): void {
    this.setAttr(this.dispMap, 's', 'scale', '0');
  }

  public destroy(): void {
    this.host.destroy();
  }
}
