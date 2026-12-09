import { ArrowLeft, Search, X } from 'lucide-react';
import type { EffectId } from '@/cardStates';
import { BrandMark } from '@/components/BrandMark';
import { EFFECTS_CATALOG } from '@/lib/effectsCatalog';
import { cn } from '@/lib/utils';

interface SidebarProps {
  activeEffect: EffectId;
  activeSection: string;
  onNavigateHome: () => void;
  onSelectEffect: (effectId: EffectId, sectionId?: string) => void;
  onOpenSearch: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PAGE_ANCHORS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'playground', label: 'Playground' },
  { id: 'installation', label: 'Installation' },
  { id: 'usage', label: 'Usage' },
  { id: 'api-reference', label: 'API Reference' },
];

function SidebarContent({
  activeEffect,
  activeSection,
  onNavigateHome,
  onSelectEffect,
}: {
  activeEffect: EffectId;
  activeSection: string;
  onNavigateHome: () => void;
  onSelectEffect: (effectId: EffectId, sectionId?: string) => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <nav aria-label="Effects navigation" className="flex-1 overflow-y-auto py-6 pr-5">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome();
          }}
          className="mb-5 inline-flex h-8 w-full items-center gap-2 rounded-[6px] px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1"
        >
          <ArrowLeft className="size-3.5 text-subtle" strokeWidth={1.6} />
          <span>Overview</span>
        </a>

        <p className="mb-2 px-2.5 text-[12px] font-medium text-subtle">
          Effects
        </p>

        <div className="space-y-0.5">
          {EFFECTS_CATALOG.map((effect) => {
            const isActive = activeEffect === effect.id;
            return (
              <a
                key={effect.id}
                href={`?effect=${effect.id}`}
                data-effect-nav={effect.id}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectEffect(effect.id, 'overview');
                }}
                className={cn(
                  'relative flex h-9 items-center justify-between rounded-[6px] px-2.5 text-[13.5px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1',
                  isActive
                    ? 'bg-secondary font-medium text-foreground'
                    : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                )}
              >
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-action"
                  />
                ) : null}
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: effect.dotColor, opacity: isActive ? 1 : 0.55 }}
                  />
                  <span className="truncate">{effect.name}</span>
                </span>
                <span
                  className={cn(
                    'font-mono text-[11px] tabular-nums',
                    isActive ? 'text-muted-foreground' : 'text-faint'
                  )}
                >
                  {effect.index}
                </span>
              </a>
            );
          })}
        </div>

        <div className="mt-7 border-t border-border pt-5">
          <p className="mb-2 px-2.5 text-[12px] font-medium text-subtle">
            On this page
          </p>
          <div className="space-y-0.5">
            {PAGE_ANCHORS.map((anchor) => {
              const isCurrent =
                activeSection === anchor.id ||
                (anchor.id === 'playground' && activeSection === 'overview');
              return (
                <a
                  key={anchor.id}
                  href={`#${anchor.id}`}
                  aria-current={isCurrent ? 'location' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectEffect(activeEffect, anchor.id);
                  }}
                  className={cn(
                    'flex h-8 items-center rounded-[6px] px-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1',
                    isCurrent
                      ? 'text-foreground font-medium'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {anchor.label}
                </a>
              );
            })}
          </div>
        </div>
      </nav>
    </div>
  );
}

export function SiteSidebar({
  activeEffect,
  activeSection,
  onNavigateHome,
  onSelectEffect,
  onOpenSearch,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  return (
    <>
      <aside
        aria-label="Lab navigation"
        className="hidden lg:block lg:w-[224px] lg:shrink-0 border-r border-border"
      >
        <div className="sticky top-14 h-[calc(100dvh-3.5rem)]">
          <SidebarContent
            activeEffect={activeEffect}
            activeSection={activeSection}
            onNavigateHome={onNavigateHome}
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
          <aside className="fixed inset-y-0 left-0 z-10 flex w-[280px] flex-col border-r border-border bg-background">
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateHome();
                  onCloseMobile();
                }}
                className="inline-flex items-center gap-2 text-foreground no-underline"
              >
                <BrandMark className="size-4 text-foreground" />
                <span className="font-mono text-[14px] font-medium tracking-[-0.02em]">
                  dentry<span className="text-subtle">/</span>lab
                </span>
              </a>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation"
                className="inline-flex size-10 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
              >
                <X className="size-4" strokeWidth={1.6} />
              </button>
            </div>

            <div className="border-b border-border p-3">
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenSearch();
                }}
                className="flex h-10 w-full items-center gap-2 rounded-[6px] border border-border bg-card px-3 text-[13px] text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
              >
                <Search className="size-3.5" strokeWidth={1.5} />
                <span>Search effects and presets</span>
              </button>
            </div>

            <div className="min-h-0 flex-1 pl-3">
              <SidebarContent
                activeEffect={activeEffect}
                activeSection={activeSection}
                onNavigateHome={() => {
                  onNavigateHome();
                  onCloseMobile();
                }}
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
