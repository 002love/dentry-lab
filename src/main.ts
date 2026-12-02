import './style.css';
import {
  DEFAULT_CONFIG,
  DotWaveController,
  type DotWaveConfig,
  type FrameStats,
} from './dotwave';
import type { WaveOrigin, WavePalette, WaveRevealMode } from './shader';

interface CardState {
  id: 'staging' | 'production';
  emblemSvg: string;
  subtitle: string;
  metricValue: string;
  metricUnit: string;
  rows: [string, string][];
  cta: string;
  defaultPalette: WavePalette;
}

const STATES: Record<'staging' | 'production', CardState> = {
  staging: {
    id: 'staging',
    emblemSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="18" cy="18" r="14.5" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.5" stroke-dasharray="2.2 3.2"/>
        <circle cx="18" cy="8" r="2.2" fill="currentColor" fill-opacity="0.72"/>
        <circle cx="18" cy="28" r="2.2" fill="currentColor" fill-opacity="0.72"/>
        <circle cx="8" cy="18" r="2.2" fill="currentColor" fill-opacity="0.72"/>
        <circle cx="28" cy="18" r="2.2" fill="currentColor" fill-opacity="0.72"/>
        <circle cx="12.5" cy="12.5" r="1.7" fill="currentColor" fill-opacity="0.45"/>
        <circle cx="23.5" cy="12.5" r="1.7" fill="currentColor" fill-opacity="0.45"/>
        <circle cx="12.5" cy="23.5" r="1.7" fill="currentColor" fill-opacity="0.45"/>
        <circle cx="23.5" cy="23.5" r="1.7" fill="currentColor" fill-opacity="0.45"/>
        <circle cx="18" cy="18" r="4.2" fill="currentColor"/>
      </svg>
    `,
    subtitle: 'Canary Build · eu-central',
    metricValue: '14.2',
    metricUnit: 'ms p99',
    rows: [
      ['Cluster', 'Frankfurt · 4 nodes'],
      ['Traffic', 'Canary · 10%'],
      ['Digest', 'sha256:a84f2c'],
    ],
    cta: 'Promote to Live',
    defaultPalette: 'warm',
  },
  production: {
    id: 'production',
    emblemSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 4L21.5 14.5L32 18L21.5 21.5L18 32L14.5 21.5L4 18L14.5 14.5L18 4Z" fill="currentColor"/>
        <circle cx="18" cy="18" r="3" fill="#232327"/>
      </svg>
    `,
    subtitle: 'Production · Global Edge',
    metricValue: '48.6',
    metricUnit: 'k req/s',
    rows: [
      ['Regions', '18 edge PoPs'],
      ['Routing', 'Active · 100%'],
      ['Snapshot', '2s ago · healthy'],
    ],
    cta: 'Switch to Staging',
    defaultPalette: 'prism',
  },
};

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const cardEl = document.getElementById('dw-card') as HTMLElement;
const contentEl = document.getElementById('dw-content') as HTMLElement;
const canvasEl = document.getElementById('dw-canvas') as HTMLCanvasElement;
const ctaWrapEl = document.getElementById('dw-cta-wrap') as HTMLElement;
const ctaBtn = document.getElementById('dw-cta') as HTMLButtonElement;
const ctaLabel = document.getElementById('dw-cta-label') as HTMLElement;

const emblemEl = document.getElementById('card-emblem') as HTMLElement;
const subtitleEl = document.getElementById('card-subtitle') as HTMLElement;
const metricValueEl = document.getElementById('metric-value') as HTMLElement;
const metricUnitEl = document.getElementById('metric-unit') as HTMLElement;
const rowEls = [0, 1, 2].map((i) => ({
  label: document.getElementById(`row-${i}-label`) as HTMLElement,
  value: document.getElementById(`row-${i}-value`) as HTMLElement,
}));

const hudPhase = document.getElementById('hud-phase') as HTMLElement;
const hudFps = document.getElementById('hud-fps') as HTMLElement;

// Inspector controls
const btnTrigger = document.getElementById('btn-trigger') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const revealBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-reveal]'));
const paletteBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-palette]'));
const originBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-origin]'));

const slDuration = document.getElementById('sl-duration') as HTMLInputElement;
const slAfterglow = document.getElementById('sl-afterglow') as HTMLInputElement;
const slCell = document.getElementById('sl-cell') as HTMLInputElement;
const slDistortion = document.getElementById('sl-distortion') as HTMLInputElement;
const slIntensity = document.getElementById('sl-intensity') as HTMLInputElement;

const valDuration = document.getElementById('val-duration') as HTMLElement;
const valAfterglow = document.getElementById('val-afterglow') as HTMLElement;
const valCell = document.getElementById('val-cell') as HTMLElement;
const valDistortion = document.getElementById('val-distortion') as HTMLElement;
const valIntensity = document.getElementById('val-intensity') as HTMLElement;

const toggleButton = document.getElementById('toggle-button') as HTMLInputElement;
const toggleBreathe = document.getElementById('toggle-breathe') as HTMLInputElement;

let currentStateId: 'staging' | 'production' = 'staging';
let paletteMode: 'auto' | WavePalette = 'auto';

function applyCardState(stateId: 'staging' | 'production'): void {
  currentStateId = stateId;
  const s = STATES[stateId];
  emblemEl.innerHTML = s.emblemSvg;
  subtitleEl.textContent = s.subtitle;
  metricValueEl.textContent = s.metricValue;
  metricUnitEl.textContent = s.metricUnit;
  s.rows.forEach(([label, value], i) => {
    rowEls[i].label.textContent = label;
    rowEls[i].value.textContent = value;
  });
  ctaLabel.textContent = s.cta;
}

function updateHud(stats: FrameStats): void {
  hudPhase.textContent = stats.phase;
  if (stats.frameCount > 0) {
    hudFps.textContent =
      `avg ${stats.avgFps.toFixed(1)} fps · min ${stats.minFps.toFixed(0)} · p95 ${stats.p95FrameMs.toFixed(1)}ms`;
  }
}

function setAffectButton(affect: boolean): void {
  if (affect) {
    ctaWrapEl.classList.remove('is-floating');
    contentEl.appendChild(ctaWrapEl);
  } else {
    ctaWrapEl.classList.add('is-floating');
    cardEl.appendChild(ctaWrapEl);
  }
}

const controller = new DotWaveController({
  card: cardEl,
  content: contentEl,
  canvas: canvasEl,
  bgColor: hexToRgb01('#232327'),
  borderRadius: 26,
  ...DEFAULT_CONFIG,
  onStats: updateHud,
  onComplete: updateHud,
});

applyCardState('staging');

function triggerTransition(forcedPalette?: WavePalette): void {
  const nextId: 'staging' | 'production' =
    currentStateId === 'staging' ? 'production' : 'staging';
  const palette: WavePalette =
    forcedPalette ??
    (paletteMode === 'auto' ? STATES[currentStateId].defaultPalette : paletteMode);

  controller.trigger(palette, () => {
    applyCardState(nextId);
  });
}

function syncUiFromConfig(cfg: DotWaveConfig): void {
  for (const b of revealBtns) {
    b.classList.toggle('is-active', b.dataset.reveal === cfg.reveal);
  }
  for (const b of paletteBtns) {
    b.classList.toggle('is-active', b.dataset.palette === paletteMode);
  }
  for (const b of originBtns) {
    b.classList.toggle('is-active', b.dataset.origin === cfg.origin);
  }

  slDuration.value = String(cfg.durationMs);
  valDuration.textContent = `${(cfg.durationMs / 1000).toFixed(1)}s`;

  const agPct = Math.round(cfg.afterglow * 100);
  slAfterglow.value = String(agPct);
  valAfterglow.textContent = `${agPct}%`;

  slCell.value = cfg.cellSize.toFixed(1);
  valCell.textContent = `${cfg.cellSize.toFixed(1)}px`;

  const distPct = Math.round(cfg.distortion * 100);
  slDistortion.value = String(distPct);
  valDistortion.textContent = distPct === 0 ? 'off' : `${distPct}%`;

  const intPct = Math.round(cfg.intensity * 100);
  slIntensity.value = String(intPct);
  valIntensity.textContent = `${intPct}%`;

  toggleBreathe.checked = cfg.breathe;
}

syncUiFromConfig(controller.getConfig());

// Card CTA & Play button
ctaBtn.addEventListener('click', () => triggerTransition());
btnTrigger.addEventListener('click', () => triggerTransition());

btnReset.addEventListener('click', () => {
  paletteMode = 'auto';
  controller.updateConfig({ ...DEFAULT_CONFIG });
  toggleButton.checked = true;
  setAffectButton(true);
  syncUiFromConfig(controller.getConfig());
  triggerTransition();
});

// Segmented selectors (auto-trigger on change so user feels each preset immediately)
for (const btn of revealBtns) {
  btn.addEventListener('click', () => {
    const reveal = btn.dataset.reveal as WaveRevealMode;
    controller.updateConfig({ reveal });
    syncUiFromConfig(controller.getConfig());
    triggerTransition();
  });
}

for (const btn of paletteBtns) {
  btn.addEventListener('click', () => {
    paletteMode = btn.dataset.palette as 'auto' | WavePalette;
    syncUiFromConfig(controller.getConfig());
    triggerTransition();
  });
}

for (const btn of originBtns) {
  btn.addEventListener('click', () => {
    const origin = btn.dataset.origin as WaveOrigin;
    controller.updateConfig({ origin });
    syncUiFromConfig(controller.getConfig());
    triggerTransition();
  });
}

// Live sliders
slDuration.addEventListener('input', () => {
  const durationMs = Number(slDuration.value);
  valDuration.textContent = `${(durationMs / 1000).toFixed(1)}s`;
  controller.updateConfig({ durationMs });
});

slAfterglow.addEventListener('input', () => {
  const pct = Number(slAfterglow.value);
  valAfterglow.textContent = `${pct}%`;
  controller.updateConfig({ afterglow: pct / 100 });
});

slCell.addEventListener('input', () => {
  const cellSize = Number(slCell.value);
  valCell.textContent = `${cellSize.toFixed(1)}px`;
  controller.updateConfig({ cellSize });
});

slDistortion.addEventListener('input', () => {
  const pct = Number(slDistortion.value);
  valDistortion.textContent = pct === 0 ? 'off' : `${pct}%`;
  controller.updateConfig({ distortion: pct / 100 });
});

slIntensity.addEventListener('input', () => {
  const pct = Number(slIntensity.value);
  valIntensity.textContent = `${pct}%`;
  controller.updateConfig({ intensity: pct / 100 });
});

toggleButton.addEventListener('change', () => {
  setAffectButton(toggleButton.checked);
});

toggleBreathe.addEventListener('change', () => {
  controller.updateConfig({ breathe: toggleBreathe.checked });
});

// Spacebar shortcut to quickly preview tweaks
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault();
    triggerTransition();
  }
});

// Expose deterministic inspection API for cross-browser verification
declare global {
  interface Window {
    __dotwave: {
      trigger: (palette?: WavePalette) => void;
      renderAt: (progress: number, palette: WavePalette, stateId?: 'staging' | 'production') => void;
      updateConfig: (patch: Partial<DotWaveConfig>) => void;
      getLastStats: () => FrameStats;
      isRunning: () => boolean;
      isWebGLReady: () => boolean;
    };
  }
}

window.__dotwave = {
  trigger: (palette) => triggerTransition(palette),
  renderAt: (progress, palette, stateId) => {
    if (stateId) applyCardState(stateId);
    controller.renderAt(progress, palette);
  },
  updateConfig: (patch) => {
    controller.updateConfig(patch);
    syncUiFromConfig(controller.getConfig());
  },
  getLastStats: () => controller.getLastStats(),
  isRunning: () => controller.isRunning(),
  isWebGLReady: () => controller.isWebGLReady(),
};
