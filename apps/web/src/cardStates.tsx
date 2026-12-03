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
    subtitle: 'Canary · eu-central',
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
          strokeWidth="1.25"
          strokeDasharray="2 3"
        />
        <circle cx="18" cy="8" r="2.1" fill="currentColor" fillOpacity="0.7" />
        <circle cx="18" cy="28" r="2.1" fill="currentColor" fillOpacity="0.7" />
        <circle cx="8" cy="18" r="2.1" fill="currentColor" fillOpacity="0.7" />
        <circle cx="28" cy="18" r="2.1" fill="currentColor" fillOpacity="0.7" />
        <circle cx="12.5" cy="12.5" r="1.5" fill="currentColor" fillOpacity="0.4" />
        <circle cx="23.5" cy="12.5" r="1.5" fill="currentColor" fillOpacity="0.4" />
        <circle cx="12.5" cy="23.5" r="1.5" fill="currentColor" fillOpacity="0.4" />
        <circle cx="23.5" cy="23.5" r="1.5" fill="currentColor" fillOpacity="0.4" />
        <circle cx="18" cy="18" r="3.8" fill="currentColor" />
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
        <circle
          cx="18"
          cy="18"
          r="14"
          stroke="currentColor"
          strokeOpacity="0.24"
          strokeWidth="1.25"
        />
        <circle
          cx="18"
          cy="18"
          r="9"
          stroke="currentColor"
          strokeOpacity="0.6"
          strokeWidth="1.5"
        />
        <circle cx="18" cy="18" r="3.5" fill="currentColor" />
        <line
          x1="18"
          y1="2.5"
          x2="18"
          y2="7.5"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <line
          x1="18"
          y1="28.5"
          x2="18"
          y2="33.5"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <line
          x1="2.5"
          y1="18"
          x2="7.5"
          y2="18"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <line
          x1="28.5"
          y1="18"
          x2="33.5"
          y2="18"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
};
