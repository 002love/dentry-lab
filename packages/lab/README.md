# @dentry/lab

Zero-dependency UI effects and shader transitions for [lab.dentry.rocks](https://lab.dentry.rocks).

## Features

- **0 runtime dependencies** (`react` is an optional peer dependency)
- **Live DOM + WebGL2 + Procedural SVG Filter** — no HTML-in-Canvas and no DOM snapshots
- **Framework-agnostic core** (`@dentry/lab`) and **thin React wrapper** (`@dentry/lab/react`)
- **Accessible by default** — honors `prefers-reduced-motion`

## Usage (React)

### DotWave

```tsx
import { useState } from 'react';
import { DotWave } from '@dentry/lab/react';

export function Card() {
  const [env, setEnv] = useState<'staging' | 'production'>('staging');

  return (
    <DotWave
      trigger={env}
      palette={env === 'production' ? 'warm' : 'prism'}
      reveal="wave"
      origin="bottom"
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
import { LiquidMercury } from '@dentry/lab/react';

export function BillingModal() {
  const [plan, setPlan] = useState<'pro' | 'scale'>('pro');

  return (
    <LiquidMercury
      trigger={plan}
      material={plan === 'scale' ? 'gold' : 'mercury'}
      mode="metaballs"
      origin="bottom"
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

## Usage (Vanilla JS/TS)

```ts
import { createDotWave, createLiquidMercury } from '@dentry/lab';

const wave = createDotWave({
  card: document.querySelector('#card')!,
  content: document.querySelector('#card-content')!,
  bgColor: '#232327',
  borderRadius: 26,
});

wave.trigger('warm', () => {
  // Swap DOM content at the hidden midpoint
});

const mercury = createLiquidMercury({
  card: document.querySelector('#modal')!,
  content: document.querySelector('#modal-content')!,
  mode: 'metaballs',
  bgColor: '#1b1b1b',
  borderRadius: 26,
});

mercury.trigger('mercury', () => {
  // Swap DOM content beneath full liquid coalescence
});
```

## License

MIT
