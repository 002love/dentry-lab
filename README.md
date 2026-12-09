# dentry-lab

[![npm version](https://img.shields.io/npm/v/@dentryrocks/lab?style=flat-square&color=111111)](https://www.npmjs.com/package/@dentryrocks/lab)
[![license](https://img.shields.io/npm/l/@dentryrocks/lab?style=flat-square&color=111111)](./LICENSE)
[![Socket Badge](https://socket.dev/api/badge/npm/package/@dentryrocks/lab)](https://socket.dev/npm/package/@dentryrocks/lab)

Zero-dependency WebGL2 shader and procedural SVG transitions for live DOM elements — powering **[lab.dentry.rocks](https://lab.dentry.rocks)**.

## Live Playground

Explore interactive presets, tune shader uniforms in real time, and copy ready-to-use React / Vanilla TS snippets at **[lab.dentry.rocks](https://lab.dentry.rocks)**.

## Effects

| Effect | Entry Point | Description |
| --- | --- | --- |
| **DotWave** | `@dentryrocks/lab/dotwave` | Halftone dot-matrix wave dissolve & reveal with directional origins and color palettes |
| **Liquid Mercury** | `@dentryrocks/lab/mercury` | Coalescing metallic/ink fluid transition with specular reflections and organic viscosity |
| **Ember Burn** | `@dentryrocks/lab/ember` | Smoldering carbon burn front with razor-thin incandescent edge, cooling rim embers, GPU sparks, and SVG heat haze |
| **Bayer Dither** | `@dentryrocks/lab/dither` | E-ink refresh through a true ordered Bayer 8×8 / 4×4 dither mask with a razor-thin scan beam, residual edge-pixel settle, and stepped SVG line shift |
| **Signal Lock** | `@dentryrocks/lab/signal` | Analog CRT / oscilloscope relock: ragged SVG h-sync tear with tear-following R/B fringes, collapse into a tilted frayed phosphor beam, hunting lock-in, degauss purity blotches and patchy scanlines |
| **Optical Prism** | `@dentryrocks/lab/prism` | Liquid-glass lens sweep: translucent crystal lens with prismatic caustics, live DOM SVG convex loupe with Cauchy dispersion, and a crystal border glint |

## Highlights

- **Zero runtime dependencies** — `react >= 18` is an optional peer dependency
- **Live DOM + WebGL2 + Procedural SVG** — no `html2canvas` and no static DOM snapshots
- **Next.js App Router / RSC ready** — `@dentryrocks/lab/react` preserves `"use client"` in built output
- **Shared lazy WebGL2 context pool** — 0 contexts allocated on mount; 1 shared WebGL2 context across 20+ cards
- **Tree-shakeable ESM** — subpath exports (`./dotwave`, `./mercury`, `./ember`, `./dither`, `./signal`, `./prism`, `./react`) with `"sideEffects": false`
- **Resilient & accessible** — honors `prefers-reduced-motion`, SSR-safe imports, auto-pauses offscreen / hidden tabs, recovers from `webglcontextlost`, and falls back cleanly when WebGL2 is unavailable

## Quick Start

### Install via npm / pnpm

```bash
pnpm add @dentryrocks/lab
# or
npm install @dentryrocks/lab
```

### Or install via shadcn CLI

```bash
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/dotwave.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/liquid-mercury.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/ember-burn.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/bayer-dither.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/signal-lock.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/optical-prism.json
```

### React Example

```tsx
import { useState } from 'react';
import { DotWave, DOTWAVE_PRESETS } from '@dentryrocks/lab/react';

export function EnvironmentCard() {
  const [env, setEnv] = useState<'staging' | 'production'>('staging');

  return (
    <DotWave
      trigger={env}
      {...DOTWAVE_PRESETS.quickSwitch}
      palette={env === 'production' ? 'warm' : 'prism'}
      bgColor="#232327"
      borderRadius={26}
    >
      <button onClick={() => setEnv((v) => (v === 'staging' ? 'production' : 'staging'))}>
        {env}
      </button>
    </DotWave>
  );
}
```

For full API docs, Vanilla JS/TS examples, presets, and fallback behavior, see [`packages/lab/README.md`](./packages/lab/README.md).

## Monorepo Structure

```text
.
├── packages/
│   └── lab/        # @dentryrocks/lab — core WebGL2/SVG engine, effects, and React bindings
└── apps/
    └── web/        # lab.dentry.rocks — interactive playground & shadcn registry generator
```

## Development

Requires **Node.js >= 22** and **pnpm >= 10**.

```bash
pnpm install
pnpm dev          # Start lab.dentry.rocks playground
pnpm typecheck    # Typecheck all workspace packages
pnpm build        # Build @dentryrocks/lab + web app
```

## Branching & Releases

- **`dev`** — active development branch (open feature PRs against `dev`)
- **`main`** — production release branch; merging into `main` automatically versions and publishes `@dentryrocks/lab` to npm via **GitHub Actions + npm Trusted Publishing (OIDC)** with provenance attestations whenever `packages/lab` changes

Conventional commit prefixes (`fix:`, `feat:`, `feat!:`) control automatic semver bumps (`patch`, `minor`, `major`).

## License

[MIT](./LICENSE)
