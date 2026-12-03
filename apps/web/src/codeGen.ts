import { DEFAULT_CONFIG, type DotWaveConfig, type WavePalette } from '@dentry/lab';

export type PaletteMode = 'auto' | WavePalette;
export type CodeFormat = 'react' | 'vanilla';
export type PackageManager = 'pnpm' | 'npm' | 'bun' | 'yarn';

export const REGISTRY_ITEM_URL = 'https://lab.dentry.rocks/r/dotwave.json';
export const GITHUB_REPO = '002love/dentry-lab';
export const GITHUB_URL = `https://github.com/${GITHUB_REPO}`;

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

export interface SnippetOptions {
  config: DotWaveConfig;
  paletteMode: PaletteMode;
  affectButton: boolean;
}

function fmtNum(n: number, decimals = 2): string {
  return Number(n.toFixed(decimals)).toString();
}

export function getShadcnAddCommand(pm: PackageManager): string {
  switch (pm) {
    case 'pnpm':
      return `pnpm dlx shadcn@latest add ${REGISTRY_ITEM_URL}`;
    case 'npm':
      return `npx shadcn@latest add ${REGISTRY_ITEM_URL}`;
    case 'bun':
      return `bunx --bun shadcn@latest add ${REGISTRY_ITEM_URL}`;
    case 'yarn':
      return `yarn dlx shadcn@latest add ${REGISTRY_ITEM_URL}`;
  }
}

export function getPackageInstallCommand(pm: PackageManager): string {
  switch (pm) {
    case 'pnpm':
      return 'pnpm add @dentry/lab';
    case 'npm':
      return 'npm install @dentry/lab';
    case 'bun':
      return 'bun add @dentry/lab';
    case 'yarn':
      return 'yarn add @dentry/lab';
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
import { DotWave } from '@dentry/lab/react';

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

  return `import { createDotWave } from '@dentry/lab';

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
