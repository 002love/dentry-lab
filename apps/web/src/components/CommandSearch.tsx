import type {
  BayerDitherPresetName,
  DotWavePresetName,
  EmberBurnPresetName,
  LiquidMercuryPresetName,
  OpticalPrismPresetName,
  SignalLockPresetName,
  SpectralWavePresetName,
} from '@dentryrocks/lab';
import {
  ArrowUpRight,
  BookOpen,
  Code2,
  CornerDownLeft,
  Home,
  Play,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { EffectId } from '@/cardStates';
import {
  DITHER_API_PROPS,
  DOTWAVE_API_PROPS,
  EMBER_API_PROPS,
  GITHUB_REPO,
  GITHUB_URL,
  MERCURY_API_PROPS,
  PRISM_API_PROPS,
  SIGNAL_API_PROPS,
  SPECTRAL_API_PROPS,
  getShadcnAddCommand,
  type PackageManager,
} from '@/codeGen';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { EFFECTS_CATALOG } from '@/lib/effectsCatalog';
import { cn } from '@/lib/utils';

interface CommandSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeEffect: EffectId;
  onNavigateHome: () => void;
  onSelectEffect: (effectId: EffectId, sectionId?: string) => void;
  onOpenCodeTab: () => void;
  onApplyDotWavePreset: (preset: DotWavePresetName) => void;
  onApplyMercuryPreset: (preset: LiquidMercuryPresetName) => void;
  onApplyEmberPreset: (preset: EmberBurnPresetName) => void;
  onApplyDitherPreset: (preset: BayerDitherPresetName) => void;
  onApplySignalPreset: (preset: SignalLockPresetName) => void;
  onApplyPrismPreset: (preset: OpticalPrismPresetName) => void;
  onApplySpectralPreset: (preset: SpectralWavePresetName) => void;
  pm: PackageManager;
}

type CommandGroup = 'Effects' | 'Navigation' | 'Presets' | 'Links';
type SearchScope = 'all' | 'effects' | 'presets' | 'navigation';

interface CommandItem {
  id: string;
  group: CommandGroup;
  label: string;
  hint: string;
  keywords?: string;
  dotColor?: string;
  index?: string;
  isCurrent?: boolean;
  icon?: typeof Home;
  action: () => void;
}

const EFFECT_DOT_COLOR: Record<EffectId, string> = Object.fromEntries(
  EFFECTS_CATALOG.map((e) => [e.id, e.dotColor])
) as Record<EffectId, string>;

const SCOPE_OPTIONS: ReadonlyArray<{ id: SearchScope; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'effects', label: 'Effects' },
  { id: 'presets', label: 'Presets' },
  { id: 'navigation', label: 'Sections' },
];

export function CommandSearch({
  open,
  onOpenChange,
  activeEffect,
  onNavigateHome,
  onSelectEffect,
  onOpenCodeTab,
  onApplyDotWavePreset,
  onApplyMercuryPreset,
  onApplyEmberPreset,
  onApplyDitherPreset,
  onApplySignalPreset,
  onApplyPrismPreset,
  onApplySpectralPreset,
  pm,
}: CommandSearchProps) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const keyboardNavRef = useRef(false);

  const items = useMemo<CommandItem[]>(() => {
    const activeCatalog =
      EFFECTS_CATALOG.find((e) => e.id === activeEffect) ?? EFFECTS_CATALOG[0];
    const activePropsCount =
      activeEffect === 'mercury'
        ? MERCURY_API_PROPS.length
        : activeEffect === 'ember'
          ? EMBER_API_PROPS.length
          : activeEffect === 'dither'
            ? DITHER_API_PROPS.length
            : activeEffect === 'signal'
              ? SIGNAL_API_PROPS.length
              : activeEffect === 'prism'
                ? PRISM_API_PROPS.length
                : activeEffect === 'spectral'
                  ? SPECTRAL_API_PROPS.length
                  : DOTWAVE_API_PROPS.length;

    const effectItems: CommandItem[] = EFFECTS_CATALOG.map((effect) => ({
      id: `effect-${effect.id}`,
      group: 'Effects',
      label: effect.name,
      hint: effect.technique,
      keywords: `${effect.subpath} ${effect.summary} ${effect.index}`,
      dotColor: effect.dotColor,
      index: effect.index,
      isCurrent: effect.id === activeEffect,
      action: () => onSelectEffect(effect.id, 'overview'),
    }));

    const navItems: CommandItem[] = [
      {
        id: 'nav-overview',
        group: 'Navigation',
        label: 'Overview',
        hint: 'Home · all 7 effects',
        icon: Home,
        action: () => onNavigateHome(),
      },
      {
        id: 'nav-playground',
        group: 'Navigation',
        label: 'Playground',
        hint: `${activeCatalog.name} · live preview`,
        icon: Play,
        action: () => onSelectEffect(activeEffect, 'playground'),
      },
      {
        id: 'nav-code',
        group: 'Navigation',
        label: 'View generated code',
        hint: 'React · Vanilla TS',
        icon: Code2,
        action: () => {
          onOpenCodeTab();
          onSelectEffect(activeEffect, 'playground');
        },
      },
      {
        id: 'nav-install',
        group: 'Navigation',
        label: 'Installation',
        hint: getShadcnAddCommand(pm, activeCatalog.registrySlug)
          .split(' ')
          .slice(0, 3)
          .join(' '),
        icon: Terminal,
        action: () => onSelectEffect(activeEffect, 'installation'),
      },
      {
        id: 'nav-api',
        group: 'Navigation',
        label: 'API Reference',
        hint: `${activePropsCount} props`,
        icon: BookOpen,
        action: () => onSelectEffect(activeEffect, 'api-reference'),
      },
    ];

    const presetItems: CommandItem[] = [
      {
        id: 'preset-solar',
        group: 'Presets',
        label: 'Solar Wave',
        hint: 'DotWave · warm · wave',
        dotColor: EFFECT_DOT_COLOR.dotwave,
        action: () => onApplyDotWavePreset('solarWave'),
      },
      {
        id: 'preset-prism',
        group: 'Presets',
        label: 'Prism Dissolve',
        hint: 'DotWave · prism · dissolve',
        dotColor: EFFECT_DOT_COLOR.dotwave,
        action: () => onApplyDotWavePreset('prismDissolve'),
      },
      {
        id: 'preset-aurora',
        group: 'Presets',
        label: 'Aurora Burst',
        hint: 'DotWave · aurora · center',
        dotColor: EFFECT_DOT_COLOR.dotwave,
        action: () => onApplyDotWavePreset('auroraBurst'),
      },
      {
        id: 'preset-mono',
        group: 'Presets',
        label: 'Mono Minimal',
        hint: 'DotWave · mono · top',
        dotColor: EFFECT_DOT_COLOR.dotwave,
        action: () => onApplyDotWavePreset('monoMinimal'),
      },
      {
        id: 'preset-mercury-quicksilver',
        group: 'Presets',
        label: 'Quicksilver',
        hint: 'Mercury · metaballs · bottom',
        dotColor: EFFECT_DOT_COLOR.mercury,
        action: () => onApplyMercuryPreset('quicksilver'),
      },
      {
        id: 'preset-mercury-obsidian',
        group: 'Presets',
        label: 'Obsidian Ink',
        hint: 'Mercury · ink fBM · center',
        dotColor: EFFECT_DOT_COLOR.mercury,
        action: () => onApplyMercuryPreset('obsidianInk'),
      },
      {
        id: 'preset-mercury-gold',
        group: 'Presets',
        label: 'Molten Gold',
        hint: 'Mercury · voronoi · bottom',
        dotColor: EFFECT_DOT_COLOR.mercury,
        action: () => onApplyMercuryPreset('moltenGold'),
      },
      {
        id: 'preset-mercury-cobalt',
        group: 'Presets',
        label: 'Cobalt Glass',
        hint: 'Mercury · metaballs · corners',
        dotColor: EFFECT_DOT_COLOR.mercury,
        action: () => onApplyMercuryPreset('cobaltGlass'),
      },
      {
        id: 'preset-ember-carbon',
        group: 'Presets',
        label: 'Carbon Ember',
        hint: 'Ember · bottom · amber',
        dotColor: EFFECT_DOT_COLOR.ember,
        action: () => onApplyEmberPreset('carbonEmber'),
      },
      {
        id: 'preset-ember-plasma',
        group: 'Presets',
        label: 'Arc Weld',
        hint: 'Ember · corner · plasma',
        dotColor: EFFECT_DOT_COLOR.ember,
        action: () => onApplyEmberPreset('arcWeld'),
      },
      {
        id: 'preset-ember-violet',
        group: 'Presets',
        label: 'Arcane Ash',
        hint: 'Ember · center · violet',
        dotColor: EFFECT_DOT_COLOR.ember,
        action: () => onApplyEmberPreset('arcaneAsh'),
      },
      {
        id: 'preset-ember-ash',
        group: 'Presets',
        label: 'Silver Cinder',
        hint: 'Ember · top · ash',
        dotColor: EFFECT_DOT_COLOR.ember,
        action: () => onApplyEmberPreset('silverCinder'),
      },
      {
        id: 'preset-dither-eink',
        group: 'Presets',
        label: 'E-Ink Refresh',
        hint: 'Dither · top · bayer 8×8',
        dotColor: EFFECT_DOT_COLOR.dither,
        action: () => onApplyDitherPreset('einkRefresh'),
      },
      {
        id: 'preset-dither-amber',
        group: 'Presets',
        label: 'Amber Terminal',
        hint: 'Dither · bottom · phosphor',
        dotColor: EFFECT_DOT_COLOR.dither,
        action: () => onApplyDitherPreset('amberTerminal'),
      },
      {
        id: 'preset-dither-laser',
        group: 'Presets',
        label: 'Red Scanner',
        hint: 'Dither · left · laser',
        dotColor: EFFECT_DOT_COLOR.dither,
        action: () => onApplyDitherPreset('redScanner'),
      },
      {
        id: 'preset-dither-cyber',
        group: 'Presets',
        label: 'Cyber Pulse',
        hint: 'Dither · radial · cyber',
        dotColor: EFFECT_DOT_COLOR.dither,
        action: () => onApplyDitherPreset('cyberPulse'),
      },
      {
        id: 'preset-signal-pvm',
        group: 'Presets',
        label: 'Studio PVM',
        hint: 'Signal · pvm · cold phosphor',
        dotColor: EFFECT_DOT_COLOR.signal,
        action: () => onApplySignalPreset('studioPvm'),
      },
      {
        id: 'preset-signal-amber',
        group: 'Presets',
        label: 'Amber Terminal',
        hint: 'Signal · amber · #ffaa22',
        dotColor: EFFECT_DOT_COLOR.signal,
        action: () => onApplySignalPreset('amberTerminal'),
      },
      {
        id: 'preset-signal-scope',
        group: 'Presets',
        label: 'Scope Trace',
        hint: 'Signal · phosphor · P31 green',
        dotColor: EFFECT_DOT_COLOR.signal,
        action: () => onApplySignalPreset('scopeTrace'),
      },
      {
        id: 'preset-signal-vapor',
        group: 'Presets',
        label: 'Vapor Tape',
        hint: 'Signal · vapor · magenta/cyan',
        dotColor: EFFECT_DOT_COLOR.signal,
        action: () => onApplySignalPreset('vaporTape'),
      },
      {
        id: 'preset-prism-crystal',
        group: 'Presets',
        label: 'Crystal Sweep',
        hint: 'Prism · dome · crystal',
        dotColor: EFFECT_DOT_COLOR.prism,
        action: () => onApplyPrismPreset('crystalSweep'),
      },
      {
        id: 'preset-prism-smoked',
        group: 'Presets',
        label: 'Smoked Loupe',
        hint: 'Prism · bar · smoked',
        dotColor: EFFECT_DOT_COLOR.prism,
        action: () => onApplyPrismPreset('smokedLoupe'),
      },
      {
        id: 'preset-prism-dichroic',
        group: 'Presets',
        label: 'Dichroic Orb',
        hint: 'Prism · orb · dichroic',
        dotColor: EFFECT_DOT_COLOR.prism,
        action: () => onApplyPrismPreset('dichroicOrb'),
      },
      {
        id: 'preset-prism-frosted',
        group: 'Presets',
        label: 'Frosted Satin',
        hint: 'Prism · dome · frosted',
        dotColor: EFFECT_DOT_COLOR.prism,
        action: () => onApplyPrismPreset('frostedSatin'),
      },
      {
        id: 'preset-spectral-veil',
        group: 'Presets',
        label: 'Prism Veil',
        hint: 'Spectral · bottom · iridescent',
        dotColor: EFFECT_DOT_COLOR.spectral,
        action: () => onApplySpectralPreset('prismVeil'),
      },
      {
        id: 'preset-spectral-emerald',
        group: 'Presets',
        label: 'Emerald Pulse',
        hint: 'Spectral · center · emerald',
        dotColor: EFFECT_DOT_COLOR.spectral,
        action: () => onApplySpectralPreset('emeraldPulse'),
      },
      {
        id: 'preset-spectral-azure',
        group: 'Presets',
        label: 'Azure Sweep',
        hint: 'Spectral · left · azure',
        dotColor: EFFECT_DOT_COLOR.spectral,
        action: () => onApplySpectralPreset('azureSweep'),
      },
      {
        id: 'preset-spectral-aurora',
        group: 'Presets',
        label: 'Aurora Mist',
        hint: 'Spectral · top · aurora',
        dotColor: EFFECT_DOT_COLOR.spectral,
        action: () => onApplySpectralPreset('auroraMist'),
      },
    ];

    const linkItems: CommandItem[] = [
      {
        id: 'ext-github',
        group: 'Links',
        label: 'GitHub repository',
        hint: GITHUB_REPO,
        icon: ArrowUpRight,
        action: () => window.open(GITHUB_URL, '_blank', 'noopener,noreferrer'),
      },
    ];

    return [...effectItems, ...navItems, ...presetItems, ...linkItems];
  }, [
    activeEffect,
    onNavigateHome,
    onSelectEffect,
    onOpenCodeTab,
    onApplyDotWavePreset,
    onApplyMercuryPreset,
    onApplyEmberPreset,
    onApplyDitherPreset,
    onApplySignalPreset,
    onApplyPrismPreset,
    onApplySpectralPreset,
    pm,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (scope === 'effects' && item.group !== 'Effects') return false;
      if (scope === 'presets' && item.group !== 'Presets') return false;
      if (scope === 'navigation' && item.group !== 'Navigation' && item.group !== 'Links') {
        return false;
      }
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.keywords ? item.keywords.toLowerCase().includes(q) : false)
      );
    });
  }, [items, query, scope]);

  const grouped = useMemo(() => {
    const groups: Array<{ name: CommandGroup; items: Array<CommandItem & { flatIndex: number }> }> =
      [];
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
  }, [query, scope, open]);

  useEffect(() => {
    if (!open || !keyboardNavRef.current) return;
    const node = itemRefs.current.get(selectedIndex);
    if (node) {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex, open]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery('');
      setScope('all');
      setSelectedIndex(0);
    }
    onOpenChange(nextOpen);
  };

  const executeItem = (item: CommandItem) => {
    item.action();
    handleOpenChange(false);
  };

  const activeItemId = filtered[selectedIndex]
    ? `cmd-item-${filtered[selectedIndex].id}`
    : undefined;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent hideClose className="overflow-hidden p-0">
        <DialogTitle className="sr-only">Search dentry/lab</DialogTitle>
        <DialogDescription className="sr-only">
          Switch effects, jump to sections, apply presets, or view generated code.
        </DialogDescription>

        {/* Search input header */}
        <div className="flex h-12 items-center gap-2.5 border-b border-border bg-background/50 px-3.5">
          <Search className="size-4 shrink-0 text-subtle" strokeWidth={1.6} />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls="command-search-list"
            aria-activedescendant={activeItemId}
            aria-autocomplete="list"
            autoFocus
            value={query}
            onChange={(e) => {
              keyboardNavRef.current = false;
              setQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                keyboardNavRef.current = true;
                setSelectedIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                keyboardNavRef.current = true;
                setSelectedIndex((i) =>
                  filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
                );
              } else if (e.key === 'Home' && filtered.length > 0) {
                e.preventDefault();
                keyboardNavRef.current = true;
                setSelectedIndex(0);
              } else if (e.key === 'End' && filtered.length > 0) {
                e.preventDefault();
                keyboardNavRef.current = true;
                setSelectedIndex(filtered.length - 1);
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                executeItem(filtered[selectedIndex]);
              }
            }}
            placeholder="Search effects, presets, sections..."
            className="h-full w-full bg-transparent text-[14px] tracking-[-0.01em] text-foreground placeholder:text-faint focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-[4px] text-subtle transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <X className="size-3.5" strokeWidth={1.6} />
            </button>
          ) : null}
          <kbd className="inline-flex shrink-0 items-center rounded-[4px] border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] leading-none text-subtle">
            Esc
          </kbd>
        </div>

        {/* Scope filter strip */}
        <div
          role="group"
          aria-label="Filter commands"
          className="flex items-center justify-between gap-2 border-b border-border bg-background/25 px-3 py-2"
        >
          <div className="flex items-center gap-1">
            {SCOPE_OPTIONS.map((opt) => {
              const active = scope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setScope(opt.id);
                    inputRef.current?.focus();
                  }}
                  className={cn(
                    'h-6 rounded-[4px] px-2 text-[12px] font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1',
                    active
                      ? 'bg-accent text-foreground shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
                      : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <span className="font-mono text-[11px] tabular-nums text-faint">
            {filtered.length} {filtered.length === 1 ? 'result' : 'results'}
          </span>
        </div>

        {/* Results list */}
        <div
          id="command-search-list"
          role="listbox"
          aria-label="Commands"
          className="max-h-[min(360px,52vh)] overflow-y-auto p-2"
        >
          {grouped.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <p className="text-[13.5px] text-muted-foreground">
                No commands match{' '}
                <span className="font-mono text-foreground">“{query.trim()}”</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setScope('all');
                  inputRef.current?.focus();
                }}
                className="rounded-[6px] border border-border bg-secondary px-2.5 py-1 text-[12px] font-medium text-foreground transition-colors hover:border-border-strong cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {grouped.map((group) => (
                <div key={group.name}>
                  <div className="flex items-center justify-between px-2.5 pb-1 pt-0.5">
                    <span className="text-[11.5px] font-medium text-subtle">{group.name}</span>
                    <span className="font-mono text-[10.5px] tabular-nums text-faint">
                      {group.items.length}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isSelected = item.flatIndex === selectedIndex;
                      return (
                        <button
                          key={item.id}
                          id={`cmd-item-${item.id}`}
                          ref={(el) => {
                            if (el) {
                              itemRefs.current.set(item.flatIndex, el);
                            } else {
                              itemRefs.current.delete(item.flatIndex);
                            }
                          }}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseMove={() => {
                            if (selectedIndex !== item.flatIndex) {
                              keyboardNavRef.current = false;
                              setSelectedIndex(item.flatIndex);
                            }
                          }}
                          onClick={() => executeItem(item)}
                          className={cn(
                            'relative flex h-9 w-full items-center justify-between gap-3 rounded-[6px] px-2.5 text-left text-[13.5px] transition-colors duration-100 cursor-pointer',
                            isSelected
                              ? 'bg-secondary text-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {isSelected ? (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-action"
                            />
                          ) : null}

                          <span className="inline-flex min-w-0 items-center gap-2.5">
                            {item.dotColor ? (
                              <span
                                aria-hidden="true"
                                className="size-1.5 shrink-0 rounded-full transition-opacity"
                                style={{
                                  backgroundColor: item.dotColor,
                                  opacity: isSelected || item.isCurrent ? 1 : 0.6,
                                }}
                              />
                            ) : Icon ? (
                              <Icon
                                className={cn(
                                  'size-3.5 shrink-0 transition-colors',
                                  isSelected ? 'text-foreground' : 'text-subtle'
                                )}
                                strokeWidth={1.6}
                              />
                            ) : null}

                            {item.index ? (
                              <span className="font-mono text-[11px] tabular-nums text-faint">
                                {item.index}
                              </span>
                            ) : null}

                            <span
                              className={cn(
                                'truncate tracking-[-0.01em]',
                                isSelected ? 'font-medium text-foreground' : 'text-foreground/90'
                              )}
                            >
                              {item.label}
                            </span>

                            {item.isCurrent ? (
                              <span className="inline-flex shrink-0 items-center rounded-[4px] border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] leading-none text-subtle">
                                active
                              </span>
                            ) : null}
                          </span>

                          <span className="inline-flex shrink-0 items-center gap-2">
                            <span className="hidden max-w-[200px] truncate font-mono text-[11.5px] text-subtle sm:inline">
                              {item.hint}
                            </span>
                            {isSelected ? (
                              <CornerDownLeft
                                className="size-3 shrink-0 text-subtle"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            ) : null}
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

        {/* Footer legend */}
        <div className="flex h-9 items-center justify-between border-t border-border bg-background/50 px-3.5 text-[11.5px] text-subtle">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="inline-flex items-center rounded-[4px] border border-border bg-card px-1 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">
                ↑↓
              </kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="inline-flex items-center rounded-[4px] border border-border bg-card px-1 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">
                ↵
              </kbd>
              <span>Open</span>
            </span>
          </div>
          <span className="font-mono text-[11px] text-faint">
            dentry<span className="text-subtle">/</span>lab
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
