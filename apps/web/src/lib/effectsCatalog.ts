import type { EffectId } from '@/cardStates';
import type { RegistrySlug } from '@/codeGen';

export interface EffectCatalogItem {
  id: EffectId;
  index: string;
  name: string;
  subpath: string;
  registrySlug: RegistrySlug;
  summary: string;
  technique: string;
  dotColor: string;
  previewGradient: string;
}

export const EFFECTS_CATALOG: readonly EffectCatalogItem[] = [
  {
    id: 'spectral',
    index: '01',
    name: 'Spectral Wave',
    subpath: '@dentryrocks/lab/spectral',
    registrySlug: 'spectral-wave',
    summary: 'Oklab spectral wave with localized blur, chromatic dispersion, and stardust.',
    technique: 'WebGL2 · Oklab wave',
    dotColor: '#34d399',
    previewGradient:
      'radial-gradient(circle at 50% 42%, rgba(56, 189, 248, 0.24), rgba(52, 211, 153, 0.14) 38%, rgba(14, 15, 17, 0.96) 74%)',
  },
  {
    id: 'dotwave',
    index: '02',
    name: 'DotWave',
    subpath: '@dentryrocks/lab/dotwave',
    registrySlug: 'dotwave',
    summary: 'Halftone dot-matrix wave with directional origins and RGB edge split.',
    technique: 'WebGL2 · SVG refraction',
    dotColor: '#f59e0b',
    previewGradient:
      'radial-gradient(circle at 50% 42%, rgba(245, 158, 11, 0.24), rgba(14, 15, 17, 0.96) 72%)',
  },
  {
    id: 'prism',
    index: '03',
    name: 'Optical Prism',
    subpath: '@dentryrocks/lab/prism',
    registrySlug: 'optical-prism',
    summary: 'Convex glass lens sweep with Cauchy dispersion and border glint.',
    technique: 'WebGL2 · Convex SVG loupe',
    dotColor: '#38bdf8',
    previewGradient:
      'radial-gradient(circle at 50% 42%, rgba(56, 189, 248, 0.22), rgba(14, 15, 17, 0.96) 72%)',
  },
  {
    id: 'ember',
    index: '04',
    name: 'Ember Burn',
    subpath: '@dentryrocks/lab/ember',
    registrySlug: 'ember-burn',
    summary: 'Carbon burn front with incandescent edge, GPU sparks, and heat haze.',
    technique: 'WebGL2 · Particle sparks',
    dotColor: '#ef4444',
    previewGradient:
      'radial-gradient(circle at 50% 42%, rgba(239, 68, 68, 0.24), rgba(14, 15, 17, 0.96) 72%)',
  },
  {
    id: 'mercury',
    index: '05',
    name: 'Liquid Mercury',
    subpath: '@dentryrocks/lab/mercury',
    registrySlug: 'liquid-mercury',
    summary: 'Radial & edge-coalescing metallic fluid with specular highlights and refraction.',
    technique: 'WebGL2 · Metaballs & fBM',
    dotColor: '#d4d4d8',
    previewGradient:
      'radial-gradient(circle at 50% 42%, rgba(212, 212, 216, 0.20), rgba(14, 15, 17, 0.96) 72%)',
  },
  {
    id: 'dither',
    index: '06',
    name: 'Bayer Dither',
    subpath: '@dentryrocks/lab/dither',
    registrySlug: 'bayer-dither',
    summary: 'Ordered Bayer 8×8 e-ink refresh with scan beam and line shift.',
    technique: 'WebGL2 · Ordered Bayer',
    dotColor: '#e4e4e7',
    previewGradient:
      'radial-gradient(circle at 50% 42%, rgba(228, 228, 231, 0.16), rgba(14, 15, 17, 0.96) 72%)',
  },
  {
    id: 'signal',
    index: '07',
    name: 'Signal Lock',
    subpath: '@dentryrocks/lab/signal',
    registrySlug: 'signal-lock',
    summary: 'Analog CRT relock with h-sync tear, phosphor beam, and degauss.',
    technique: 'WebGL2 · CRT sync tear',
    dotColor: '#22c55e',
    previewGradient:
      'radial-gradient(circle at 50% 42%, rgba(34, 197, 94, 0.20), rgba(14, 15, 17, 0.96) 72%)',
  },
];
