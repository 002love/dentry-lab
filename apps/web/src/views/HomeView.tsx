import { ArrowRight, ArrowUpRight, Check, Copy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EffectId } from '@/cardStates';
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
import { EffectShowcaseCard } from '@/components/EffectShowcaseCard';
import { HeroShowcase, type HeroScenarioId } from '@/components/HeroShowcase';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EFFECTS_CATALOG } from '@/lib/effectsCatalog';
import docsContent from '@/lib/docs-content.json';
import { useLabVersion } from '@/lib/useLabVersion';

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
    body: 'Import only the transition you ship from @dentryrocks/lab/spectral through ./signal with sideEffects disabled.',
  },
  {
    title: 'Reduced motion and recovery',
    body: 'Honors prefers-reduced-motion, pauses offscreen or hidden tabs, and falls back when WebGL2 is unavailable.',
  },
];

export function HomeView({ pm, onPmChange, onSelectEffect }: HomeViewProps) {
  const version = useLabVersion();
  const [heroEffect, setHeroEffect] = useState<HeroScenarioId>('spectral');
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

  const activeCatalogItem =
    EFFECTS_CATALOG.find((item) => item.id === heroEffect) ?? EFFECTS_CATALOG[0];

  const activeSnippet = STATIC_USAGE_SNIPPETS[activeCatalogItem.registrySlug];
  const integrationCode =
    codeTab === 'react'
      ? activeSnippet.react
      : codeTab === 'vanilla'
        ? activeSnippet.vanilla
        : `${getShadcnAddCommand(pm, activeCatalogItem.registrySlug)}\n\n# Or install the full zero-dependency package\n${installCmd}`;

  const integrationLang =
    codeTab === 'react' ? 'tsx' : codeTab === 'vanilla' ? 'typescript' : 'bash';

  const [featuredEffect, ...restEffects] = EFFECTS_CATALOG;

  return (
    <div id="top" className="mx-auto w-full max-w-[1280px] px-5 sm:px-8">
      {/* Screen 1: Centered Editorial Hero + Wide Live Interactive Showcase */}
      <section className="hero-enter flex flex-col items-center pt-10 pb-16 sm:pt-14 sm:pb-20 lg:pt-16 lg:pb-24">
        <div className="mx-auto flex max-w-[760px] flex-col items-center space-y-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-[6px] border border-border bg-card px-2.5 py-1 font-mono text-[12px] text-muted-foreground">
            <BrandMark className="size-3.5 text-foreground" />
            <span>dentry/lab</span>
          </div>

          <div className="space-y-4">
            <h1 className="text-[40px] leading-[1.02] sm:text-[54px] lg:text-[64px] font-medium tracking-[-0.045em] text-foreground [text-wrap:balance]">
              WebGL2 transitions for live React DOM.
            </h1>
            <p className="mx-auto max-w-[54ch] text-[16px] leading-[1.58] text-muted-foreground sm:text-[17.5px] [text-wrap:pretty]">
              Seven GPU shader and procedural SVG effects that animate state changes on real cards and buttons without DOM snapshots or layout shift.
            </p>
          </div>

          <div className="flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
            <button
              type="button"
              onClick={() => onSelectEffect(heroEffect, 'overview')}
              className="press inline-flex h-11 w-full items-center justify-center gap-2 rounded-[6px] bg-action px-5 text-[14.5px] font-medium text-action-foreground hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 sm:w-auto cursor-pointer"
            >
              <span>Open playground</span>
              <ArrowRight className="size-4" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={handleCopyInstall}
              aria-label={`Copy ${installCmd}`}
              className="press inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[6px] border border-border bg-card px-4 font-mono text-[13px] text-foreground/90 hover:border-border-strong hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 sm:w-auto cursor-pointer"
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

          <p className="font-mono text-[12px] leading-[1.6] text-subtle">
            0 runtime dependencies · 1 shared WebGL2 context · React 18+ and Vanilla TS
          </p>
        </div>

        <div className="mt-10 w-full sm:mt-12">
          <HeroShowcase
            activeEffect={heroEffect}
            onChangeEffect={setHeroEffect}
            onInspectEffect={(id) => onSelectEffect(id, 'overview')}
          />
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
              Every card below runs its real WebGL2 shader on live DOM nodes via one shared GPU context.
            </p>
          </div>
          <p className="font-mono text-[12px] text-subtle">
            Hover to trigger · Click to inspect
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {featuredEffect ? (
            <EffectShowcaseCard
              effect={featuredEffect}
              featured
              onSelect={onSelectEffect}
            />
          ) : null}

          {restEffects.map((effect) => (
            <EffectShowcaseCard
              key={effect.id}
              effect={effect}
              onSelect={onSelectEffect}
            />
          ))}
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
                  ? activeSnippet.reactFilename
                  : codeTab === 'vanilla'
                    ? activeSnippet.vanillaFilename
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

      {/* Screen 4: Documentation, Limits & FAQ */}
      <section id="faq" className="border-t border-border py-16 lg:py-24">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-8">
            <div className="space-y-2.5">
              <h2 className="text-[28px] leading-[1.12] sm:text-[36px] font-medium tracking-[-0.03em] text-foreground">
                {docsContent.overview.heading}
              </h2>
              {docsContent.overview.paragraphs.map((paragraph, idx) => (
                <p key={idx} className="text-[14.5px] leading-[1.6] text-muted-foreground">
                  {paragraph}
                </p>
              ))}
            </div>

            <div className="space-y-3">
              <h3 className="text-[15px] font-medium text-foreground">Input &amp; Output Formats</h3>
              <dl className="divide-y divide-border border-y border-border">
                {docsContent.formats.map((item) => (
                  <div key={item.label} className="py-3 space-y-1">
                    <dt className="font-mono text-[12.5px] text-foreground">{item.label}</dt>
                    <dd className="text-[13.5px] leading-[1.55] text-muted-foreground">
                      {item.detail}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="space-y-3">
              <h3 className="text-[15px] font-medium text-foreground">Limits &amp; Constraints</h3>
              <ul className="list-disc pl-5 space-y-2 text-[13.5px] leading-[1.55] text-muted-foreground">
                {docsContent.limitations.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-[15px] font-medium text-foreground">Effect Reference Pages</h3>
              <ul className="flex flex-wrap gap-2">
                {docsContent.effects.map((effect) => (
                  <li key={effect.id}>
                    <a
                      href={`/effects/${effect.id}/`}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectEffect(effect.id as EffectId, 'overview');
                      }}
                      className="inline-flex items-center rounded-[6px] border border-border bg-card px-2.5 py-1 font-mono text-[12px] text-muted-foreground hover:border-border-strong hover:text-foreground transition-colors"
                    >
                      {effect.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-[22px] leading-[1.2] font-medium tracking-[-0.02em] text-foreground">
              Frequently Asked Questions
            </h2>
            <div className="divide-y divide-border border-y border-border">
              {docsContent.faq.map((item) => (
                <div key={item.question} className="py-4 space-y-1.5">
                  <h3 className="text-[15px] font-medium text-foreground">{item.question}</h3>
                  <p className="text-[14px] leading-[1.6] text-muted-foreground">{item.answer}</p>
                </div>
              ))}
            </div>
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
              onClick={() => onSelectEffect('spectral', 'overview')}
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
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-foreground"
            >
              sitemap.xml
            </a>
            <a
              href="https://dentry.rocks/"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-foreground"
            >
              dentry.rocks
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
