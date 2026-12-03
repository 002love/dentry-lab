export type Rgb01 = [number, number, number];

const DEFAULT_BG_RGB: Rgb01 = [0.137, 0.137, 0.153]; // #232327

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Converts a hex color (#rgb, #rrggbb, #rrggbbaa) to normalized RGB [0..1].
 */
export function hexToRgb01(hex: string, fallback: Rgb01 = DEFAULT_BG_RGB): Rgb01 {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3 || clean.length === 4) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
    return [...fallback];
  }
  if (clean.length === 6 || clean.length === 8) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  return [...fallback];
}

/**
 * Parses a CSS color string (#hex, rgb(), rgba()) or Rgb01 tuple into [r, g, b] in 0..1.
 */
export function parseCssColorToRgb01(
  color: string | Rgb01 | undefined,
  fallback: Rgb01 = DEFAULT_BG_RGB
): Rgb01 {
  if (!color) return [...fallback];
  if (Array.isArray(color)) {
    return [
      clamp(color[0] ?? fallback[0], 0, 1),
      clamp(color[1] ?? fallback[1], 0, 1),
      clamp(color[2] ?? fallback[2], 0, 1),
    ];
  }

  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    return hexToRgb01(trimmed, fallback);
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i
  );
  if (rgbMatch) {
    const r = clamp(parseFloat(rgbMatch[1]) / 255, 0, 1);
    const g = clamp(parseFloat(rgbMatch[2]) / 255, 0, 1);
    const b = clamp(parseFloat(rgbMatch[3]) / 255, 0, 1);
    return [r, g, b];
  }

  return [...fallback];
}

/**
 * Formats an Rgb01 tuple as a CSS rgb(...) string.
 */
export function rgb01ToCss(rgb: Rgb01): string {
  const r = Math.round(clamp(rgb[0], 0, 1) * 255);
  const g = Math.round(clamp(rgb[1], 0, 1) * 255);
  const b = Math.round(clamp(rgb[2], 0, 1) * 255);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Resolves the effective opaque background color of an element from computed styles.
 */
export function resolveElementBgColor(
  el: HTMLElement | null,
  fallback: Rgb01 = DEFAULT_BG_RGB
): Rgb01 {
  if (!el || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return [...fallback];
  }

  let current: HTMLElement | null = el;
  while (current) {
    const bg = window.getComputedStyle(current).backgroundColor;
    if (bg && bg !== 'transparent') {
      const alphaMatch = bg.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)/i);
      const alpha = alphaMatch ? parseFloat(alphaMatch[1]) : 1;
      if (alpha > 0.05) {
        return parseCssColorToRgb01(bg, fallback);
      }
    }
    current = current.parentElement;
  }

  return [...fallback];
}

/**
 * Resolves the top-left border-radius in CSS px from an element's computed style.
 */
export function resolveElementBorderRadius(el: HTMLElement | null, fallback = 26): number {
  if (!el || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return fallback;
  }
  const raw = window.getComputedStyle(el).borderTopLeftRadius;
  const parsed = parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}
