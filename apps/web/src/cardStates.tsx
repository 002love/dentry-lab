import type { WavePalette } from '@dentry/lab';
import type { ReactNode } from 'react';

export type CardEnv = 'staging' | 'production';

export interface CardStateData {
  id: CardEnv;
  subtitle: string;
  metricValue: string;
  metricUnit: string;
  rows: readonly [string, string][];
  cta: string;
  defaultPalette: WavePalette;
  emblem: ReactNode;
}

export const CARD_STATES: Record<CardEnv, CardStateData> = {
  staging: {
    id: 'staging',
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
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle
          cx="18"
          cy="18"
          r="14.5"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1.5"
          strokeDasharray="2.2 3.2"
        />
        <circle cx="18" cy="8" r="2.2" fill="currentColor" fillOpacity="0.72" />
        <circle cx="18" cy="28" r="2.2" fill="currentColor" fillOpacity="0.72" />
        <circle cx="8" cy="18" r="2.2" fill="currentColor" fillOpacity="0.72" />
        <circle cx="28" cy="18" r="2.2" fill="currentColor" fillOpacity="0.72" />
        <circle cx="12.5" cy="12.5" r="1.7" fill="currentColor" fillOpacity="0.45" />
        <circle cx="23.5" cy="12.5" r="1.7" fill="currentColor" fillOpacity="0.45" />
        <circle cx="12.5" cy="23.5" r="1.7" fill="currentColor" fillOpacity="0.45" />
        <circle cx="23.5" cy="23.5" r="1.7" fill="currentColor" fillOpacity="0.45" />
        <circle cx="18" cy="18" r="4.2" fill="currentColor" />
      </svg>
    ),
  },
  production: {
    id: 'production',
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
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M18 4L21.5 14.5L32 18L21.5 21.5L18 32L14.5 21.5L4 18L14.5 14.5L18 4Z"
          fill="currentColor"
        />
        <circle cx="18" cy="18" r="3" fill="#232327" />
      </svg>
    ),
  },
};

export interface LabEffectItem {
  id: string;
  index: string;
  name: string;
  status: 'live' | 'soon';
}

export const LAB_EFFECTS: readonly LabEffectItem[] = [
  { id: 'dotwave', index: '01', name: 'DotWave', status: 'live' },
  { id: 'upcoming', index: '02', name: 'Next soon', status: 'soon' },
];
