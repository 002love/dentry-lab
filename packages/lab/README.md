# @dentryrocks/lab

[![npm version](https://img.shields.io/npm/v/@dentryrocks/lab?style=flat-square&color=111111)](https://www.npmjs.com/package/@dentryrocks/lab)
[![license](https://img.shields.io/npm/l/@dentryrocks/lab?style=flat-square&color=111111)](https://github.com/002love/dentry-lab/blob/main/LICENSE)
[![Socket Badge](https://socket.dev/api/badge/npm/package/@dentryrocks/lab)](https://socket.dev/npm/package/@dentryrocks/lab)

Zero-dependency WebGL2 shader and procedural SVG transitions for live DOM elements. Interactive playground at [lab.dentry.rocks](https://lab.dentry.rocks).

## Features

- **0 runtime dependencies** (`react >= 18` is an optional peer dependency)
- **Live DOM + WebGL2 + Procedural SVG Filter** — no `html2canvas` and no DOM snapshots
- **Next.js App Router / RSC ready** — `@dentryrocks/lab/react` ships with `"use client"` preserved in `dist/`
- **Shared lazy WebGL2 context pool** — mounting 20+ cards on a page allocates 0 contexts until triggered and shares 1 WebGL2 context across all instances
- **Lifecycle & visibility hygiene** — auto-pauses on `document.hidden` (`visibilitychange`) and offscreen elements (`IntersectionObserver`), recovers from `webglcontextlost` / `webglcontextrestored`
- **Accessible & resilient** — honors `prefers-reduced-motion`, safe for SSR imports, and falls back to an immediate clean DOM swap when WebGL2 is unavailable

## Installation

```bash
pnpm add @dentryrocks/lab
# or: npm install @dentryrocks/lab
```

Or add a thin React wrapper directly to `components/ui/` via the shadcn CLI (installs `@dentryrocks/lab`):

```bash
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/dotwave.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/liquid-mercury.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/ember-burn.json
```

## Entry Points & Bundle Size

All entry points are ESM with `"sideEffects": false` for full tree-shaking. Sizes below include required shared engine chunks (minified + gzip level 9):

| Entry Point | Exports | Minified | Gzipped |
| --- | --- | ---: | ---: |
| `@dentryrocks/lab/dotwave` | DotWave controller, shader, SVG filter, presets | 43.71 kB | **13.12 kB** |
| `@dentryrocks/lab/mercury` | LiquidMercury controller, shader, SVG filter, presets | 52.93 kB | **16.16 kB** |
| `@dentryrocks/lab` | Full framework-agnostic core (both effects + engine) | 84.74 kB | **25.45 kB** |
| `@dentryrocks/lab/react` | `"use client"` React components & hooks (both effects; tree-shakeable) | 96.12 kB | **27.55 kB** |

## Usage (React)

### DotWave

```tsx
import { useState } from 'react';
import { DotWave, DOTWAVE_PRESETS } from '@dentryrocks/lab/react';

export function Card() {
  const [env, setEnv] = useState<'staging' | 'production'>('staging');

  return (
    <DotWave
      trigger={env}
      {...DOTWAVE_PRESETS.quickSwitch}
      palette={env === 'production' ? 'warm' : 'prism'}
      bgColor="#232327"
      borderRadius={26}
    >
      {/* Previous children stay mounted during dissolve and swap at the hidden midpoint */}
      <button onClick={() => setEnv((v) => (v === 'staging' ? 'production' : 'staging'))}>
        {env}
      </button>
    </DotWave>
  );
}
```

### Liquid Mercury / Ink Dissolve

```tsx
import { useState } from 'react';
import { LiquidMercury, LIQUID_MERCURY_PRESETS } from '@dentryrocks/lab/react';

export function BillingModal() {
  const [plan, setPlan] = useState<'pro' | 'scale'>('pro');

  return (
    <LiquidMercury
      trigger={plan}
      {...LIQUID_MERCURY_PRESETS.quickMelt}
      material={plan === 'scale' ? 'gold' : 'mercury'}
      bgColor="#1b1b1b"
      borderRadius={26}
    >
      <button onClick={() => setPlan((v) => (v === 'pro' ? 'scale' : 'pro'))}>
        {plan}
      </button>
    </LiquidMercury>
  );
}
```

For imperative control (`trigger`, `renderAt`, `cancel`, `getStats`), use `useDotWave()` or `useLiquidMercury()` with a `ref`.

## Usage (Vanilla JS/TS)

Import only the effect you need via subpath exports:

```ts
import { createDotWave, DOTWAVE_PRESETS } from '@dentryrocks/lab/dotwave';

const wave = createDotWave({
  card: document.querySelector('#card')!,
  content: document.querySelector('#card-content')!,
  ...DOTWAVE_PRESETS.quickSwitch,
  bgColor: '#232327',
  borderRadius: 26,
});

wave.trigger('warm', () => {
  // Swap DOM content at the hidden midpoint
});
```

```ts
import { createLiquidMercury, LIQUID_MERCURY_PRESETS } from '@dentryrocks/lab/mercury';

const mercury = createLiquidMercury({
  card: document.querySelector('#modal')!,
  content: document.querySelector('#modal-content')!,
  ...LIQUID_MERCURY_PRESETS.quickMelt,
  bgColor: '#1b1b1b',
  borderRadius: 26,
});

mercury.trigger('mercury', () => {
  // Swap DOM content beneath full liquid coalescence
});
```

## Presets

Both effects include showcase presets (2.1–2.9s) and fast product-UI presets (0.9–0.95s):

- **`DOTWAVE_PRESETS`**: `quickSwitch` (900ms), `monoMinimal` (2100ms), `auroraBurst` (2500ms), `prismDissolve` (2600ms), `solarWave` (2900ms)
- **`LIQUID_MERCURY_PRESETS`**: `quickMelt` (950ms), `cobaltGlass` (2150ms), `quicksilver` (2200ms), `obsidianInk` (2300ms), `moltenGold` (2350ms)
- **`EMBER_BURN_PRESETS`**: `quickScorch` (950ms), `silverCinder` (2400ms), `arcWeld` (2450ms), `carbonEmber` (2600ms), `arcaneAsh` (2650ms)

## Limitations & Fallbacks

- **WebGL2 unavailable:** If the browser or environment does not support WebGL2 (e.g., disabled GPU, legacy WebView, headless mode), `trigger()` skips shader rendering and immediately performs a clean DOM swap (`onSwap` + `onComplete`) without throwing.
- **Reduced motion:** When `prefers-reduced-motion: reduce` is active (unless overridden via `setReducedMotionOverride(false)`), transitions complete immediately with a direct DOM swap.
- **Context loss & background tabs:** Active transitions pause automatically on `webglcontextlost`, `document.hidden`, or when scrolled out of the viewport, and resume cleanly when restored/visible.
- **SSR:** All modules are safe to import in Node/SSR environments (no top-level `window` or `document` access).

## License

MIT
