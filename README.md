<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/logo-light.svg" />
    <img src="./apps/web/public/logo-light.svg" alt="dentry-lab logo" width="48" height="48" />
  </picture>
</p>

# dentry-lab

[![npm version](https://img.shields.io/npm/v/@dentryrocks/lab?style=flat-square&color=111111)](https://www.npmjs.com/package/@dentryrocks/lab)
[![license](https://img.shields.io/npm/l/@dentryrocks/lab?style=flat-square&color=111111)](./LICENSE)
[![Socket Badge](https://socket.dev/api/badge/npm/package/@dentryrocks/lab)](https://socket.dev/npm/package/@dentryrocks/lab)

**Shader transitions for live DOM.** Seven zero-dependency WebGL2 and procedural SVG effects that run *over* your real React & TypeScript components — no `html2canvas`, no DOM snapshots, `npx shadcn add` ready.

Interactive playground & presets: **[lab.dentry.rocks](https://lab.dentry.rocks)**

https://github.com/user-attachments/assets/7b44b146-3650-4831-8eca-232ca5f8d8a9

## Why `@dentryrocks/lab`?

- **No `html2canvas`, no DOM rasterization:** Most shader UI libraries screenshot your DOM onto a texture (slow, breaks web fonts, iframes, inputs, and selection). `@dentryrocks/lab` composites WebGL2 + procedural SVG filters directly *over* live DOM and swaps children at the hidden midpoint — your UI stays interactive, crisp, and accessible.
- **1 shared WebGL2 context across 20+ cards:** Mounting cards allocates **0** contexts until triggered. Active transitions share a lazy WebGL2 context pool and auto-pause offscreen (`IntersectionObserver`) or in background tabs (`visibilitychange`).
- **Pairs with CSS View Transitions:** Use View Transitions for layout/route morphs and `@dentryrocks/lab` for tactile, shader-driven state changes inside cards, payment modals, deploy badges, and AI responses.
- **Zero runtime dependencies & tree-shakeable:** `react >= 18` is an optional peer dependency; each effect is an independent ESM subpath (`9.4–16.7 kB` gzipped per effect + `6.5 kB` shared engine).

## The 7 Effects

Click any preview to test presets, tune uniforms in real time, and copy React / Vanilla TS snippets:

| | |
| :---: | :---: |
| [![Spectral Wave](./apps/web/src/assets/previews/spectral.webp)](https://lab.dentry.rocks/?effect=spectral)<br>**[Spectral Wave](https://lab.dentry.rocks/?effect=spectral)** · `@dentryrocks/lab/spectral`<br>Oklab iridescent wave with localized blur, chromatic dispersion, and stardust | [![DotWave](./apps/web/src/assets/previews/dotwave.webp)](https://lab.dentry.rocks/?effect=dotwave)<br>**[DotWave](https://lab.dentry.rocks/?effect=dotwave)** · `@dentryrocks/lab/dotwave`<br>Halftone dot-matrix dissolve & reveal with directional origins and RGB split |
| [![Optical Prism](./apps/web/src/assets/previews/prism.webp)](https://lab.dentry.rocks/?effect=prism)<br>**[Optical Prism](https://lab.dentry.rocks/?effect=prism)** · `@dentryrocks/lab/prism`<br>Liquid-glass lens sweep with SVG convex loupe & Cauchy dispersion (works in Firefox) | [![Ember Burn](./apps/web/src/assets/previews/ember.webp)](https://lab.dentry.rocks/?effect=ember)<br>**[Ember Burn](https://lab.dentry.rocks/?effect=ember)** · `@dentryrocks/lab/ember`<br>Smoldering carbon burn front with incandescent edge, GPU sparks, and heat haze |
| [![Liquid Mercury](./apps/web/src/assets/previews/mercury.webp)](https://lab.dentry.rocks/?effect=mercury)<br>**[Liquid Mercury](https://lab.dentry.rocks/?effect=mercury)** · `@dentryrocks/lab/mercury`<br>Coalescing metallic/ink fluid transition with specular reflections and droplet lensing | [![Bayer Dither](./apps/web/src/assets/previews/dither.webp)](https://lab.dentry.rocks/?effect=dither)<br>**[Bayer Dither](https://lab.dentry.rocks/?effect=dither)** · `@dentryrocks/lab/dither`<br>Ordered Bayer 8×8 / 4×4 e-ink refresh with razor-thin scan beam and line shift |
| [![Signal Lock](./apps/web/src/assets/previews/signal.webp)](https://lab.dentry.rocks/?effect=signal)<br>**[Signal Lock](https://lab.dentry.rocks/?effect=signal)** · `@dentryrocks/lab/signal`<br>Analog CRT / oscilloscope relock with h-sync tear, phosphor beam, and degauss | **[Explore all 7 live →](https://lab.dentry.rocks)**<br>Next.js App Router / RSC ready · `prefers-reduced-motion` · SSR-safe · WebGL2 fallback |

## Quick Start

### Install via pnpm / npm

```bash
pnpm add @dentryrocks/lab
# or
npm install @dentryrocks/lab
```

### Or add via shadcn CLI

Installs `@dentryrocks/lab` and drops a typed `"use client"` wrapper directly into `components/ui/`:

```bash
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/spectral-wave.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/dotwave.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/optical-prism.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/ember-burn.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/liquid-mercury.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/bayer-dither.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/signal-lock.json
```

### React Example (Spectral Wave)

```tsx
import { useState } from 'react';
import { SpectralWave, SPECTRAL_WAVE_PRESETS } from '@dentryrocks/lab/react';

export function PaymentCard() {
  const [paid, setPaid] = useState(false);

  return (
    <SpectralWave
      trigger={paid}
      {...SPECTRAL_WAVE_PRESETS.prismVeil}
      palette={paid ? 'emerald' : 'iridescent'}
      bgColor="#161618"
      borderRadius={26}
    >
      <button onClick={() => setPaid((v) => !v)}>
        {paid ? 'Sent $1,250.00' : 'Pay $1,250.00 with Apple Pay'}
      </button>
    </SpectralWave>
  );
}
```

For full API docs, bundle sizes per entry point, Vanilla JS/TS examples, presets, and fallback behavior, see [`packages/lab/README.md`](./packages/lab/README.md).

## AI Coding Agents

Machine-readable docs for Cursor, Claude Code, and other AI coding assistants:

- Concise index: **[lab.dentry.rocks/llms.txt](https://lab.dentry.rocks/llms.txt)**
- Full API reference: **[lab.dentry.rocks/llms-full.txt](https://lab.dentry.rocks/llms-full.txt)**

## Monorepo Structure

```text
.
├── packages/
│   └── lab/        # @dentryrocks/lab — core WebGL2/SVG engine, 7 effects, and React bindings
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

## Contributing

Contributions, new palettes, framework adapters (Vue / Svelte / Astro), and effect ideas are welcome! See [`CONTRIBUTING.md`](./CONTRIBUTING.md) to get started.

## Branching & Releases

- **`dev`** — active development branch (open feature PRs against `dev`)
- **`main`** — production release branch; merging into `main` automatically versions and publishes `@dentryrocks/lab` to npm via **GitHub Actions + npm Trusted Publishing (OIDC)** with provenance attestations whenever `packages/lab` changes

Conventional commit prefixes (`fix:`, `feat:`, `feat!:`) control automatic semver bumps (`patch`, `minor`, `major`).

## License

[MIT](./LICENSE)
