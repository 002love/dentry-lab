import { Check, Copy, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { type ReactNode, type RefObject, useState } from 'react';
import type { SegmentedOption } from '@/components/SegmentedControl';
import { CodeBlock } from '@/components/CodeBlock';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { SupportedLang } from '@/lib/shiki';

export interface WorkbenchPresetItem {
  id: string;
  label: string;
  swatch: string;
  active: boolean;
  onSelect: () => void;
}

export interface WorkbenchStateTabItem {
  id: string;
  label: string;
  active: boolean;
  dataAttrName?: string;
  onSelect: () => void;
}

export interface EffectWorkbenchProps<TCodeFormat extends string = 'react' | 'vanilla'> {
  title: string;
  technique: string;
  description: string;
  quickInstallCommand: string;
  heroCopied: boolean;
  onCopyHeroInstall: () => void;

  playgroundRef: RefObject<HTMLElement | null>;
  stageTab: 'preview' | 'code';
  onStageTabChange: (tab: 'preview' | 'code') => void;
  onReplay: () => void;

  codeFormat: TCodeFormat;
  onCodeFormatChange: (fmt: TCodeFormat) => void;
  codeFormatOptions?: readonly SegmentedOption<TCodeFormat>[];
  activeCode: string;
  activeLang: SupportedLang;
  codeCopied: boolean;
  onCopyCode: () => void;

  glowBackground: string;
  glowActive: boolean;
  stageContent: ReactNode;

  stateTabs?: readonly WorkbenchStateTabItem[];
  stateTabsLabel?: string;
  presets: readonly WorkbenchPresetItem[];

  inspectorContent: ReactNode;
  onReset: () => void;
  propsCopied: boolean;
  onCopyProps: () => void;
}

export function EffectWorkbench<TCodeFormat extends string = 'react' | 'vanilla'>({
  title,
  technique,
  description,
  quickInstallCommand,
  heroCopied,
  onCopyHeroInstall,
  playgroundRef,
  stageTab,
  onStageTabChange,
  onReplay,
  codeFormat,
  onCodeFormatChange,
  codeFormatOptions,
  activeCode,
  activeLang,
  codeCopied,
  onCopyCode,
  glowBackground,
  glowActive,
  stageContent,
  stateTabs,
  stateTabsLabel = 'Card state',
  presets,
  inspectorContent,
  onReset,
  propsCopied,
  onCopyProps,
}: EffectWorkbenchProps<TCodeFormat>) {
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const resolvedCodeOptions =
    codeFormatOptions ??
    ([
      { value: 'react', label: 'React JSX' },
      { value: 'vanilla', label: 'Vanilla TS' },
    ] as unknown as readonly SegmentedOption<TCodeFormat>[]);

  return (
    <>
      {/* Title header */}
      <section
        id="overview"
        className="scroll-mt-20 flex flex-col gap-4 pb-6 lg:flex-row lg:items-end lg:justify-between"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-[28px] leading-[32px] sm:text-[34px] sm:leading-[38px] font-medium tracking-[-0.035em] text-foreground [text-wrap:balance]">
              {title}
            </h1>
            <span className="font-mono text-[12px] text-subtle">
              {technique}
            </span>
          </div>
          <p className="mt-2 max-w-[60ch] text-[15px] leading-[23px] text-muted-foreground [text-wrap:pretty]">
            {description}
          </p>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onCopyHeroInstall}
              aria-label={`Copy ${quickInstallCommand}`}
              className="press inline-flex h-9 shrink-0 items-center gap-2.5 self-start rounded-[6px] border border-border bg-card px-3 font-mono text-[12px] text-muted-foreground hover:border-border-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 lg:self-auto cursor-pointer"
            >
              <span className="text-faint select-none">$</span>
              <span>{quickInstallCommand}</span>
              <span className="icon-swap shrink-0" aria-hidden="true">
                <Copy
                  data-shown={heroCopied ? 'false' : 'true'}
                  className="size-3.5 text-subtle"
                  strokeWidth={1.5}
                />
                <Check
                  data-shown={heroCopied ? 'true' : 'false'}
                  className="size-3.5 text-action"
                  strokeWidth={1.75}
                />
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {heroCopied ? 'Copied' : `Copy ${quickInstallCommand}`}
          </TooltipContent>
        </Tooltip>
      </section>

      {/* Clean Playground: toolbar outside stage, zero HUD clutter inside stage */}
      <section id="playground" ref={playgroundRef} className="scroll-mt-20">
        <Tabs
          value={stageTab}
          onValueChange={(v) => onStageTabChange(v as 'preview' | 'code')}
          className="flex min-w-0 flex-col"
        >
          {/* Top toolbar outside stage */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-0">
            <div className="flex h-10 items-center gap-5">
              <TabsList aria-label="Playground view">
                <TabsTrigger value="preview" data-stage-tab="preview">
                  Preview
                </TabsTrigger>
                <TabsTrigger value="code" data-stage-tab="code">
                  Code
                </TabsTrigger>
              </TabsList>

              {stageTab === 'preview' && stateTabs && stateTabs.length > 0 ? (
                <>
                  <span className="hidden sm:inline-block h-3.5 w-px bg-border" aria-hidden="true" />
                  <div
                    role="group"
                    aria-label={stateTabsLabel}
                    className="hidden sm:inline-flex items-center gap-1"
                  >
                    {stateTabs.map((tab) => {
                      const dataProp = tab.dataAttrName
                        ? { [tab.dataAttrName]: tab.id }
                        : {};
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          aria-pressed={tab.active}
                          onClick={tab.onSelect}
                          {...dataProp}
                          className={cn(
                            'press h-7 rounded-[4px] px-2 text-[12.5px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1',
                            tab.active
                              ? 'bg-secondary text-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : null}
            </div>

            {stageTab === 'preview' ? (
              <div className="flex items-center gap-2 pb-1.5">
                <button
                  type="button"
                  id="btn-trigger"
                  onClick={onReplay}
                  className="press inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 text-[12.5px] font-medium text-foreground hover:border-border-strong hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
                >
                  <Play className="size-3 fill-current" />
                  <span>Replay</span>
                </button>

                <button
                  type="button"
                  aria-expanded={customizeOpen}
                  aria-controls="effect-parameters-tray"
                  onClick={() => setCustomizeOpen((open) => !open)}
                  className={cn(
                    'press inline-flex h-8 items-center gap-1.5 rounded-[6px] border px-2.5 text-[12.5px] font-medium focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer',
                    customizeOpen
                      ? 'border-action/50 bg-action/10 text-action'
                      : 'border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground'
                  )}
                >
                  <SlidersHorizontal className="size-3.5" strokeWidth={1.6} />
                  <span>Customize</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 pb-1.5">
                <SegmentedControl
                  ariaLabel="Code language"
                  dataAttrName="data-code-tab"
                  value={codeFormat}
                  onChange={onCodeFormatChange}
                  options={resolvedCodeOptions}
                />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      id="btn-copy-code"
                      onClick={onCopyCode}
                      aria-label={codeCopied ? 'Copied' : 'Copy code'}
                      className={cn(
                        'press inline-flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer',
                        codeCopied && 'text-action'
                      )}
                    >
                      <span className="icon-swap" aria-hidden="true">
                        <Copy
                          data-shown={codeCopied ? 'false' : 'true'}
                          className="size-3.5"
                          strokeWidth={1.5}
                        />
                        <Check
                          data-shown={codeCopied ? 'true' : 'false'}
                          className="size-3.5"
                          strokeWidth={1.75}
                        />
                      </span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{codeCopied ? 'Copied' : 'Copy'}</TooltipContent>
                </Tooltip>
              </div>
            )}
          </div>

          {/* Pure stage: zero FPS, zero status badges, zero hints, zero floating pills */}
          <TabsContent
            value="preview"
            className="mt-4 data-[state=inactive]:hidden"
          >
            <div className="relative isolate flex min-h-[480px] sm:min-h-[520px] flex-col items-center justify-center overflow-hidden rounded-[8px] border border-border bg-stage px-4 py-10 sm:px-8">
              <div
                aria-hidden="true"
                style={{ background: glowBackground }}
                className={cn(
                  'pointer-events-none absolute inset-0 -z-10 transition-opacity duration-700',
                  glowActive ? 'opacity-80' : 'opacity-30'
                )}
              />
              {stageContent}
            </div>

            {/* Mobile state tabs (outside stage) */}
            {stateTabs && stateTabs.length > 0 ? (
              <div
                role="group"
                aria-label={stateTabsLabel}
                className="mt-3 flex flex-wrap items-center gap-1.5 sm:hidden"
              >
                {stateTabs.map((tab) => {
                  const dataProp = tab.dataAttrName
                    ? { [tab.dataAttrName]: tab.id }
                    : {};
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={tab.active}
                      onClick={tab.onSelect}
                      {...dataProp}
                      className={cn(
                        'press h-8 rounded-[6px] border px-2.5 text-[12.5px] font-medium cursor-pointer',
                        tab.active
                          ? 'border-border-strong bg-secondary text-foreground'
                          : 'border-border bg-card text-muted-foreground'
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {/* Clean preset strip below the stage */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Presets"
                className="flex flex-wrap items-center gap-1.5"
              >
                {presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-preset={preset.id}
                    aria-pressed={preset.active}
                    onClick={preset.onSelect}
                    className={cn(
                      'press inline-flex h-8 items-center gap-2 rounded-[6px] border px-2.5 text-[12.5px] cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
                      preset.active
                        ? 'border-border-strong bg-secondary font-medium text-foreground'
                        : 'border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground'
                    )}
                  >
                    <span
                      aria-hidden="true"
                      style={{ background: preset.swatch }}
                      className="size-2.5 shrink-0 rounded-full ring-1 ring-white/15"
                    />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      id="btn-reset"
                      onClick={onReset}
                      className="press inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-[12.5px] text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                    >
                      <RotateCcw className="size-3" strokeWidth={1.5} />
                      <span>Reset</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Reset defaults (R)</TooltipContent>
                </Tooltip>

                <button
                  type="button"
                  onClick={onCopyProps}
                  className="press inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 text-[12.5px] text-muted-foreground hover:border-border-strong hover:text-foreground cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                >
                  {propsCopied ? (
                    <Check className="size-3 text-action" strokeWidth={1.75} />
                  ) : (
                    <Copy className="size-3" strokeWidth={1.5} />
                  )}
                  <span className={propsCopied ? 'text-foreground' : undefined}>
                    {propsCopied ? 'Copied' : 'Copy props'}
                  </span>
                </button>
              </div>
            </div>

            {/* Collapsible parameter tray */}
            {customizeOpen ? (
              <aside
                id="effect-parameters-tray"
                aria-label="Animation parameters"
                className="mt-3 overflow-hidden rounded-[8px] border border-border bg-card"
              >
                <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-2 md:divide-y-0 xl:grid-cols-3 [&>*]:md:border-r [&>*]:md:border-b [&>*]:md:border-border [&>*:nth-child(2n)]:md:border-r-0 [&>*:nth-child(2n)]:xl:border-r [&>*:nth-child(3n)]:xl:border-r-0">
                  {inspectorContent}
                </div>
              </aside>
            ) : null}
          </TabsContent>

          <TabsContent
            value="code"
            className="mt-4 data-[state=inactive]:hidden"
          >
            <div className="overflow-hidden rounded-[8px] border border-border bg-card">
              <CodeBlock
                borderless
                hideHeader
                code={activeCode}
                lang={activeLang}
                codeContainerId="code-snippet"
                className="min-h-[480px] max-h-[600px]"
              />
            </div>
          </TabsContent>
        </Tabs>
      </section>
    </>
  );
}
