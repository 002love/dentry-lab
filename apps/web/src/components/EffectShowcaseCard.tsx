import {
  BayerDither,
  DotWave,
  EmberBurn,
  LiquidMercury,
  OpticalPrism,
  SignalLock,
  SpectralWave,
} from '@dentryrocks/lab/react';
import { ArrowUpRight, Check } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import ditherPoster from '@/assets/previews/dither.webp';
import dotwavePoster from '@/assets/previews/dotwave.webp';
import emberPoster from '@/assets/previews/ember.webp';
import mercuryPoster from '@/assets/previews/mercury.webp';
import prismPoster from '@/assets/previews/prism.webp';
import signalPoster from '@/assets/previews/signal.webp';
import spectralPoster from '@/assets/previews/spectral.webp';
import {
  DITHER_STATES,
  EMBER_STATES,
  MERCURY_STATES,
  PRISM_STATES,
  SIGNAL_STATES,
  SPECTRAL_STATES,
  type EffectId,
} from '@/cardStates';
import type { EffectCatalogItem } from '@/lib/effectsCatalog';
import { cn } from '@/lib/utils';

interface PreviewEffectHandle {
  renderAt: (progress: number) => void;
  isRunning: () => boolean;
}

const EFFECT_POSTERS: Record<EffectId, string> = {
  spectral: spectralPoster,
  dotwave: dotwavePoster,
  prism: prismPoster,
  ember: emberPoster,
  mercury: mercuryPoster,
  dither: ditherPoster,
  signal: signalPoster,
};

/**
 * Peak mid-transition progress frame used by `scripts/capture-previews.mjs`
 * when generating the static `.webp` posters via `?capture-previews=1`.
 */
const EPIC_FRAME_PROGRESS: Record<EffectId, number> = {
  spectral: 0.39,
  dotwave: 0.34,
  prism: 0.42,
  ember: 0.35,
  mercury: 0.37,
  dither: 0.38,
  signal: 0.36,
};

function isPreviewCaptureMode(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).has('capture-previews');
}

function SpectralSurface({ flipped }: { flipped: boolean }) {
  const data = flipped ? SPECTRAL_STATES.settled : SPECTRAL_STATES.pending;
  return (
    <div className="relative flex h-full w-full flex-col justify-between bg-[#111216] p-7 sm:p-8 text-left select-none">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-75"
        style={{
          background: flipped
            ? 'radial-gradient(ellipse 75% 70% at 70% 25%, rgba(52, 211, 153, 0.16), transparent 68%)'
            : 'radial-gradient(ellipse 75% 70% at 70% 25%, rgba(56, 189, 248, 0.16), rgba(167, 139, 250, 0.08) 42%, transparent 72%)',
        }}
      />

      <div className="relative flex items-center gap-3">
        <img
          src={data.avatar}
          alt=""
          className="size-9 rounded-full object-cover ring-1 ring-white/15"
        />
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-medium text-foreground">
            {data.subtitle}
          </p>
          <p className="font-mono text-[11.5px] text-subtle">{data.handle}</p>
        </div>
      </div>

      <div className="relative flex items-baseline gap-2.5 py-2">
        <span className="text-[40px] leading-none font-medium tracking-[-0.04em] text-foreground tabular-nums sm:text-[46px]">
          {data.metricValue}
        </span>
        <span
          className={cn(
            'inline-flex items-center gap-1 font-mono text-[13px]',
            flipped ? 'text-emerald-300' : 'text-muted-foreground'
          )}
        >
          {flipped ? <Check className="size-3.5" strokeWidth={2.2} /> : null}
          <span>{data.metricUnit}</span>
        </span>
      </div>

      <div className="relative flex items-center justify-between gap-4 font-mono text-[11.5px] text-subtle">
        <span>{data.rows[0]?.[1]}</span>
        <span>{data.rows[1]?.[1]}</span>
      </div>
    </div>
  );
}

function DotWaveSurface({ flipped }: { flipped: boolean }) {
  return (
    <div className="relative flex h-full w-full flex-col justify-between bg-[#111216] p-5 text-left select-none">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-75"
        style={{
          background: flipped
            ? 'radial-gradient(circle at 75% 22%, rgba(52, 211, 153, 0.16), transparent 65%)'
            : 'radial-gradient(circle at 75% 22%, rgba(245, 158, 11, 0.16), transparent 65%)',
        }}
      />

      <div className="relative flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
          <span
            className={cn(
              'size-1.5 rounded-full',
              flipped ? 'bg-emerald-400' : 'bg-amber-400'
            )}
          />
          <span>{flipped ? 'Production' : 'Staging'}</span>
        </span>
        <span className="font-mono text-[10.5px] text-subtle tabular-nums">
          {flipped ? 'v2.4.2' : 'v2.4.1-rc'}
        </span>
      </div>

      <div className="relative space-y-1">
        <div className="flex items-baseline gap-2">
          <span className="text-[28px] leading-none font-medium tracking-[-0.035em] text-foreground tabular-nums">
            {flipped ? '99.98%' : '18 ms'}
          </span>
          <span className="font-mono text-[11px] text-subtle">
            {flipped ? 'uptime · global' : 'p95 · fra1'}
          </span>
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">
          {flipped ? 'edge-api · 24 regions live' : 'edge-api · preview build'}
        </p>
      </div>

      <div className="relative flex items-center justify-between font-mono text-[10.5px] text-subtle">
        <span>main · 9f4c2a</span>
        <span className={flipped ? 'text-emerald-300' : 'text-amber-300'}>
          {flipped ? 'Promoted' : 'Promote →'}
        </span>
      </div>
    </div>
  );
}

function OpticalPrismSurface({ flipped }: { flipped: boolean }) {
  const data = flipped ? PRISM_STATES.portrait : PRISM_STATES.wide;
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#111216] select-none">
      <img
        src={data.photo}
        alt=""
        className="h-full w-full object-cover"
        style={{ objectPosition: data.photoPosition ?? 'center' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent"
      />
      <div className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-2 text-left">
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-medium leading-tight text-white">
            {data.title}
          </p>
          <p className="truncate font-mono text-[10.5px] text-white/70">
            {data.location}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[10.5px] text-white/85 tabular-nums">
          {data.focal} · {data.aperture}
        </span>
      </div>
    </div>
  );
}

function EmberBurnSurface({ flipped }: { flipped: boolean }) {
  const data = flipped ? EMBER_STATES.archived : EMBER_STATES.active;
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#111216] select-none">
      <img
        src={data.banner}
        alt=""
        className="h-full w-full object-cover"
        style={{ objectPosition: data.bannerPosition ?? 'center' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10"
      />
      <div className="absolute inset-x-4 bottom-3.5 flex items-baseline justify-between gap-2 text-left">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[24px] leading-none font-medium tracking-[-0.03em] text-white tabular-nums">
            {data.metricValue}
          </span>
          <span className="font-mono text-[11px] text-white/75">
            {data.metricUnit}
          </span>
        </div>
        <span className="font-mono text-[10.5px] text-orange-200/85">
          {data.userHandle}
        </span>
      </div>
    </div>
  );
}

function LiquidMercurySurface({ flipped }: { flipped: boolean }) {
  const data = flipped ? MERCURY_STATES.scale : MERCURY_STATES.pro;
  return (
    <div className="relative flex h-full w-full flex-col justify-between bg-[#111216] p-5 text-left select-none">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background: flipped
            ? 'radial-gradient(circle at 50% 45%, rgba(96, 165, 250, 0.16), transparent 68%)'
            : 'radial-gradient(circle at 50% 45%, rgba(228, 228, 231, 0.12), transparent 68%)',
        }}
      />

      <div className="relative flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-muted-foreground">
          {data.planBadge}
        </span>
        <span className="font-mono text-[10.5px] text-subtle">
          {flipped ? 'corners' : 'center'}
        </span>
      </div>

      <div className="relative space-y-2.5">
        <div className="flex items-baseline gap-2">
          <span className="text-[28px] leading-none font-medium tracking-[-0.035em] text-foreground tabular-nums">
            {data.metricValue}
          </span>
          <span className="font-mono text-[11px] text-subtle">
            {data.metricUnit}
          </span>
        </div>

        <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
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

      <div className="relative flex items-center justify-between font-mono text-[10.5px] text-subtle">
        <span>{data.subtitle}</span>
        <span>{data.rows[1]?.[1]}</span>
      </div>
    </div>
  );
}

function BayerDitherSurface({ flipped }: { flipped: boolean }) {
  const data = flipped ? DITHER_STATES.recording : DITHER_STATES.armed;
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#111216] select-none">
      <img
        src={data.cover}
        alt=""
        className="h-full w-full object-cover"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/10"
      />
      <div className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-2 text-left">
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-medium leading-tight text-white">
            {data.trackTitle}
          </p>
          <p className="truncate font-mono text-[10.5px] text-white/70">
            {data.artistSubtitle}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[10.5px] text-white/85 tabular-nums">
          {data.metricValue}
        </span>
      </div>
    </div>
  );
}

function SignalLockSurface({ flipped }: { flipped: boolean }) {
  const data = flipped ? SIGNAL_STATES.uplink : SIGNAL_STATES.scope;
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#111216] select-none">
      <img
        src={data.banner}
        alt=""
        className="h-full w-full object-cover"
        style={{ objectPosition: data.bannerPosition ?? 'center' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15"
      />
      <div className="absolute top-3 left-3.5 font-mono text-[10px] tracking-[0.06em] text-emerald-300/90">
        {data.badgeText}
      </div>
      <div className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-2 text-left">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium leading-tight text-white">
            {data.streamTitle}
          </p>
          <p className="truncate font-mono text-[10.5px] text-white/70">
            {data.channelName}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[10.5px] text-emerald-300/90 tabular-nums">
          {data.viewerText}
        </span>
      </div>
    </div>
  );
}

interface EffectShowcaseCardProps {
  effect: EffectCatalogItem;
  featured?: boolean;
  onSelect: (effectId: EffectId, sectionId?: string) => void;
}

export function EffectShowcaseCard({
  effect,
  featured = false,
  onSelect,
}: EffectShowcaseCardProps) {
  const captureMode = isPreviewCaptureMode();
  const [liveMounted, setLiveMounted] = useState(captureMode);
  const [posterVisible, setPosterVisible] = useState(!captureMode);
  const [flipped, setFlipped] = useState(false);
  const [seq, setSeq] = useState(0);

  const handleRef = useRef<PreviewEffectHandle | null>(null);
  const isHoveredRef = useRef(false);
  const modeRef = useRef<'poster' | 'playing' | 'settled'>('poster');
  const pendingTriggerRef = useRef(false);
  const touchPlayedRef = useRef(false);
  const unmountTimerRef = useRef<number | null>(null);
  const triggerRafRef = useRef<number | null>(null);

  const setEffectHandle = useCallback((handle: PreviewEffectHandle | null) => {
    handleRef.current = handle;
  }, []);

  const clearTimers = useCallback(() => {
    if (unmountTimerRef.current !== null) {
      window.clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
    if (triggerRafRef.current !== null) {
      window.cancelAnimationFrame(triggerRafRef.current);
      triggerRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  // Capture mode only (`?capture-previews=1`): paint the exact frozen WebGL2 + SVG peak frame
  useEffect(() => {
    if (!captureMode) return;
    let raf2: number | null = null;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        handleRef.current?.renderAt(EPIC_FRAME_PROGRESS[effect.id]);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2 !== null) window.cancelAnimationFrame(raf2);
    };
  }, [captureMode, effect.id]);

  // When a card mounts lazily on hover/tap, launch the live transition on the next frame
  useEffect(() => {
    if (!liveMounted || !pendingTriggerRef.current) return;
    pendingTriggerRef.current = false;

    triggerRafRef.current = window.requestAnimationFrame(() => {
      triggerRafRef.current = null;
      if (!isHoveredRef.current && !touchPlayedRef.current) return;
      modeRef.current = 'playing';
      setPosterVisible(false);
      setFlipped((prev) => !prev);
      setSeq((s) => s + 1);
    });
  }, [liveMounted]);

  const restorePosterCleanly = useCallback(() => {
    clearTimers();
    modeRef.current = 'poster';
    setPosterVisible(true);
    // Unmount the live effect once the poster crossfade completes -> 0 WebGL/SVG nodes at rest
    unmountTimerRef.current = window.setTimeout(() => {
      unmountTimerRef.current = null;
      if (isHoveredRef.current || touchPlayedRef.current) return;
      setLiveMounted(false);
      setFlipped(false);
      setSeq(0);
    }, 340);
  }, [clearTimers]);

  const startLiveTransition = useCallback(() => {
    clearTimers();
    if (!liveMounted) {
      pendingTriggerRef.current = true;
      setLiveMounted(true);
      return;
    }
    if (handleRef.current?.isRunning()) return;
    modeRef.current = 'playing';
    setPosterVisible(false);
    setFlipped((prev) => !prev);
    setSeq((s) => s + 1);
  }, [clearTimers, liveMounted]);

  const handleComplete = useCallback(() => {
    if (isHoveredRef.current || touchPlayedRef.current) {
      modeRef.current = 'settled';
    } else {
      restorePosterCleanly();
    }
  }, [restorePosterCleanly]);

  const handlePointerEnter = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (captureMode || e.pointerType === 'touch') return;
      isHoveredRef.current = true;
      clearTimers();
      if (modeRef.current !== 'playing') {
        startLiveTransition();
      }
    },
    [captureMode, clearTimers, startLiveTransition]
  );

  const handlePointerLeave = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (captureMode || e.pointerType === 'touch') return;
      isHoveredRef.current = false;
      pendingTriggerRef.current = false;
      if (modeRef.current !== 'playing' && (modeRef.current === 'settled' || liveMounted)) {
        restorePosterCleanly();
      }
      // If still 'playing', handleComplete will smoothly crossfade back to the poster once done
    },
    [captureMode, liveMounted, restorePosterCleanly]
  );

  const handleCardLinkClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      e.preventDefault();

      // On touch-only devices, first tap runs the live effect once; second tap opens Playground
      const isTouchOnly =
        typeof window !== 'undefined' &&
        window.matchMedia('(hover: none)').matches;
      if (isTouchOnly && !touchPlayedRef.current) {
        touchPlayedRef.current = true;
        startLiveTransition();
        return;
      }

      onSelect(effect.id, 'overview');
    },
    [effect.id, onSelect, startLiveTransition]
  );

  const renderLiveEffect = (): ReactNode => {
    const baseProps = {
      trigger: seq,
      bgColor: '#111216',
      borderRadius: 0,
      onComplete: handleComplete,
      className: 'h-full w-full',
      contentClassName: 'h-full w-full',
    };

    switch (effect.id) {
      case 'spectral':
        return (
          <SpectralWave
            ref={setEffectHandle}
            {...baseProps}
            palette={flipped ? 'aurora' : 'iridescent'}
            origin="bottom"
            intensity={1.18}
            dispersion={1.15}
            sparkles={0.95}
            rimGlow={1}
            durationMs={1500}
            bleedPx={18}
          >
            <SpectralSurface flipped={flipped} />
          </SpectralWave>
        );
      case 'dotwave':
        return (
          <DotWave
            ref={setEffectHandle}
            {...baseProps}
            palette={flipped ? 'prism' : 'warm'}
            origin="bottom"
            cellSize={6}
            durationMs={1350}
            bleedPx={14}
          >
            <DotWaveSurface flipped={flipped} />
          </DotWave>
        );
      case 'prism':
        return (
          <OpticalPrism
            ref={setEffectHandle}
            {...baseProps}
            glass={flipped ? 'dichroic' : 'crystal'}
            shape="dome"
            refraction={1.15}
            dispersion={1.15}
            durationMs={1500}
            bleedPx={16}
          >
            <OpticalPrismSurface flipped={flipped} />
          </OpticalPrism>
        );
      case 'ember':
        return (
          <EmberBurn
            ref={setEffectHandle}
            {...baseProps}
            palette="ember"
            origin="corner"
            sparks={0.95}
            glow={1.2}
            durationMs={1850}
            bleedPx={18}
          >
            <EmberBurnSurface flipped={flipped} />
          </EmberBurn>
        );
      case 'mercury':
        return (
          <LiquidMercury
            ref={setEffectHandle}
            {...baseProps}
            material={flipped ? 'cobalt' : 'mercury'}
            mode="metaballs"
            origin={flipped ? 'corners' : 'center'}
            specular={1.3}
            durationMs={1800}
            bleedPx={18}
          >
            <LiquidMercurySurface flipped={flipped} />
          </LiquidMercury>
        );
      case 'dither':
        return (
          <BayerDither
            ref={setEffectHandle}
            {...baseProps}
            palette="eink"
            direction="top"
            pixelSize={3}
            scanGlow={1.15}
            durationMs={1400}
            bleedPx={12}
          >
            <BayerDitherSurface flipped={flipped} />
          </BayerDither>
        );
      case 'signal':
        return (
          <SignalLock
            ref={setEffectHandle}
            {...baseProps}
            palette="phosphor"
            durationMs={1350}
            bleedPx={14}
          >
            <SignalLockSurface flipped={flipped} />
          </SignalLock>
        );
    }
  };

  const renderStageInner = () => (
    <>
      {liveMounted ? renderLiveEffect() : null}
      {!captureMode ? (
        <img
          src={EFFECT_POSTERS[effect.id]}
          alt=""
          aria-hidden="true"
          decoding="async"
          className={cn(
            'pointer-events-none absolute inset-0 z-10 h-full w-full object-cover select-none transition-opacity ease-[var(--ease-ui)]',
            posterVisible
              ? 'opacity-100 duration-300'
              : 'opacity-0 duration-150'
          )}
        />
      ) : null}
    </>
  );

  if (featured) {
    return (
      <article
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        className="card-lift group relative grid grid-cols-1 overflow-hidden rounded-[12px] border border-border bg-card sm:col-span-2 lg:col-span-3 lg:grid-cols-12"
      >
        {/* Left: Clean editorial details */}
        <div className="flex flex-col justify-between gap-6 p-6 lg:col-span-5 lg:p-8">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[12px] text-subtle">
                {effect.index}
              </span>
              <ArrowUpRight
                className="size-4 text-subtle transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                strokeWidth={1.6}
              />
            </div>

            <h3 className="text-[22px] leading-[1.15] font-medium tracking-[-0.025em] text-foreground sm:text-[26px]">
              <a
                href={`?effect=${effect.id}`}
                onClick={handleCardLinkClick}
                className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring focus-visible:after:outline-offset-[-2px]"
              >
                {effect.name}
              </a>
            </h3>

            <p className="max-w-[42ch] text-[14.5px] leading-[1.6] text-muted-foreground">
              {effect.summary}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 font-mono text-[12px] text-subtle">
            <span>{effect.subpath}</span>
            <span>{effect.technique}</span>
          </div>
        </div>

        {/* Right: Zero-cost real peak-frame poster at rest, live WebGL2 transition on hover */}
        <div
          data-capture-effect={effect.id}
          className="relative h-[248px] w-full overflow-hidden border-t border-border bg-[#111216] lg:col-span-7 lg:h-full lg:min-h-[280px] lg:border-t-0 lg:border-l"
        >
          {renderStageInner()}
        </div>
      </article>
    );
  }

  return (
    <article
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      className="card-lift group relative flex flex-col overflow-hidden rounded-[12px] border border-border bg-card"
    >
      {/* Top: Zero-cost real peak-frame poster at rest, live WebGL2 transition on hover */}
      <div
        data-capture-effect={effect.id}
        className="relative h-[204px] w-full overflow-hidden border-b border-border bg-[#111216]"
      >
        {renderStageInner()}
      </div>

      {/* Bottom: Clean caption */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[12px] text-subtle">
                {effect.index}
              </span>
              <h3 className="text-[16px] font-medium tracking-[-0.015em] text-foreground">
                <a
                  href={`?effect=${effect.id}`}
                  onClick={handleCardLinkClick}
                  className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring focus-visible:after:outline-offset-[-2px]"
                >
                  {effect.name}
                </a>
              </h3>
            </div>
            <ArrowUpRight
              className="size-4 text-subtle transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
              strokeWidth={1.6}
            />
          </div>
          <p className="text-[14px] leading-[1.55] text-muted-foreground">
            {effect.summary}
          </p>
        </div>

        <div className="font-mono text-[12px] text-subtle">
          {effect.subpath}
        </div>
      </div>
    </article>
  );
}
