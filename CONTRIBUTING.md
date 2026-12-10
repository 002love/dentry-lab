# Contributing to dentry-lab

Thanks for your interest in contributing to `@dentryrocks/lab`!

## Development Setup

Requires **Node.js >= 22** and **pnpm >= 10**.

```bash
git clone https://github.com/002love/dentry-lab.git
cd dentry-lab
pnpm install
pnpm dev
```

Before opening a PR, make sure both typechecking and builds pass:

```bash
pnpm typecheck
pnpm build
```

## Branching & Commit Conventions

- Target **`dev`** for all feature and bug-fix pull requests (`main` is the production release branch).
- Use [Conventional Commits](https://www.conventionalcommits.org/):
  - `fix:` — patch release
  - `feat:` — minor release
  - `feat!:` — major release
  - `docs:`, `chore:`, `refactor:` — non-release or maintenance changes

## Ideas for First Contributions

- **New palettes & presets** for any of the 7 effects (`SpectralWave`, `DotWave`, `OpticalPrism`, `EmberBurn`, `LiquidMercury`, `BayerDither`, `SignalLock`)
- **Framework wrappers** (Vue, Svelte, Solid, Astro) built on top of the framework-agnostic `@dentryrocks/lab/<effect>` subpath controllers
- **Interactive examples** (Next.js App Router, Vite, Astro starter templates)
- **Accessibility & browser compatibility fixes** (Safari / Firefox SVG filter parity, `prefers-reduced-motion` edge cases)
- **New shader transition proposals** — open an issue or discussion describing the visual mechanic, midpoint swap moment, and fallback behavior before writing code

## Design Principles

Every effect in `@dentryrocks/lab` should follow these constraints:

1. **Zero runtime dependencies** in `packages/lab`.
2. **Live DOM only** — no `html2canvas` or DOM snapshotting.
3. **Shared lazy WebGL2 context pool** — 0 contexts allocated on mount; clean recovery on `webglcontextlost`.
4. **Accessible by default** — respect `prefers-reduced-motion`, SSR-safe imports, and clean instant DOM swap when WebGL2 is unavailable.
5. **Tree-shakeable ESM** — each effect ships as an independent subpath export with `"sideEffects": false`.
