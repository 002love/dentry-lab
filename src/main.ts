import './style.css';
import { DotWaveController, type FrameStats } from './dotwave';
import type { WavePalette } from './shader';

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
    // Original geometric dot-matrix node emblem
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
    // Original crisp orbital beacon emblem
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
const toggleSvg = document.getElementById('toggle-svg') as HTMLInputElement;
const segButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn'));

let currentStateId: 'staging' | 'production' = 'staging';
let paletteMode: 'auto' | WavePalette = 'auto';

function applyCardState(stateId: 'staging' | 'production', animateButton = false): void {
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

  if (animateButton) {
    ctaLabel.classList.add('is-swapping');
    window.setTimeout(() => {
      ctaLabel.textContent = s.cta;
      ctaLabel.classList.remove('is-swapping');
    }, 90);
  } else {
    ctaLabel.textContent = s.cta;
  }
}

function updateHud(stats: FrameStats): void {
  hudPhase.textContent = stats.phase;
  if (stats.frameCount > 0) {
    hudFps.textContent =
      `avg ${stats.avgFps.toFixed(1)} fps · min ${stats.minFps.toFixed(0)} · p95 ${stats.p95FrameMs.toFixed(1)}ms · ${stats.frameCount}f`;
  }
}

const controller = new DotWaveController({
  card: cardEl,
  content: contentEl,
  canvas: canvasEl,
  bgColor: hexToRgb01('#232327'),
  borderRadius: 26,
  cellSize: 3.9,
  durationMs: 1750,
  enableSvgFilter: true,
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
    applyCardState(nextId, true);
  });
}

ctaBtn.addEventListener('click', () => triggerTransition());

toggleSvg.addEventListener('change', () => {
  controller.setSvgFilterEnabled(toggleSvg.checked);
});

for (const btn of segButtons) {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.mode as 'auto' | WavePalette;
    paletteMode = mode;
    for (const b of segButtons) {
      b.classList.toggle('is-active', b === btn);
    }
  });
}

// Expose deterministic inspection API for cross-browser verification & benchmarks
declare global {
  interface Window {
    __dotwave: {
      trigger: (palette?: WavePalette) => void;
      renderAt: (progress: number, palette: WavePalette, stateId?: 'staging' | 'production') => void;
      getLastStats: () => FrameStats;
      isRunning: () => boolean;
      isWebGLReady: () => boolean;
      setSvgFilter: (enabled: boolean) => void;
    };
  }
}

window.__dotwave = {
  trigger: (palette) => triggerTransition(palette),
  renderAt: (progress, palette, stateId) => {
    if (stateId) applyCardState(stateId, false);
    controller.renderAt(progress, palette);
  },
  getLastStats: () => controller.getLastStats(),
  isRunning: () => controller.isRunning(),
  isWebGLReady: () => controller.isWebGLReady(),
  setSvgFilter: (enabled) => {
    toggleSvg.checked = enabled;
    controller.setSvgFilterEnabled(enabled);
  },
};
