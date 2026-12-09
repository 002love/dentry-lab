import type {
  DitherPalette,
  EmberPalette,
  MercuryMaterial,
  SignalPalette,
  PrismGlass,
  SpectralPalette,
  WavePalette,
} from '@dentryrocks/lab';
import type { ReactNode } from 'react';

export type EffectId = 'dotwave' | 'mercury' | 'ember' | 'dither' | 'signal' | 'prism' | 'spectral';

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

export type BillingStateId = 'pro' | 'scale' | 'paid';

export interface BillingCardStateData {
  id: BillingStateId;
  nextId: BillingStateId;
  subtitle: string;
  metricValue: string;
  metricUnit: string;
  rows: readonly [string, string][];
  cta: string;
  defaultMaterial: MercuryMaterial;
  emblem: ReactNode;
}

export const MERCURY_STATES: Record<BillingStateId, BillingCardStateData> = {
  pro: {
    id: 'pro',
    nextId: 'scale',
    subtitle: 'Pro Plan · Monthly',
    metricValue: '$29',
    metricUnit: '/ month',
    rows: [
      ['Seats', '5 members'],
      ['Throughput', '250k req / mo'],
      ['Support', 'Priority · 4h SLA'],
    ],
    cta: 'Upgrade to Scale',
    defaultMaterial: 'mercury',
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect
          x="5.5"
          y="5.5"
          width="25"
          height="25"
          rx="8"
          stroke="currentColor"
          strokeOpacity="0.26"
          strokeWidth="1.25"
        />
        <circle
          cx="15"
          cy="18"
          r="5"
          stroke="currentColor"
          strokeOpacity="0.7"
          strokeWidth="1.4"
        />
        <circle cx="22.5" cy="18" r="3.4" fill="currentColor" />
      </svg>
    ),
  },
  scale: {
    id: 'scale',
    nextId: 'paid',
    subtitle: 'Scale Plan · Annual',
    metricValue: '$149',
    metricUnit: '/ month',
    rows: [
      ['Seats', 'Unlimited team'],
      ['Throughput', '10M edge req'],
      ['Guarantee', '99.99% · Dedicated'],
    ],
    cta: 'Pay $149.00 Now',
    defaultMaterial: 'gold',
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M18 4.5L30.5 18L18 31.5L5.5 18L18 4.5Z"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1.25"
        />
        <path
          d="M18 10.5L25.5 18L18 25.5L10.5 18L18 10.5Z"
          stroke="currentColor"
          strokeOpacity="0.65"
          strokeWidth="1.4"
        />
        <circle cx="18" cy="18" r="2.8" fill="currentColor" />
      </svg>
    ),
  },
  paid: {
    id: 'paid',
    nextId: 'pro',
    subtitle: 'Payment Confirmed',
    metricValue: '$149',
    metricUnit: 'USD · paid',
    rows: [
      ['Receipt', '#INV-2049'],
      ['Method', 'Apple Pay · 4242'],
      ['Workspace', 'Active · Instant'],
    ],
    cta: 'Switch to Pro',
    defaultMaterial: 'obsidian',
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle
          cx="18"
          cy="18"
          r="13.5"
          stroke="currentColor"
          strokeOpacity="0.3"
          strokeWidth="1.25"
        />
        <circle
          cx="18"
          cy="18"
          r="9.5"
          fill="currentColor"
          fillOpacity="0.1"
        />
        <path
          d="M13.2 18.2L16.5 21.4L23.1 14.6"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
};

export type VaultStateId = 'active' | 'archived' | 'purged';

export interface VaultCardStateData {
  id: VaultStateId;
  nextId: VaultStateId;
  subtitle: string;
  metricValue: string;
  metricUnit: string;
  rows: readonly [string, string][];
  cta: string;
  defaultPalette: EmberPalette;
  emblem: ReactNode;
}

export const EMBER_STATES: Record<VaultStateId, VaultCardStateData> = {
  active: {
    id: 'active',
    nextId: 'archived',
    subtitle: 'API Secret · Live',
    metricValue: 'sk_9f4',
    metricUnit: 'active key',
    rows: [
      ['Scope', 'Production · write'],
      ['Last used', '12s ago · 142 req/m'],
      ['Rotation', 'Manual · 14d window'],
    ],
    cta: 'Archive & Seal',
    defaultPalette: 'ember',
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle
          cx="18"
          cy="18"
          r="13.5"
          stroke="currentColor"
          strokeOpacity="0.24"
          strokeWidth="1.25"
        />
        <path
          d="M18 9.5C20.5 13 23.5 15.2 23.5 19.2C23.5 22.3 21 24.8 18 24.8C15 24.8 12.5 22.3 12.5 19.2C12.5 15.2 15.5 13 18 9.5Z"
          stroke="currentColor"
          strokeOpacity="0.72"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="19.6" r="2.2" fill="currentColor" />
      </svg>
    ),
  },
  archived: {
    id: 'archived',
    nextId: 'purged',
    subtitle: 'Vault Snapshot · Sealed',
    metricValue: '4.8',
    metricUnit: 'GB cold archive',
    rows: [
      ['Retention', '30 days · AES-256'],
      ['Digest', 'sha256:7e1b9a'],
      ['Access', 'Read-only · locked'],
    ],
    cta: 'Purge Permanently',
    defaultPalette: 'violet',
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect
          x="7"
          y="10"
          width="22"
          height="17"
          rx="4"
          stroke="currentColor"
          strokeOpacity="0.3"
          strokeWidth="1.25"
        />
        <path
          d="M11 10V8.5C11 7.1 12.1 6 13.5 6H22.5C23.9 6 25 7.1 25 8.5V10"
          stroke="currentColor"
          strokeOpacity="0.55"
          strokeWidth="1.25"
        />
        <line
          x1="14"
          y1="18.5"
          x2="22"
          y2="18.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  purged: {
    id: 'purged',
    nextId: 'active',
    subtitle: 'Purge Confirmed',
    metricValue: '0',
    metricUnit: 'bytes remaining',
    rows: [
      ['Shred pass', 'Zero-fill · verified'],
      ['Audit log', '#EVT-8841 · signed'],
      ['Workspace', 'Clean · ready'],
    ],
    cta: 'Provision Fresh Key',
    defaultPalette: 'plasma',
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle
          cx="18"
          cy="18"
          r="13.5"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1.25"
          strokeDasharray="3 3"
        />
        <path
          d="M13.2 18.2L16.5 21.4L23.1 14.6"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
};

export type RecorderStateId = 'armed' | 'recording' | 'saved';

export type RecorderStatusTone = 'idle' | 'live' | 'done';

export interface RecorderCardStateData {
  id: RecorderStateId;
  nextId: RecorderStateId;
  device: string;
  status: string;
  statusTone: RecorderStatusTone;
  metricValue: string;
  metricUnit: string;
  caption: string;
  /** 24 meter columns, each 0..5 lit segments */
  meter: readonly number[];
  rows: readonly [string, string][];
  cta: string;
  defaultPalette: DitherPalette;
}

export const DITHER_STATES: Record<RecorderStateId, RecorderCardStateData> = {
  armed: {
    id: 'armed',
    nextId: 'recording',
    device: 'TX-7 · Field Unit',
    status: 'Armed',
    statusTone: 'idle',
    metricValue: '00:00',
    metricUnit: 'take 07',
    caption: 'Input monitor · stereo',
    meter: [1, 1, 2, 1, 1, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 1, 1],
    rows: [
      ['Input', 'Stereo · 48 kHz'],
      ['Storage', '2.4 GB free'],
      ['Battery', '86% · 11 h'],
    ],
    cta: 'Start Recording',
    defaultPalette: 'eink',
  },
  recording: {
    id: 'recording',
    nextId: 'saved',
    device: 'TX-7 · Field Unit',
    status: 'Rec',
    statusTone: 'live',
    metricValue: '03:42',
    metricUnit: 'elapsed',
    caption: 'Peak −6.2 dBFS · no clip',
    meter: [2, 3, 4, 3, 5, 4, 3, 4, 5, 5, 4, 3, 2, 3, 4, 5, 4, 3, 3, 2, 3, 4, 3, 2],
    rows: [
      ['Format', 'WAV · 24-bit'],
      ['Gain', '+12 dB · auto'],
      ['Storage', '1.9 GB free'],
    ],
    cta: 'Stop & Save',
    defaultPalette: 'laser',
  },
  saved: {
    id: 'saved',
    nextId: 'armed',
    device: 'TX-7 · Field Unit',
    status: 'Synced',
    statusTone: 'done',
    metricValue: '48.2',
    metricUnit: 'MB written',
    caption: 'Take 07 · 03:42 · verified',
    meter: [1, 2, 3, 2, 4, 3, 5, 4, 3, 2, 3, 4, 5, 3, 2, 3, 4, 2, 3, 2, 1, 2, 1, 1],
    rows: [
      ['Checksum', 'crc32:9f1e4a'],
      ['Sync', 'e-ink log · 2s ago'],
      ['Next', 'Take 08 · ready'],
    ],
    cta: 'Arm Next Take',
    defaultPalette: 'phosphor',
  },
};

export type SignalStateId = 'program' | 'uplink' | 'scope';

export interface SignalCardStateData {
  id: SignalStateId;
  nextId: SignalStateId;
  subtitle: string;
  metricValue: string;
  metricUnit: string;
  rows: readonly [string, string][];
  cta: string;
  defaultPalette: SignalPalette;
  emblem: ReactNode;
}

export const SIGNAL_STATES: Record<SignalStateId, SignalCardStateData> = {
  program: {
    id: 'program',
    nextId: 'uplink',
    subtitle: 'Program Feed · Studio A',
    metricValue: '1080p',
    metricUnit: '59.94 fps',
    rows: [
      ['Input', 'SDI-1 · 12G'],
      ['Sync', 'Genlock · locked'],
      ['Audio', '−18 dBFS · L/R'],
    ],
    cta: 'Switch to Uplink',
    defaultPalette: 'pvm',
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect
          x="4.5"
          y="7"
          width="27"
          height="19"
          rx="4"
          stroke="currentColor"
          strokeOpacity="0.3"
          strokeWidth="1.25"
        />
        <line
          x1="9.5"
          y1="12.5"
          x2="26.5"
          y2="12.5"
          stroke="currentColor"
          strokeOpacity="0.32"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <line
          x1="8.5"
          y1="16.5"
          x2="27.5"
          y2="16.5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <line
          x1="9.5"
          y1="20.5"
          x2="26.5"
          y2="20.5"
          stroke="currentColor"
          strokeOpacity="0.32"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <path
          d="M13 30H23"
          stroke="currentColor"
          strokeOpacity="0.5"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  uplink: {
    id: 'uplink',
    nextId: 'scope',
    subtitle: 'Remote Uplink · SRT',
    metricValue: '48.2',
    metricUnit: 'Mb/s',
    rows: [
      ['Carrier', 'C/N 14.6 dB'],
      ['Latency', '120 ms · stable'],
      ['Encoder', 'HEVC · 10-bit'],
    ],
    cta: 'Patch to Scope',
    defaultPalette: 'amber',
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M8.6 6.4C3.8 11.2 3.8 18.8 8.6 23.6"
          stroke="currentColor"
          strokeOpacity="0.26"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path
          d="M27.4 6.4C32.2 11.2 32.2 18.8 27.4 23.6"
          stroke="currentColor"
          strokeOpacity="0.26"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path
          d="M12.4 10.2C9.7 12.9 9.7 17.1 12.4 19.8"
          stroke="currentColor"
          strokeOpacity="0.6"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M23.6 10.2C26.3 12.9 26.3 17.1 23.6 19.8"
          stroke="currentColor"
          strokeOpacity="0.6"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="18" cy="15" r="2.6" fill="currentColor" />
        <path
          d="M18 18.5V30.5M14 30.5H22"
          stroke="currentColor"
          strokeOpacity="0.55"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  scope: {
    id: 'scope',
    nextId: 'program',
    subtitle: 'Scope · CH1 Audio',
    metricValue: '440',
    metricUnit: 'Hz · A4',
    rows: [
      ['Amplitude', '1.82 Vpp'],
      ['Trigger', 'Rising · auto'],
      ['Timebase', '500 µs/div'],
    ],
    cta: 'Return to Program',
    defaultPalette: 'phosphor',
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect
          x="4.5"
          y="6.5"
          width="27"
          height="23"
          rx="4"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1.25"
        />
        <line
          x1="18"
          y1="9"
          x2="18"
          y2="27"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="1"
          strokeDasharray="1.5 2"
        />
        <line
          x1="7"
          y1="18"
          x2="29"
          y2="18"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="1"
          strokeDasharray="1.5 2"
        />
        <path
          d="M7.5 18C9.6 11.6 11.7 11.6 13.8 18C15.9 24.4 18 24.4 20.1 18C22.2 11.6 24.3 11.6 26.4 18C27.1 20.1 27.8 21.3 28.5 21.7"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
};

export type LensStateId = 'wide' | 'portrait' | 'macro';

export interface LensCardStateData {
  id: LensStateId;
  nextId: LensStateId;
  subtitle: string;
  metricValue: string;
  metricUnit: string;
  rows: readonly [string, string][];
  cta: string;
  defaultGlass: PrismGlass;
  emblem: ReactNode;
}

function ApertureEmblem({ blades, open }: { blades: number; open: number }) {
  const cx = 18;
  const cy = 18;
  const outer = 13.5;
  const inner = 4 + open * 5.2;
  const lines: ReactNode[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 - Math.PI / 2;
    const b = a + (Math.PI * 2) / blades;
    const x1 = cx + Math.cos(a) * inner;
    const y1 = cy + Math.sin(a) * inner;
    const x2 = cx + Math.cos(b + 0.55) * outer;
    const y2 = cy + Math.sin(b + 0.55) * outer;
    lines.push(
      <line
        key={i}
        x1={x1.toFixed(2)}
        y1={y1.toFixed(2)}
        x2={x2.toFixed(2)}
        y2={y2.toFixed(2)}
        stroke="currentColor"
        strokeOpacity="0.62"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    );
  }
  return (
    <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle
        cx="18"
        cy="18"
        r="15"
        stroke="currentColor"
        strokeOpacity="0.24"
        strokeWidth="1.25"
      />
      <circle
        cx="18"
        cy="18"
        r="13.5"
        stroke="currentColor"
        strokeOpacity="0.38"
        strokeWidth="1"
      />
      {lines}
      <circle cx="18" cy="18" r={inner.toFixed(2)} fill="currentColor" fillOpacity="0.12" />
    </svg>
  );
}

export const PRISM_STATES: Record<LensStateId, LensCardStateData> = {
  wide: {
    id: 'wide',
    nextId: 'portrait',
    subtitle: 'Prime Lens · Wide',
    metricValue: '35',
    metricUnit: 'mm · f/1.4',
    rows: [
      ['Field of view', '63.4° diagonal'],
      ['Close focus', '0.30 m · 1:5.2'],
      ['Coating', 'Nano · 14 layers'],
    ],
    cta: 'Mount Portrait 85',
    defaultGlass: 'crystal',
    emblem: <ApertureEmblem blades={9} open={0.9} />,
  },
  portrait: {
    id: 'portrait',
    nextId: 'macro',
    subtitle: 'Prime Lens · Portrait',
    metricValue: '85',
    metricUnit: 'mm · f/1.8',
    rows: [
      ['Bokeh', '11 blades · round'],
      ['Close focus', '0.80 m · 1:8.3'],
      ['Elements', '10 in 8 groups'],
    ],
    cta: 'Mount Macro 100',
    defaultGlass: 'smoked',
    emblem: <ApertureEmblem blades={11} open={0.55} />,
  },
  macro: {
    id: 'macro',
    nextId: 'wide',
    subtitle: 'Prime Lens · Macro',
    metricValue: '1:1',
    metricUnit: 'magnification',
    rows: [
      ['Working distance', '14.9 cm'],
      ['Aperture', 'f/2.8 – f/32'],
      ['Stabilizer', 'Hybrid · 5 stops'],
    ],
    cta: 'Mount Wide 35',
    defaultGlass: 'dichroic',
    emblem: <ApertureEmblem blades={7} open={0.25} />,
  },
};

export type TransferStateId = 'pending' | 'settled' | 'credits';

export interface TransferCardStateData {
  id: TransferStateId;
  nextId: TransferStateId;
  subtitle: string;
  metricValue: string;
  metricUnit: string;
  rows: readonly [string, string][];
  cta: string;
  defaultPalette: SpectralPalette;
  emblem: ReactNode;
}

export const SPECTRAL_STATES: Record<TransferStateId, TransferCardStateData> = {
  pending: {
    id: 'pending',
    nextId: 'settled',
    subtitle: 'Sending to Maya Chen',
    metricValue: '$1,250',
    metricUnit: '.00 USD',
    rows: [
      ['From', 'Everyday ·· 4821'],
      ['Arrives', 'In seconds'],
      ['Fee', 'Free · Instant'],
    ],
    cta: 'Confirm Transfer',
    defaultPalette: 'iridescent',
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
        <path
          d="M12.5 22.5L23 12M23 12H15.5M23 12V19.5"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  settled: {
    id: 'settled',
    nextId: 'credits',
    subtitle: 'Sent to Maya Chen',
    metricValue: '$1,250',
    metricUnit: '.00 · settled',
    rows: [
      ['From', 'Everyday ·· 4821'],
      ['Arrived', '9:41 AM · verified'],
      ['Note', 'Studio rent'],
    ],
    cta: 'Top Up Credits',
    defaultPalette: 'emerald',
    emblem: (
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="18" cy="18" r="14" fill="#22c55e" fillOpacity="0.18" />
        <circle
          cx="18"
          cy="18"
          r="14"
          stroke="#4ade80"
          strokeOpacity="0.65"
          strokeWidth="1.25"
        />
        <path
          d="M12.8 18.2L16.3 21.6L23.4 14.4"
          stroke="#4ade80"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  credits: {
    id: 'credits',
    nextId: 'pending',
    subtitle: 'Credits Added · Instant',
    metricValue: '$85.73',
    metricUnit: 'balance',
    rows: [
      ['Added', '+$20.00 · 20 tokens'],
      ['Availability', 'Ready right away'],
      ['Expiration', 'Never expires'],
    ],
    cta: 'New Transfer',
    defaultPalette: 'azure',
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
        <path
          d="M18 9.5L20.1 15.9L26.5 18L20.1 20.1L18 26.5L15.9 20.1L9.5 18L15.9 15.9L18 9.5Z"
          stroke="currentColor"
          strokeOpacity="0.85"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
};
