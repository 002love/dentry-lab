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

const items = [dotwaveItem, mercuryItem];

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
