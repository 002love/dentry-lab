import {
  DEFAULT_CONFIG,
  DEFAULT_DITHER_CONFIG,
  DEFAULT_EMBER_CONFIG,
  DEFAULT_MERCURY_CONFIG,
  DEFAULT_PRISM_CONFIG,
  DEFAULT_SPECTRAL_CONFIG,
  type BayerDitherConfig,
  type DitherPalette,
  DEFAULT_SIGNAL_CONFIG,
  type DotWaveConfig,
  type EmberBurnConfig,
  type EmberPalette,
  type LiquidMercuryConfig,
  type MercuryMaterial,
  type SignalLockConfig,
  type SignalPalette,
  type OpticalPrismConfig,
  type PrismGlass,
  type SpectralPalette,
  type SpectralWaveConfig,
  type WavePalette,
} from '@dentryrocks/lab';

export type PaletteMode = 'auto' | WavePalette;
export type MaterialMode = 'auto' | MercuryMaterial;
export type EmberPaletteMode = 'auto' | EmberPalette;
export type DitherPaletteMode = 'auto' | DitherPalette;
export type SignalPaletteMode = 'auto' | SignalPalette;
export type GlassMode = 'auto' | PrismGlass;
export type SpectralPaletteMode = 'auto' | SpectralPalette;
export type CodeFormat = 'react' | 'vanilla';
export type PackageManager = 'pnpm' | 'npm' | 'bun' | 'yarn';
export type RegistrySlug =
  | 'dotwave'
  | 'liquid-mercury'
  | 'ember-burn'
  | 'bayer-dither'
  | 'signal-lock'
  | 'optical-prism'
  | 'spectral-wave';

export const REGISTRY_BASE_URL = 'https://lab.dentry.rocks/r';
export const REGISTRY_ITEM_URL = `${REGISTRY_BASE_URL}/dotwave.json`;
export const MERCURY_REGISTRY_ITEM_URL = `${REGISTRY_BASE_URL}/liquid-mercury.json`;
export const EMBER_REGISTRY_ITEM_URL = `${REGISTRY_BASE_URL}/ember-burn.json`;
export const DITHER_REGISTRY_ITEM_URL = `${REGISTRY_BASE_URL}/bayer-dither.json`;
export const SIGNAL_REGISTRY_ITEM_URL = `${REGISTRY_BASE_URL}/signal-lock.json`;
export const PRISM_REGISTRY_ITEM_URL = `${REGISTRY_BASE_URL}/optical-prism.json`;
export const SPECTRAL_REGISTRY_ITEM_URL = `${REGISTRY_BASE_URL}/spectral-wave.json`;
export const GITHUB_REPO = '002love/dentry-lab';
export const GITHUB_URL = `https://github.com/${GITHUB_REPO}`;
export const NPM_PACKAGE = '@dentryrocks/lab';
export const NPM_URL = `https://www.npmjs.com/package/${NPM_PACKAGE}`;
export const LAB_VERSION = __LAB_VERSION__;

/**
 * Palette gradient stops mirrored from packages/lab/src/effects/dotwave/shader.ts.
 */
export const PALETTE_SWATCHES: Record<PaletteMode, { label: string; gradient: string }> = {
  auto: {
    label: 'Auto (state-linked)',
    gradient:
      'linear-gradient(135deg, #f7591f 0%, #fcdb61 48%, #0f0f0f 48%, #0f0f0f 52%, #a838f5 52%, #2ec2fa 100%)',
  },
  warm: {
    label: 'Solar',
    gradient: 'linear-gradient(135deg, #c21c30 0%, #f7591f 42%, #ffab2b 76%, #fcdb61 100%)',
  },
  prism: {
    label: 'Prism',
    gradient: 'linear-gradient(135deg, #331f85 0%, #a838f5 38%, #2ec2fa 74%, #f58f47 100%)',
  },
  aurora: {
    label: 'Aurora',
    gradient: 'linear-gradient(135deg, #0d5752 0%, #1adb8f 42%, #2eeae6 74%, #9efa75 100%)',
  },
  mono: {
    label: 'Mono',
    gradient: 'linear-gradient(135deg, #2e3340 0%, #75859e 46%, #d6e0f5 84%, #f5f7ff 100%)',
  },
};

/**
 * Material swatches mirrored from packages/lab/src/effects/mercury/shader.ts.
 */
export const MERCURY_MATERIAL_SWATCHES: Record<
  MaterialMode,
  { label: string; gradient: string }
> = {
  auto: {
    label: 'Auto (state-linked)',
    gradient:
      'linear-gradient(135deg, #262a33 0%, #e4eaf5 46%, #0c0c0e 48%, #0c0c0e 52%, #d19436 54%, #ffefc2 100%)',
  },
  mercury: {
    label: 'Quicksilver',
    gradient: 'linear-gradient(135deg, #16181f 0%, #6f798a 45%, #e5ecf7 78%, #ffffff 100%)',
  },
  obsidian: {
    label: 'Obsidian Ink',
    gradient: 'linear-gradient(135deg, #050507 0%, #161822 52%, #474d61 84%, #d6ddf0 100%)',
  },
  gold: {
    label: 'Molten Gold',
    gradient: 'linear-gradient(135deg, #2b1807 0%, #b87e29 44%, #f2ca77 78%, #fff3cf 100%)',
  },
  cobalt: {
    label: 'Liquid Cobalt',
    gradient: 'linear-gradient(135deg, #08122b 0%, #1d57c9 46%, #59b4ff 80%, #d8f4ff 100%)',
  },
};

/**
 * Ember palette swatches mirrored from packages/lab/src/effects/ember/shader.ts.
 */
export const EMBER_PALETTE_SWATCHES: Record<
  EmberPaletteMode,
  { label: string; gradient: string }
> = {
  auto: {
    label: 'Auto (state-linked)',
    gradient:
      'linear-gradient(135deg, #2a0a06 0%, #ff7a18 46%, #0c0c0e 48%, #0c0c0e 52%, #1652d8 54%, #7ee2ff 100%)',
  },
  ember: {
    label: 'Ember',
    gradient: 'linear-gradient(135deg, #1a0604 0%, #b91c1c 40%, #ff7a18 76%, #ffefc4 100%)',
  },
  plasma: {
    label: 'Plasma',
    gradient: 'linear-gradient(135deg, #07122c 0%, #1652d8 42%, #38c4ff 76%, #d8f4ff 100%)',
  },
  violet: {
    label: 'Violet',
    gradient: 'linear-gradient(135deg, #1b0526 0%, #8b1ec4 42%, #f048a8 76%, #fde2f8 100%)',
  },
  ash: {
    label: 'Ash',
    gradient: 'linear-gradient(135deg, #111216 0%, #5e6675 45%, #b5bfd1 78%, #ebeff7 100%)',
  },
};

/**
 * Dither palette swatches mirrored from packages/lab/src/effects/dither/shader.ts.
 * Hard color stops (no blending) echo the quantized ordered-dither look.
 */
export const DITHER_PALETTE_SWATCHES: Record<
  DitherPaletteMode,
  { label: string; gradient: string }
> = {
  auto: {
    label: 'Auto (state-linked)',
    gradient:
      'linear-gradient(135deg, #f4f4f6 0 25%, #1b1b1b 25% 50%, #ff2e2e 50% 75%, #ffb020 75% 100%)',
  },
  eink: {
    label: 'E-Ink',
    gradient: 'linear-gradient(135deg, #141518 0 34%, #99a1b0 34% 67%, #f4f4f6 67% 100%)',
  },
  phosphor: {
    label: 'Phosphor',
    gradient: 'linear-gradient(135deg, #1c1408 0 34%, #ffb020 34% 67%, #ffe0a3 67% 100%)',
  },
  laser: {
    label: 'Laser',
    gradient: 'linear-gradient(135deg, #1c0a0a 0 34%, #ff2e2e 34% 67%, #ffb3a8 67% 100%)',
  },
  cyber: {
    label: 'Cyber',
    gradient: 'linear-gradient(135deg, #081a16 0 34%, #38f2c8 34% 67%, #ccfff1 67% 100%)',
  },
};

/**
 * Phosphor palette swatches mirrored from packages/lab/src/effects/signal/shader.ts.
 */
export const SIGNAL_PALETTE_SWATCHES: Record<
  SignalPaletteMode,
  { label: string; gradient: string }
> = {
  auto: {
    label: 'Auto (state-linked)',
    gradient:
      'linear-gradient(135deg, #0b1220 0%, #9ec7ff 46%, #0c0c0e 48%, #0c0c0e 52%, #ffaa22 54%, #38f278 100%)',
  },
  pvm: {
    label: 'Studio PVM',
    gradient: 'linear-gradient(135deg, #0b1220 0%, #3d5f9a 42%, #9ec7ff 76%, #eef5ff 100%)',
  },
  amber: {
    label: 'Amber CRT',
    gradient: 'linear-gradient(135deg, #1a0e02 0%, #8a4b06 42%, #ffaa22 76%, #ffe3b0 100%)',
  },
  phosphor: {
    label: 'P31 Phosphor',
    gradient: 'linear-gradient(135deg, #03140a 0%, #127a3a 42%, #38f278 76%, #d4ffe2 100%)',
  },
  vapor: {
    label: 'Vapor Tape',
    gradient: 'linear-gradient(135deg, #1a0620 0%, #ff5ccc 40%, #52e0ff 78%, #f2ecff 100%)',
  },
};

/**
 * Glass swatches mirrored from packages/lab/src/effects/prism/shader.ts.
 */
export const PRISM_GLASS_SWATCHES: Record<GlassMode, { label: string; gradient: string }> = {
  auto: {
    label: 'Auto (state-linked)',
    gradient:
      'linear-gradient(135deg, #1a1d24 0%, #dbe6f7 44%, #0c0c0e 47%, #0c0c0e 53%, #38cbc4 56%, #9470f5 78%, #f7d79e 100%)',
  },
  crystal: {
    label: 'Crystal',
    gradient: 'linear-gradient(135deg, #15181f 0%, #5d6b80 40%, #c7d6ee 74%, #f1f5fb 100%)',
  },
  smoked: {
    label: 'Smoked',
    gradient: 'linear-gradient(135deg, #050506 0%, #15171c 48%, #3a3f4a 78%, #b7c0cf 100%)',
  },
  dichroic: {
    label: 'Dichroic',
    gradient: 'linear-gradient(135deg, #0f2a2c 0%, #38cbc4 34%, #9470f5 66%, #f7d79e 100%)',
  },
  frosted: {
    label: 'Frosted',
    gradient: 'linear-gradient(135deg, #24262b 0%, #6f737c 42%, #c3c6cc 76%, #e9e9ea 100%)',
  },
};

export const PRISM_GLOW: Record<PrismGlass, string> = {
  crystal:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(199, 214, 238, 0.14) 0%, rgba(93, 107, 128, 0.06) 44%, transparent 74%)',
  smoked:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(150, 160, 180, 0.10) 0%, rgba(40, 44, 54, 0.06) 44%, transparent 74%)',
  dichroic:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(56, 203, 196, 0.13) 0%, rgba(148, 112, 245, 0.07) 44%, transparent 74%)',
  frosted:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(220, 222, 226, 0.12) 0%, rgba(111, 115, 124, 0.05) 44%, transparent 74%)',
};

/**
 * Spectral Wave Oklab palette swatches mirrored from packages/lab/src/effects/spectral/shader.ts.
 */
export const SPECTRAL_PALETTE_SWATCHES: Record<
  SpectralPaletteMode,
  { label: string; gradient: string }
> = {
  auto: {
    label: 'Auto (state-linked)',
    gradient:
      'linear-gradient(135deg, #6858f0 0%, #e35cb8 36%, #f4ae5c 48%, #0c0c0e 49%, #0c0c0e 53%, #2fd87b 56%, #56b8ff 100%)',
  },
  iridescent: {
    label: 'Iridescent',
    gradient: 'linear-gradient(135deg, #5d4ee8 0%, #e15db6 36%, #f4ae5c 68%, #63d8f0 100%)',
  },
  emerald: {
    label: 'Emerald',
    gradient: 'linear-gradient(135deg, #167a63 0%, #2fd87b 40%, #c8e96b 74%, #65dfcc 100%)',
  },
  azure: {
    label: 'Azure',
    gradient: 'linear-gradient(135deg, #274ad8 0%, #4e90f5 42%, #7ae0f7 76%, #a699f5 100%)',
  },
  aurora: {
    label: 'Aurora',
    gradient: 'linear-gradient(135deg, #6b3ee0 0%, #eb6c5e 38%, #f2d79c 72%, #d87ef2 100%)',
  },
};

export const SPECTRAL_GLOW: Record<SpectralPalette, string> = {
  iridescent:
    'radial-gradient(ellipse 58% 54% at 50% 48%, rgba(225, 93, 182, 0.19) 0%, rgba(104, 88, 240, 0.09) 42%, transparent 74%)',
  emerald:
    'radial-gradient(ellipse 58% 54% at 50% 48%, rgba(47, 216, 123, 0.18) 0%, rgba(101, 223, 204, 0.08) 44%, transparent 74%)',
  azure:
    'radial-gradient(ellipse 58% 54% at 50% 48%, rgba(78, 144, 245, 0.19) 0%, rgba(122, 224, 247, 0.08) 44%, transparent 74%)',
  aurora:
    'radial-gradient(ellipse 58% 54% at 50% 48%, rgba(235, 108, 94, 0.18) 0%, rgba(107, 62, 224, 0.09) 44%, transparent 74%)',
};

export const PALETTE_GLOW: Record<WavePalette, string> = {
  warm: 'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(247, 89, 31, 0.22) 0%, rgba(252, 219, 97, 0.08) 44%, transparent 74%)',
  prism:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(168, 56, 245, 0.22) 0%, rgba(46, 194, 250, 0.08) 44%, transparent 74%)',
  aurora:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(26, 219, 143, 0.2) 0%, rgba(46, 234, 230, 0.07) 44%, transparent 74%)',
  mono: 'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(214, 224, 245, 0.14) 0%, rgba(117, 133, 158, 0.05) 44%, transparent 74%)',
};

export const MERCURY_GLOW: Record<MercuryMaterial, string> = {
  mercury:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(214, 224, 245, 0.18) 0%, rgba(111, 121, 138, 0.07) 44%, transparent 74%)',
  obsidian:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(130, 144, 184, 0.16) 0%, rgba(45, 50, 72, 0.08) 44%, transparent 74%)',
  gold: 'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(242, 202, 119, 0.2) 0%, rgba(184, 126, 41, 0.08) 44%, transparent 74%)',
  cobalt:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(89, 180, 255, 0.22) 0%, rgba(29, 87, 201, 0.09) 44%, transparent 74%)',
};

export const EMBER_GLOW: Record<EmberPalette, string> = {
  ember:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(255, 122, 24, 0.22) 0%, rgba(185, 28, 28, 0.09) 44%, transparent 74%)',
  plasma:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(56, 196, 255, 0.22) 0%, rgba(22, 82, 216, 0.09) 44%, transparent 74%)',
  violet:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(240, 72, 168, 0.20) 0%, rgba(139, 30, 196, 0.09) 44%, transparent 74%)',
  ash:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(181, 191, 209, 0.14) 0%, rgba(94, 102, 117, 0.06) 44%, transparent 74%)',
};

export const DITHER_GLOW: Record<DitherPalette, string> = {
  eink: 'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(214, 220, 232, 0.12) 0%, rgba(120, 128, 144, 0.05) 44%, transparent 74%)',
  phosphor:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(255, 176, 32, 0.16) 0%, rgba(160, 96, 0, 0.06) 44%, transparent 74%)',
  laser:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(255, 46, 46, 0.16) 0%, rgba(150, 20, 20, 0.06) 44%, transparent 74%)',
  cyber:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(56, 242, 200, 0.15) 0%, rgba(20, 120, 100, 0.06) 44%, transparent 74%)',
};

export const SIGNAL_GLOW: Record<SignalPalette, string> = {
  pvm: 'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(158, 199, 255, 0.16) 0%, rgba(61, 95, 154, 0.07) 44%, transparent 74%)',
  amber:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(255, 170, 34, 0.17) 0%, rgba(138, 75, 6, 0.08) 44%, transparent 74%)',
  phosphor:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(56, 242, 120, 0.15) 0%, rgba(18, 122, 58, 0.07) 44%, transparent 74%)',
  vapor:
    'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(255, 92, 204, 0.15) 0%, rgba(82, 224, 255, 0.07) 44%, transparent 74%)',
};

export const STATIC_USAGE_SNIPPETS: Record<
  RegistrySlug,
  { reactFilename: string; vanillaFilename: string; react: string; vanilla: string }
> = {
  dotwave: {
    reactFilename: 'DeployCard.tsx',
    vanillaFilename: 'deploy-card.ts',
    react: `import { useState } from 'react';
import { DotWave } from '@dentryrocks/lab/react';

export function DeployCard() {
  const [step, setStep] = useState(0);
  const live = step % 2 === 1;

  return (
    <DotWave
      trigger={step}
      palette={live ? 'warm' : 'prism'}
      className="rounded-[26px] bg-[#1b1b1b] p-6"
    >
      <p className="text-sm text-neutral-400">{live ? 'Production' : 'Staging'}</p>
      <p className="mt-1 font-mono text-3xl">{live ? '99.98%' : 'v2.4.0-rc'}</p>
      <button
        onClick={() => setStep((s) => s + 1)}
        className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black"
      >
        {live ? 'Rollback' : 'Promote to Live'}
      </button>
    </DotWave>
  );
}`,
    vanilla: `import { createDotWave } from '@dentryrocks/lab';

const card = document.querySelector<HTMLElement>('#deploy-card')!;
const wave = createDotWave(card, {
  palette: 'warm',
  reveal: 'wave',
  origin: 'bottom',
});

button.addEventListener('click', () => {
  wave.trigger({
    onSwap: () => {
      title.textContent = 'Production';
    },
  });
});`,
  },
  'liquid-mercury': {
    reactFilename: 'PlanCard.tsx',
    vanillaFilename: 'plan-card.ts',
    react: `import { useState } from 'react';
import { LiquidMercury } from '@dentryrocks/lab/react';

export function PlanCard() {
  const [step, setStep] = useState(0);
  const upgraded = step % 2 === 1;

  return (
    <LiquidMercury
      trigger={step}
      material={upgraded ? 'gold' : 'mercury'}
      className="rounded-[26px] bg-[#1b1b1b] p-6"
    >
      <p className="text-sm text-neutral-400">{upgraded ? 'Scale plan' : 'Pro plan'}</p>
      <p className="mt-1 font-mono text-3xl">{upgraded ? '$149' : '$49'}</p>
      <button
        onClick={() => setStep((s) => s + 1)}
        className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black"
      >
        {upgraded ? 'Switch to Pro' : 'Upgrade to Scale'}
      </button>
    </LiquidMercury>
  );
}`,
    vanilla: `import { createLiquidMercury } from '@dentryrocks/lab';

const card = document.querySelector<HTMLElement>('#plan-card')!;
const mercury = createLiquidMercury(card, {
  material: 'mercury',
  mode: 'mercury',
  origin: 'bottom',
});

button.addEventListener('click', () => {
  mercury.trigger({
    onSwap: () => {
      price.textContent = '$149';
    },
  });
});`,
  },
  'ember-burn': {
    reactFilename: 'VaultCard.tsx',
    vanillaFilename: 'vault-card.ts',
    react: `import { useState } from 'react';
import { EmberBurn } from '@dentryrocks/lab/react';

export function VaultCard() {
  const [step, setStep] = useState(0);
  const purged = step % 2 === 1;

  return (
    <EmberBurn
      trigger={step}
      palette={purged ? 'ember' : 'plasma'}
      className="rounded-[26px] bg-[#1b1b1b] p-6"
    >
      <p className="text-sm text-neutral-400">{purged ? 'Purge Confirmed' : 'API Secret · Live'}</p>
      <p className="mt-1 font-mono text-3xl">{purged ? '0 bytes' : 'sk_9f4'}</p>
      <button
        onClick={() => setStep((s) => s + 1)}
        className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black"
      >
        {purged ? 'Provision Fresh Key' : 'Revoke & Burn'}
      </button>
    </EmberBurn>
  );
}`,
    vanilla: `import { createEmberBurn } from '@dentryrocks/lab/ember';

const burn = createEmberBurn({
  card: document.querySelector('#vault-card')!,
  content: document.querySelector('#vault-content')!,
  palette: 'ember',
  origin: 'bottom',
});

button.addEventListener('click', () => {
  burn.trigger('ember', () => {
    statusEl.textContent = 'Purge Confirmed';
  });
});`,
  },
  'bayer-dither': {
    reactFilename: 'RecorderCard.tsx',
    vanillaFilename: 'recorder-card.ts',
    react: `import { useState } from 'react';
import { BayerDither } from '@dentryrocks/lab/react';

export function RecorderCard() {
  const [step, setStep] = useState(0);
  const recording = step % 2 === 1;

  return (
    <BayerDither
      trigger={step}
      palette={recording ? 'laser' : 'eink'}
      direction="top"
      matrix="bayer8"
      className="rounded-[26px] bg-[#1b1b1b] p-6"
    >
      <p className="font-mono text-xs uppercase text-neutral-400">
        {recording ? 'Rec · Take 07' : 'Armed'}
      </p>
      <p className="mt-1 font-mono text-3xl">{recording ? '03:42' : '00:00'}</p>
      <button
        onClick={() => setStep((s) => s + 1)}
        className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black"
      >
        {recording ? 'Stop & Save' : 'Start Recording'}
      </button>
    </BayerDither>
  );
}`,
    vanilla: `import { createBayerDither } from '@dentryrocks/lab/dither';

const dither = createBayerDither({
  card: document.querySelector('#recorder-card')!,
  content: document.querySelector('#recorder-content')!,
  palette: 'eink',
  direction: 'top',
  matrix: 'bayer8',
  pixelSize: 3,
});

button.addEventListener('click', () => {
  dither.trigger('laser', () => {
    statusEl.textContent = 'Rec · Take 07';
  });
});`,
  },
  'signal-lock': {
    reactFilename: 'MonitorCard.tsx',
    vanillaFilename: 'monitor-card.ts',
    react: `import { useState } from 'react';
import { SignalLock } from '@dentryrocks/lab/react';

export function MonitorCard() {
  const [step, setStep] = useState(0);
  const uplink = step % 2 === 1;

  return (
    <SignalLock
      trigger={step}
      palette={uplink ? 'amber' : 'pvm'}
      className="rounded-[26px] bg-[#1b1b1b] p-6"
    >
      <p className="text-sm text-neutral-400">{uplink ? 'Remote Uplink · SRT' : 'Program Feed'}</p>
      <p className="mt-1 font-mono text-3xl">{uplink ? '48.2 Mb/s' : '1080p'}</p>
      <button
        onClick={() => setStep((s) => s + 1)}
        className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black"
      >
        {uplink ? 'Return to Program' : 'Switch to Uplink'}
      </button>
    </SignalLock>
  );
}`,
    vanilla: `import { createSignalLock } from '@dentryrocks/lab/signal';

const signal = createSignalLock({
  card: document.querySelector('#monitor-card')!,
  content: document.querySelector('#monitor-content')!,
  palette: 'pvm',
});

button.addEventListener('click', () => {
  signal.trigger('amber', () => {
    feedEl.textContent = 'Remote Uplink · SRT';
  });
});`,
  },
  'optical-prism': {
    reactFilename: 'LensCard.tsx',
    vanillaFilename: 'lens-card.ts',
    react: `import { useState } from 'react';
import { OpticalPrism } from '@dentryrocks/lab/react';

export function LensCard() {
  const [step, setStep] = useState(0);
  const portrait = step % 2 === 1;

  return (
    <OpticalPrism
      trigger={step}
      glass={portrait ? 'smoked' : 'crystal'}
      shape="dome"
      className="rounded-[26px] bg-[#1b1b1b] p-6"
    >
      <p className="text-sm text-neutral-400">{portrait ? 'Prime · Portrait' : 'Prime · Wide'}</p>
      <p className="mt-1 font-mono text-3xl">{portrait ? '85 mm' : '35 mm'}</p>
      <button
        onClick={() => setStep((s) => s + 1)}
        className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black"
      >
        {portrait ? 'Mount Wide 35' : 'Mount Portrait 85'}
      </button>
    </OpticalPrism>
  );
}`,
    vanilla: `import { createOpticalPrism } from '@dentryrocks/lab/prism';

const prism = createOpticalPrism({
  card: document.querySelector('#lens-card')!,
  content: document.querySelector('#lens-content')!,
  glass: 'crystal',
  shape: 'dome',
});

button.addEventListener('click', () => {
  prism.trigger('crystal', () => {
    focalEl.textContent = '85 mm';
  });
});`,
  },
  'spectral-wave': {
    reactFilename: 'TransferCard.tsx',
    vanillaFilename: 'transfer-card.ts',
    react: `import { useState } from 'react';
import { SpectralWave } from '@dentryrocks/lab/react';

export function TransferCard() {
  const [step, setStep] = useState(0);
  const settled = step % 2 === 1;

  return (
    <SpectralWave
      trigger={step}
      palette={settled ? 'emerald' : 'iridescent'}
      origin="bottom"
      className="rounded-[26px] bg-[#1b1b1b] p-6"
    >
      <p className="text-sm text-neutral-400">
        {settled ? 'Sent to Maya Chen' : 'Sending to Maya Chen'}
      </p>
      <p className="mt-1 font-mono text-3xl">$1,250.00</p>
      <button
        onClick={() => setStep((s) => s + 1)}
        className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black"
      >
        {settled ? 'Done' : 'Confirm Transfer'}
      </button>
    </SpectralWave>
  );
}`,
    vanilla: `import { createSpectralWave } from '@dentryrocks/lab/spectral';

const wave = createSpectralWave({
  card: document.querySelector('#transfer-card')!,
  content: document.querySelector('#transfer-content')!,
  palette: 'iridescent',
  origin: 'bottom',
});

button.addEventListener('click', () => {
  wave.trigger('emerald', () => {
    statusEl.textContent = 'Sent to Maya Chen';
  });
});`,
  },
};

export interface SnippetOptions {
  config: DotWaveConfig;
  paletteMode: PaletteMode;
  affectButton: boolean;
}

export interface MercurySnippetOptions {
  config: LiquidMercuryConfig;
  materialMode: MaterialMode;
  affectButton: boolean;
}

export interface EmberSnippetOptions {
  config: EmberBurnConfig;
  paletteMode: EmberPaletteMode;
  affectButton: boolean;
}

export interface DitherSnippetOptions {
  config: BayerDitherConfig;
  paletteMode: DitherPaletteMode;
  affectButton: boolean;
}

export interface SignalSnippetOptions {
  config: SignalLockConfig;
  paletteMode: SignalPaletteMode;
  affectButton: boolean;
}

export interface PrismSnippetOptions {
  config: OpticalPrismConfig;
  glassMode: GlassMode;
  affectButton: boolean;
}

export interface SpectralSnippetOptions {
  config: SpectralWaveConfig;
  paletteMode: SpectralPaletteMode;
  affectButton: boolean;
}

function fmtNum(n: number, decimals = 2): string {
  return Number(n.toFixed(decimals)).toString();
}

export function getShadcnAddCommand(
  pm: PackageManager,
  registrySlug: RegistrySlug = 'dotwave'
): string {
  const url = `${REGISTRY_BASE_URL}/${registrySlug}.json`;
  switch (pm) {
    case 'pnpm':
      return `pnpm dlx shadcn@latest add ${url}`;
    case 'npm':
      return `npx shadcn@latest add ${url}`;
    case 'bun':
      return `bunx --bun shadcn@latest add ${url}`;
    case 'yarn':
      return `yarn dlx shadcn@latest add ${url}`;
  }
}

export function getPackageInstallCommand(pm: PackageManager): string {
  switch (pm) {
    case 'pnpm':
      return 'pnpm add @dentryrocks/lab';
    case 'npm':
      return 'npm install @dentryrocks/lab';
    case 'bun':
      return 'bun add @dentryrocks/lab';
    case 'yarn':
      return 'yarn add @dentryrocks/lab';
  }
}

export function generatePropsSnippet({
  config,
  paletteMode,
  affectButton,
}: SnippetOptions): string {
  const lines: string[] = [];

  if (paletteMode === 'auto') {
    lines.push(`palette={env === 'production' ? 'warm' : 'prism'}`);
  } else {
    lines.push(`palette="${paletteMode}"`);
  }

  if (config.reveal !== DEFAULT_CONFIG.reveal) lines.push(`reveal="${config.reveal}"`);
  if (config.origin !== DEFAULT_CONFIG.origin) lines.push(`origin="${config.origin}"`);
  if (config.durationMs !== DEFAULT_CONFIG.durationMs)
    lines.push(`durationMs={${config.durationMs}}`);
  if (Math.abs(config.afterglow - DEFAULT_CONFIG.afterglow) > 0.005)
    lines.push(`afterglow={${fmtNum(config.afterglow)}}`);
  if (Math.abs(config.cellSize - DEFAULT_CONFIG.cellSize) > 0.04)
    lines.push(`cellSize={${fmtNum(config.cellSize, 1)}}`);
  if (Math.abs(config.distortion - DEFAULT_CONFIG.distortion) > 0.005)
    lines.push(`distortion={${fmtNum(config.distortion)}}`);
  if (Math.abs(config.intensity - DEFAULT_CONFIG.intensity) > 0.005)
    lines.push(`intensity={${fmtNum(config.intensity)}}`);
  if (config.breathe !== DEFAULT_CONFIG.breathe) lines.push(`breathe={${config.breathe}}`);
  if (!affectButton) lines.push('overlay={ctaButton}');

  return `<DotWave\n  trigger={env}\n${lines.map((l) => `  ${l}`).join('\n')}\n>\n  {/* live children */}\n</DotWave>`;
}

export function generateReactSnippet({
  config,
  paletteMode,
  affectButton,
}: SnippetOptions): string {
  const props: string[] = ['trigger={env}'];

  if (paletteMode === 'auto') {
    props.push(`palette={env === 'production' ? 'warm' : 'prism'}`);
  } else {
    props.push(`palette="${paletteMode}"`);
  }

  props.push(`reveal="${config.reveal}"`);
  props.push(`origin="${config.origin}"`);
  props.push(`durationMs={${config.durationMs}}`);
  props.push(`afterglow={${fmtNum(config.afterglow)}}`);
  props.push(`cellSize={${fmtNum(config.cellSize, 1)}}`);
  props.push(`distortion={${fmtNum(config.distortion)}}`);
  props.push(`intensity={${fmtNum(config.intensity)}}`);
  props.push(`breathe={${config.breathe}}`);

  if (!affectButton) {
    props.push(
      `overlay={\n        <button onClick={toggle}>\n          {env === 'staging' ? 'Promote to Live' : 'Switch to Staging'}\n        </button>\n      }`
    );
  }

  const propsBlock = props.map((p) => `      ${p}`).join('\n');

  const innerCta = affectButton
    ? `\n      <button onClick={toggle}>\n        {env === 'staging' ? 'Promote to Live' : 'Switch to Staging'}\n      </button>`
    : '';

  return `import { useState } from 'react';
import { DotWave } from '@dentryrocks/lab/react';

export function DeployCard() {
  const [env, setEnv] = useState<'staging' | 'production'>('staging');
  const toggle = () => setEnv((v) => (v === 'staging' ? 'production' : 'staging'));

  return (
    <DotWave
${propsBlock}
    >
      <CardTelemetry env={env} />${innerCta}
    </DotWave>
  );
}`;
}

export function generateVanillaSnippet({
  config,
  paletteMode,
}: SnippetOptions): string {
  const paletteExpr =
    paletteMode === 'auto'
      ? `state === 'staging' ? 'warm' : 'prism'`
      : `'${paletteMode}'`;

  return `import { createDotWave } from '@dentryrocks/lab';

const wave = createDotWave({
  card: document.querySelector('#card')!,
  content: document.querySelector('#card-content')!,
  reveal: '${config.reveal}',
  origin: '${config.origin}',
  durationMs: ${config.durationMs},
  afterglow: ${fmtNum(config.afterglow)},
  cellSize: ${fmtNum(config.cellSize, 1)},
  distortion: ${fmtNum(config.distortion)},
  intensity: ${fmtNum(config.intensity)},
  breathe: ${config.breathe},
});

let state: 'staging' | 'production' = 'staging';

document.querySelector('#cta')!.addEventListener('click', () => {
  const next = state === 'staging' ? 'production' : 'staging';
  wave.trigger(${paletteExpr}, () => {
    state = next;
    renderCard(next);
  });
});`;
}

export function generateMercuryPropsSnippet({
  config,
  materialMode,
  affectButton,
}: MercurySnippetOptions): string {
  const lines: string[] = [];

  if (materialMode === 'auto') {
    lines.push(`material={plan === 'scale' ? 'gold' : 'mercury'}`);
  } else {
    lines.push(`material="${materialMode}"`);
  }

  if (config.mode !== DEFAULT_MERCURY_CONFIG.mode) lines.push(`mode="${config.mode}"`);
  if (config.origin !== DEFAULT_MERCURY_CONFIG.origin)
    lines.push(`origin="${config.origin}"`);
  if (config.durationMs !== DEFAULT_MERCURY_CONFIG.durationMs)
    lines.push(`durationMs={${config.durationMs}}`);
  if (Math.abs(config.viscosity - DEFAULT_MERCURY_CONFIG.viscosity) > 0.005)
    lines.push(`viscosity={${fmtNum(config.viscosity)}}`);
  if (Math.abs(config.refraction - DEFAULT_MERCURY_CONFIG.refraction) > 0.005)
    lines.push(`refraction={${fmtNum(config.refraction)}}`);
  if (Math.abs(config.specular - DEFAULT_MERCURY_CONFIG.specular) > 0.005)
    lines.push(`specular={${fmtNum(config.specular)}}`);
  if (Math.abs(config.scale - DEFAULT_MERCURY_CONFIG.scale) > 0.02)
    lines.push(`scale={${fmtNum(config.scale)}}`);
  if (config.breathe !== DEFAULT_MERCURY_CONFIG.breathe)
    lines.push(`breathe={${config.breathe}}`);
  if (!affectButton) lines.push('overlay={ctaButton}');

  return `<LiquidMercury\n  trigger={plan}\n${lines.map((l) => `  ${l}`).join('\n')}\n>\n  {/* live billing modal */}\n</LiquidMercury>`;
}

export function generateMercuryReactSnippet({
  config,
  materialMode,
  affectButton,
}: MercurySnippetOptions): string {
  const props: string[] = ['trigger={step}'];

  if (materialMode === 'auto') {
    props.push(
      `material={step === 'paid' ? 'gold' : step === 'scale' ? 'mercury' : 'obsidian'}`
    );
  } else {
    props.push(`material="${materialMode}"`);
  }

  props.push(`mode="${config.mode}"`);
  props.push(`origin="${config.origin}"`);
  props.push(`durationMs={${config.durationMs}}`);
  props.push(`viscosity={${fmtNum(config.viscosity)}}`);
  props.push(`refraction={${fmtNum(config.refraction)}}`);
  props.push(`specular={${fmtNum(config.specular)}}`);
  props.push(`scale={${fmtNum(config.scale)}}`);
  props.push(`breathe={${config.breathe}}`);

  if (!affectButton) {
    props.push(
      `overlay={\n        <button onClick={advance}>\n          {step === 'pro' ? 'Upgrade to Scale' : 'Pay $149.00 Now'}\n        </button>\n      }`
    );
  }

  const propsBlock = props.map((p) => `      ${p}`).join('\n');

  const innerCta = affectButton
    ? `\n      <button onClick={advance}>\n        {step === 'pro' ? 'Upgrade to Scale' : 'Pay $149.00 Now'}\n      </button>`
    : '';

  return `import { useState } from 'react';
import { LiquidMercury } from '@dentryrocks/lab/react';

export function BillingModal() {
  const [step, setStep] = useState<'pro' | 'scale' | 'paid'>('pro');
  const advance = () =>
    setStep((s) => (s === 'pro' ? 'scale' : s === 'scale' ? 'paid' : 'pro'));

  return (
    <LiquidMercury
${propsBlock}
    >
      <PlanSummary step={step} />${innerCta}
    </LiquidMercury>
  );
}`;
}

export function generateMercuryVanillaSnippet({
  config,
  materialMode,
}: MercurySnippetOptions): string {
  const materialExpr =
    materialMode === 'auto'
      ? `step === 'pro' ? 'mercury' : 'gold'`
      : `'${materialMode}'`;

  return `import { createLiquidMercury } from '@dentryrocks/lab';

const mercury = createLiquidMercury({
  card: document.querySelector('#checkout-modal')!,
  content: document.querySelector('#checkout-content')!,
  mode: '${config.mode}',
  origin: '${config.origin}',
  durationMs: ${config.durationMs},
  viscosity: ${fmtNum(config.viscosity)},
  refraction: ${fmtNum(config.refraction)},
  specular: ${fmtNum(config.specular)},
  scale: ${fmtNum(config.scale)},
  breathe: ${config.breathe},
});

let step: 'pro' | 'scale' | 'paid' = 'pro';

document.querySelector('#cta')!.addEventListener('click', () => {
  const next = step === 'pro' ? 'scale' : step === 'scale' ? 'paid' : 'pro';
  mercury.trigger(${materialExpr}, () => {
    step = next;
    renderCheckout(next);
  });
});`;
}

export function generateEmberPropsSnippet({
  config,
  paletteMode,
  affectButton,
}: EmberSnippetOptions): string {
  const lines: string[] = [];

  if (paletteMode === 'auto') {
    lines.push(`palette={step === 'purged' ? 'plasma' : step === 'archived' ? 'violet' : 'ember'}`);
  } else {
    lines.push(`palette="${paletteMode}"`);
  }

  if (config.origin !== DEFAULT_EMBER_CONFIG.origin) lines.push(`origin="${config.origin}"`);
  if (config.durationMs !== DEFAULT_EMBER_CONFIG.durationMs)
    lines.push(`durationMs={${config.durationMs}}`);
  if (Math.abs(config.sparks - DEFAULT_EMBER_CONFIG.sparks) > 0.005)
    lines.push(`sparks={${fmtNum(config.sparks)}}`);
  if (Math.abs(config.roughness - DEFAULT_EMBER_CONFIG.roughness) > 0.005)
    lines.push(`roughness={${fmtNum(config.roughness)}}`);
  if (Math.abs(config.heatHaze - DEFAULT_EMBER_CONFIG.heatHaze) > 0.005)
    lines.push(`heatHaze={${fmtNum(config.heatHaze)}}`);
  if (Math.abs(config.glow - DEFAULT_EMBER_CONFIG.glow) > 0.005)
    lines.push(`glow={${fmtNum(config.glow)}}`);
  if (config.breathe !== DEFAULT_EMBER_CONFIG.breathe)
    lines.push(`breathe={${config.breathe}}`);
  if (!affectButton) lines.push('overlay={ctaButton}');

  return `<EmberBurn\n  trigger={step}\n${lines.map((l) => `  ${l}`).join('\n')}\n>\n  {/* live vault card */}\n</EmberBurn>`;
}

export function generateEmberReactSnippet({
  config,
  paletteMode,
  affectButton,
}: EmberSnippetOptions): string {
  const props: string[] = ['trigger={step}'];

  if (paletteMode === 'auto') {
    props.push(
      `palette={step === 'purged' ? 'plasma' : step === 'archived' ? 'violet' : 'ember'}`
    );
  } else {
    props.push(`palette="${paletteMode}"`);
  }

  props.push(`origin="${config.origin}"`);
  props.push(`durationMs={${config.durationMs}}`);
  props.push(`sparks={${fmtNum(config.sparks)}}`);
  props.push(`roughness={${fmtNum(config.roughness)}}`);
  props.push(`heatHaze={${fmtNum(config.heatHaze)}}`);
  props.push(`glow={${fmtNum(config.glow)}}`);
  props.push(`breathe={${config.breathe}}`);

  if (!affectButton) {
    props.push(
      `overlay={\n        <button onClick={advance}>\n          {step === 'active' ? 'Archive & Seal' : step === 'archived' ? 'Purge Permanently' : 'Provision Fresh Key'}\n        </button>\n      }`
    );
  }

  const propsBlock = props.map((p) => `      ${p}`).join('\n');

  const innerCta = affectButton
    ? `\n      <button onClick={advance}>\n        {step === 'active' ? 'Archive & Seal' : step === 'archived' ? 'Purge Permanently' : 'Provision Fresh Key'}\n      </button>`
    : '';

  return `import { useState } from 'react';
import { EmberBurn } from '@dentryrocks/lab/react';

export function VaultCard() {
  const [step, setStep] = useState<'active' | 'archived' | 'purged'>('active');
  const advance = () =>
    setStep((s) => (s === 'active' ? 'archived' : s === 'archived' ? 'purged' : 'active'));

  return (
    <EmberBurn
${propsBlock}
    >
      <VaultSummary step={step} />${innerCta}
    </EmberBurn>
  );
}`;
}

export function generateEmberVanillaSnippet({
  config,
  paletteMode,
}: EmberSnippetOptions): string {
  const paletteExpr =
    paletteMode === 'auto'
      ? `step === 'active' ? 'ember' : step === 'archived' ? 'violet' : 'plasma'`
      : `'${paletteMode}'`;

  return `import { createEmberBurn } from '@dentryrocks/lab/ember';

const burn = createEmberBurn({
  card: document.querySelector('#vault-card')!,
  content: document.querySelector('#vault-content')!,
  origin: '${config.origin}',
  durationMs: ${config.durationMs},
  sparks: ${fmtNum(config.sparks)},
  roughness: ${fmtNum(config.roughness)},
  heatHaze: ${fmtNum(config.heatHaze)},
  glow: ${fmtNum(config.glow)},
  breathe: ${config.breathe},
});

let step: 'active' | 'archived' | 'purged' = 'active';

document.querySelector('#cta')!.addEventListener('click', () => {
  const next = step === 'active' ? 'archived' : step === 'archived' ? 'purged' : 'active';
  burn.trigger(${paletteExpr}, () => {
    step = next;
    renderVault(next);
  });
});`;
}

const DITHER_AUTO_PALETTE_EXPR = `step === 'recording' ? 'laser' : step === 'saved' ? 'phosphor' : 'eink'`;
const DITHER_CTA_EXPR = `step === 'armed' ? 'Start Recording' : step === 'recording' ? 'Stop & Save' : 'Arm Next Take'`;

export function generateDitherPropsSnippet({
  config,
  paletteMode,
  affectButton,
}: DitherSnippetOptions): string {
  const lines: string[] = [];

  if (paletteMode === 'auto') {
    lines.push(`palette={${DITHER_AUTO_PALETTE_EXPR}}`);
  } else {
    lines.push(`palette="${paletteMode}"`);
  }

  const d = DEFAULT_DITHER_CONFIG;
  if (config.direction !== d.direction) lines.push(`direction="${config.direction}"`);
  if (config.matrix !== d.matrix) lines.push(`matrix="${config.matrix}"`);
  if (Math.abs(config.pixelSize - d.pixelSize) > 0.01)
    lines.push(`pixelSize={${fmtNum(config.pixelSize, 1)}}`);
  if (Math.abs(config.scanGlow - d.scanGlow) > 0.005)
    lines.push(`scanGlow={${fmtNum(config.scanGlow)}}`);
  if (Math.abs(config.scanJitter - d.scanJitter) > 0.005)
    lines.push(`scanJitter={${fmtNum(config.scanJitter)}}`);
  if (Math.abs(config.settleTail - d.settleTail) > 0.005)
    lines.push(`settleTail={${fmtNum(config.settleTail)}}`);
  if (config.durationMs !== d.durationMs) lines.push(`durationMs={${config.durationMs}}`);
  if (config.breathe !== d.breathe) lines.push(`breathe={${config.breathe}}`);
  if (!affectButton) lines.push('overlay={ctaButton}');

  return `<BayerDither\n  trigger={step}\n${lines.map((l) => `  ${l}`).join('\n')}\n>\n  {/* live recorder card */}\n</BayerDither>`;
}

export function generateDitherReactSnippet({
  config,
  paletteMode,
  affectButton,
}: DitherSnippetOptions): string {
  const props: string[] = ['trigger={step}'];

  if (paletteMode === 'auto') {
    props.push(`palette={${DITHER_AUTO_PALETTE_EXPR}}`);
  } else {
    props.push(`palette="${paletteMode}"`);
  }

  props.push(`direction="${config.direction}"`);
  props.push(`matrix="${config.matrix}"`);
  props.push(`pixelSize={${fmtNum(config.pixelSize, 1)}}`);
  props.push(`scanGlow={${fmtNum(config.scanGlow)}}`);
  props.push(`scanJitter={${fmtNum(config.scanJitter)}}`);
  props.push(`settleTail={${fmtNum(config.settleTail)}}`);
  props.push(`durationMs={${config.durationMs}}`);
  props.push(`breathe={${config.breathe}}`);

  if (!affectButton) {
    props.push(
      `overlay={\n        <button onClick={advance}>\n          {${DITHER_CTA_EXPR}}\n        </button>\n      }`
    );
  }

  const propsBlock = props.map((p) => `      ${p}`).join('\n');

  const innerCta = affectButton
    ? `\n      <button onClick={advance}>\n        {${DITHER_CTA_EXPR}}\n      </button>`
    : '';

  return `import { useState } from 'react';
import { BayerDither } from '@dentryrocks/lab/react';

export function RecorderCard() {
  const [step, setStep] = useState<'armed' | 'recording' | 'saved'>('armed');
  const advance = () =>
    setStep((s) => (s === 'armed' ? 'recording' : s === 'recording' ? 'saved' : 'armed'));

  return (
    <BayerDither
${propsBlock}
    >
      <RecorderSummary step={step} />${innerCta}
    </BayerDither>
  );
}`;
}

export function generateDitherVanillaSnippet({
  config,
  paletteMode,
}: DitherSnippetOptions): string {
  const paletteExpr =
    paletteMode === 'auto'
      ? `next === 'recording' ? 'laser' : next === 'saved' ? 'phosphor' : 'eink'`
      : `'${paletteMode}'`;

  return `import { createBayerDither } from '@dentryrocks/lab/dither';

const dither = createBayerDither({
  card: document.querySelector('#recorder-card')!,
  content: document.querySelector('#recorder-content')!,
  direction: '${config.direction}',
  matrix: '${config.matrix}',
  pixelSize: ${fmtNum(config.pixelSize, 1)},
  scanGlow: ${fmtNum(config.scanGlow)},
  scanJitter: ${fmtNum(config.scanJitter)},
  settleTail: ${fmtNum(config.settleTail)},
  durationMs: ${config.durationMs},
  breathe: ${config.breathe},
});

let step: 'armed' | 'recording' | 'saved' = 'armed';

document.querySelector('#cta')!.addEventListener('click', () => {
  const next = step === 'armed' ? 'recording' : step === 'recording' ? 'saved' : 'armed';
  dither.trigger(${paletteExpr}, () => {
    step = next;
    renderRecorder(next);
  });
});`;
}

const SIGNAL_AUTO_PALETTE_EXPR = `step === 'uplink' ? 'amber' : step === 'scope' ? 'phosphor' : 'pvm'`;
const SIGNAL_CTA_EXPR = `step === 'program' ? 'Switch to Uplink' : step === 'uplink' ? 'Patch to Scope' : 'Return to Program'`;

export function generateSignalPropsSnippet({
  config,
  paletteMode,
  affectButton,
}: SignalSnippetOptions): string {
  const lines: string[] = [];

  if (paletteMode === 'auto') {
    lines.push(`palette={${SIGNAL_AUTO_PALETTE_EXPR}}`);
  } else {
    lines.push(`palette="${paletteMode}"`);
  }

  if (config.durationMs !== DEFAULT_SIGNAL_CONFIG.durationMs)
    lines.push(`durationMs={${config.durationMs}}`);
  if (Math.abs(config.glitchStrength - DEFAULT_SIGNAL_CONFIG.glitchStrength) > 0.005)
    lines.push(`glitchStrength={${fmtNum(config.glitchStrength)}}`);
  if (Math.abs(config.scanlines - DEFAULT_SIGNAL_CONFIG.scanlines) > 0.005)
    lines.push(`scanlines={${fmtNum(config.scanlines)}}`);
  if (Math.abs(config.rgbSplit - DEFAULT_SIGNAL_CONFIG.rgbSplit) > 0.005)
    lines.push(`rgbSplit={${fmtNum(config.rgbSplit)}}`);
  if (Math.abs(config.snapBounce - DEFAULT_SIGNAL_CONFIG.snapBounce) > 0.005)
    lines.push(`snapBounce={${fmtNum(config.snapBounce)}}`);
  if (config.breathe !== DEFAULT_SIGNAL_CONFIG.breathe)
    lines.push(`breathe={${config.breathe}}`);
  if (!affectButton) lines.push('overlay={ctaButton}');

  return `<SignalLock\n  trigger={step}\n${lines.map((l) => `  ${l}`).join('\n')}\n>\n  {/* live monitor card */}\n</SignalLock>`;
}

function buildSignalReactBody(
  { config, paletteMode, affectButton }: SignalSnippetOptions,
  importLine: string
): string {
  const props: string[] = ['trigger={step}'];

  if (paletteMode === 'auto') {
    props.push(`palette={${SIGNAL_AUTO_PALETTE_EXPR}}`);
  } else {
    props.push(`palette="${paletteMode}"`);
  }

  props.push(`durationMs={${config.durationMs}}`);
  props.push(`glitchStrength={${fmtNum(config.glitchStrength)}}`);
  props.push(`scanlines={${fmtNum(config.scanlines)}}`);
  props.push(`rgbSplit={${fmtNum(config.rgbSplit)}}`);
  props.push(`snapBounce={${fmtNum(config.snapBounce)}}`);
  props.push(`breathe={${config.breathe}}`);

  if (!affectButton) {
    props.push(
      `overlay={\n        <button onClick={advance}>\n          {${SIGNAL_CTA_EXPR}}\n        </button>\n      }`
    );
  }

  const propsBlock = props.map((p) => `      ${p}`).join('\n');

  const innerCta = affectButton
    ? `\n      <button onClick={advance}>\n        {${SIGNAL_CTA_EXPR}}\n      </button>`
    : '';

  return `import { useState } from 'react';
${importLine}

export function MonitorCard() {
  const [step, setStep] = useState<'program' | 'uplink' | 'scope'>('program');
  const advance = () =>
    setStep((s) => (s === 'program' ? 'uplink' : s === 'uplink' ? 'scope' : 'program'));

  return (
    <SignalLock
${propsBlock}
    >
      <MonitorSummary step={step} />${innerCta}
    </SignalLock>
  );
}`;
}

export function generateSignalReactSnippet(options: SignalSnippetOptions): string {
  return buildSignalReactBody(options, `import { SignalLock } from '@dentryrocks/lab/react';`);
}

export function generateSignalShadcnSnippet(
  options: SignalSnippetOptions,
  pm: PackageManager
): string {
  return `// ${getShadcnAddCommand(pm, 'signal-lock')}
${buildSignalReactBody(options, `import { SignalLock } from '@/components/ui/signal-lock';`)}`;
}

export function generateSignalVanillaSnippet({
  config,
  paletteMode,
}: SignalSnippetOptions): string {
  const paletteExpr =
    paletteMode === 'auto' ? SIGNAL_AUTO_PALETTE_EXPR : `'${paletteMode}'`;

  return `import { createSignalLock } from '@dentryrocks/lab/signal';

const signal = createSignalLock({
  card: document.querySelector('#monitor-card')!,
  content: document.querySelector('#monitor-content')!,
  durationMs: ${config.durationMs},
  glitchStrength: ${fmtNum(config.glitchStrength)},
  scanlines: ${fmtNum(config.scanlines)},
  rgbSplit: ${fmtNum(config.rgbSplit)},
  snapBounce: ${fmtNum(config.snapBounce)},
  breathe: ${config.breathe},
});

let step: 'program' | 'uplink' | 'scope' = 'program';

document.querySelector('#cta')!.addEventListener('click', () => {
  const next = step === 'program' ? 'uplink' : step === 'uplink' ? 'scope' : 'program';
  // Old feed collapses into the phosphor beam; swap DOM invisibly at ~0.24
  signal.trigger(${paletteExpr.replace(/step/g, 'next')}, () => {
    step = next;
    renderMonitor(next);
  });
});`;
}

const PRISM_AUTO_GLASS_EXPR = `step === 'portrait' ? 'smoked' : step === 'macro' ? 'dichroic' : 'crystal'`;
const PRISM_CTA_EXPR = `step === 'wide' ? 'Mount Portrait 85' : step === 'portrait' ? 'Mount Macro 100' : 'Mount Wide 35'`;

export function generatePrismPropsSnippet({
  config,
  glassMode,
  affectButton,
}: PrismSnippetOptions): string {
  const lines: string[] = [];

  if (glassMode === 'auto') {
    lines.push(`glass={${PRISM_AUTO_GLASS_EXPR}}`);
  } else {
    lines.push(`glass="${glassMode}"`);
  }

  if (config.shape !== DEFAULT_PRISM_CONFIG.shape) lines.push(`shape="${config.shape}"`);
  if (config.durationMs !== DEFAULT_PRISM_CONFIG.durationMs)
    lines.push(`durationMs={${config.durationMs}}`);
  if (Math.abs(config.refraction - DEFAULT_PRISM_CONFIG.refraction) > 0.005)
    lines.push(`refraction={${fmtNum(config.refraction)}}`);
  if (Math.abs(config.dispersion - DEFAULT_PRISM_CONFIG.dispersion) > 0.005)
    lines.push(`dispersion={${fmtNum(config.dispersion)}}`);
  if (Math.abs(config.thickness - DEFAULT_PRISM_CONFIG.thickness) > 0.005)
    lines.push(`thickness={${fmtNum(config.thickness)}}`);
  if (Math.abs(config.borderGlint - DEFAULT_PRISM_CONFIG.borderGlint) > 0.005)
    lines.push(`borderGlint={${fmtNum(config.borderGlint)}}`);
  if (config.breathe !== DEFAULT_PRISM_CONFIG.breathe)
    lines.push(`breathe={${config.breathe}}`);
  if (!affectButton) lines.push('overlay={ctaButton}');

  return `<OpticalPrism\n  trigger={step}\n${lines.map((l) => `  ${l}`).join('\n')}\n>\n  {/* live lens card */}\n</OpticalPrism>`;
}

function prismReactBody(
  { config, glassMode, affectButton }: PrismSnippetOptions,
  importLine: string
): string {
  const props: string[] = ['trigger={step}'];

  if (glassMode === 'auto') {
    props.push(`glass={${PRISM_AUTO_GLASS_EXPR}}`);
  } else {
    props.push(`glass="${glassMode}"`);
  }

  props.push(`shape="${config.shape}"`);
  props.push(`durationMs={${config.durationMs}}`);
  props.push(`refraction={${fmtNum(config.refraction)}}`);
  props.push(`dispersion={${fmtNum(config.dispersion)}}`);
  props.push(`thickness={${fmtNum(config.thickness)}}`);
  props.push(`borderGlint={${fmtNum(config.borderGlint)}}`);
  props.push(`breathe={${config.breathe}}`);

  if (!affectButton) {
    props.push(
      `overlay={\n        <button onClick={advance}>\n          {${PRISM_CTA_EXPR}}\n        </button>\n      }`
    );
  }

  const propsBlock = props.map((p) => `      ${p}`).join('\n');

  const innerCta = affectButton
    ? `\n      <button onClick={advance}>\n        {${PRISM_CTA_EXPR}}\n      </button>`
    : '';

  return `import { useState } from 'react';
${importLine}

export function LensCard() {
  const [step, setStep] = useState<'wide' | 'portrait' | 'macro'>('wide');
  const advance = () =>
    setStep((s) => (s === 'wide' ? 'portrait' : s === 'portrait' ? 'macro' : 'wide'));

  return (
    <OpticalPrism
${propsBlock}
    >
      <LensSummary step={step} />${innerCta}
    </OpticalPrism>
  );
}`;
}

export function generatePrismReactSnippet(options: PrismSnippetOptions): string {
  return prismReactBody(options, "import { OpticalPrism } from '@dentryrocks/lab/react';");
}

/**
 * shadcn CLI flavor: install command as a comment header + usage of the local wrapper.
 */
export function generatePrismShadcnSnippet(
  options: PrismSnippetOptions,
  pm: PackageManager
): string {
  return `// ${getShadcnAddCommand(pm, 'optical-prism')}
// -> adds components/ui/optical-prism.tsx (installs @dentryrocks/lab)

${prismReactBody(options, "import { OpticalPrism } from '@/components/ui/optical-prism';")}`;
}

export function generatePrismVanillaSnippet({
  config,
  glassMode,
}: PrismSnippetOptions): string {
  const glassExpr =
    glassMode === 'auto'
      ? `next === 'portrait' ? 'smoked' : next === 'macro' ? 'dichroic' : 'crystal'`
      : `'${glassMode}'`;

  return `import { createOpticalPrism } from '@dentryrocks/lab/prism';

const prism = createOpticalPrism({
  card: document.querySelector('#lens-card')!,
  content: document.querySelector('#lens-content')!,
  shape: '${config.shape}',
  durationMs: ${config.durationMs},
  refraction: ${fmtNum(config.refraction)},
  dispersion: ${fmtNum(config.dispersion)},
  thickness: ${fmtNum(config.thickness)},
  borderGlint: ${fmtNum(config.borderGlint)},
  breathe: ${config.breathe},
});

let step: 'wide' | 'portrait' | 'macro' = 'wide';

document.querySelector('#cta')!.addEventListener('click', () => {
  const next = step === 'wide' ? 'portrait' : step === 'portrait' ? 'macro' : 'wide';
  // onSwap fires while the glass crest crosses the card center
  prism.trigger(${glassExpr}, () => {
    step = next;
    renderLens(next);
  });
});`;
}

const SPECTRAL_AUTO_PALETTE_EXPR = `step === 'settled' ? 'emerald' : step === 'credits' ? 'azure' : 'iridescent'`;
const SPECTRAL_CTA_EXPR = `step === 'pending' ? 'Confirm Transfer' : step === 'settled' ? 'Top Up Credits' : 'New Transfer'`;

export function generateSpectralPropsSnippet({
  config,
  paletteMode,
  affectButton,
}: SpectralSnippetOptions): string {
  const lines: string[] = [];

  if (paletteMode === 'auto') {
    lines.push(`palette={${SPECTRAL_AUTO_PALETTE_EXPR}}`);
  } else {
    lines.push(`palette="${paletteMode}"`);
  }

  const d = DEFAULT_SPECTRAL_CONFIG;
  if (config.origin !== d.origin) lines.push(`origin="${config.origin}"`);
  if (config.durationMs !== d.durationMs) lines.push(`durationMs={${config.durationMs}}`);
  if (Math.abs(config.intensity - d.intensity) > 0.005)
    lines.push(`intensity={${fmtNum(config.intensity)}}`);
  if (Math.abs(config.dispersion - d.dispersion) > 0.005)
    lines.push(`dispersion={${fmtNum(config.dispersion)}}`);
  if (Math.abs(config.blur - d.blur) > 0.005)
    lines.push(`blur={${fmtNum(config.blur)}}`);
  if (Math.abs(config.sparkles - d.sparkles) > 0.005)
    lines.push(`sparkles={${fmtNum(config.sparkles)}}`);
  if (Math.abs(config.rimGlow - d.rimGlow) > 0.005)
    lines.push(`rimGlow={${fmtNum(config.rimGlow)}}`);
  if (config.breathe !== d.breathe) lines.push(`breathe={${config.breathe}}`);
  if (!affectButton) lines.push('overlay={ctaButton}');

  return `<SpectralWave\n  trigger={step}\n${lines.map((l) => `  ${l}`).join('\n')}\n>\n  {/* live transfer card */}\n</SpectralWave>`;
}

function spectralReactBody(
  { config, paletteMode, affectButton }: SpectralSnippetOptions,
  importLine: string
): string {
  const props: string[] = ['trigger={step}'];

  if (paletteMode === 'auto') {
    props.push(`palette={${SPECTRAL_AUTO_PALETTE_EXPR}}`);
  } else {
    props.push(`palette="${paletteMode}"`);
  }

  props.push(`origin="${config.origin}"`);
  props.push(`durationMs={${config.durationMs}}`);
  props.push(`intensity={${fmtNum(config.intensity)}}`);
  props.push(`dispersion={${fmtNum(config.dispersion)}}`);
  props.push(`blur={${fmtNum(config.blur)}}`);
  props.push(`sparkles={${fmtNum(config.sparkles)}}`);
  props.push(`rimGlow={${fmtNum(config.rimGlow)}}`);
  props.push(`breathe={${config.breathe}}`);

  if (!affectButton) {
    props.push(
      `overlay={\n        <button onClick={advance}>\n          {${SPECTRAL_CTA_EXPR}}\n        </button>\n      }`
    );
  }

  const propsBlock = props.map((p) => `      ${p}`).join('\n');

  const innerCta = affectButton
    ? `\n      <button onClick={advance}>\n        {${SPECTRAL_CTA_EXPR}}\n      </button>`
    : '';

  return `import { useState } from 'react';
${importLine}

export function TransferCard() {
  const [step, setStep] = useState<'pending' | 'settled' | 'credits'>('pending');
  const advance = () =>
    setStep((s) => (s === 'pending' ? 'settled' : s === 'settled' ? 'credits' : 'pending'));

  return (
    <SpectralWave
${propsBlock}
    >
      <TransferSummary step={step} />${innerCta}
    </SpectralWave>
  );
}`;
}

export function generateSpectralReactSnippet(options: SpectralSnippetOptions): string {
  return spectralReactBody(options, "import { SpectralWave } from '@dentryrocks/lab/react';");
}

export function generateSpectralShadcnSnippet(
  options: SpectralSnippetOptions,
  pm: PackageManager
): string {
  return `// ${getShadcnAddCommand(pm, 'spectral-wave')}
// -> adds components/ui/spectral-wave.tsx (installs @dentryrocks/lab)

${spectralReactBody(options, "import { SpectralWave } from '@/components/ui/spectral-wave';")}`;
}

export function generateSpectralVanillaSnippet({
  config,
  paletteMode,
}: SpectralSnippetOptions): string {
  const paletteExpr =
    paletteMode === 'auto'
      ? `next === 'settled' ? 'emerald' : next === 'credits' ? 'azure' : 'iridescent'`
      : `'${paletteMode}'`;

  return `import { createSpectralWave } from '@dentryrocks/lab/spectral';

const wave = createSpectralWave({
  card: document.querySelector('#transfer-card')!,
  content: document.querySelector('#transfer-content')!,
  origin: '${config.origin}',
  durationMs: ${config.durationMs},
  intensity: ${fmtNum(config.intensity)},
  dispersion: ${fmtNum(config.dispersion)},
  blur: ${fmtNum(config.blur)},
  sparkles: ${fmtNum(config.sparkles)},
  rimGlow: ${fmtNum(config.rimGlow)},
  breathe: ${config.breathe},
});

let step: 'pending' | 'settled' | 'credits' = 'pending';

document.querySelector('#cta')!.addEventListener('click', () => {
  const next = step === 'pending' ? 'settled' : step === 'settled' ? 'credits' : 'pending';
  // onSwap fires at the peak of the wave, progressive blur & RGB dispersion
  wave.trigger(${paletteExpr}, () => {
    step = next;
    renderTransfer(next);
  });
});`;
}

export interface ApiPropRow {
  prop: string;
  type: string;
  defaultValue: string;
  description: string;
}

export const DOTWAVE_API_PROPS: readonly ApiPropRow[] = [
  {
    prop: 'trigger',
    type: 'unknown',
    defaultValue: '—',
    description:
      'Changing this value starts a transition. Previous children remain mounted during dissolve and swap at onSwap (~0.095–0.105).',
  },
  {
    prop: 'palette',
    type: "'warm' | 'prism' | 'aurora' | 'mono'",
    defaultValue: "'warm'",
    description: 'Organic 6-node liquid mesh gradient palette driving the halftone wave.',
  },
  {
    prop: 'reveal',
    type: "'wave' | 'dissolve'",
    defaultValue: "'wave'",
    description:
      'Wave unveils new content behind its rising crest, or classic 3-phase dissolve-reveal-wave.',
  },
  {
    prop: 'origin',
    type: "'bottom' | 'center' | 'top'",
    defaultValue: "'bottom'",
    description: 'Launch geometry for the halftone dome wave and synchronized RGB refraction.',
  },
  {
    prop: 'durationMs',
    type: 'number',
    defaultValue: '2900',
    description: 'Total transition duration in milliseconds, including lingering edge particles.',
  },
  {
    prop: 'afterglow',
    type: 'number (0..1)',
    defaultValue: '0.78',
    description: 'Amount of twinkling perimeter particles tracing rounded corners after the wave.',
  },
  {
    prop: 'cellSize',
    type: 'number',
    defaultValue: '3.9',
    description: 'Halftone dot pitch in CSS pixels.',
  },
  {
    prop: 'distortion',
    type: 'number (0..2)',
    defaultValue: '1.0',
    description: 'Procedural SVG RGB chromatic split multiplier (0 disables the SVG filter).',
  },
  {
    prop: 'intensity',
    type: 'number (0.4..1.6)',
    defaultValue: '1.0',
    description: 'Brightness and glow multiplier for the rising wave and sparkle crest.',
  },
  {
    prop: 'breathe',
    type: 'boolean',
    defaultValue: 'true',
    description: 'Subtle tactile scale impulse on the container during dissolve and bloom.',
  },
  {
    prop: 'overlay',
    type: 'ReactNode',
    defaultValue: 'undefined',
    description:
      'Optional slot rendered crisp above the WebGL overlay (still swaps in sync at onSwap).',
  },
  {
    prop: 'bgColor',
    type: 'string | [number, number, number]',
    defaultValue: 'auto',
    description: 'Surface color for halftone mask and RGB overscan bleed (auto-detected if omitted).',
  },
  {
    prop: 'borderRadius',
    type: 'number',
    defaultValue: 'auto',
    description: 'Rounded box SDF corner radius in CSS px (auto-detected from computed style).',
  },
  {
    prop: 'onSwap / onStats / onComplete',
    type: 'callbacks',
    defaultValue: '—',
    description: 'Lifecycle hooks for midpoint DOM swap and per-frame FPS telemetry.',
  },
];

export const MERCURY_API_PROPS: readonly ApiPropRow[] = [
  {
    prop: 'trigger',
    type: 'unknown',
    defaultValue: '—',
    description:
      'Changing this value starts a transition. Children swap invisibly at ~0.145 before the translucent liquid-glass droplet wave unveils the new state.',
  },
  {
    prop: 'material',
    type: "'mercury' | 'obsidian' | 'gold' | 'cobalt'",
    defaultValue: "'mercury'",
    description:
      'Dark liquid-chrome and smoked optical glass material with razor-sharp Fresnel rim speculars.',
  },
  {
    prop: 'mode',
    type: "'metaballs' | 'ink' | 'voronoi'",
    defaultValue: "'metaballs'",
    description:
      'Smooth Gaussian droplet field: coalescing metaballs, silky quintic fBM ink, or Gaussian Voronoi beads.',
  },
  {
    prop: 'origin',
    type: "'bottom' | 'center' | 'top' | 'corners'",
    defaultValue: "'bottom'",
    description: 'Directional sweep geometry for the droplet ribbon and convex glass refraction.',
  },
  {
    prop: 'durationMs',
    type: 'number',
    defaultValue: '2200',
    description: 'Total transition duration in milliseconds, including lingering rim micro-droplets.',
  },
  {
    prop: 'viscosity',
    type: 'number (0..1)',
    defaultValue: '0.56',
    description:
      'Surface tension and droplet cohesion. Higher values thicken necks and bridge adjacent beads.',
  },
  {
    prop: 'refraction',
    type: 'number (0..2)',
    defaultValue: '1.25',
    description:
      'Multi-droplet convex SVG feDisplacementMap lensing visible through the translucent glass wave (0 disables).',
  },
  {
    prop: 'specular',
    type: 'number (0.3..1.8)',
    defaultValue: '1.15',
    description: 'Studio softbox reflection brightness, wet meniscus glint, and Fresnel rim.',
  },
  {
    prop: 'scale',
    type: 'number (0.5..2.0)',
    defaultValue: '1.0',
    description: 'Spatial frequency of metaballs, ink plumes, or Voronoi cellular droplets.',
  },
  {
    prop: 'breathe',
    type: 'boolean',
    defaultValue: 'true',
    description: 'Subtle weighty scale compression as the liquid coalesces and clears.',
  },
  {
    prop: 'overlay',
    type: 'ReactNode',
    defaultValue: 'undefined',
    description:
      'Optional slot rendered crisp above the WebGL liquid layer (swaps in sync at onSwap).',
  },
  {
    prop: 'bgColor',
    type: 'string | [number, number, number]',
    defaultValue: 'auto',
    description: 'Surface color for glass-lens overscan bleed and wet contact shadow tint.',
  },
  {
    prop: 'borderRadius',
    type: 'number',
    defaultValue: 'auto',
    description: 'Rounded box SDF corner radius in CSS px (auto-detected from computed style).',
  },
  {
    prop: 'onSwap / onStats / onComplete',
    type: 'callbacks',
    defaultValue: '—',
    description: 'Lifecycle hooks for midpoint DOM swap and per-frame FPS telemetry.',
  },
];

export const EMBER_API_PROPS: readonly ApiPropRow[] = [
  {
    prop: 'trigger',
    type: 'unknown',
    defaultValue: '—',
    description:
      'Changing this value starts a smoldering burn transition. Children swap invisibly at ~0.14 beneath the dark carbon char before the incandescent front unveils the new state.',
  },
  {
    prop: 'palette',
    type: "'ember' | 'plasma' | 'violet' | 'ash'",
    defaultValue: "'ember'",
    description:
      'Restrained high-contrast ember color ramp: classic amber carbon, electric arc plasma, arcane violet, or monochrome silver ash.',
  },
  {
    prop: 'origin',
    type: "'bottom' | 'corner' | 'center' | 'top'",
    defaultValue: "'bottom'",
    description: 'Ignition geometry for the organic fBM burn front and synchronized heat haze.',
  },
  {
    prop: 'durationMs',
    type: 'number',
    defaultValue: '2600',
    description:
      'Total transition duration in milliseconds, including patchy cooling rim embers and rising micro-sparks.',
  },
  {
    prop: 'sparks',
    type: 'number (0..1)',
    defaultValue: '0.82',
    description:
      'Density and lingering lifetime of the 2-layer procedural rising micro-sparks and perimeter coals.',
  },
  {
    prop: 'roughness',
    type: 'number (0..1)',
    defaultValue: '0.62',
    description:
      'Organic jaggedness of the 3-octave upward-drifting fBM burn contour.',
  },
  {
    prop: 'heatHaze',
    type: 'number (0..2)',
    defaultValue: '1.0',
    description:
      'Convective SVG feDisplacementMap thermal mirage shimmering live typography along the hot edge (0 disables).',
  },
  {
    prop: 'glow',
    type: 'number (0.4..1.8)',
    defaultValue: '1.05',
    description: 'Incandescent filament luminance, ember halo, and spark brightness multiplier.',
  },
  {
    prop: 'breathe',
    type: 'boolean',
    defaultValue: 'true',
    description: 'Subtle tactile container inhale (~0.988 scale) during ignition before the front surges.',
  },
  {
    prop: 'originPoint',
    type: '[number, number] | null',
    defaultValue: 'null',
    description: 'Optional normalized WebGL UV point [x, y] to ignite radially from a specific click coordinate.',
  },
  {
    prop: 'overlay',
    type: 'ReactNode',
    defaultValue: 'undefined',
    description:
      'Optional slot rendered crisp above the WebGL ember layer (swaps in sync at onSwap).',
  },
  {
    prop: 'bgColor',
    type: 'string | [number, number, number]',
    defaultValue: 'auto',
    description: 'Surface color for heat-haze overscan bleed and dark matte charcoal veil base.',
  },
  {
    prop: 'borderRadius',
    type: 'number',
    defaultValue: 'auto',
    description: 'Rounded box SDF corner radius in CSS px for the cooling perimeter ember rim.',
  },
  {
    prop: 'onSwap / onStats / onComplete',
    type: 'callbacks',
    defaultValue: '—',
    description: 'Lifecycle hooks for midpoint DOM swap and per-frame FPS telemetry.',
  },
];

export const DITHER_API_PROPS: readonly ApiPropRow[] = [
  {
    prop: 'trigger',
    type: 'unknown',
    defaultValue: '—',
    description:
      'Changing this value starts an e-ink refresh. Children swap invisibly at ~0.16 beneath the fully closed Bayer mask before the scan beam reveals the new state.',
  },
  {
    prop: 'palette',
    type: "'eink' | 'phosphor' | 'laser' | 'cyber'",
    defaultValue: "'eink'",
    description:
      'Beam and trail accent: strict monochrome e-ink, warm amber terminal phosphor, red laser scanner, or cold mint-cyan.',
  },
  {
    prop: 'direction',
    type: "'top' | 'bottom' | 'left' | 'radial'",
    defaultValue: "'top'",
    description: 'Travel direction of the razor-thin scan beam and the synchronized SVG line shift.',
  },
  {
    prop: 'matrix',
    type: "'bayer8' | 'bayer4' | 'stochastic'",
    defaultValue: "'bayer8'",
    description:
      'Threshold matrix: true ordered Bayer 8×8, coarser Bayer 4×4, or low-discrepancy stochastic (interleaved gradient) noise.',
  },
  {
    prop: 'pixelSize',
    type: 'number (2..6)',
    defaultValue: '3',
    description:
      'Dither cell size in CSS px, snapped to whole device pixels so every cell stays razor-sharp on Retina.',
  },
  {
    prop: 'scanGlow',
    type: 'number (0..1.6)',
    defaultValue: '1.0',
    description:
      'Beam core flash and quantized trail intensity. 0 leaves a pure dither reveal without a visible beam.',
  },
  {
    prop: 'scanJitter',
    type: 'number (0..2)',
    defaultValue: '1.0',
    description:
      'Stepped horizontal line shift (1.5–4px) in a ±14px strip along the beam via one feDisplacementMap (0 disables the filter).',
  },
  {
    prop: 'settleTail',
    type: 'number (0..1)',
    defaultValue: '0.7',
    description:
      'Density of residual pixels that click and fade along the rounded edge for ~0.7s after the scan (0 ends right after the beam).',
  },
  {
    prop: 'durationMs',
    type: 'number',
    defaultValue: '1900',
    description: 'Total duration: ink clear, scan pass, and residual e-ink settle.',
  },
  {
    prop: 'breathe',
    type: 'boolean',
    defaultValue: 'true',
    description: 'Subtle tactile container inhale (~0.992 scale) while the old content clears.',
  },
  {
    prop: 'overlay',
    type: 'ReactNode',
    defaultValue: 'undefined',
    description:
      'Optional slot rendered crisp above the WebGL dither layer (swaps in sync at onSwap).',
  },
  {
    prop: 'bgColor',
    type: 'string | [number, number, number]',
    defaultValue: 'auto',
    description: 'Ink color of the dither mask and SVG overscan bleed (auto-detected if omitted).',
  },
  {
    prop: 'borderRadius',
    type: 'number',
    defaultValue: 'auto',
    description: 'Rounded box SDF corner radius in CSS px for the residual edge pixels.',
  },
  {
    prop: 'onSwap / onStats / onComplete',
    type: 'callbacks',
    defaultValue: '—',
    description: 'Lifecycle hooks for the hidden DOM swap and per-frame FPS telemetry.',
  },
];

export const SIGNAL_API_PROPS: readonly ApiPropRow[] = [
  {
    prop: 'trigger',
    type: 'unknown',
    defaultValue: '—',
    description:
      'Changing this value starts a signal relock. The old picture tears, sags and collapses into a ragged phosphor beam; children swap invisibly at ~0.24, then the new content opens and hunts for sync.',
  },
  {
    prop: 'palette',
    type: "'pvm' | 'amber' | 'phosphor' | 'vapor'",
    defaultValue: "'pvm'",
    description:
      'Phosphor glass: cold studio Sony-style PVM white, amber terminal (#ffaa22), P31 green oscilloscope (#38f278), or delicate magenta/cyan vapor tape.',
  },
  {
    prop: 'durationMs',
    type: 'number',
    defaultValue: '1450',
    description:
      'Total duration in ms. Sync loss + lock-in stay under ~0.5s; the rest is the degauss afterglow (purity blotches, patchy scanline dissolve).',
  },
  {
    prop: 'glitchStrength',
    type: 'number (0..2)',
    defaultValue: '1.0',
    description:
      'Horizontal sync tear: uneven scan bands with per-row jitter plus a rolling bend, mixed into one SVG displacement map (0 disables the tear).',
  },
  {
    prop: 'scanlines',
    type: 'number (0..1)',
    defaultValue: '0.75',
    description:
      'Visibility of the device-pixel-snapped 2px CRT scanlines and analog grain (uneven depth, dissolve in patches; no moiré at any DPR).',
  },
  {
    prop: 'rgbSplit',
    type: 'number (0..2)',
    defaultValue: '1.0',
    description:
      'R / B misconvergence: fringes follow the tear (per-channel displacement, G anchored) and color the beam tips. Exactly 0 after lock-in.',
  },
  {
    prop: 'snapBounce',
    type: 'number (0..1.5)',
    defaultValue: '1.0',
    description:
      'Lock-in hunting: the sync lands in a few uneven hops (different every relock). 0 = clean damped snap, 1.5 = rougher catch.',
  },
  {
    prop: 'breathe',
    type: 'boolean',
    defaultValue: 'true',
    description: 'Degauss “thump”: the raster wobbles inside the still card while the purity blotches settle.',
  },
  {
    prop: 'overlay',
    type: 'ReactNode',
    defaultValue: 'undefined',
    description:
      'Optional slot rendered crisp above the WebGL CRT layer (swaps in sync at onSwap).',
  },
  {
    prop: 'bleedPx',
    type: 'number',
    defaultValue: '18',
    description:
      'Opaque overscan around the content so the horizontal tear and R/B split never expose transparent edges.',
  },
  {
    prop: 'bgColor',
    type: 'string | [number, number, number]',
    defaultValue: 'auto',
    description: 'Surface color for the overscan bleed and the matte tube veil behind the beam.',
  },
  {
    prop: 'borderRadius',
    type: 'number',
    defaultValue: 'auto',
    description: 'Rounded box SDF corner radius in CSS px for clipping the CRT overlay.',
  },
  {
    prop: 'onSwap / onStats / onComplete',
    type: 'callbacks',
    defaultValue: '—',
    description: 'Lifecycle hooks for the hidden beam swap and per-frame FPS telemetry.',
  },
];

export const PRISM_API_PROPS: readonly ApiPropRow[] = [
  {
    prop: 'trigger',
    type: 'unknown',
    defaultValue: '—',
    description:
      'Changing this value starts a lens sweep. Children swap at ~0.44 while the glass crest crosses the card center (peak refraction + refocus micro-blur).',
  },
  {
    prop: 'glass',
    type: "'crystal' | 'smoked' | 'dichroic' | 'frosted'",
    defaultValue: "'crystal'",
    description:
      'Optical glass material: clear crystal with a prismatic edge, smoked glass with a cold silver glint, dichroic thin film, or satin frosted glass with micro grain.',
  },
  {
    prop: 'shape',
    type: "'bar' | 'dome' | 'orb'",
    defaultValue: "'dome'",
    description:
      'Lens geometry: diagonal cylinder prism, arched wave-lens rising from the bottom, or a spherical drop-loupe that swells from the center.',
  },
  {
    prop: 'durationMs',
    type: 'number',
    defaultValue: '1800',
    description: 'Total transition duration in milliseconds, including the crystal border glint tail.',
  },
  {
    prop: 'refraction',
    type: 'number (0..2)',
    defaultValue: '1.0',
    description:
      'Live DOM convex SVG feDisplacementMap magnification (cylindrical / spherical loupe). 0 disables the SVG filter.',
  },
  {
    prop: 'dispersion',
    type: 'number (0..2)',
    defaultValue: '0.9',
    description:
      'Cauchy RGB dispersion on the steep lens flanks (R 1 + 0.14·d, B 1 − 0.14·d). 0 uses a single monochrome displacement pass.',
  },
  {
    prop: 'thickness',
    type: 'number (0.18..0.55)',
    defaultValue: '0.32',
    description: 'Lens band width relative to the card height (orb diameter scales with it).',
  },
  {
    prop: 'borderGlint',
    type: 'number (0..1)',
    defaultValue: '0.85',
    description:
      'Thin crystal specular comet running along the rounded frame after the pass, with micro-dispersion in the corners.',
  },
  {
    prop: 'breathe',
    type: 'boolean',
    defaultValue: 'true',
    description: 'Subtle tactile container inhale (~0.99 scale) while the glass enters.',
  },
  {
    prop: 'overlay',
    type: 'ReactNode',
    defaultValue: 'undefined',
    description:
      'Optional slot rendered crisp above the glass (not refracted; swaps in sync at onSwap).',
  },
  {
    prop: 'bgColor',
    type: 'string | [number, number, number]',
    defaultValue: 'auto',
    description: 'Card surface color for the opaque content bleed and the soft contact shadow tint.',
  },
  {
    prop: 'bleedPx',
    type: 'number',
    defaultValue: '18',
    description:
      'Opaque overscan around the content so the displacement never samples transparent edges.',
  },
  {
    prop: 'borderRadius',
    type: 'number',
    defaultValue: 'auto',
    description: 'Rounded box SDF corner radius in CSS px for clipping and the border glint.',
  },
  {
    prop: 'onSwap / onStats / onComplete',
    type: 'callbacks',
    defaultValue: '—',
    description: 'Lifecycle hooks for the hidden DOM swap and per-frame FPS telemetry.',
  },
];

export const SPECTRAL_API_PROPS: readonly ApiPropRow[] = [
  {
    prop: 'trigger',
    type: 'unknown',
    defaultValue: '—',
    description:
      'Changing this value starts a Spectral Wave wipe. New children render immediately; the previous ones stay on top in a masked snapshot and are wiped away exactly where the wave crest has passed.',
  },
  {
    prop: 'palette',
    type: "'iridescent' | 'emerald' | 'azure' | 'aurora'",
    defaultValue: "'iridescent'",
    description:
      'Perceptually smooth Oklab spectral ramp with zero muddy gray midpoints.',
  },
  {
    prop: 'origin',
    type: "'bottom' | 'top' | 'left' | 'center'",
    defaultValue: "'bottom'",
    description:
      'Launch geometry for the organic undulating wave front, SVG dispersion map, and curved progressive blur.',
  },
  {
    prop: 'originPoint',
    type: '[number, number] | null',
    defaultValue: 'null',
    description:
      'Optional normalized DOM coordinate [x, y] in 0..1 for radial center launches from a specific button or click.',
  },
  {
    prop: 'durationMs',
    type: 'number',
    defaultValue: '1650',
    description:
      'Total choreography duration in milliseconds (origin impulse, weighted sweep, and lingering border rim).',
  },
  {
    prop: 'intensity',
    type: 'number (0.4..1.8)',
    defaultValue: '1.05',
    description:
      'Overall luminance of the Oklab spectral veil, live DOM refraction pull, and rim glow.',
  },
  {
    prop: 'dispersion',
    type: 'number (0..2)',
    defaultValue: '1.1',
    description:
      'Crisp live-DOM R/G/B chromatic aberration along the wave crest. 0 switches to a single monochrome pass.',
  },
  {
    prop: 'blur',
    type: 'number (0..2)',
    defaultValue: '1.0',
    description:
      'Dual-stage GPU localized progressive blur (masked backdrop-filter) ahead of and inside the wave front. 0 disables.',
  },
  {
    prop: 'sparkles',
    type: 'number (0..1)',
    defaultValue: '0.9',
    description:
      'Procedural 2-layer micro-stardust shimmering within the wave body and softly lingering near the rim.',
  },
  {
    prop: 'rimGlow',
    type: 'number (0..1)',
    defaultValue: '0.92',
    description:
      'Iridescent chromatic aura wrapping around the card borderRadius during contact and fading out after the sweep.',
  },
  {
    prop: 'breathe',
    type: 'boolean',
    defaultValue: 'true',
    description:
      'Quick tactile pull/impulse on the container at launch followed by a smooth buoyancy release.',
  },
  {
    prop: 'overlay',
    type: 'ReactNode',
    defaultValue: 'undefined',
    description:
      'Optional slot rendered crisp above the spectral wave and blur layers (crossfades along the wave seam).',
  },
  {
    prop: 'bgColor',
    type: 'string | [number, number, number]',
    defaultValue: 'auto',
    description: 'Surface color for the opaque overscan content bleed (auto-detected if omitted).',
  },
  {
    prop: 'bleedPx',
    type: 'number',
    defaultValue: '18',
    description:
      'Opaque overscan around live content so SVG chromatic refraction never samples transparent edges.',
  },
  {
    prop: 'borderRadius',
    type: 'number',
    defaultValue: 'auto',
    description: 'Rounded box SDF corner radius in CSS px for clipping and the lingering spectral rim.',
  },
  {
    prop: 'onSwap / onStats / onComplete',
    type: 'callbacks',
    defaultValue: '—',
    description: 'Lifecycle hooks for the midpoint DOM swap and per-frame FPS telemetry.',
  },
];
