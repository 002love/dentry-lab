import {
  BayerDither,
  DotWave,
  EmberBurn,
  LiquidMercury,
  OpticalPrism,
  SignalLock,
  SpectralWave,
} from '@dentryrocks/lab/react';
import { ArrowRight, ArrowUpRight, Check, Copy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_STATES, type CardEnv, type EffectId } from '@/cardStates';
import {
  GITHUB_URL,
  NPM_PACKAGE,
  NPM_URL,
  STATIC_USAGE_SNIPPETS,
  getPackageInstallCommand,
  getShadcnAddCommand,
  type PackageManager,
} from '@/codeGen';
import { BrandMark } from '@/components/BrandMark';
import { CodeBlock, copyTextToClipboard } from '@/components/CodeBlock';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EFFECTS_CATALOG, type EffectCatalogItem } from '@/lib/effectsCatalog';
import { useLabVersion } from '@/lib/useLabVersion';
import { cn } from '@/lib/utils';

interface HomeViewProps {
  pm: PackageManager;
  onPmChange: (pm: PackageManager) => void;
  onSelectEffect: (effectId: EffectId, sectionId?: string) => void;
}

const ARCHITECTURE_ROWS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Live children, never snapshots',
    body: 'Wraps interactive DOM nodes directly and swaps state at the shader midpoint without html2canvas cloning.',
  },
  {
    title: 'Lazy shared WebGL2 pool',
    body: 'Allocates zero GPU contexts on mount and shares a single WebGL2 context across twenty or more cards.',
  },
  {
    title: 'Tree-shakeable ESM subpaths',
    body: 'Import only the transition you ship from @dentryrocks/lab/dotwave through ./spectral with sideEffects disabled.',
  },
  {
    title: 'Reduced motion and recovery',
    body: 'Honors prefers-reduced-motion, pauses offscreen or hidden tabs, and falls back when WebGL2 is unavailable.',
  },
];

function EffectVisualThumb({ effect }: { effect: EffectCatalogItem }) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-[148px] w-full items-center justify-center overflow-hidden border-b border-border"
      style={{ background: effect.previewGradient }}
    >
      {effect.id === 'dotwave' ? (
        <div
          className="h-[88px] w-[144px] rounded-[8px] border border-white/12 shadow-[0_14px_32px_rgba(0,0,0,0.55)]"
          style={{
            background:
              'radial-gradient(circle, rgba(245, 158, 11, 0.55) 1.3px, transparent 1.6px) 0 0 / 8px 8px, linear-gradient(140deg, #1d1e22 25%, #16171a 100%)',
          }}
        />
      ) : effect.id === 'mercury' ? (
        <div
          className="h-[88px] w-[144px] rounded-[8px] border border-white/14 shadow-[0_14px_32px_rgba(0,0,0,0.55)]"
          style={{
            background:
              'radial-gradient(circle at 32% 38%, rgba(255,255,255,0.45), transparent 46%), radial-gradient(circle at 68% 62%, rgba(212,212,216,0.32), transparent 50%), linear-gradient(135deg, #27282e 0%, #16171a 100%)',
          }}
        />
      ) : effect.id === 'ember' ? (
        <div
          className="h-[88px] w-[144px] rounded-[8px] border border-white/12 shadow-[0_14px_32px_rgba(0,0,0,0.55)]"
          style={{
            background:
              'linear-gradient(155deg, #1b1c20 42%, rgba(249,115,22,0.75) 54%, rgba(239,68,68,0.5) 60%, #101113 70%)',
          }}
        />
      ) : effect.id === 'dither' ? (
        <div
          className="h-[88px] w-[144px] rounded-[8px] border border-white/12 shadow-[0_14px_32px_rgba(0,0,0,0.55)]"
          style={{
            background:
              'linear-gradient(180deg, transparent 48%, rgba(255,255,255,0.65) 50%, transparent 52%), repeating-conic-gradient(#26272c 0% 25%, #151619 0% 50%) 0 0 / 8px 8px',
          }}
        />
      ) : effect.id === 'signal' ? (
        <div
          className="h-[88px] w-[144px] rounded-[8px] border border-white/12 shadow-[0_14px_32px_rgba(0,0,0,0.55)]"
          style={{
            background:
              'linear-gradient(180deg, transparent 44%, rgba(34,197,94,0.55) 49%, transparent 54%), repeating-linear-gradient(0deg, #18191d 0px, #18191d 3px, rgba(34,197,94,0.14) 4px)',
          }}
        />
      ) : effect.id === 'prism' ? (
        <div
          className="h-[88px] w-[144px] rounded-[8px] border border-white/14 shadow-[0_14px_32px_rgba(0,0,0,0.55)]"
          style={{
            background:
              'linear-gradient(115deg, #1a1b1f 22%, rgba(56,189,248,0.42) 46%, rgba(255,255,255,0.45) 52%, rgba(52,211,153,0.34) 58%, #16171a 82%)',
          }}
        />
      ) : (
        <div
          className="h-[88px] w-[144px] rounded-[8px] border border-white/14 shadow-[0_14px_32px_rgba(0,0,0,0.55)]"
          style={{
            background:
              'linear-gradient(100deg, #191a1e 16%, rgba(52,211,153,0.42) 45%, rgba(56,189,248,0.45) 62%, #151619 88%)',
          }}
        />
      )}
    </div>
  );
}

export function HomeView({ pm, onPmChange, onSelectEffect }: HomeViewProps) {
  const version = useLabVersion();
  const [heroEffect, setHeroEffect] = useState<EffectId>('dotwave');
  const [heroEnv, setHeroEnv] = useState<CardEnv>('staging');
  const [heroSeq, setHeroSeq] = useState(0);
  const [installCopied, setInstallCopied] = useState(false);
  const [codeTab, setCodeTab] = useState<'react' | 'cli' | 'vanilla'>('react');
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const installCmd = useMemo(() => getPackageInstallCommand(pm), [pm]);

  const handleCopyInstall = useCallback(async () => {
    const ok = await copyTextToClipboard(installCmd);
    if (ok) {
      setInstallCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setInstallCopied(false), 1500);
    }
  }, [installCmd]);

  const triggerHero = useCallback(() => {
    setHeroEnv((prev) => (prev === 'staging' ? 'production' : 'staging'));
    setHeroSeq((s) => s + 1);
  }, []);

  const handleSelectHeroEffect = useCallback((id: EffectId) => {
    setHeroEffect(id);
    setHeroEnv((prev) => (prev === 'staging' ? 'production' : 'staging'));
    setHeroSeq((s) => s + 1);
  }, []);

  const currentCard = CARD_STATES[heroEnv];
  const activeCatalogItem =
    EFFECTS_CATALOG.find((item) => item.id === heroEffect) ?? EFFECTS_CATALOG[0];

  const cardInner = (
    <>
      <div className="profile-body">
        <div className="card-banner profile-banner">
          <img
            src={currentCard.banner}
            alt=""
            style={{ objectPosition: currentCard.bannerPosition ?? 'center' }}
          />
        </div>

        <div className="profile-avatar-row">
          <div className="profile-avatar-wrap">
            <img
              className="profile-avatar"
              src={currentCard.avatar}
              alt={currentCard.name}
            />
            {currentCard.online ? (
              <span className="profile-online-dot" aria-hidden="true" />
            ) : null}
          </div>
          <span className="profile-badge">{currentCard.badge}</span>
        </div>

        <div className="profile-identity">
          <p className="profile-name">{currentCard.name}</p>
          <p className="profile-handle">{currentCard.handle}</p>
          <p className="profile-bio">{currentCard.bio}</p>
        </div>

        <div className="profile-stats">
          {currentCard.stats.map(([value, label]) => (
            <div className="profile-stat" key={label}>
              <span className="profile-stat-value">{value}</span>
              <span className="profile-stat-label">{label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="dw-cta-wrap">
        <button className="dw-cta" type="button" onClick={triggerHero}>
          <span className="dw-cta-label">{currentCard.cta}</span>
        </button>
      </div>
    </>
  );

  const renderLiveHeroCard = () => {
    const sharedProps = {
      trigger: heroSeq,
      bgColor: '#1b1b1b',
      borderRadius: 26,
      className: 'dw-card',
      contentClassName: 'dw-card-inner is-media',
    };

    switch (heroEffect) {
      case 'mercury':
        return (
          <LiquidMercury key="mercury" {...sharedProps} material="mercury" bleedPx={22}>
            {cardInner}
          </LiquidMercury>
        );
      case 'ember':
        return (
          <EmberBurn key="ember" {...sharedProps} palette="ember" bleedPx={24}>
            {cardInner}
          </EmberBurn>
        );
      case 'dither':
        return (
          <BayerDither key="dither" {...sharedProps} palette="eink" bleedPx={16}>
            {cardInner}
          </BayerDither>
        );
      case 'signal':
        return (
          <SignalLock key="signal" {...sharedProps} palette="phosphor" bleedPx={18}>
            {cardInner}
          </SignalLock>
        );
      case 'prism':
        return (
          <OpticalPrism key="prism" {...sharedProps} glass="crystal" bleedPx={18}>
            {cardInner}
          </OpticalPrism>
        );
      case 'spectral':
        return (
          <SpectralWave key="spectral" {...sharedProps} palette="emerald" bleedPx={18}>
            {cardInner}
          </SpectralWave>
        );
      default:
        return (
          <DotWave
            key="dotwave"
            {...sharedProps}
            palette={heroEnv === 'staging' ? 'warm' : 'prism'}
            bleedPx={18}
          >
            {cardInner}
          </DotWave>
        );
    }
  };

  const integrationCode =
    codeTab === 'react'
      ? STATIC_USAGE_SNIPPETS.dotwave.react
      : codeTab === 'vanilla'
        ? STATIC_USAGE_SNIPPETS.dotwave.vanilla
        : `${getShadcnAddCommand(pm, 'dotwave')}\n\n# Or install the full zero-dependency package\n${installCmd}`;

  const integrationLang =
    codeTab === 'react' ? 'tsx' : codeTab === 'vanilla' ? 'typescript' : 'bash';

  const firstSix = EFFECTS_CATALOG.slice(0, 6);
  const seventh = EFFECTS_CATALOG[6];

  return (
    <div id="top" className="mx-auto w-full max-w-[1280px] px-5 sm:px-8">
      {/* Screen 1: Hero */}
      <section className="hero-enter grid grid-cols-1 items-center gap-10 py-12 lg:min-h-[calc(100svh-3.5rem)] lg:grid-cols-12 lg:gap-12 lg:py-16">
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-4">
            <h1 className="text-[38px] leading-[1.04] sm:text-[52px] lg:text-[58px] font-medium tracking-[-0.04em] text-foreground [text-wrap:balance]">
              WebGL2 transitions for live React DOM.
            </h1>
            <p className="max-w-[46ch] text-[16px] leading-[1.58] text-muted-foreground [text-wrap:pretty]">
              Seven GPU shader and procedural SVG effects that animate state changes on real cards and buttons without DOM snapshots or layout shift.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => onSelectEffect(heroEffect, 'overview')}
              className="press inline-flex h-11 items-center justify-center gap-2 rounded-[6px] bg-action px-5 text-[14.5px] font-medium text-action-foreground hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
            >
              <span>Open playground</span>
              <ArrowRight className="size-4" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={handleCopyInstall}
              aria-label={`Copy ${installCmd}`}
              className="press inline-flex h-11 items-center justify-center gap-2.5 rounded-[6px] border border-border bg-card px-4 font-mono text-[13px] text-foreground/90 hover:border-border-strong hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
            >
              <span className="text-faint select-none">$</span>
              <span>{installCmd}</span>
              <span className="icon-swap shrink-0" aria-hidden="true">
                <Copy
                  data-shown={installCopied ? 'false' : 'true'}
                  className="size-3.5 text-subtle"
                  strokeWidth={1.5}
                />
                <Check
                  data-shown={installCopied ? 'true' : 'false'}
                  className="size-3.5 text-action"
                  strokeWidth={1.75}
                />
              </span>
            </button>
          </div>

          <p className="pt-1 font-mono text-[12.5px] leading-[1.6] text-subtle">
            0 runtime dependencies · 1 shared WebGL2 context · React 18+ and Vanilla TS
          </p>
        </div>

        <div className="lg:col-span-7 flex flex-col gap-3">
          <div
            className="relative isolate flex min-h-[470px] sm:min-h-[510px] items-center justify-center overflow-hidden rounded-[8px] border border-border bg-stage px-4 py-8"
          >
            <div
              aria-hidden="true"
              style={{ background: activeCatalogItem.previewGradient }}
              className="pointer-events-none absolute inset-0 -z-10 opacity-45 transition-all duration-500"
            />
            {renderLiveHeroCard()}
          </div>

          {/* Interactive effect switcher outside the stage */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Preview effect"
              className="flex flex-wrap items-center gap-1.5"
            >
              {EFFECTS_CATALOG.map((item) => {
                const active = item.id === heroEffect;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectHeroEffect(item.id)}
                    className={cn(
                      'press inline-flex h-8 items-center gap-1.5 rounded-[6px] border px-2.5 text-[12.5px] cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
                      active
                        ? 'border-border-strong bg-secondary font-medium text-foreground'
                        : 'border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground'
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: item.dotColor }}
                    />
                    <span>{item.name}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onSelectEffect(heroEffect, 'overview')}
              className="press inline-flex h-8 items-center gap-1 rounded-[6px] px-2 text-[12.5px] font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
            >
              <span>Inspect {activeCatalogItem.name}</span>
              <ArrowUpRight className="size-3.5" strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </section>

      {/* Screen 2: Effects Catalog */}
      <section id="effects" className="border-t border-border py-16 lg:py-24">
        <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <h2 className="text-[28px] leading-[1.12] sm:text-[36px] font-medium tracking-[-0.03em] text-foreground">
              Seven transitions, one React API.
            </h2>
            <p className="max-w-[56ch] text-[15.5px] leading-[1.55] text-muted-foreground">
              Every transition ships as a tree-shakeable ESM subpath and as a copy-paste shadcn registry component.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {firstSix.map((effect) => (
            <button
              key={effect.id}
              type="button"
              onClick={() => onSelectEffect(effect.id, 'overview')}
              className="card-lift group flex flex-col overflow-hidden rounded-[8px] border border-border bg-card text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            >
              <EffectVisualThumb effect={effect} />
              <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12px] text-subtle">
                        {effect.index}
                      </span>
                      <h3 className="text-[16px] font-medium tracking-[-0.015em] text-foreground">
                        {effect.name}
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
            </button>
          ))}

          {/* Seventh effect spans full row cleanly on desktop so no row is half-empty */}
          {seventh ? (
            <button
              type="button"
              onClick={() => onSelectEffect(seventh.id, 'overview')}
              className="card-lift group flex flex-col overflow-hidden rounded-[8px] border border-border bg-card text-left sm:col-span-2 lg:col-span-3 lg:flex-row cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            >
              <div className="lg:w-[320px] lg:shrink-0 lg:border-r lg:border-border [&>div]:lg:h-full [&>div]:lg:border-b-0">
                <EffectVisualThumb effect={seventh} />
              </div>
              <div className="flex flex-1 flex-col justify-between gap-4 p-5 lg:p-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12px] text-subtle">
                        {seventh.index}
                      </span>
                      <h3 className="text-[16px] font-medium tracking-[-0.015em] text-foreground">
                        {seventh.name}
                      </h3>
                    </div>
                    <ArrowUpRight
                      className="size-4 text-subtle transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                      strokeWidth={1.6}
                    />
                  </div>
                  <p className="max-w-[60ch] text-[14.5px] leading-[1.55] text-muted-foreground">
                    {seventh.summary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] text-subtle">
                  <span>{seventh.subpath}</span>
                  <span>{seventh.technique}</span>
                </div>
              </div>
            </button>
          ) : null}
        </div>
      </section>

      {/* Screen 3: Architecture & Integration */}
      <section id="architecture" className="border-t border-border py-16 lg:py-24">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2">
              <h2 className="text-[28px] leading-[1.12] sm:text-[36px] font-medium tracking-[-0.03em] text-foreground">
                Built for production DOM trees.
              </h2>
              <p className="text-[15.5px] leading-[1.55] text-muted-foreground">
                Designed around real layout constraints rather than static canvas demos.
              </p>
            </div>

            <div className="divide-y divide-border border-y border-border">
              {ARCHITECTURE_ROWS.map((row) => (
                <div key={row.title} className="py-4">
                  <h3 className="text-[15px] font-medium text-foreground">
                    {row.title}
                  </h3>
                  <p className="mt-1 text-[14px] leading-[1.55] text-muted-foreground">
                    {row.body}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center">
            <CodeBlock
              code={integrationCode}
              lang={integrationLang}
              filename={
                codeTab === 'react'
                  ? 'EnvironmentCard.tsx'
                  : codeTab === 'vanilla'
                    ? 'transition.ts'
                    : 'terminal'
              }
              headerRight={
                <div className="flex items-center gap-2">
                  {codeTab === 'cli' ? (
                    <SegmentedControl
                      ariaLabel="Package manager"
                      value={pm}
                      onChange={onPmChange}
                      options={[
                        { value: 'pnpm', label: 'pnpm' },
                        { value: 'npm', label: 'npm' },
                        { value: 'bun', label: 'bun' },
                        { value: 'yarn', label: 'yarn' },
                      ]}
                    />
                  ) : null}
                  <SegmentedControl
                    ariaLabel="Integration format"
                    value={codeTab}
                    onChange={setCodeTab}
                    options={[
                      { value: 'react', label: 'React' },
                      { value: 'cli', label: 'shadcn CLI' },
                      { value: 'vanilla', label: 'Vanilla TS' },
                    ]}
                  />
                </div>
              }
            />
          </div>
        </div>
      </section>

      {/* Closing Footer */}
      <footer className="border-t border-border py-14 lg:py-20">
        <div className="flex flex-col gap-6 pb-12 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <h2 className="text-[28px] leading-[1.12] sm:text-[36px] font-medium tracking-[-0.03em] text-foreground">
              Ship the first transition in one command.
            </h2>
            <p className="text-[15px] leading-[1.55] text-muted-foreground">
              Tune uniforms live in the playground and copy the React or Vanilla TypeScript snippet.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectEffect('dotwave', 'overview')}
              className="press inline-flex h-11 items-center gap-2 rounded-[6px] bg-action px-5 text-[14.5px] font-medium text-action-foreground hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
            >
              <span>Open playground</span>
              <ArrowRight className="size-4" strokeWidth={1.75} />
            </button>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="press inline-flex h-11 items-center gap-2 rounded-[6px] border border-border bg-card px-4 text-[14px] font-medium text-foreground hover:border-border-strong hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            >
              <span>View on GitHub</span>
              <ArrowUpRight className="size-4 text-subtle" strokeWidth={1.6} />
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-[13px] text-subtle">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 font-mono text-foreground">
              <BrandMark className="size-3.5 text-foreground" />
              <span>dentry/lab</span>
            </span>
            <span>·</span>
            <span>
              MIT License · {NPM_PACKAGE} v{version}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a
              href={NPM_URL}
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-foreground"
            >
              npm
            </a>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-foreground"
            >
              GitHub
            </a>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-foreground"
            >
              llms.txt
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
