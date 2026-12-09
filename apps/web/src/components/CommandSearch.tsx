import type {
  BayerDitherPresetName,
  DotWavePresetName,
  EmberBurnPresetName,
  LiquidMercuryPresetName,
  SignalLockPresetName,
  OpticalPrismPresetName,
  SpectralWavePresetName,
} from '@dentryrocks/lab';
import {
  Aperture,
  ArrowUpRight,
  Code2,
  Droplets,
  Flame,
  Grid2x2,
  Layers,
  Play,
  Search,
  Sparkles,
  Terminal,
  Tv,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { EffectId } from '@/cardStates';
import {
  DITHER_API_PROPS,
  DOTWAVE_API_PROPS,
  EMBER_API_PROPS,
  GITHUB_REPO,
  GITHUB_URL,
  MERCURY_API_PROPS,
  SIGNAL_API_PROPS,
  PRISM_API_PROPS,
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

interface CommandItem {
  id: string;
  group: 'Effects' | 'Navigation' | 'Presets' | 'Links';
  label: string;
  hint: string;
  icon: typeof Layers;
  action: () => void;
}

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
  const [selectedIndex, setSelectedIndex] = useState(0);

  const items = useMemo<CommandItem[]>(() => {
    const activeSlug =
      activeEffect === 'mercury'
        ? 'liquid-mercury'
        : activeEffect === 'ember'
          ? 'ember-burn'
          : activeEffect === 'dither'
            ? 'bayer-dither'
            : activeEffect === 'signal'
              ? 'signal-lock'
              : activeEffect === 'prism'
                ? 'optical-prism'
                : activeEffect === 'spectral'
                  ? 'spectral-wave'
                  : 'dotwave';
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

    return [
      {
        id: 'nav-overview',
        group: 'Navigation',
        label: 'Overview',
        hint: 'Home page · all 7 effects',
        icon: Layers,
        action: () => onNavigateHome(),
      },
      {
        id: 'effect-dotwave',
        group: 'Effects',
        label: 'DotWave',
        hint: 'Halftone wave · RGB split',
        icon: Layers,
        action: () => onSelectEffect('dotwave', 'overview'),
      },
      {
        id: 'effect-mercury',
        group: 'Effects',
        label: 'Liquid Mercury',
        hint: 'Metaballs · Ink fBM · Voronoi',
        icon: Droplets,
        action: () => onSelectEffect('mercury', 'overview'),
      },
      {
        id: 'effect-ember',
        group: 'Effects',
        label: 'Ember Burn',
        hint: 'Smolder front · GPU sparks · Heat haze',
        icon: Flame,
        action: () => onSelectEffect('ember', 'overview'),
      },
      {
        id: 'effect-dither',
        group: 'Effects',
        label: 'Bayer Dither',
        hint: 'Bayer 8×8 · scan beam · e-ink settle',
        icon: Grid2x2,
        action: () => onSelectEffect('dither', 'overview'),
      },
      {
        id: 'effect-signal',
        group: 'Effects',
        label: 'Signal Lock',
        hint: 'CRT relock · Sync tear · Degauss',
        icon: Tv,
        action: () => onSelectEffect('signal', 'overview'),
      },
      {
        id: 'effect-prism',
        group: 'Effects',
        label: 'Optical Prism',
        hint: 'Glass lens · SVG loupe · Dispersion',
        icon: Aperture,
        action: () => onSelectEffect('prism', 'overview'),
      },
      {
        id: 'effect-spectral',
        group: 'Effects',
        label: 'Spectral Wave',
        hint: 'Oklab wave · Localized blur · Stardust',
        icon: Sparkles,
        action: () => onSelectEffect('spectral', 'overview'),
      },
      {
        id: 'nav-playground',
        group: 'Navigation',
        label: 'Playground',
        hint: 'Live preview',
        icon: Play,
        action: () => onSelectEffect(activeEffect, 'playground'),
      },
      {
        id: 'nav-code',
        group: 'Navigation',
        label: 'View generated code',
        hint: 'React · Vanilla',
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
        hint: getShadcnAddCommand(pm, activeSlug).split(' ').slice(0, 3).join(' '),
        icon: Terminal,
        action: () => onSelectEffect(activeEffect, 'installation'),
      },
      {
        id: 'nav-api',
        group: 'Navigation',
        label: 'API Reference',
        hint: `${activePropsCount} props`,
        icon: Code2,
        action: () => onSelectEffect(activeEffect, 'api-reference'),
      },
      {
        id: 'preset-dither-eink',
        group: 'Presets',
        label: 'E-Ink Refresh',
        hint: 'Dither · top · bayer 8×8',
        icon: Grid2x2,
        action: () => onApplyDitherPreset('einkRefresh'),
      },
      {
        id: 'preset-dither-amber',
        group: 'Presets',
        label: 'Amber Terminal',
        hint: 'Dither · bottom · phosphor',
        icon: Grid2x2,
        action: () => onApplyDitherPreset('amberTerminal'),
      },
      {
        id: 'preset-dither-laser',
        group: 'Presets',
        label: 'Red Scanner',
        hint: 'Dither · left · laser',
        icon: Grid2x2,
        action: () => onApplyDitherPreset('redScanner'),
      },
      {
        id: 'preset-dither-cyber',
        group: 'Presets',
        label: 'Cyber Pulse',
        hint: 'Dither · radial · cyber',
        icon: Grid2x2,
        action: () => onApplyDitherPreset('cyberPulse'),
      },
      {
        id: 'preset-signal-pvm',
        group: 'Presets',
        label: 'Studio PVM',
        hint: 'Signal · pvm · cold phosphor',
        icon: Tv,
        action: () => onApplySignalPreset('studioPvm'),
      },
      {
        id: 'preset-signal-amber',
        group: 'Presets',
        label: 'Amber Terminal',
        hint: 'Signal · amber · #ffaa22',
        icon: Tv,
        action: () => onApplySignalPreset('amberTerminal'),
      },
      {
        id: 'preset-signal-scope',
        group: 'Presets',
        label: 'Scope Trace',
        hint: 'Signal · phosphor · P31 green',
        icon: Tv,
        action: () => onApplySignalPreset('scopeTrace'),
      },
      {
        id: 'preset-signal-vapor',
        group: 'Presets',
        label: 'Vapor Tape',
        hint: 'Signal · vapor · magenta/cyan',
        icon: Tv,
        action: () => onApplySignalPreset('vaporTape'),
      },
      {
        id: 'preset-prism-crystal',
        group: 'Presets',
        label: 'Crystal Sweep',
        hint: 'Prism · dome · crystal',
        icon: Aperture,
        action: () => onApplyPrismPreset('crystalSweep'),
      },
      {
        id: 'preset-prism-smoked',
        group: 'Presets',
        label: 'Smoked Loupe',
        hint: 'Prism · bar · smoked',
        icon: Aperture,
        action: () => onApplyPrismPreset('smokedLoupe'),
      },
      {
        id: 'preset-prism-dichroic',
        group: 'Presets',
        label: 'Dichroic Orb',
        hint: 'Prism · orb · dichroic',
        icon: Aperture,
        action: () => onApplyPrismPreset('dichroicOrb'),
      },
      {
        id: 'preset-prism-frosted',
        group: 'Presets',
        label: 'Frosted Satin',
        hint: 'Prism · dome · frosted',
        icon: Aperture,
        action: () => onApplyPrismPreset('frostedSatin'),
      },
      {
        id: 'preset-spectral-veil',
        group: 'Presets',
        label: 'Prism Veil',
        hint: 'Spectral · bottom · iridescent',
        icon: Sparkles,
        action: () => onApplySpectralPreset('prismVeil'),
      },
      {
        id: 'preset-spectral-emerald',
        group: 'Presets',
        label: 'Emerald Pulse',
        hint: 'Spectral · center · emerald',
        icon: Sparkles,
        action: () => onApplySpectralPreset('emeraldPulse'),
      },
      {
        id: 'preset-spectral-azure',
        group: 'Presets',
        label: 'Azure Sweep',
        hint: 'Spectral · left · azure',
        icon: Sparkles,
        action: () => onApplySpectralPreset('azureSweep'),
      },
      {
        id: 'preset-spectral-aurora',
        group: 'Presets',
        label: 'Aurora Mist',
        hint: 'Spectral · top · aurora',
        icon: Sparkles,
        action: () => onApplySpectralPreset('auroraMist'),
      },
      {
        id: 'preset-ember-carbon',
        group: 'Presets',
        label: 'Carbon Ember',
        hint: 'Ember · bottom · amber',
        icon: Flame,
        action: () => onApplyEmberPreset('carbonEmber'),
      },
      {
        id: 'preset-ember-plasma',
        group: 'Presets',
        label: 'Arc Weld',
        hint: 'Ember · corner · plasma',
        icon: Flame,
        action: () => onApplyEmberPreset('arcWeld'),
      },
      {
        id: 'preset-ember-violet',
        group: 'Presets',
        label: 'Arcane Ash',
        hint: 'Ember · center · violet',
        icon: Flame,
        action: () => onApplyEmberPreset('arcaneAsh'),
      },
      {
        id: 'preset-ember-ash',
        group: 'Presets',
        label: 'Silver Cinder',
        hint: 'Ember · top · ash',
        icon: Flame,
        action: () => onApplyEmberPreset('silverCinder'),
      },
      {
        id: 'preset-mercury-quicksilver',
        group: 'Presets',
        label: 'Quicksilver',
        hint: 'Mercury · metaballs · bottom',
        icon: Droplets,
        action: () => onApplyMercuryPreset('quicksilver'),
      },
      {
        id: 'preset-mercury-obsidian',
        group: 'Presets',
        label: 'Obsidian Ink',
        hint: 'Mercury · ink fBM · center',
        icon: Droplets,
        action: () => onApplyMercuryPreset('obsidianInk'),
      },
      {
        id: 'preset-mercury-gold',
        group: 'Presets',
        label: 'Molten Gold',
        hint: 'Mercury · voronoi · bottom',
        icon: Droplets,
        action: () => onApplyMercuryPreset('moltenGold'),
      },
      {
        id: 'preset-mercury-cobalt',
        group: 'Presets',
        label: 'Cobalt Glass',
        hint: 'Mercury · metaballs · corners',
        icon: Droplets,
        action: () => onApplyMercuryPreset('cobaltGlass'),
      },
      {
        id: 'preset-solar',
        group: 'Presets',
        label: 'Solar Wave',
        hint: 'DotWave · warm · wave',
        icon: Play,
        action: () => onApplyDotWavePreset('solarWave'),
      },
      {
        id: 'preset-prism',
        group: 'Presets',
        label: 'Prism Dissolve',
        hint: 'DotWave · prism · dissolve',
        icon: Play,
        action: () => onApplyDotWavePreset('prismDissolve'),
      },
      {
        id: 'preset-aurora',
        group: 'Presets',
        label: 'Aurora Burst',
        hint: 'DotWave · aurora · center',
        icon: Play,
        action: () => onApplyDotWavePreset('auroraBurst'),
      },
      {
        id: 'preset-mono',
        group: 'Presets',
        label: 'Mono Minimal',
        hint: 'DotWave · mono · top',
        icon: Play,
        action: () => onApplyDotWavePreset('monoMinimal'),
      },
      {
        id: 'ext-github',
        group: 'Links',
        label: 'GitHub repository',
        hint: GITHUB_REPO,
        icon: ArrowUpRight,
        action: () => window.open(GITHUB_URL, '_blank', 'noopener,noreferrer'),
      },
    ];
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
          Switch effects, jump to sections, apply presets, or view generated code.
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
            placeholder="Search effects, sections, presets..."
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
