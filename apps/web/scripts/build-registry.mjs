import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LAB_SRC = resolve(__dirname, '../../../packages/lab/src');
const OUT_DIR = resolve(__dirname, '../public/r');

function readLab(relPath) {
  return readFileSync(resolve(LAB_SRC, relPath), 'utf8');
}

function stripJsExt(code) {
  return code.replace(/(from\s+['"]\.[^'"]+)\.js(['"])/g, '$1$2');
}

function rewriteEffectImports(code) {
  return stripJsExt(code).replaceAll('../../engine/index', '../engine/index');
}

function buildEngineFiles(slug) {
  return ['color.ts', 'scheduler.ts', 'svg.ts', 'webgl.ts', 'index.ts'].map((name) => ({
    path: `registry/${slug}/engine/${name}`,
    target: `components/${slug}/engine/${name}`,
    type: 'registry:lib',
    content: stripJsExt(readLab(`engine/${name}`)),
  }));
}

function buildEffectFiles(slug, srcFolder) {
  return ['types.ts', 'shader.ts', 'svgFilter.ts', 'controller.ts', 'index.ts'].map((name) => ({
    path: `registry/${slug}/effect/${name}`,
    target: `components/${slug}/effect/${name}`,
    type: 'registry:lib',
    content: rewriteEffectImports(readLab(`effects/${srcFolder}/${name}`)),
  }));
}

function rewriteDotWaveReactImports(code) {
  return stripJsExt(code)
    .replaceAll('../effects/dotwave/index', './effect/index')
    .replaceAll('../engine/index', './engine/index')
    .replaceAll('./DotWave', './dot-wave');
}

function rewriteMercuryReactImports(code) {
  return stripJsExt(code)
    .replaceAll('../effects/mercury/index', './effect/index')
    .replaceAll('../engine/index', './engine/index')
    .replaceAll('./LiquidMercury', './liquid-mercury');
}

const dotwaveFiles = [
  ...buildEngineFiles('dotwave'),
  ...buildEffectFiles('dotwave', 'dotwave'),
  {
    path: 'registry/dotwave/dot-wave.tsx',
    target: 'components/dotwave/dot-wave.tsx',
    type: 'registry:ui',
    content: rewriteDotWaveReactImports(readLab('react/DotWave.tsx')),
  },
  {
    path: 'registry/dotwave/use-dot-wave.ts',
    target: 'components/dotwave/use-dot-wave.ts',
    type: 'registry:hook',
    content: rewriteDotWaveReactImports(readLab('react/useDotWave.ts')),
  },
];

const dotwaveItem = {
  $schema: 'https://ui.shadcn.com/schema/registry-item.json',
  name: 'dotwave',
  type: 'registry:ui',
  title: 'DotWave',
  author: 'dentry-lab <https://lab.dentry.rocks>',
  description:
    'Zero-dependency WebGL2 halftone wave and procedural SVG RGB-refraction transition for live DOM elements. No html2canvas or DOM snapshots.',
  dependencies: [],
  devDependencies: [],
  registryDependencies: [],
  files: dotwaveFiles,
  docs: 'Import { DotWave } from "@/components/dotwave/dot-wave" and pass a changing `trigger` prop to transition live children at the hidden midpoint.',
};

const mercuryFiles = [
  ...buildEngineFiles('liquid-mercury'),
  ...buildEffectFiles('liquid-mercury', 'mercury'),
  {
    path: 'registry/liquid-mercury/liquid-mercury.tsx',
    target: 'components/liquid-mercury/liquid-mercury.tsx',
    type: 'registry:ui',
    content: rewriteMercuryReactImports(readLab('react/LiquidMercury.tsx')),
  },
  {
    path: 'registry/liquid-mercury/use-liquid-mercury.ts',
    target: 'components/liquid-mercury/use-liquid-mercury.ts',
    type: 'registry:hook',
    content: rewriteMercuryReactImports(readLab('react/useLiquidMercury.ts')),
  },
];

const mercuryItem = {
  $schema: 'https://ui.shadcn.com/schema/registry-item.json',
  name: 'liquid-mercury',
  type: 'registry:ui',
  title: 'Liquid Mercury',
  author: 'dentry-lab <https://lab.dentry.rocks>',
  description:
    'Zero-dependency WebGL2 liquid metal & sumi-ink dissolve (metaballs, domain-warped fBM, Voronoi) with synchronized convex SVG feDisplacementMap glass lensing over live DOM.',
  dependencies: [],
  devDependencies: [],
  registryDependencies: [],
  files: mercuryFiles,
  docs: 'Import { LiquidMercury } from "@/components/liquid-mercury/liquid-mercury" and pass a changing `trigger` prop to melt and unveil live children beneath the liquid coalescence midpoint.',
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
  `[registry] Generated ${items.map((i) => `${i.name}.json (${i.files.length} files)`).join(', ')}`
);
