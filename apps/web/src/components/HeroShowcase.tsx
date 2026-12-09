import {
  DOTWAVE_PRESETS,
  DotWave,
  EMBER_BURN_PRESETS,
  EmberBurn,
  LiquidMercury,
  OPTICAL_PRISM_PRESETS,
  OpticalPrism,
  SPECTRAL_WAVE_PRESETS,
  SpectralWave,
} from '@dentryrocks/lab/react';
import { ArrowRight, ArrowUpRight, Check, Flame, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EMBER_STATES,
  MERCURY_STATES,
  PRISM_STATES,
  SPECTRAL_STATES,
  type EffectId,
} from '@/cardStates';
import { EFFECTS_CATALOG } from '@/lib/effectsCatalog';
import { cn } from '@/lib/utils';

export type HeroScenarioId = 'spectral' | 'dotwave' | 'prism' | 'ember' | 'mercury';

interface HeroScenarioMeta {
  id: HeroScenarioId;
  label: string;
  effectName: string;
  dotColor: string;
}

const HERO_SCENARIOS: readonly HeroScenarioMeta[] = [
  {
    id: 'spectral',
    label: 'Transfer',
    effectName: 'Spectral Wave',
    dotColor: '#34d399',
  },
  {
    id: 'dotwave',
    label: 'Deploy',
    effectName: 'DotWave',
    dotColor: '#f59e0b',
  },
  {
    id: 'prism',
    label: 'Photo',
    effectName: 'Optical Prism',
    dotColor: '#38bdf8',
  },
  {
    id: 'ember',
    label: 'Streak',
    effectName: 'Ember Burn',
    dotColor: '#ef4444',
  },
  {
    id: 'mercury',
    label: 'Compute',
    effectName: 'Liquid Mercury',
    dotColor: '#d4d4d8',
  },
];

function SpectralScenario({
  flipped,
  onTrigger,
}: {
  flipped: boolean;
  onTrigger: () => void;
}) {
  const data = flipped ? SPECTRAL_STATES.settled : SPECTRAL_STATES.pending;
  return (
    <div className="relative grid h-full w-full grid-cols-1 bg-[#111216] p-6 sm:p-9 lg:grid-cols-12 lg:gap-8 text-left select-none">

      {/* Left: Recipient & Amount */}
      <div className="relative flex flex-col justify-between gap-6 lg:col-span-7">
        <div className="flex items-center gap-3.5">
          <img
            src={data.avatar}
            alt={data.subtitle}
            className="size-11 rounded-full object-cover ring-1 ring-white/15"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate text-[15px] font-medium text-foreground">
                {data.subtitle}
              </p>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10.5px]',
                  flipped
                    ? 'border-emerald-400/30 bg-emerald-400/12 text-emerald-300'
                    : 'border-sky-400/30 bg-sky-400/12 text-sky-300'
                )}
              >
                {flipped ? (
                  <>
                    <Check className="size-2.5" strokeWidth={2.4} />
                    <span>Settled</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="size-2.5" strokeWidth={1.9} />
                    <span>Ready</span>
                  </>
                )}
              </span>
            </div>
            <p className="font-mono text-[12px] text-subtle">{data.handle}</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline gap-2.5">
            <span className="text-[48px] leading-none font-medium tracking-[-0.045em] text-foreground tabular-nums sm:text-[60px]">
              {data.metricValue}
            </span>
            <span
              className={cn(
                'font-mono text-[16px]',
                flipped ? 'text-emerald-300' : 'text-muted-foreground'
              )}
            >
              {data.metricUnit}
            </span>
          </div>
          <p className="text-[13.5px] text-muted-foreground">
            {flipped
              ? 'Cleared instantly with zero FX spread · Ref #TX-8841'
              : 'Instant peer transfer · No network fee'}
          </p>
        </div>

        <div className="hidden items-center gap-4 font-mono text-[11.5px] text-subtle sm:flex">
          <span>Oklab spectral wave</span>
          <span>·</span>
          <span>Localized blur & stardust</span>
        </div>
      </div>

      {/* Right: Receipt Details & Live Trigger Button */}
      <div className="relative mt-6 flex flex-col justify-between gap-5 border-t border-white/[0.08] pt-5 lg:col-span-5 lg:mt-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
        <dl className="divide-y divide-white/[0.07]">
          {data.rows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-[13px]"
            >
              <dt className="text-subtle">{label}</dt>
              <dd className="font-mono text-[12.5px] text-foreground/90 tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>

        <button
          type="button"
          onClick={onTrigger}
          className={cn(
            'press inline-flex h-11 w-full items-center justify-center gap-2 rounded-[8px] px-4 text-[14px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
            flipped
              ? 'border border-white/15 bg-white/[0.07] text-foreground hover:bg-white/[0.11]'
              : 'bg-foreground text-background hover:bg-white/90'
          )}
        >
          <span>{flipped ? 'Send another transfer' : data.cta}</span>
          <ArrowRight className="size-4" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}

function DotWaveScenario({
  flipped,
  onTrigger,
}: {
  flipped: boolean;
  onTrigger: () => void;
}) {
  const rows: ReadonlyArray<[string, string]> = flipped
    ? [
        ['Edge network', '24 regions · healthy'],
        ['Commit', 'main · 9f4c2a'],
        ['Latency', '11 ms global p95'],
      ]
    : [
        ['Preview region', 'fra1 · Frankfurt'],
        ['Commit', 'main · 9f4c2a'],
        ['Checks', '14 / 14 passed'],
      ];

  return (
    <div className="relative grid h-full w-full grid-cols-1 bg-[#111216] p-6 sm:p-9 lg:grid-cols-12 lg:gap-8 text-left select-none">
      <div className="relative flex flex-col justify-between gap-6 lg:col-span-7">
        <div className="flex items-center gap-2.5 font-mono text-[12px]">
          <span
            className={cn(
              'size-2 rounded-full',
              flipped ? 'bg-emerald-400' : 'bg-amber-400'
            )}
          />
          <span className={flipped ? 'text-emerald-300' : 'text-amber-300'}>
            {flipped ? 'Production · Live' : 'Staging · Preview'}
          </span>
          <span className="text-faint">/</span>
          <span className="text-subtle tabular-nums">
            {flipped ? 'v2.4.2' : 'v2.4.1-rc'}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline gap-3">
            <span className="text-[48px] leading-none font-medium tracking-[-0.045em] text-foreground tabular-nums sm:text-[60px]">
              {flipped ? '99.98%' : '18 ms'}
            </span>
            <span className="font-mono text-[14px] text-muted-foreground">
              {flipped ? 'uptime' : 'p95 latency'}
            </span>
          </div>
          <p className="text-[13.5px] text-muted-foreground">
            {flipped
              ? 'edge-api promoted globally with zero dropped connections.'
              : 'edge-api preview build verified and ready for production.'}
          </p>
        </div>

        <div className="hidden items-center gap-4 font-mono text-[11.5px] text-subtle sm:flex">
          <span>Halftone dot-matrix wave</span>
          <span>·</span>
          <span>RGB chromatic edge split</span>
        </div>
      </div>

      <div className="relative mt-6 flex flex-col justify-between gap-5 border-t border-white/[0.08] pt-5 lg:col-span-5 lg:mt-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
        <dl className="divide-y divide-white/[0.07]">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-[13px]"
            >
              <dt className="text-subtle">{label}</dt>
              <dd className="font-mono text-[12.5px] text-foreground/90 tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>

        <button
          type="button"
          onClick={onTrigger}
          className={cn(
            'press inline-flex h-11 w-full items-center justify-center gap-2 rounded-[8px] px-4 text-[14px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
            flipped
              ? 'border border-white/15 bg-white/[0.07] text-foreground hover:bg-white/[0.11]'
              : 'bg-foreground text-background hover:bg-white/90'
          )}
        >
          <span>{flipped ? 'Rollback to staging' : 'Promote to production'}</span>
          <ArrowRight className="size-4" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}

function PrismScenario({
  step,
  onTrigger,
}: {
  step: number;
  onTrigger: () => void;
}) {
  const order = [PRISM_STATES.wide, PRISM_STATES.portrait, PRISM_STATES.macro];
  const data = order[step % order.length];

  return (
    <div className="relative h-[340px] w-full overflow-hidden bg-[#111216] text-left select-none lg:h-full">
      <img
        src={data.photo}
        alt={data.title}
        className="h-full w-full object-cover"
        style={{ objectPosition: data.photoPosition ?? 'center' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/15"
      />

      <div className="absolute top-5 left-6 flex items-center gap-2.5 sm:top-7 sm:left-8">
        <img
          src={data.avatar}
          alt={data.photographer}
          className="size-8 rounded-full object-cover ring-1 ring-white/25"
        />
        <span className="font-mono text-[12px] text-white/90">
          {data.photographer}
        </span>
      </div>

      <div className="absolute top-5 right-6 font-mono text-[12px] text-white/80 tabular-nums sm:top-7 sm:right-8">
        {data.focal} · {data.aperture} · {data.iso}
      </div>

      <div className="absolute inset-x-6 bottom-6 flex flex-col gap-4 sm:inset-x-8 sm:bottom-7 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-[28px] leading-tight font-medium tracking-[-0.035em] text-white sm:text-[34px]">
            {data.title}
          </p>
          <p className="font-mono text-[12.5px] text-white/75">
            {data.location} · Convex glass loupe & Cauchy dispersion
          </p>
        </div>

        <button
          type="button"
          onClick={onTrigger}
          className="press inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[8px] border border-white/20 bg-black/55 px-4 text-[13.5px] font-medium text-white backdrop-blur-md hover:bg-black/75 cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
        >
          <span>{data.cta}</span>
          <ArrowRight className="size-3.5" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}

function EmberScenario({
  flipped,
  onTrigger,
}: {
  flipped: boolean;
  onTrigger: () => void;
}) {
  const data = flipped ? EMBER_STATES.archived : EMBER_STATES.active;
  return (
    <div className="relative h-[340px] w-full overflow-hidden bg-[#111216] text-left select-none lg:h-full">
      <img
        src={data.banner}
        alt={data.eyebrow}
        className="h-full w-full object-cover"
        style={{ objectPosition: data.bannerPosition ?? 'center' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/20"
      />

      <div className="absolute top-5 left-6 flex items-center gap-2 font-mono text-[12px] text-orange-200/90 sm:top-7 sm:left-8">
        <Flame className="size-3.5 text-orange-400" strokeWidth={1.9} />
        <span>{data.eyebrow}</span>
      </div>

      <div className="absolute top-5 right-6 font-mono text-[12px] text-white/75 sm:top-7 sm:right-8">
        {data.userHandle}
      </div>

      <div className="absolute inset-x-6 bottom-6 flex flex-col gap-4 sm:inset-x-8 sm:bottom-7 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-baseline gap-2.5">
            <span className="text-[44px] leading-none font-medium tracking-[-0.04em] text-white tabular-nums sm:text-[54px]">
              {data.metricValue}
            </span>
            <span className="font-mono text-[14px] text-white/80">
              {data.metricUnit}
            </span>
          </div>
          <p className="font-mono text-[12px] text-white/70">
            {data.rows[0]?.[0]}: {data.rows[0]?.[1]} · {data.rows[1]?.[1]}
          </p>
        </div>

        <button
          type="button"
          onClick={onTrigger}
          className="press inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[8px] border border-orange-300/25 bg-black/60 px-4 text-[13.5px] font-medium text-white backdrop-blur-md hover:bg-black/80 cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
        >
          <span>{flipped ? 'Back to weekly flow' : data.cta}</span>
          <ArrowRight className="size-3.5" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}

function MercuryScenario({
  flipped,
  onTrigger,
}: {
  flipped: boolean;
  onTrigger: () => void;
}) {
  const data = flipped ? MERCURY_STATES.scale : MERCURY_STATES.pro;
  return (
    <div className="relative grid h-full w-full grid-cols-1 bg-[#111216] p-6 sm:p-9 lg:grid-cols-12 lg:gap-8 text-left select-none">
      <div className="relative flex flex-col justify-between gap-6 lg:col-span-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={data.avatar}
              alt={data.userName}
              className="size-10 rounded-full object-cover ring-1 ring-white/15"
            />
            <div>
              <p className="text-[14.5px] font-medium text-foreground">
                {data.userName}
              </p>
              <p className="font-mono text-[11.5px] text-subtle">
                {data.planBadge} · origin: {flipped ? 'corners' : 'center'}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-baseline gap-2.5">
            <span className="text-[48px] leading-none font-medium tracking-[-0.045em] text-foreground tabular-nums sm:text-[58px]">
              {data.metricValue}
            </span>
            <span className="font-mono text-[14px] text-muted-foreground">
              {data.metricUnit}
            </span>
          </div>

          <div className="h-1.5 w-full max-w-[380px] overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={cn(
                'h-full rounded-full transition-[width] duration-300',
                flipped
                  ? 'w-full bg-gradient-to-r from-sky-300 via-zinc-100 to-sky-400'
                  : 'w-[82%] bg-gradient-to-r from-zinc-400 to-zinc-100'
              )}
            />
          </div>
        </div>

        <p className="hidden font-mono text-[11.5px] text-subtle sm:block">
          {data.subtitle} · {data.usageLabel}
        </p>
      </div>

      <div className="relative mt-6 flex flex-col justify-between gap-5 border-t border-white/[0.08] pt-5 lg:col-span-5 lg:mt-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
        <dl className="divide-y divide-white/[0.07]">
          {data.rows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-[13px]"
            >
              <dt className="text-subtle">{label}</dt>
              <dd className="font-mono text-[12.5px] text-foreground/90 tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>

        <button
          type="button"
          onClick={onTrigger}
          className={cn(
            'press inline-flex h-11 w-full items-center justify-center gap-2 rounded-[8px] px-4 text-[14px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
            flipped
              ? 'border border-white/15 bg-white/[0.07] text-foreground hover:bg-white/[0.11]'
              : 'bg-foreground text-background hover:bg-white/90'
          )}
        >
          <span>{flipped ? 'Back to Pro usage' : data.cta}</span>
          <ArrowRight className="size-4" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}

const SPECTRAL_PRESET_CYCLE = [
  { label: 'Prism Veil', config: SPECTRAL_WAVE_PRESETS.prismVeil },
  { label: 'Emerald Pulse', config: SPECTRAL_WAVE_PRESETS.emeraldPulse },
  { label: 'Azure Sweep', config: SPECTRAL_WAVE_PRESETS.azureSweep },
  { label: 'Aurora Mist', config: SPECTRAL_WAVE_PRESETS.auroraMist },
] as const;

const DOTWAVE_PRESET_CYCLE = [
  { label: 'Solar Wave', config: DOTWAVE_PRESETS.solarWave },
  { label: 'Prism Dissolve', config: DOTWAVE_PRESETS.prismDissolve },
  { label: 'Aurora Burst', config: DOTWAVE_PRESETS.auroraBurst },
  { label: 'Mono Minimal', config: DOTWAVE_PRESETS.monoMinimal },
] as const;

const PRISM_PRESET_CYCLE = [
  { label: 'Crystal Sweep', config: OPTICAL_PRISM_PRESETS.crystalSweep },
  { label: 'Smoked Loupe', config: OPTICAL_PRISM_PRESETS.smokedLoupe },
  { label: 'Dichroic Orb', config: OPTICAL_PRISM_PRESETS.dichroicOrb },
  { label: 'Frosted Satin', config: OPTICAL_PRISM_PRESETS.frostedSatin },
] as const;

const EMBER_PRESET_CYCLE = [
  {
    label: 'Carbon Ember',
    config: {
      ...EMBER_BURN_PRESETS.carbonEmber,
      origin: 'corner' as const,
      sparks: 0.95,
      glow: 1.15,
    },
  },
  { label: 'Arc Weld', config: EMBER_BURN_PRESETS.arcWeld },
  { label: 'Arcane Ash', config: EMBER_BURN_PRESETS.arcaneAsh },
  { label: 'Silver Cinder', config: EMBER_BURN_PRESETS.silverCinder },
] as const;

interface HeroShowcaseProps {
  activeEffect: HeroScenarioId;
  onChangeEffect: (effect: HeroScenarioId) => void;
  onInspectEffect: (effectId: EffectId) => void;
}

export function HeroShowcase({
  activeEffect,
  onChangeEffect,
  onInspectEffect,
}: HeroShowcaseProps) {
  const [step, setStep] = useState(0);
  const [seq, setSeq] = useState(0);
  const autoPlayedRef = useRef(false);

  const flipped = step % 2 === 1;
  const presetIndex = Math.max(0, seq - 1);
  const activeCatalog =
    EFFECTS_CATALOG.find((item) => item.id === activeEffect) ?? EFFECTS_CATALOG[0];

  const activePresetLabel =
    activeEffect === 'spectral'
      ? SPECTRAL_PRESET_CYCLE[presetIndex % SPECTRAL_PRESET_CYCLE.length].label
      : activeEffect === 'dotwave'
        ? DOTWAVE_PRESET_CYCLE[presetIndex % DOTWAVE_PRESET_CYCLE.length].label
        : activeEffect === 'prism'
          ? PRISM_PRESET_CYCLE[presetIndex % PRISM_PRESET_CYCLE.length].label
          : activeEffect === 'ember'
            ? EMBER_PRESET_CYCLE[presetIndex % EMBER_PRESET_CYCLE.length].label
            : flipped
              ? 'Corners'
              : 'Center';

  const triggerTransition = useCallback(() => {
    setStep((s) => s + 1);
    setSeq((n) => n + 1);
  }, []);

  const handleSelectScenario = useCallback(
    (id: HeroScenarioId) => {
      if (id === activeEffect) {
        triggerTransition();
        return;
      }
      onChangeEffect(id);
      setStep(0);
      setSeq(0);
    },
    [activeEffect, onChangeEffect, triggerTransition]
  );

  // Auto-play Spectral Wave once shortly after initial load so the hero comes alive immediately
  useEffect(() => {
    if (autoPlayedRef.current) return;
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).has('capture-previews')) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const timer = window.setTimeout(() => {
      autoPlayedRef.current = true;
      setStep((s) => (s === 0 ? 1 : s));
      setSeq((n) => (n === 0 ? 1 : n));
    }, 650);

    return () => window.clearTimeout(timer);
  }, []);

  // When switching tabs to a new scenario, fire a transition cleanly on next frame
  const prevEffectRef = useRef<HeroScenarioId>(activeEffect);
  useEffect(() => {
    if (prevEffectRef.current === activeEffect) return;
    prevEffectRef.current = activeEffect;
    const raf = window.requestAnimationFrame(() => {
      setStep(1);
      setSeq(1);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeEffect]);

  const sharedCardProps = {
    trigger: seq,
    bgColor: '#111216',
    borderRadius: 20,
    className:
      'w-full lg:h-[352px] border border-white/[0.11] shadow-[0_32px_90px_rgba(0,0,0,0.72),0_2px_12px_rgba(0,0,0,0.45)]',
    contentClassName: 'h-full w-full',
  };

  const renderScenarioCard = () => {
    switch (activeEffect) {
      case 'dotwave': {
        const preset =
          DOTWAVE_PRESET_CYCLE[presetIndex % DOTWAVE_PRESET_CYCLE.length].config;
        return (
          <DotWave
            key="dotwave"
            {...sharedCardProps}
            {...preset}
            bleedPx={18}
          >
            <DotWaveScenario flipped={flipped} onTrigger={triggerTransition} />
          </DotWave>
        );
      }
      case 'prism': {
        const preset =
          PRISM_PRESET_CYCLE[presetIndex % PRISM_PRESET_CYCLE.length].config;
        return (
          <OpticalPrism
            key="prism"
            {...sharedCardProps}
            {...preset}
            bleedPx={18}
          >
            <PrismScenario step={step} onTrigger={triggerTransition} />
          </OpticalPrism>
        );
      }
      case 'ember': {
        const preset =
          EMBER_PRESET_CYCLE[presetIndex % EMBER_PRESET_CYCLE.length].config;
        return (
          <EmberBurn
            key="ember"
            {...sharedCardProps}
            {...preset}
            bleedPx={22}
          >
            <EmberScenario flipped={flipped} onTrigger={triggerTransition} />
          </EmberBurn>
        );
      }
      case 'mercury':
        return (
          <LiquidMercury
            key="mercury"
            {...sharedCardProps}
            material={flipped ? 'cobalt' : 'mercury'}
            mode="metaballs"
            origin={flipped ? 'corners' : 'center'}
            specular={1.3}
            bleedPx={20}
          >
            <MercuryScenario flipped={flipped} onTrigger={triggerTransition} />
          </LiquidMercury>
        );
      default: {
        const preset =
          SPECTRAL_PRESET_CYCLE[presetIndex % SPECTRAL_PRESET_CYCLE.length].config;
        return (
          <SpectralWave
            key="spectral"
            {...sharedCardProps}
            {...preset}
            bleedPx={18}
          >
            <SpectralScenario flipped={flipped} onTrigger={triggerTransition} />
          </SpectralWave>
        );
      }
    }
  };

  return (
    <div className="relative mx-auto w-full max-w-[920px]">
      <div
        aria-hidden="true"
        className="stage-dots pointer-events-none absolute -inset-x-6 -inset-y-6 -z-10 opacity-35"
      />

      {/* Wide interactive live WebGL2 showcase */}
      {renderScenarioCard()}

      {/* Single clean scenario switcher rail underneath */}
      <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
        <div
          role="tablist"
          aria-label="Hero showcase scenarios"
          className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-[8px] border border-border bg-card/85 p-1 backdrop-blur-md"
        >
          {HERO_SCENARIOS.map((item) => {
            const active = item.id === activeEffect;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectScenario(item.id)}
                className={cn(
                  'press inline-flex h-8 items-center gap-2 rounded-[6px] px-3 text-[12.5px] cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
                  active
                    ? 'bg-secondary font-medium text-foreground shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full"
                  style={{
                    backgroundColor: item.dotColor,
                    opacity: active ? 1 : 0.5,
                  }}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onInspectEffect(activeEffect)}
          className="press inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 font-mono text-[12px] text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
        >
          <span>
            {activeCatalog.name} · {activePresetLabel}
          </span>
          <ArrowUpRight className="size-3.5" strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}
