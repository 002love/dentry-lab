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

function rewriteReactImports(code) {
  return stripJsExt(code)
    .replaceAll('../effects/dotwave/index', './effect/index')
    .replaceAll('../engine/index', './engine/index')
    .replaceAll('./DotWave', './dot-wave');
}

function rewriteEffectImports(code) {
  return stripJsExt(code).replaceAll('../../engine/index', '../engine/index');
}

const files = [
  // Engine primitives
  ...['color.ts', 'scheduler.ts', 'svg.ts', 'webgl.ts', 'index.ts'].map((name) => ({
    path: `registry/dotwave/engine/${name}`,
    target: `components/dotwave/engine/${name}`,
    type: 'registry:lib',
    content: stripJsExt(readLab(`engine/${name}`)),
  })),
  // DotWave core effect
  ...['types.ts', 'shader.ts', 'svgFilter.ts', 'controller.ts', 'index.ts'].map((name) => ({
    path: `registry/dotwave/effect/${name}`,
    target: `components/dotwave/effect/${name}`,
    type: 'registry:lib',
    content: rewriteEffectImports(readLab(`effects/dotwave/${name}`)),
  })),
  // React component & hook
  {
    path: 'registry/dotwave/dot-wave.tsx',
    target: 'components/dotwave/dot-wave.tsx',
    type: 'registry:ui',
    content: rewriteReactImports(readLab('react/DotWave.tsx')),
  },
  {
    path: 'registry/dotwave/use-dot-wave.ts',
    target: 'components/dotwave/use-dot-wave.ts',
    type: 'registry:hook',
    content: rewriteReactImports(readLab('react/useDotWave.ts')),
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
  files,
  docs: 'Import { DotWave } from "@/components/dotwave/dot-wave" and pass a changing `trigger` prop to transition live children at the hidden midpoint.',
};

const registryManifest = {
  $schema: 'https://ui.shadcn.com/schema/registry.json',
  name: 'dentry-lab',
  homepage: 'https://lab.dentry.rocks',
  items: [
    {
      name: dotwaveItem.name,
      type: dotwaveItem.type,
      title: dotwaveItem.title,
      description: dotwaveItem.description,
      dependencies: dotwaveItem.dependencies,
      files: dotwaveItem.files.map(({ path, target, type }) => ({ path, target, type })),
    },
  ],
};

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(resolve(OUT_DIR, 'dotwave.json'), JSON.stringify(dotwaveItem, null, 2) + '\n');
writeFileSync(resolve(OUT_DIR, 'registry.json'), JSON.stringify(registryManifest, null, 2) + '\n');

console.log(`[registry] Generated ${files.length} files into apps/web/public/r/dotwave.json`);
