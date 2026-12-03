import type { DotWaveConfig, WavePalette } from '@dentry/lab';

export type PaletteMode = 'auto' | WavePalette;
export type CodeFormat = 'react' | 'vanilla';

export interface SnippetOptions {
  config: DotWaveConfig;
  paletteMode: PaletteMode;
  affectButton: boolean;
}

function fmtNum(n: number, decimals = 2): string {
  return Number(n.toFixed(decimals)).toString();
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
  props.push(`bgColor="#232327"`);
  props.push(`borderRadius={26}`);

  if (!affectButton) {
    props.push(
      `overlay={\n        <button onClick={toggle} className="cta">\n          {env === 'staging' ? 'Promote to Live' : 'Switch to Staging'}\n        </button>\n      }`
    );
  }

  const propsBlock = props.map((p) => `      ${p}`).join('\n');

  const innerCta = affectButton
    ? `\n      <button onClick={toggle} className="cta">\n        {env === 'staging' ? 'Promote to Live' : 'Switch to Staging'}\n      </button>`
    : '';

  return `import { useState } from 'react';
import { DotWave } from '@dentry/lab/react';

export function DeployCard() {
  const [env, setEnv] = useState<'staging' | 'production'>('staging');
  const toggle = () => setEnv((v) => (v === 'staging' ? 'production' : 'staging'));

  return (
    <DotWave
${propsBlock}
      className="card"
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
  bgColor: '#232327',
  borderRadius: 26,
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
