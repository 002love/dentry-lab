import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, '../public/r');

const DOTWAVE_WRAPPER = `'use client';

import { forwardRef } from 'react';
import {
  DotWave as DotWavePrimitive,
  type DotWaveHandle,
  type DotWaveProps,
} from '@dentryrocks/lab/react';

export {
  DEFAULT_DOTWAVE_CONFIG,
  DOTWAVE_ORIGINS,
  DOTWAVE_PALETTES,
  DOTWAVE_PRESETS,
  DOTWAVE_REVEAL_MODES,
  useDotWave,
  type DotWaveConfig,
  type DotWaveHandle,
  type DotWavePreset,
  type DotWavePresetName,
  type DotWaveProps,
  type DotWaveTriggerOptions,
  type FrameStats,
  type TransitionPhase,
  type UseDotWaveResult,
  type WaveOrigin,
  type WavePalette,
  type WaveRevealMode,
} from '@dentryrocks/lab/react';

export const DotWave = forwardRef<DotWaveHandle, DotWaveProps>(function DotWave(props, ref) {
  return <DotWavePrimitive ref={ref} {...props} />;
});
`;

const LIQUID_MERCURY_WRAPPER = `'use client';

import { forwardRef } from 'react';
import {
  LiquidMercury as LiquidMercuryPrimitive,
  type LiquidMercuryHandle,
  type LiquidMercuryProps,
} from '@dentryrocks/lab/react';

export {
  DEFAULT_MERCURY_CONFIG,
  LIQUID_MERCURY_PRESETS,
  MERCURY_MATERIALS,
  MERCURY_MODES,
  MERCURY_ORIGINS,
  useLiquidMercury,
  type LiquidMercuryConfig,
  type LiquidMercuryHandle,
  type LiquidMercuryPreset,
  type LiquidMercuryPresetName,
  type LiquidMercuryProps,
  type LiquidMercuryTriggerOptions,
  type MercuryFrameStats,
  type MercuryMaterial,
  type MercuryMode,
  type MercuryOrigin,
  type MercuryPhase,
  type UseLiquidMercuryResult,
} from '@dentryrocks/lab/react';

export const LiquidMercury = forwardRef<LiquidMercuryHandle, LiquidMercuryProps>(
  function LiquidMercury(props, ref) {
    return <LiquidMercuryPrimitive ref={ref} {...props} />;
  }
);
`;

const EMBER_BURN_WRAPPER = `'use client';

import { forwardRef } from 'react';
import {
  EmberBurn as EmberBurnPrimitive,
  type EmberBurnHandle,
  type EmberBurnProps,
} from '@dentryrocks/lab/react';

export {
  DEFAULT_EMBER_CONFIG,
  EMBER_BURN_PRESETS,
  EMBER_ORIGINS,
  EMBER_PALETTES,
  useEmberBurn,
  type EmberBurnConfig,
  type EmberBurnHandle,
  type EmberBurnPreset,
  type EmberBurnPresetName,
  type EmberBurnProps,
  type EmberBurnTriggerOptions,
  type EmberFrameStats,
  type EmberOrigin,
  type EmberPalette,
  type EmberPhase,
  type UseEmberBurnResult,
} from '@dentryrocks/lab/react';

export const EmberBurn = forwardRef<EmberBurnHandle, EmberBurnProps>(
  function EmberBurn(props, ref) {
    return <EmberBurnPrimitive ref={ref} {...props} />;
  }
);
`;

const BAYER_DITHER_WRAPPER = `'use client';

import { forwardRef } from 'react';
import {
  BayerDither as BayerDitherPrimitive,
  type BayerDitherHandle,
  type BayerDitherProps,
} from '@dentryrocks/lab/react';

export {
  BAYER_DITHER_PRESETS,
  DEFAULT_DITHER_CONFIG,
  DITHER_DIRECTIONS,
  DITHER_MATRICES,
  DITHER_PALETTES,
  useBayerDither,
  type BayerDitherConfig,
  type BayerDitherHandle,
  type BayerDitherPreset,
  type BayerDitherPresetName,
  type BayerDitherProps,
  type BayerDitherTriggerOptions,
  type DitherDirection,
  type DitherFrameStats,
  type DitherMatrix,
  type DitherPalette,
  type DitherPhase,
  type UseBayerDitherResult,
} from '@dentryrocks/lab/react';

export const BayerDither = forwardRef<BayerDitherHandle, BayerDitherProps>(
  function BayerDither(props, ref) {
    return <BayerDitherPrimitive ref={ref} {...props} />;
  }
);
`;

const SIGNAL_LOCK_WRAPPER = `'use client';

import { forwardRef } from 'react';
import {
  SignalLock as SignalLockPrimitive,
  type SignalLockHandle,
  type SignalLockProps,
} from '@dentryrocks/lab/react';

export {
  DEFAULT_SIGNAL_CONFIG,
  SIGNAL_LOCK_PRESETS,
  SIGNAL_PALETTES,
  useSignalLock,
  type SignalFrameStats,
  type SignalLockConfig,
  type SignalLockHandle,
  type SignalLockPreset,
  type SignalLockPresetName,
  type SignalLockProps,
  type SignalLockTriggerOptions,
  type SignalPalette,
  type SignalPhase,
  type UseSignalLockResult,
} from '@dentryrocks/lab/react';

export const SignalLock = forwardRef<SignalLockHandle, SignalLockProps>(
  function SignalLock(props, ref) {
    return <SignalLockPrimitive ref={ref} {...props} />;
  }
);
`;

const OPTICAL_PRISM_WRAPPER = `'use client';

import { forwardRef } from 'react';
import {
  OpticalPrism as OpticalPrismPrimitive,
  type OpticalPrismHandle,
  type OpticalPrismProps,
} from '@dentryrocks/lab/react';

export {
  DEFAULT_PRISM_CONFIG,
  OPTICAL_PRISM_PRESETS,
  PRISM_GLASSES,
  PRISM_SHAPES,
  useOpticalPrism,
  type OpticalPrismConfig,
  type OpticalPrismHandle,
  type OpticalPrismPreset,
  type OpticalPrismPresetName,
  type OpticalPrismProps,
  type OpticalPrismTriggerOptions,
  type PrismFrameStats,
  type PrismGlass,
  type PrismPhase,
  type PrismShape,
  type UseOpticalPrismResult,
} from '@dentryrocks/lab/react';

export const OpticalPrism = forwardRef<OpticalPrismHandle, OpticalPrismProps>(
  function OpticalPrism(props, ref) {
    return <OpticalPrismPrimitive ref={ref} {...props} />;
  }
);
`;

const SPECTRAL_WAVE_WRAPPER = `'use client';

import { forwardRef } from 'react';
import {
  SpectralWave as SpectralWavePrimitive,
  type SpectralWaveHandle,
  type SpectralWaveProps,
} from '@dentryrocks/lab/react';

export {
  DEFAULT_SPECTRAL_CONFIG,
  SPECTRAL_ORIGINS,
  SPECTRAL_PALETTES,
  SPECTRAL_WAVE_PRESETS,
  useSpectralWave,
  type SpectralFrameStats,
  type SpectralOrigin,
  type SpectralPalette,
  type SpectralPhase,
  type SpectralWaveConfig,
  type SpectralWaveHandle,
  type SpectralWavePreset,
  type SpectralWavePresetName,
  type SpectralWaveProps,
  type SpectralWaveTriggerOptions,
  type UseSpectralWaveResult,
} from '@dentryrocks/lab/react';

export const SpectralWave = forwardRef<SpectralWaveHandle, SpectralWaveProps>(
  function SpectralWave(props, ref) {
    return <SpectralWavePrimitive ref={ref} {...props} />;
  }
);
`;

const dotwaveItem = {
  $schema: 'https://ui.shadcn.com/schema/registry-item.json',
  name: 'dotwave',
  type: 'registry:ui',
  title: 'DotWave',
  author: 'dentry-lab <https://lab.dentry.rocks>',
  description:
    'Zero-dependency WebGL2 halftone wave and procedural SVG RGB-refraction transition for live DOM elements. No html2canvas or DOM snapshots.',
  dependencies: ['@dentryrocks/lab'],
  devDependencies: [],
  registryDependencies: [],
  files: [
    {
      path: 'registry/dotwave/dot-wave.tsx',
      target: 'components/ui/dot-wave.tsx',
      type: 'registry:ui',
      content: DOTWAVE_WRAPPER,
    },
  ],
  docs: 'Import { DotWave } from "@/components/ui/dot-wave" and pass a changing `trigger` prop to transition live children at the hidden midpoint.',
};

const mercuryItem = {
  $schema: 'https://ui.shadcn.com/schema/registry-item.json',
  name: 'liquid-mercury',
  type: 'registry:ui',
  title: 'Liquid Mercury',
  author: 'dentry-lab <https://lab.dentry.rocks>',
  description:
    'Zero-dependency WebGL2 liquid metal & sumi-ink dissolve (metaballs, domain-warped fBM, Voronoi) with synchronized convex SVG feDisplacementMap glass lensing over live DOM.',
  dependencies: ['@dentryrocks/lab'],
  devDependencies: [],
  registryDependencies: [],
  files: [
    {
      path: 'registry/liquid-mercury/liquid-mercury.tsx',
      target: 'components/ui/liquid-mercury.tsx',
      type: 'registry:ui',
      content: LIQUID_MERCURY_WRAPPER,
    },
  ],
  docs: 'Import { LiquidMercury } from "@/components/ui/liquid-mercury" and pass a changing `trigger` prop to melt and unveil live children beneath the liquid coalescence midpoint.',
};

const emberItem = {
  $schema: 'https://ui.shadcn.com/schema/registry-item.json',
  name: 'ember-burn',
  type: 'registry:ui',
  title: 'Ember Burn',
  author: 'dentry-lab <https://lab.dentry.rocks>',
  description:
    'Zero-dependency WebGL2 smoldering carbon burn front with razor-thin incandescent filament, patchy cooling rim embers, procedural GPU micro-sparks, and SVG convective heat haze over live DOM.',
  dependencies: ['@dentryrocks/lab'],
  devDependencies: [],
  registryDependencies: [],
  files: [
    {
      path: 'registry/ember-burn/ember-burn.tsx',
      target: 'components/ui/ember-burn.tsx',
      type: 'registry:ui',
      content: EMBER_BURN_WRAPPER,
    },
  ],
  docs: 'Import { EmberBurn } from "@/components/ui/ember-burn" and pass a changing `trigger` prop to smolder and unveil live children beneath the dark charcoal swap.',
};

const ditherItem = {
  $schema: 'https://ui.shadcn.com/schema/registry-item.json',
  name: 'bayer-dither',
  type: 'registry:ui',
  title: 'Bayer Dither',
  author: 'dentry-lab <https://lab.dentry.rocks>',
  description:
    'Zero-dependency WebGL2 e-ink refresh: true ordered Bayer 8×8 / 4×4 dither mask with a razor-thin scan beam, quantized trail, residual edge-pixel settle, and a stepped SVG line shift over live DOM.',
  dependencies: ['@dentryrocks/lab'],
  devDependencies: [],
  registryDependencies: [],
  files: [
    {
      path: 'registry/bayer-dither/bayer-dither.tsx',
      target: 'components/ui/bayer-dither.tsx',
      type: 'registry:ui',
      content: BAYER_DITHER_WRAPPER,
    },
  ],
  docs: 'Import { BayerDither } from "@/components/ui/bayer-dither" and pass a changing `trigger` prop to re-ink live children beneath the closed Bayer mask with a scan beam.',
};

const signalItem = {
  $schema: 'https://ui.shadcn.com/schema/registry-item.json',
  name: 'signal-lock',
  type: 'registry:ui',
  title: 'Signal Lock',
  author: 'dentry-lab <https://lab.dentry.rocks>',
  description:
    'Zero-dependency analog CRT signal relock: ragged SVG horizontal-sync tear with tear-following R/B fringes over live DOM, a false-start sag and collapse into a tilted, frayed phosphor beam, hunting lock-in, and a WebGL2 degauss afterglow with patchy scanlines.',
  dependencies: ['@dentryrocks/lab'],
  devDependencies: [],
  registryDependencies: [],
  files: [
    {
      path: 'registry/signal-lock/signal-lock.tsx',
      target: 'components/ui/signal-lock.tsx',
      type: 'registry:ui',
      content: SIGNAL_LOCK_WRAPPER,
    },
  ],
  docs: 'Import { SignalLock } from "@/components/ui/signal-lock" and pass a changing `trigger` prop: the old picture tears and collapses into a ragged phosphor beam, children swap invisibly at ~0.24, then the new state hunts for sync and the tube degausses.',
};

const prismItem = {
  $schema: 'https://ui.shadcn.com/schema/registry-item.json',
  name: 'optical-prism',
  type: 'registry:ui',
  title: 'Optical Prism',
  author: 'dentry-lab <https://lab.dentry.rocks>',
  description:
    'Zero-dependency liquid-glass lens sweep: a translucent WebGL2 crystal lens with analytic normals, prismatic caustics and a border glint, plus a live DOM SVG convex loupe (feDisplacementMap with Cauchy RGB dispersion). Works in Firefox, no backdrop-filter.',
  dependencies: ['@dentryrocks/lab'],
  devDependencies: [],
  registryDependencies: [],
  files: [
    {
      path: 'registry/optical-prism/optical-prism.tsx',
      target: 'components/ui/optical-prism.tsx',
      type: 'registry:ui',
      content: OPTICAL_PRISM_WRAPPER,
    },
  ],
  docs: 'Import { OpticalPrism } from "@/components/ui/optical-prism" and pass a changing `trigger` prop: the glass lens glides across live children and swaps them while its crest crosses the center.',
};

const spectralItem = {
  $schema: 'https://ui.shadcn.com/schema/registry-item.json',
  name: 'spectral-wave',
  type: 'registry:ui',
  title: 'Spectral Wave',
  author: 'dentry-lab <https://lab.dentry.rocks>',
  description:
    'Zero-dependency spectral refraction wave over live DOM: perceptually smooth Oklab iridescent WebGL2 wave with procedural micro-stardust and rounded-border rim glow, synchronized dual-stage localized progressive blur, and SVG R/G/B chromatic dispersion.',
  dependencies: ['@dentryrocks/lab'],
  devDependencies: [],
  registryDependencies: [],
  files: [
    {
      path: 'registry/spectral-wave/spectral-wave.tsx',
      target: 'components/ui/spectral-wave.tsx',
      type: 'registry:ui',
      content: SPECTRAL_WAVE_WRAPPER,
    },
  ],
  docs: 'Import { SpectralWave } from "@/components/ui/spectral-wave" and pass a changing `trigger` prop: an organic iridescent wave sweeps across live children, swaps them at the peak of localized blur and RGB dispersion (~0.41), and trails a soft chromatic rim around the border.',
};

const items = [
  dotwaveItem,
  mercuryItem,
  emberItem,
  ditherItem,
  signalItem,
  prismItem,
  spectralItem,
];

const registryManifest = {
  $schema: 'https://ui.shadcn.com/schema/registry.json',
  name: 'dentry-lab',
  homepage: 'https://lab.dentry.rocks',
  items: items.map((item) => ({
    name: item.name,
    type: item.type,
    title: item.title,
    description: item.description,
    dependencies: item.dependencies,
    files: item.files.map(({ path, target, type }) => ({ path, target, type })),
  })),
};

mkdirSync(OUT_DIR, { recursive: true });
for (const item of items) {
  writeFileSync(
    resolve(OUT_DIR, `${item.name}.json`),
    JSON.stringify(item, null, 2) + '\n'
  );
}
writeFileSync(
  resolve(OUT_DIR, 'registry.json'),
  JSON.stringify(registryManifest, null, 2) + '\n'
);

console.log(
  `[registry] Generated ${items.map((i) => `${i.name}.json (${i.files.length} file)`).join(', ')}`
);
