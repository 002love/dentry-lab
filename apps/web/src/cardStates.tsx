import type {
  DitherPalette,
  EmberPalette,
  MercuryMaterial,
  PrismGlass,
  SignalPalette,
  SpectralPalette,
  WavePalette,
} from '@dentryrocks/lab';

import artCrimson from '@/assets/demo/art-crimson.jpg';
import artGolden from '@/assets/demo/art-golden.jpg';
import artLainDark from '@/assets/demo/art-lain-dark.jpg';
import artNightcar from '@/assets/demo/art-nightcar.jpg';
import bannerRail from '@/assets/demo/banner-rail.jpg';
import pfpBeach from '@/assets/demo/pfp-beach.jpg';
import pfpCat from '@/assets/demo/pfp-cat.jpg';
import pfpFrog from '@/assets/demo/pfp-frog.jpg';
import pfpLain from '@/assets/demo/pfp-lain.jpg';
import pfpLeopard from '@/assets/demo/pfp-leopard.jpg';
import pfpMaya from '@/assets/demo/pfp-maya.jpg';
import pfpSunflower from '@/assets/demo/pfp-sunflower.jpg';
import pfpYui from '@/assets/demo/pfp-yui.jpg';

export type EffectId = 'dotwave' | 'mercury' | 'ember' | 'dither' | 'signal' | 'prism' | 'spectral';

/* ── 1. DotWave: User Profile Switcher (banner + avatar + bio + stats) ── */

export type CardEnv = 'staging' | 'production';

export interface ProfileCardStateData {
  id: CardEnv;
  banner: string;
  bannerPosition?: string;
  avatar: string;
  name: string;
  handle: string;
  badge: string;
  bio: string;
  online: boolean;
  stats: readonly [string, string][];
  cta: string;
  defaultPalette: WavePalette;
}

export const CARD_STATES: Record<CardEnv, ProfileCardStateData> = {
  staging: {
    id: 'staging',
    banner: bannerRail,
    bannerPosition: 'center 52%',
    avatar: pfpBeach,
    name: 'Mira Sato',
    handle: '@mirasato',
    badge: 'PRO',
    bio: 'Design engineer · shaders & tiny tools',
    online: true,
    stats: [
      ['14.8k', 'Followers'],
      ['342', 'Following'],
      ['94', 'Shots'],
    ],
    cta: 'Switch to @ren.dev',
    defaultPalette: 'warm',
  },
  production: {
    id: 'production',
    banner: artGolden,
    bannerPosition: 'center 32%',
    avatar: pfpCat,
    name: 'Ren Takahashi',
    handle: '@ren.dev',
    badge: 'STUDIO',
    bio: 'Building audio toys & nocturnal UI',
    online: true,
    stats: [
      ['6.2k', 'Followers'],
      ['188', 'Following'],
      ['41', 'Drops'],
    ],
    cta: 'Switch to @mirasato',
    defaultPalette: 'prism',
  },
};

/* ── 2. Liquid Mercury: AI Workspace Usage & Plan Limits ── */

export type BillingStateId = 'pro' | 'scale' | 'paid';

export interface BillingCardStateData {
  id: BillingStateId;
  nextId: BillingStateId;
  avatar: string;
  userName: string;
  planBadge: string;
  planTone: 'default' | 'gold' | 'active';
  subtitle: string;
  metricValue: string;
  metricUnit: string;
  usagePct: number;
  usageLabel: string;
  rows: readonly [string, string][];
  cta: string;
  defaultMaterial: MercuryMaterial;
}

export const MERCURY_STATES: Record<BillingStateId, BillingCardStateData> = {
  pro: {
    id: 'pro',
    nextId: 'scale',
    avatar: pfpLeopard,
    userName: 'Alex Rivera',
    planBadge: 'Pro Plan',
    planTone: 'default',
    subtitle: 'Weekly fast quota',
    metricValue: '82%',
    metricUnit: '410 / 500 used',
    usagePct: 82,
    usageLabel: 'Resets in 2d 14h',
    rows: [
      ['Model', 'Opus 4 · Extended'],
      ['Context', '200k tokens'],
      ['Reset', 'Thu · 00:00 UTC'],
    ],
    cta: 'Upgrade to Max',
    defaultMaterial: 'mercury',
  },
  scale: {
    id: 'scale',
    nextId: 'paid',
    avatar: pfpLeopard,
    userName: 'Alex Rivera',
    planBadge: 'Max · $99/mo',
    planTone: 'gold',
    subtitle: '5× higher weekly limits',
    metricValue: '2,500',
    metricUnit: 'fast req / wk',
    usagePct: 16,
    usageLabel: 'Fresh headroom unlocked',
    rows: [
      ['Queue', 'Priority · zero wait'],
      ['Context', '1M tokens'],
      ['Billing', 'Starts today'],
    ],
    cta: 'Confirm Max Plan',
    defaultMaterial: 'gold',
  },
  paid: {
    id: 'paid',
    nextId: 'pro',
    avatar: pfpLeopard,
    userName: 'Alex Rivera',
    planBadge: 'Max Active',
    planTone: 'active',
    subtitle: 'Quota refreshed instantly',
    metricValue: '2,500',
    metricUnit: 'ready now',
    usagePct: 4,
    usageLabel: 'Active · auto-renew',
    rows: [
      ['Receipt', '#INV-4092'],
      ['Method', 'Apple Pay ·· 4242'],
      ['Renews', 'Jan 9, 2027'],
    ],
    cta: 'Back to Usage',
    defaultMaterial: 'obsidian',
  },
};

/* ── 3. Ember Burn: Weekly Wrapped & Focus Streak ── */

export type VaultStateId = 'active' | 'archived' | 'purged';

export interface VaultCardStateData {
  id: VaultStateId;
  nextId: VaultStateId;
  banner: string;
  bannerPosition?: string;
  avatar: string;
  eyebrow: string;
  userHandle: string;
  metricValue: string;
  metricUnit: string;
  rows: readonly [string, string][];
  cta: string;
  defaultPalette: EmberPalette;
}

export const EMBER_STATES: Record<VaultStateId, VaultCardStateData> = {
  active: {
    id: 'active',
    nextId: 'archived',
    banner: artGolden,
    bannerPosition: 'center 28%',
    avatar: pfpSunflower,
    eyebrow: 'Weekly Wrapped · Dec 2–8',
    userHandle: '@ewals',
    metricValue: '38.4',
    metricUnit: 'hrs in flow',
    rows: [
      ['Top repo', 'dotwave-lab'],
      ['Commits', '64 pushed'],
      ['Standing', 'Top 4% this week'],
    ],
    cta: 'See Peak Day',
    defaultPalette: 'ember',
  },
  archived: {
    id: 'archived',
    nextId: 'purged',
    banner: artCrimson,
    bannerPosition: 'center 30%',
    avatar: pfpSunflower,
    eyebrow: 'Peak Session · Thursday',
    userHandle: '@ewals',
    metricValue: '7h 18m',
    metricUnit: 'deep work',
    rows: [
      ['Peak window', '11 PM – 2 AM'],
      ['Longest run', '3h 10m unbroken'],
      ['Soundtrack', 'Nujabes · 42 tracks'],
    ],
    cta: 'Reveal Streak',
    defaultPalette: 'violet',
  },
  purged: {
    id: 'purged',
    nextId: 'active',
    banner: bannerRail,
    bannerPosition: 'center 50%',
    avatar: pfpSunflower,
    eyebrow: 'Unbroken Streak',
    userHandle: '@ewals',
    metricValue: '42',
    metricUnit: 'days straight',
    rows: [
      ['Personal best', '42 days · new'],
      ['Daily avg', '5h 28m'],
      ['Status', 'Active · on fire'],
    ],
    cta: 'Back to Wrapped',
    defaultPalette: 'plasma',
  },
};

/* ── 4. Bayer Dither: Listening & Weekly Audio Wrapped ── */

export type RecorderStateId = 'armed' | 'recording' | 'saved';

export type RecorderStatusTone = 'idle' | 'live' | 'done';

export interface RecorderCardStateData {
  id: RecorderStateId;
  nextId: RecorderStateId;
  cover: string;
  trackTitle: string;
  artistSubtitle: string;
  status: string;
  statusTone: RecorderStatusTone;
  metricValue: string;
  metricUnit: string;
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
    cover: pfpLain,
    trackTitle: 'Duvet',
    artistSubtitle: 'bôa · Twilight',
    status: 'Playing',
    statusTone: 'live',
    metricValue: '02:14',
    metricUnit: '/ 03:24',
    meter: [2, 3, 4, 3, 5, 4, 3, 4, 5, 5, 4, 3, 2, 3, 4, 5, 4, 3, 3, 2, 3, 4, 3, 2],
    rows: [
      ['Quality', 'FLAC · 24-bit'],
      ['Output', 'AirPods Pro'],
      ['Up next', 'Luv(sic) pt. 3'],
    ],
    cta: 'View Top Track',
    defaultPalette: 'eink',
  },
  recording: {
    id: 'recording',
    nextId: 'saved',
    cover: artLainDark,
    trackTitle: 'Aruarian Dance',
    artistSubtitle: '#1 Track · Nujabes',
    status: 'Top #1',
    statusTone: 'live',
    metricValue: '47',
    metricUnit: 'plays this wk',
    meter: [1, 2, 4, 5, 4, 3, 5, 5, 4, 3, 4, 5, 4, 2, 3, 4, 5, 4, 3, 2, 3, 3, 2, 1],
    rows: [
      ['Listened', '2h 48m total'],
      ['Peak hour', '01:30 AM'],
      ['Mood', 'Late night · lo-fi'],
    ],
    cta: 'Open Wrapped',
    defaultPalette: 'laser',
  },
  saved: {
    id: 'saved',
    nextId: 'armed',
    cover: artNightcar,
    trackTitle: 'Weekly Audio',
    artistSubtitle: 'Dec 2 – Dec 8',
    status: 'Top 1%',
    statusTone: 'done',
    metricValue: '1,420',
    metricUnit: 'minutes',
    meter: [1, 2, 3, 2, 4, 3, 5, 4, 3, 2, 3, 4, 5, 3, 2, 3, 4, 2, 3, 2, 1, 2, 1, 1],
    rows: [
      ['Top artist', 'Nujabes'],
      ['Discovered', '19 new tracks'],
      ['Streak', '14 days straight'],
    ],
    cta: 'Back to Player',
    defaultPalette: 'phosphor',
  },
};

/* ── 5. Signal Lock: Live Creator Channel Card ── */

export type SignalStateId = 'program' | 'uplink' | 'scope';

export interface SignalCardStateData {
  id: SignalStateId;
  nextId: SignalStateId;
  banner: string;
  bannerPosition?: string;
  avatar: string;
  channelName: string;
  streamTitle: string;
  badgeText: string;
  badgeLive: boolean;
  viewerText: string;
  rows: readonly [string, string][];
  cta: string;
  defaultPalette: SignalPalette;
}

export const SIGNAL_STATES: Record<SignalStateId, SignalCardStateData> = {
  program: {
    id: 'program',
    nextId: 'uplink',
    banner: bannerRail,
    bannerPosition: 'center 52%',
    avatar: pfpLain,
    channelName: 'lain.wav',
    streamTitle: 'late night shader coding',
    badgeText: 'LIVE',
    badgeLive: true,
    viewerText: '1.4k watching',
    rows: [
      ['Category', 'Software & Dev'],
      ['Uptime', '02:18:40'],
      ['Stream', '1080p60 · Source'],
    ],
    cta: 'Watch Top Clip',
    defaultPalette: 'pvm',
  },
  uplink: {
    id: 'uplink',
    nextId: 'scope',
    banner: artCrimson,
    bannerPosition: 'center 25%',
    avatar: pfpLain,
    channelName: 'lain.wav',
    streamTitle: 'accidentally broke WebGL',
    badgeText: 'CLIP · 0:34',
    badgeLive: false,
    viewerText: '18.2k views',
    rows: [
      ['Clipped by', '@kuro_dev'],
      ['Saved', '342 bookmarks'],
      ['Audio', 'Original · Stereo'],
    ],
    cta: 'Check Schedule',
    defaultPalette: 'amber',
  },
  scope: {
    id: 'scope',
    nextId: 'program',
    banner: artNightcar,
    bannerPosition: 'center 42%',
    avatar: pfpLain,
    channelName: 'lain.wav',
    streamTitle: 'back tomorrow at 22:00',
    badgeText: 'OFFLINE',
    badgeLive: false,
    viewerText: '12 VODs',
    rows: [
      ['Next live', 'Thu · 22:00 CET'],
      ['Last stream', '3h 45m · shaders'],
      ['Alerts', 'Notifications on'],
    ],
    cta: 'Back to Live',
    defaultPalette: 'phosphor',
  },
};

/* ── 6. Optical Prism: Photography Shot & EXIF Card ── */

export type LensStateId = 'wide' | 'portrait' | 'macro';

export interface LensCardStateData {
  id: LensStateId;
  nextId: LensStateId;
  photo: string;
  photoPosition?: string;
  avatar: string;
  title: string;
  photographer: string;
  location: string;
  focal: string;
  aperture: string;
  iso: string;
  cta: string;
  defaultGlass: PrismGlass;
}

export const PRISM_STATES: Record<LensStateId, LensCardStateData> = {
  wide: {
    id: 'wide',
    nextId: 'portrait',
    photo: pfpBeach,
    photoPosition: 'center 34%',
    avatar: pfpYui,
    title: 'Kamakura Coast',
    photographer: '@hana.film',
    location: 'Blue Hour · Fujifilm',
    focal: '35mm',
    aperture: 'f/1.4',
    iso: 'ISO 400',
    cta: 'Next Shot',
    defaultGlass: 'crystal',
  },
  portrait: {
    id: 'portrait',
    nextId: 'macro',
    photo: artGolden,
    photoPosition: 'center 32%',
    avatar: pfpFrog,
    title: 'Late May Light',
    photographer: '@sora.jpg',
    location: 'Golden Hour · Portra',
    focal: '85mm',
    aperture: 'f/1.8',
    iso: 'ISO 100',
    cta: 'Next Shot',
    defaultGlass: 'smoked',
  },
  macro: {
    id: 'macro',
    nextId: 'wide',
    photo: bannerRail,
    photoPosition: 'center 50%',
    avatar: pfpCat,
    title: 'Last Train Out',
    photographer: '@kenji.raw',
    location: 'Dusk · Leica Q3',
    focal: '28mm',
    aperture: 'f/1.7',
    iso: 'ISO 1600',
    cta: 'Back to First',
    defaultGlass: 'dichroic',
  },
};

/* ── 7. Spectral Wave: Instant P2P Transfer & Wallet ── */

export type TransferStateId = 'pending' | 'settled' | 'credits';

export interface TransferCardStateData {
  id: TransferStateId;
  nextId: TransferStateId;
  avatar: string;
  badgeType: 'send' | 'check' | 'wallet';
  subtitle: string;
  handle: string;
  metricValue: string;
  metricUnit: string;
  rows: readonly [string, string][];
  cta: string;
  defaultPalette: SpectralPalette;
}

export const SPECTRAL_STATES: Record<TransferStateId, TransferCardStateData> = {
  pending: {
    id: 'pending',
    nextId: 'settled',
    avatar: pfpMaya,
    badgeType: 'send',
    subtitle: 'Sending to Maya Chen',
    handle: '@mayachen',
    metricValue: '$1,250',
    metricUnit: '.00',
    rows: [
      ['From', 'Apple Pay ·· 4821'],
      ['Delivery', 'Instant · Free'],
      ['Note', 'Studio rent · Dec'],
    ],
    cta: 'Send $1,250.00',
    defaultPalette: 'iridescent',
  },
  settled: {
    id: 'settled',
    nextId: 'credits',
    avatar: pfpMaya,
    badgeType: 'check',
    subtitle: 'Sent to Maya Chen',
    handle: '@mayachen',
    metricValue: '$1,250',
    metricUnit: 'settled',
    rows: [
      ['Arrived', '9:41 AM · Instant'],
      ['Reference', '#TX-8841'],
      ['Remaining', '$3,420.50'],
    ],
    cta: 'View Wallet',
    defaultPalette: 'emerald',
  },
  credits: {
    id: 'credits',
    nextId: 'pending',
    avatar: pfpFrog,
    badgeType: 'wallet',
    subtitle: 'Personal Wallet',
    handle: '@ewals',
    metricValue: '$3,420',
    metricUnit: '.50',
    rows: [
      ['Cashback', '+$42.80 this mo'],
      ['Daily limit', '$10,000 left'],
      ['Round-ups', 'Auto-save · On'],
    ],
    cta: 'New Transfer',
    defaultPalette: 'azure',
  },
};
