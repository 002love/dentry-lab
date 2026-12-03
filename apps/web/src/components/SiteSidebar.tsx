import { BookOpen, Code2, Cpu, Layers, Sparkles, Terminal, X } from 'lucide-react';
import { GITHUB_URL } from '@/codeGen';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

interface SidebarProps {
  activeSection: string;
  onNavigate: (sectionId: string) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const DOC_LINKS = [
  { id: 'overview', label: 'Overview', icon: Sparkles },
  { id: 'playground', label: 'Playground', icon: Layers },
  { id: 'installation', label: 'Installation', icon: Terminal },
  { id: 'api-reference', label: 'API Reference', icon: BookOpen },
] as const;

const UPCOMING_EFFECTS = [
  { index: '02', name: 'Prism Glass', tag: 'Soon' },
  { index: '03', name: 'Liquid Mask', tag: 'Soon' },
  { index: '04', name: 'Chromatic Morph', tag: 'Soon' },
] as const;

function SidebarContent({
  activeSection,
  onNavigate,
  onCloseMobile,
}: Omit<SidebarProps, 'mobileOpen'>) {
  return (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between border-b border-border px-4">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('overview');
          }}
          className="flex items-center gap-2.5 text-foreground no-underline"
        >
          <span className="flex size-6 items-center justify-center rounded-md border border-white/15 bg-zinc-900 shadow-inner">
            <span className="size-2 rounded-full bg-zinc-100 shadow-[0_0_10px_rgba(255,255,255,0.65)]" />
          </span>
          <div className="flex flex-col leading-none">
            <span className="font-mono text-[12.5px] font-semibold tracking-tight text-zinc-100">
              dentry/lab
            </span>
            <span className="mt-0.5 text-[10px] text-muted-foreground">
              UI Shader Primitives
            </span>
          </div>
        </a>

        <div className="flex items-center gap-1.5">
          <Badge variant="muted" className="font-mono text-[10px] px-1.5 py-0">
            v0.1
          </Badge>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="size-7 lg:hidden"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* Scrollable nav sections */}
      <nav
        aria-label="Primary sidebar navigation"
        className="flex-1 space-y-6 overflow-y-auto px-3 py-5"
      >
        <div>
          <p className="mb-2 px-2.5 font-mono text-[10.5px] font-medium uppercase tracking-wider text-zinc-500">
            On This Page
          </p>
          <div className="space-y-0.5">
            {DOC_LINKS.map(({ id, label, icon: Icon }) => {
              const isActive = activeSection === id;
              return (
                <a
                  key={id}
                  href={`#${id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(id);
                  }}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors',
                    isActive
                      ? 'bg-secondary/90 font-medium text-foreground'
                      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                  )}
                >
                  <Icon className="size-3.5 shrink-0 opacity-75" />
                  <span>{label}</span>
                </a>
              );
            })}
          </div>
        </div>

        <Separator />

        <div>
          <div className="mb-2 flex items-center justify-between px-2.5">
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-wider text-zinc-500">
              Transitions
            </p>
            <span className="font-mono text-[10px] text-zinc-500">1 live</span>
          </div>

          <div className="space-y-1">
            <a
              href="#overview"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('overview');
              }}
              aria-current="page"
              className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-secondary/80 px-2.5 py-2 text-[13px] font-medium text-foreground shadow-xs"
            >
              <span className="inline-flex items-center gap-2">
                <span className="font-mono text-[10.5px] text-zinc-400">01</span>
                <span>DotWave</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[9.5px] text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                Live
              </span>
            </a>

            {UPCOMING_EFFECTS.map((item) => (
              <div
                key={item.index}
                className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] text-zinc-500 select-none"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="font-mono text-[10.5px] text-zinc-600">
                    {item.index}
                  </span>
                  <span>{item.name}</span>
                </span>
                <span className="rounded border border-white/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-600">
                  {item.tag}
                </span>
              </div>
            ))}
          </div>
        </div>
      </nav>

      {/* Bottom package status card */}
      <div className="border-t border-border p-3">
        <div className="rounded-xl border border-border bg-card/90 p-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-medium text-zinc-200">
              <Cpu className="size-3.5 text-zinc-400" />
              @dentry/lab
            </span>
            <Badge variant="accent" className="px-1.5 py-0 font-mono text-[9.5px]">
              0 deps
            </Badge>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
            Framework-agnostic WebGL2 + SVG core with optional React wrapper.
          </p>
          <div className="mt-2.5 flex items-center justify-between font-mono text-[10.5px] text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Code2 className="size-3" />
              MIT License
            </span>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="text-zinc-300 underline-offset-4 hover:text-white hover:underline"
            >
              Source ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SiteSidebar({
  activeSection,
  onNavigate,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  return (
    <>
      {/* Desktop sticky sidebar */}
      <aside
        aria-label="Lab sidebar"
        className="hidden lg:block lg:w-64 lg:shrink-0 border-r border-border bg-[#0b0b0e]"
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent
            activeSection={activeSection}
            onNavigate={onNavigate}
            onCloseMobile={onCloseMobile}
          />
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 z-10 w-72 border-r border-border bg-[#0b0b0e] shadow-2xl">
            <SidebarContent
              activeSection={activeSection}
              onNavigate={(sectionId) => {
                onNavigate(sectionId);
                onCloseMobile();
              }}
              onCloseMobile={onCloseMobile}
            />
          </aside>
        </div>
      ) : null}
    </>
  );
}
