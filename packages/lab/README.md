# @dentryrocks/lab

[![npm version](https://img.shields.io/npm/v/@dentryrocks/lab?style=flat-square&color=111111)](https://www.npmjs.com/package/@dentryrocks/lab)
[![license](https://img.shields.io/npm/l/@dentryrocks/lab?style=flat-square&color=111111)](https://github.com/002love/dentry-lab/blob/main/LICENSE)
[![Socket Badge](https://socket.dev/api/badge/npm/package/@dentryrocks/lab)](https://socket.dev/npm/package/@dentryrocks/lab)

Zero-dependency WebGL2 shader and procedural SVG transitions for live DOM elements — **7 effects**, no `html2canvas`, no DOM snapshots. Interactive playground at [lab.dentry.rocks](https://lab.dentry.rocks).

## Why Live DOM Shaders?

Other transition libraries rasterize your DOM with `html2canvas` (slow, breaks web fonts, iframes, inputs, and text selection). `@dentryrocks/lab` renders WebGL2 + procedural SVG filters **over** your live DOM and swaps children at the hidden midpoint, keeping your UI interactive and accessible.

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
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/spectral-wave.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/dotwave.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/optical-prism.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/ember-burn.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/liquid-mercury.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/bayer-dither.json
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/signal-lock.json
```

## Entry Points & Bundle Size

All entry points are tree-shakeable ESM with `"sideEffects": false`. Import a single effect to pay only for that shader + the shared WebGL2/SVG engine chunk (`22.53 kB` min / **6.47 kB gzip**):

| Entry Point | Exports | Effect Chunk (min) | Effect Chunk (gzip) | With Shared Engine (gzip) |
| --- | --- | ---: | ---: | ---: |
| `@dentryrocks/lab/dither` | BayerDither controller, shader, SVG line-shift filter, presets | 31.07 kB | **9.37 kB** | 15.84 kB |
| `@dentryrocks/lab/dotwave` | DotWave controller, shader, SVG filter, presets | 36.07 kB | **10.33 kB** | 16.80 kB |
| `@dentryrocks/lab/ember` | EmberBurn controller, shader, GPU sparks, SVG heat haze, presets | 41.23 kB | **11.94 kB** | 18.41 kB |
| `@dentryrocks/lab/mercury` | LiquidMercury controller, shader, SVG droplet filter, presets | 45.72 kB | **13.24 kB** | 19.71 kB |
| `@dentryrocks/lab/prism` | OpticalPrism controller, shader, SVG convex loupe, presets | 45.96 kB | **13.53 kB** | 20.00 kB |
| `@dentryrocks/lab/signal` | SignalLock controller, shader, SVG h-sync tear filter, presets | 50.09 kB | **14.59 kB** | 21.06 kB |
| `@dentryrocks/lab/spectral` | SpectralWave controller, Oklab shader, SVG chromatic wave filter, presets | 58.55 kB | **16.70 kB** | 23.17 kB |
| `@dentryrocks/lab/react` | `"use client"` React components & hooks (tree-shakeable wrapper) | 68.62 kB | **6.28 kB** | + chosen effect(s) |

## Usage (React)

### Spectral Wave (Oklab Iridescent Sweep)

```tsx
import { useState } from 'react';
import { SpectralWave, SPECTRAL_WAVE_PRESETS } from '@dentryrocks/lab/react';

export function PaymentCard() {
  const [paid, setPaid] = useState(false);

  return (
    <SpectralWave
      trigger={paid}
      {...SPECTRAL_WAVE_PRESETS.prismVeil}
      palette={paid ? 'emerald' : 'iridescent'} // 'iridescent' | 'emerald' | 'azure' | 'aurora'
      origin="bottom" // 'bottom' | 'top' | 'left' | 'center'
      bgColor="#161618"
      borderRadius={26}
    >
      <button onClick={() => setPaid((v) => !v)}>
        {paid ? 'Sent $1,250.00' : 'Pay $1,250.00'}
      </button>
    </SpectralWave>
  );
}
```

`SpectralWave` props: `palette` (`iridescent | emerald | azure | aurora`), `origin` (`bottom | top | left | center`), `originPoint` (`[x, y]` in `0..1` for radial launches from a pointer/button), `durationMs`, `intensity` (`0.4..1.8`), `dispersion` (`0..2`), `blur` (`0..2`), `sparkles` (`0..1`), `rimGlow` (`0..1`), `breathe`.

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

### Bayer Dither / E-Ink

```tsx
import { useState } from 'react';
import { BayerDither, BAYER_DITHER_PRESETS } from '@dentryrocks/lab/react';

export function RecorderCard() {
  const [recording, setRecording] = useState(false);

  return (
    <BayerDither
      trigger={recording}
      {...BAYER_DITHER_PRESETS.einkRefresh}
      palette={recording ? 'laser' : 'eink'}
      bgColor="#1b1b1b"
      borderRadius={26}
    >
      {/* Old content collapses through an ordered Bayer 8×8 mask, swaps while fully inked,
          then a razor-thin scan beam re-inks the new content row by row */}
      <button onClick={() => setRecording((v) => !v)}>
        {recording ? 'Stop & Save' : 'Start Recording'}
      </button>
    </BayerDither>
  );
}
```

`BayerDither` props: `palette` (`eink | phosphor | laser | cyber`), `direction` (`top | bottom | left | radial`), `matrix` (`bayer8 | bayer4 | stochastic`), `pixelSize` (2–6 CSS px, snapped to whole device pixels), `scanGlow` (0–1.6), `scanJitter` (0–2, `0` disables the SVG filter), `settleTail` (0–1), `durationMs`, `breathe`.

### Signal Lock / CRT Relock

A cinematic analog relock that is never the same twice: a ragged horizontal sync tear with R/B fringes that follow it, a false-start sag, a collapse into a tilted, frayed phosphor beam, a lock-in that hunts for sync in uneven hops, and a degauss afterglow of colour-purity blotches. Every element in the container, CTA included, goes through the relock.

```tsx
import { useState } from 'react';
import { SignalLock, SIGNAL_LOCK_PRESETS } from '@dentryrocks/lab/react';

export function MonitorCard() {
  const [feed, setFeed] = useState<'program' | 'scope'>('program');

  return (
    <SignalLock
      trigger={feed}
      {...SIGNAL_LOCK_PRESETS.studioPvm}
      palette={feed === 'scope' ? 'phosphor' : 'pvm'}
      bgColor="#161618"
      borderRadius={26}
    >
      {/* Content wrapper gets an opaque background + 18px overscan bleed (bleedPx) */}
      <button onClick={() => setFeed((v) => (v === 'program' ? 'scope' : 'program'))}>
        {feed}
      </button>
    </SignalLock>
  );
}
```

### Optical Prism (Liquid Glass Sweep)

A translucent glass lens glides across the card: live text and buttons are magnified and bent by an SVG convex loupe (`filter: url(#…)`, so it also works in Firefox — no `backdrop-filter`), the steep flanks pick up a fine Cauchy RGB dispersion, and a thin crystal glint traces the rounded frame afterwards. Children swap while the lens crest crosses the card center (`~0.44`).

```tsx
import { useState } from 'react';
import { OpticalPrism, OPTICAL_PRISM_PRESETS } from '@dentryrocks/lab/react';

export function LensCard() {
  const [lens, setLens] = useState<'wide' | 'portrait'>('wide');

  return (
    <OpticalPrism
      trigger={lens}
      {...OPTICAL_PRISM_PRESETS.crystalSweep}
      glass={lens === 'portrait' ? 'smoked' : 'crystal'} // 'crystal' | 'smoked' | 'dichroic' | 'frosted'
      shape="dome" // 'bar' | 'dome' | 'orb'
      bgColor="#1b1b1b"
      borderRadius={26}
    >
      <button onClick={() => setLens((v) => (v === 'wide' ? 'portrait' : 'wide'))}>
        {lens === 'wide' ? '35 mm' : '85 mm'}
      </button>
    </OpticalPrism>
  );
}
```

OpticalPrism config: `glass`, `shape`, `durationMs`, `refraction` (0..2), `dispersion` (0..2, `0` = single monochrome displacement pass), `thickness` (0.18..0.55 of the card height), `borderGlint` (0..1), `breathe`.

For imperative control (`trigger`, `renderAt`, `cancel`, `getStats`), use `useSpectralWave()`, `useDotWave()`, `useLiquidMercury()`, `useEmberBurn()`, `useBayerDither()`, `useSignalLock()`, or `useOpticalPrism()` with a `ref`.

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

```ts
import { createBayerDither, BAYER_DITHER_PRESETS } from '@dentryrocks/lab/dither';

const dither = createBayerDither({
  card: document.querySelector('#card')!,
  content: document.querySelector('#card-content')!,
  ...BAYER_DITHER_PRESETS.redScanner,
  bgColor: '#1b1b1b',
  borderRadius: 26,
});

dither.trigger('laser', () => {
  // Swap DOM content while the Bayer mask is fully closed (~0.16)
});
```

```ts
import { createSignalLock, SIGNAL_LOCK_PRESETS } from '@dentryrocks/lab/signal';

// #monitor-content should have an opaque background and ~18px of bleed
// (inset: -18px inside the overflow: hidden card) so the tear never shows edges.
const signal = createSignalLock({
  card: document.querySelector('#monitor')!,
  content: document.querySelector('#monitor-content')!,
  ...SIGNAL_LOCK_PRESETS.studioPvm,
  bgColor: '#161618',
  borderRadius: 26,
});

signal.trigger('amber', () => {
  // Swap DOM content while the raster is collapsed into the phosphor beam
});
```

```ts
import { createOpticalPrism, OPTICAL_PRISM_PRESETS } from '@dentryrocks/lab/prism';

const prism = createOpticalPrism({
  card: document.querySelector('#lens-card')!,
  content: document.querySelector('#lens-content')!, // opaque background + ~18px bleed recommended
  ...OPTICAL_PRISM_PRESETS.crystalSweep,
  bgColor: '#1b1b1b',
  borderRadius: 26,
});

prism.trigger('crystal', () => {
  // Swap DOM content while the glass crest crosses the card center
});
```

```ts
import { createSpectralWave, SPECTRAL_WAVE_PRESETS } from '@dentryrocks/lab/spectral';

const spectral = createSpectralWave({
  card: document.querySelector('#payment-card')!,
  content: document.querySelector('#payment-content')!,
  ...SPECTRAL_WAVE_PRESETS.prismVeil,
  bgColor: '#161618',
  borderRadius: 26,
});

spectral.trigger('emerald', () => {
  // Swap DOM content as the Oklab spectral wave crosses the card
});
```

## Presets

All effects include showcase presets (1.35–2.9s) and fast product-UI presets (0.9–0.95s):

- **`SPECTRAL_WAVE_PRESETS`**: `azureSweep` (1350ms), `emeraldPulse` (1550ms), `prismVeil` (1650ms), `auroraMist` (1850ms)

- **`DOTWAVE_PRESETS`**: `quickSwitch` (900ms), `monoMinimal` (2100ms), `auroraBurst` (2500ms), `prismDissolve` (2600ms), `solarWave` (2900ms)
- **`LIQUID_MERCURY_PRESETS`**: `quickMelt` (950ms), `cobaltGlass` (2150ms), `quicksilver` (2200ms), `obsidianInk` (2300ms), `moltenGold` (2350ms)
- **`EMBER_BURN_PRESETS`**: `quickScorch` (950ms), `silverCinder` (2400ms), `arcWeld` (2450ms), `carbonEmber` (2600ms), `arcaneAsh` (2650ms)
- **`BAYER_DITHER_PRESETS`**: `quickRefresh` (900ms), `redScanner` (1800ms), `einkRefresh` (1900ms), `amberTerminal` (2000ms), `cyberPulse` (2100ms)
- **`SIGNAL_LOCK_PRESETS`**: `quickLock` (900ms), `scopeTrace` (1400ms), `studioPvm` (1450ms), `amberTerminal` (1500ms), `vaporTape` (1550ms)
- **`OPTICAL_PRISM_PRESETS`**: `quickLens` (950ms), `crystalSweep` (1800ms), `smokedLoupe` (1900ms), `frostedSatin` (1900ms), `dichroicOrb` (2000ms)

## Limitations & Fallbacks

- **WebGL2 unavailable:** If the browser or environment does not support WebGL2 (e.g., disabled GPU, legacy WebView, headless mode), `trigger()` skips shader rendering and immediately performs a clean DOM swap (`onSwap` + `onComplete`) without throwing.
- **Reduced motion:** When `prefers-reduced-motion: reduce` is active (unless overridden via `setReducedMotionOverride(false)`), transitions complete immediately with a direct DOM swap.
- **Context loss & background tabs:** Active transitions pause automatically on `webglcontextlost`, `document.hidden`, or when scrolled out of the viewport, and resume cleanly when restored/visible.
- **SSR:** All modules are safe to import in Node/SSR environments (no top-level `window` or `document` access).

## License

MIT
