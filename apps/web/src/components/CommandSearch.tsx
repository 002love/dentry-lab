import type { DotWavePresetName } from '@dentry/lab';
import { ArrowUpRight, Code2, Layers, Play, Search, Terminal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  DOTWAVE_API_PROPS,
  GITHUB_REPO,
  GITHUB_URL,
  getShadcnAddCommand,
  type PackageManager,
} from '@/codeGen';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface CommandSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (sectionId: string) => void;
  onOpenCodeTab: () => void;
  onApplyPreset: (preset: DotWavePresetName) => void;
  pm: PackageManager;
}

interface CommandItem {
  id: string;
  group: 'Navigation' | 'Presets' | 'Links';
  label: string;
  hint: string;
  icon: typeof Layers;
  action: () => void;
}

export function CommandSearch({
  open,
  onOpenChange,
  onNavigate,
  onOpenCodeTab,
  onApplyPreset,
  pm,
}: CommandSearchProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const items = useMemo<CommandItem[]>(
    () => [
      {
        id: 'nav-overview',
        group: 'Navigation',
        label: 'DotWave overview',
        hint: '#overview',
        icon: Layers,
        action: () => onNavigate('overview'),
      },
      {
        id: 'nav-playground',
        group: 'Navigation',
        label: 'Playground',
        hint: 'Live preview',
        icon: Play,
        action: () => onNavigate('playground'),
      },
      {
        id: 'nav-code',
        group: 'Navigation',
        label: 'View generated code',
        hint: 'React · Vanilla',
        icon: Code2,
        action: () => {
          onOpenCodeTab();
          onNavigate('playground');
        },
      },
      {
        id: 'nav-install',
        group: 'Navigation',
        label: 'Installation',
        hint: getShadcnAddCommand(pm).split(' ').slice(0, 3).join(' '),
        icon: Terminal,
        action: () => onNavigate('installation'),
      },
      {
        id: 'nav-api',
        group: 'Navigation',
        label: 'API Reference',
        hint: `${DOTWAVE_API_PROPS.length} props`,
        icon: Code2,
        action: () => onNavigate('api-reference'),
      },
      {
        id: 'preset-solar',
        group: 'Presets',
        label: 'Solar Wave',
        hint: '1 · warm · wave',
        icon: Play,
        action: () => onApplyPreset('solarWave'),
      },
      {
        id: 'preset-prism',
        group: 'Presets',
        label: 'Prism Dissolve',
        hint: '2 · prism · dissolve',
        icon: Play,
        action: () => onApplyPreset('prismDissolve'),
      },
      {
        id: 'preset-aurora',
        group: 'Presets',
        label: 'Aurora Burst',
        hint: '3 · aurora · center',
        icon: Play,
        action: () => onApplyPreset('auroraBurst'),
      },
      {
        id: 'preset-mono',
        group: 'Presets',
        label: 'Mono Minimal',
        hint: '4 · mono · top',
        icon: Play,
        action: () => onApplyPreset('monoMinimal'),
      },
      {
        id: 'ext-github',
        group: 'Links',
        label: 'GitHub repository',
        hint: GITHUB_REPO,
        icon: ArrowUpRight,
        action: () => window.open(GITHUB_URL, '_blank', 'noopener,noreferrer'),
      },
    ],
    [onNavigate, onOpenCodeTab, onApplyPreset, pm]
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

  const grouped = useMemo(() => {
    const groups: Array<{ name: string; items: Array<CommandItem & { flatIndex: number }> }> = [];
    let flatIndex = 0;
    for (const item of filtered) {
      let group = groups.find((g) => g.name === item.group);
      if (!group) {
        group = { name: item.group, items: [] };
        groups.push(group);
      }
      group.items.push({ ...item, flatIndex });
      flatIndex++;
    }
    return groups;
  }, [filtered]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery('');
      setSelectedIndex(0);
    }
    onOpenChange(nextOpen);
  };

  const executeItem = (item: CommandItem) => {
    item.action();
    handleOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent hideClose className="overflow-hidden p-0">
        <DialogTitle className="sr-only">Search lab.dentry.rocks</DialogTitle>
        <DialogDescription className="sr-only">
          Jump to sections, apply presets, or view generated code.
        </DialogDescription>

        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="size-4 text-subtle shrink-0" strokeWidth={1.5} />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) =>
                  filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
                );
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                executeItem(filtered[selectedIndex]);
              }
            }}
            placeholder="Search sections, presets..."
            className="w-full bg-transparent text-[14px] text-foreground placeholder:text-subtle focus:outline-none"
          />
          <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] text-subtle">
            Esc
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {grouped.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-subtle">
              No matching commands.
            </p>
          ) : (
            <div className="space-y-3">
              {grouped.map((group) => (
                <div key={group.name}>
                  <p className="px-2.5 pb-1 text-[12px] text-subtle">
                    {group.name}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isSelected = item.flatIndex === selectedIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(item.flatIndex)}
                          onClick={() => executeItem(item)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-[13px] transition-colors cursor-pointer',
                            isSelected
                              ? 'bg-accent text-foreground'
                              : 'text-foreground/85 hover:bg-secondary'
                          )}
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            <Icon
                              className="size-3.5 shrink-0 text-subtle"
                              strokeWidth={1.5}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="ml-3 shrink-0 font-mono text-[12px] text-subtle">
                            {item.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
