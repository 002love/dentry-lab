export const SVG_NS = 'http://www.w3.org/2000/svg';
export const XLINK_NS = 'http://www.w3.org/1999/xlink';

export function createSvgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string>
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, value);
    }
  }
  return el;
}

export interface SvgFilterHost {
  id: string;
  svg: SVGSVGElement;
  defs: SVGDefsElement;
  filter: SVGFilterElement;
  destroy: () => void;
}

/**
 * Creates a hidden 0x0 SVG filter container mounted into `document.body`.
 */
export function createHiddenSvgFilterHost(
  id: string,
  filterAttrs: Record<string, string> = {}
): SvgFilterHost {
  const svg = createSvgElement('svg', {
    width: '0',
    height: '0',
    'aria-hidden': 'true',
  });
  svg.style.position = 'absolute';
  svg.style.width = '0';
  svg.style.height = '0';
  svg.style.pointerEvents = 'none';
  svg.style.overflow = 'hidden';

  const defs = createSvgElement('defs');
  const filter = createSvgElement('filter', {
    id,
    x: '0%',
    y: '0%',
    width: '100%',
    height: '100%',
    'color-interpolation-filters': 'sRGB',
    ...filterAttrs,
  });

  defs.appendChild(filter);
  svg.appendChild(defs);
  document.body.appendChild(svg);

  return {
    id,
    svg,
    defs,
    filter,
    destroy: () => {
      svg.remove();
    },
  };
}

export function createColorMatrix(
  values: string,
  result: string,
  input = 'SourceGraphic'
): SVGFEColorMatrixElement {
  return createSvgElement('feColorMatrix', {
    in: input,
    type: 'matrix',
    values,
    result,
  });
}

export function createDisplacementMap(
  input: string,
  mapInput: string,
  result: string,
  xChannel: 'R' | 'G' | 'B' | 'A' = 'R',
  yChannel: 'R' | 'G' | 'B' | 'A' = 'G',
  scale = 0
): SVGFEDisplacementMapElement {
  return createSvgElement('feDisplacementMap', {
    in: input,
    in2: mapInput,
    xChannelSelector: xChannel,
    yChannelSelector: yChannel,
    scale: String(scale),
    result,
  });
}
