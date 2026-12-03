import type { DotWavePresetName } from '@dentry/lab';
import {
  BookOpen,
  Code2,
  ExternalLink,
  Layers,
  Play,
  Search,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { GITHUB_URL } from '@/codeGen';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

interface CommandSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (sectionId: string) => void;
  onOpenCodeTab: () => void;
  onApplyPreset: (preset: DotWavePresetName) => void;
}

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  icon: typeof Sparkles;
  action: () => void;
}

export function CommandSearch({
  open,
  onOpenChange,
  onNavigate,
  onOpenCodeTab,
  onApplyPreset,
}: CommandSearchProps) {
  const [query, setQuery] = useState('');

  const items = useMemo<CommandItem[]>(
    () => [
      {
        id: 'nav-overview',
        group: 'Navigation',
        label: 'DotWave — Overview',
        hint: 'Jump to top',
        icon: Sparkles,
        action: () => onNavigate('overview'),
      },
      {
        id: 'nav-playground',
        group: 'Navigation',
        label: 'Interactive Studio Playground',
        hint: 'Live preview & props',
        icon: Layers,
        action: () => onNavigate('playground'),
      },
      {
        id: 'nav-code',
        group: 'Navigation',
        label: 'View Generated Code (React / Vanilla)',
        hint: 'Shiki highlighted',
        icon: Code2,
        action: () => {
          onOpenCodeTab();
          onNavigate('playground');
        },
      },
      {
        id: 'nav-install',
        group: 'Navigation',
        label: 'Installation & shadcn Registry CLI',
        hint: 'npx shadcn add ...',
        icon: Terminal,
        action: () => onNavigate('installation'),
      },
      {
        id: 'nav-api',
        group: 'Navigation',
        label: 'API & Props Reference',
        hint: 'All 14 props',
        icon: BookOpen,
        action: () => onNavigate('api-reference'),
      },
      {
        id: 'preset-solar',
        group: 'DotWave Presets',
        label: 'Apply Preset: Solar Wave',
        hint: 'warm · wave · bottom',
        icon: Play,
        action: () => onApplyPreset('solarWave'),
      },
      {
        id: 'preset-prism',
        group: 'DotWave Presets',
        label: 'Apply Preset: Prism Dissolve',
        hint: 'prism · dissolve · bottom',
        icon: Play,
        action: () => onApplyPreset('prismDissolve'),
      },
      {
        id: 'preset-aurora',
        group: 'DotWave Presets',
        label: 'Apply Preset: Aurora Burst',
        hint: 'aurora · wave · center',
        icon: Play,
        action: () => onApplyPreset('auroraBurst'),
      },
      {
        id: 'preset-mono',
        group: 'DotWave Presets',
        label: 'Apply Preset: Mono Minimal',
        hint: 'mono · wave · top',
        icon: Play,
        action: () => onApplyPreset('monoMinimal'),
      },
      {
        id: 'ext-github',
        group: 'Links',
        label: 'Open GitHub Repository',
        hint: '002love/dentry-lab',
        icon: ExternalLink,
        action: () => window.open(GITHUB_URL, '_blank', 'noopener,noreferrer'),
      },
    ],
    [onNavigate, onOpenCodeTab, onApplyPreset]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="overflow-hidden p-0">
        <DialogTitle className="sr-only">Search lab.dentry.rocks</DialogTitle>
        <DialogDescription className="sr-only">
          Jump to sections, presets, or generated code snippets.
        </DialogDescription>

        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-3">
          <Search className="size-4 text-muted-foreground" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search effects, presets, docs..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No matching items.
            </p>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.action();
                      onOpenChange(false);
                      setQuery('');
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-foreground transition-colors hover:bg-secondary/80 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="size-3.5 text-muted-foreground" />
                      <span>{item.label}</span>
                    </span>
                    <span className="font-mono text-[10.5px] text-muted-foreground">
                      {item.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
