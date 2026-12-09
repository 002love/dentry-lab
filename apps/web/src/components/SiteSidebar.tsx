import { Search, X } from 'lucide-react';
import type { EffectId } from '@/cardStates';
import { BrandMark } from '@/components/BrandMark';
import { cn } from '@/lib/utils';

interface SidebarProps {
  activeEffect: EffectId;
  activeSection: string;
  onSelectEffect: (effectId: EffectId, sectionId?: string) => void;
  onOpenSearch: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface EffectEntry {
  id: EffectId;
  name: string;
  anchors: ReadonlyArray<{ id: string; label: string }>;
}

const EFFECTS: readonly EffectEntry[] = [
  {
    id: 'dotwave',
    name: 'DotWave',
    anchors: [
      { id: 'playground', label: 'Playground' },
      { id: 'installation', label: 'Installation' },
      { id: 'usage', label: 'Usage' },
      { id: 'api-reference', label: 'API Reference' },
    ],
  },
  {
    id: 'mercury',
    name: 'Liquid Mercury',
    anchors: [
      { id: 'playground', label: 'Playground' },
      { id: 'installation', label: 'Installation' },
      { id: 'usage', label: 'Usage' },
      { id: 'api-reference', label: 'API Reference' },
    ],
  },
  {
    id: 'ember',
    name: 'Ember Burn',
    anchors: [
      { id: 'playground', label: 'Playground' },
      { id: 'installation', label: 'Installation' },
      { id: 'usage', label: 'Usage' },
      { id: 'api-reference', label: 'API Reference' },
    ],
  },
  {
    id: 'dither',
    name: 'Bayer Dither',
    anchors: [
      { id: 'playground', label: 'Playground' },
      { id: 'installation', label: 'Installation' },
      { id: 'usage', label: 'Usage' },
      { id: 'api-reference', label: 'API Reference' },
    ],
  },
  {
    id: 'signal',
    name: 'Signal Lock',
    anchors: [
      { id: 'playground', label: 'Playground' },
      { id: 'installation', label: 'Installation' },
      { id: 'usage', label: 'Usage' },
      { id: 'api-reference', label: 'API Reference' },
    ],
  },
  {
    id: 'prism',
    name: 'Optical Prism',
    anchors: [
      { id: 'playground', label: 'Playground' },
      { id: 'installation', label: 'Installation' },
      { id: 'usage', label: 'Usage' },
      { id: 'api-reference', label: 'API Reference' },
    ],
  },
  {
    id: 'spectral',
    name: 'Spectral Wave',
    anchors: [
      { id: 'playground', label: 'Playground' },
      { id: 'installation', label: 'Installation' },
      { id: 'usage', label: 'Usage' },
      { id: 'api-reference', label: 'API Reference' },
    ],
  },
];

function SidebarNav({
  activeEffect,
  activeSection,
  onSelectEffect,
}: {
  activeEffect: EffectId;
  activeSection: string;
  onSelectEffect: (effectId: EffectId, sectionId?: string) => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <nav
        aria-label="Effects navigation"
        className="flex-1 overflow-y-auto px-3 py-5"
      >
        <p className="mb-2 px-2 text-[12px] font-normal text-subtle">
          Effects
        </p>

        <div className="space-y-1.5">
          {EFFECTS.map((effect) => {
            const isCurrentEffect = activeEffect === effect.id;
            const isOverview = isCurrentEffect && activeSection === 'overview';
            return (
              <div key={effect.id} className="space-y-0.5">
                <a
                  href={`?effect=${effect.id}#overview`}
                  data-effect-nav={effect.id}
                  aria-current={isOverview ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectEffect(effect.id, 'overview');
                  }}
                  className={cn(
                    'relative flex h-8 items-center rounded-md px-2 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1',
                    isOverview
                      ? 'bg-secondary text-foreground'
                      : isCurrentEffect
                        ? 'text-foreground hover:bg-secondary/60'
                        : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                  )}
                >
                  {isOverview ? (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-foreground"
                    />
                  ) : null}
                  <span className="pl-1">{effect.name}</span>
                </a>

                {isCurrentEffect ? (
                  <div className="ml-2.5 border-l border-border pt-0.5 pb-1 space-y-0.5">
                    {effect.anchors.map((anchor) => {
                      const isActive = activeSection === anchor.id;
                      return (
                        <a
                          key={anchor.id}
                          href={`#${anchor.id}`}
                          aria-current={isActive ? 'location' : undefined}
                          onClick={(e) => {
                            e.preventDefault();
                            onSelectEffect(effect.id, anchor.id);
                          }}
                          className={cn(
                            'relative flex h-7 items-center pl-3.5 pr-2 text-[13px] font-normal transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1 rounded-r-md',
                            isActive
                              ? 'text-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {isActive ? (
                            <span
                              aria-hidden="true"
                              className="absolute -left-[1px] top-1.5 bottom-1.5 w-[2px] rounded-full bg-foreground"
                            />
                          ) : null}
                          <span>{anchor.label}</span>
                        </a>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <p className="mt-4 px-2 text-[12px] text-subtle">
          More effects in progress
        </p>
      </nav>

      <div className="border-t border-border px-4 py-3 text-[12px] text-subtle">
        <span className="font-mono">@dentryrocks/lab</span>
      </div>
    </div>
  );
}

export function SiteSidebar({
  activeEffect,
  activeSection,
  onSelectEffect,
  onOpenSearch,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  return (
    <>
      <aside
        aria-label="Lab navigation"
        className="hidden lg:block lg:w-[216px] lg:shrink-0 border-r border-border bg-background"
      >
        <div className="sticky top-12 h-[calc(100dvh-3rem)]">
          <SidebarNav
            activeEffect={activeEffect}
            activeSection={activeSection}
            onSelectEffect={onSelectEffect}
          />
        </div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-10 flex w-[268px] flex-col border-r border-border bg-background">
            <div className="flex h-12 items-center justify-between border-b border-border px-4">
              <div className="inline-flex items-center gap-2">
                <BrandMark className="size-3.5 text-foreground" />
                <span className="font-mono text-[13px] font-medium tracking-[-0.02em] text-foreground">
                  dentry<span className="text-subtle">/</span>lab
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation"
                className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
              >
                <X className="size-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="border-b border-border p-3">
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenSearch();
                }}
                className="flex h-9 w-full items-center gap-2 rounded-md border border-border bg-card px-3 text-[13px] text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
              >
                <Search className="size-3.5" strokeWidth={1.5} />
                <span>Search effects, presets...</span>
              </button>
            </div>

            <div className="min-h-0 flex-1">
              <SidebarNav
                activeEffect={activeEffect}
                activeSection={activeSection}
                onSelectEffect={(effectId, sectionId) => {
                  onSelectEffect(effectId, sectionId);
                  onCloseMobile();
                }}
              />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
