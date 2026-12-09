import { ArrowUpRight, Link2 } from 'lucide-react';
import { useState } from 'react';
import {
  GITHUB_URL,
  NPM_PACKAGE,
  STATIC_USAGE_SNIPPETS,
  getPackageInstallCommand,
  getShadcnAddCommand,
  type ApiPropRow,
  type CodeFormat,
  type PackageManager,
  type RegistrySlug,
} from '@/codeGen';
import { CodeBlock } from '@/components/CodeBlock';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLabVersion } from '@/lib/useLabVersion';

const PACKAGE_MANAGERS: readonly PackageManager[] = ['pnpm', 'npm', 'bun', 'yarn'];

interface EffectDocsProps {
  registrySlug: RegistrySlug;
  componentTag: string;
  factoryName: string;
  apiProps: readonly ApiPropRow[];
  installTab: 'cli' | 'package';
  onInstallTabChange: (tab: 'cli' | 'package') => void;
  pm: PackageManager;
  onPmChange: (pm: PackageManager) => void;
}

export function EffectDocs({
  registrySlug,
  componentTag,
  factoryName,
  apiProps,
  installTab,
  onInstallTabChange,
  pm,
  onPmChange,
}: EffectDocsProps) {
  const version = useLabVersion();
  const [usageFormat, setUsageFormat] = useState<CodeFormat>('react');
  const registryPath = `/r/${registrySlug}.json`;
  const usageSnippet = STATIC_USAGE_SNIPPETS[registrySlug];

  return (
    <div className="mt-14 space-y-14 lg:mt-16 lg:space-y-16">
      {/* Installation */}
      <section id="installation" className="scroll-mt-20 space-y-4">
        <div className="space-y-1.5">
          <h2 className="text-[20px] leading-[28px] font-medium tracking-[-0.025em] text-foreground">
            Installation
          </h2>
          <p className="max-w-[62ch] text-[14.5px] leading-[23px] text-muted-foreground">
            Add a thin React wrapper via the shadcn registry (installs{' '}
            <code className="rounded-[4px] border border-border bg-muted px-1.5 py-px font-mono text-[12.5px] text-foreground">
              @dentryrocks/lab
            </code>
            ), or install the package directly.
          </p>
        </div>

        <Tabs
          value={installTab}
          onValueChange={(v) => onInstallTabChange(v as 'cli' | 'package')}
          className="overflow-hidden rounded-[8px] border border-border bg-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-1.5 sm:h-11 sm:py-0">
            <TabsList aria-label="Installation method" className="h-9">
              <TabsTrigger value="cli">shadcn CLI</TabsTrigger>
              <TabsTrigger value="package">Package</TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-3">
              <SegmentedControl
                ariaLabel="Package manager"
                value={pm}
                onChange={onPmChange}
                options={PACKAGE_MANAGERS.map((manager) => ({
                  value: manager,
                  label: manager,
                }))}
              />

              <a
                href={registryPath}
                target="_blank"
                rel="noreferrer"
                className="hidden sm:inline-flex items-center gap-0.5 rounded-sm font-mono text-[12px] text-subtle transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
              >
                <span>{registryPath}</span>
                <ArrowUpRight className="size-3" strokeWidth={1.5} />
              </a>
            </div>
          </div>

          <TabsContent value="cli">
            <CodeBlock
              compact
              borderless
              lang="bash"
              code={getShadcnAddCommand(pm, registrySlug)}
              codeContainerId={installTab === 'cli' ? 'install-command' : undefined}
              copyButtonId={installTab === 'cli' ? 'btn-copy-install' : undefined}
            />
          </TabsContent>
          <TabsContent value="package">
            <CodeBlock
              compact
              borderless
              lang="bash"
              code={getPackageInstallCommand(pm)}
              codeContainerId={installTab === 'package' ? 'install-command' : undefined}
              copyButtonId={installTab === 'package' ? 'btn-copy-install' : undefined}
            />
          </TabsContent>
        </Tabs>

        <p className="border-l-2 border-border-strong pl-3.5 text-[13px] leading-relaxed text-muted-foreground">
          Zero runtime dependencies. React is an optional peer dependency; the core
          engine runs in any browser environment via{' '}
          <code className="rounded-[5px] border border-border bg-muted px-1 py-px font-mono text-[12px] text-foreground">
            {factoryName}
          </code>
          .
        </p>
      </section>

      {/* Usage */}
      <section id="usage" className="scroll-mt-20 space-y-4">
        <div className="space-y-1.5">
          <h2 className="text-[20px] leading-[28px] font-medium tracking-[-0.025em] text-foreground">
            Usage
          </h2>
          <p className="max-w-[62ch] text-[14.5px] leading-[23px] text-muted-foreground">
            Wrap any live DOM surface in{' '}
            <code className="rounded-[4px] border border-border bg-muted px-1.5 py-px font-mono text-[12.5px] text-foreground">
              {componentTag}
            </code>{' '}
            and increment{' '}
            <code className="rounded-[4px] border border-border bg-muted px-1.5 py-px font-mono text-[12.5px] text-foreground">
              trigger
            </code>{' '}
            on state change. Previous children stay mounted until the hidden midpoint swap.
          </p>
        </div>

        <CodeBlock
          code={usageFormat === 'react' ? usageSnippet.react : usageSnippet.vanilla}
          lang={usageFormat === 'react' ? 'tsx' : 'typescript'}
          filename={
            usageFormat === 'react'
              ? usageSnippet.reactFilename
              : usageSnippet.vanillaFilename
          }
          headerRight={
            <SegmentedControl
              ariaLabel="Usage example language"
              value={usageFormat}
              onChange={setUsageFormat}
              options={[
                { value: 'react', label: 'React' },
                { value: 'vanilla', label: 'Vanilla TS' },
              ]}
            />
          }
        />
      </section>

      {/* API Reference */}
      <section id="api-reference" className="scroll-mt-20 space-y-5">
        <div className="space-y-1.5">
          <h2 className="text-[20px] leading-[28px] font-medium tracking-[-0.025em] text-foreground">
            API Reference
          </h2>
          <p className="max-w-[62ch] text-[14.5px] leading-[23px] text-muted-foreground">
            Props accepted by{' '}
            <code className="rounded-[4px] border border-border bg-muted px-1.5 py-px font-mono text-[12.5px] text-foreground">
              {componentTag}
            </code>{' '}
            from{' '}
            <code className="rounded-[4px] border border-border bg-muted px-1.5 py-px font-mono text-[12.5px] text-foreground">
              @dentryrocks/lab/react
            </code>
            . Every visual option is mirrored in{' '}
            <code className="rounded-[4px] border border-border bg-muted px-1.5 py-px font-mono text-[12.5px] text-foreground">
              {factoryName}
            </code>
            .
          </p>
        </div>

        <div className="hidden md:block overflow-hidden rounded-[8px] border border-border bg-card/50">
          <table className="w-full table-fixed border-collapse text-left">
            <colgroup>
              <col className="w-[44%]" />
              <col className="w-[38%]" />
              <col className="w-[18%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-border bg-muted/70 text-[12px] font-medium text-subtle">
                <th className="px-4 py-2.5 font-medium">Prop</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Default</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {apiProps.map((row) => {
                const anchorId = `prop-${row.prop.split(/\s|\//)[0]}`;
                return (
                  <tr
                    key={row.prop}
                    id={anchorId}
                    className="group scroll-mt-24 align-top transition-colors hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <code className="font-mono text-[13px] font-medium text-foreground">
                          {row.prop}
                        </code>
                        <a
                          href={`#${anchorId}`}
                          aria-label={`Link to ${row.prop}`}
                          className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 text-subtle hover:text-foreground rounded-sm"
                        >
                          <Link2 className="size-3" strokeWidth={1.5} />
                        </a>
                      </div>
                      <p className="mt-1 text-[13px] leading-[1.55] text-muted-foreground">
                        {row.description}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <code className="inline-block rounded-md border border-tok-type/20 bg-tok-type/10 px-1.5 py-0.5 font-mono text-[12px] leading-[1.5] text-tok-type break-words">
                        {row.type}
                      </code>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[12.5px] text-subtle whitespace-nowrap">
                      {row.defaultValue}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <dl className="md:hidden overflow-hidden rounded-[8px] border border-border bg-card/50 divide-y divide-border">
          {apiProps.map((row) => (
            <div key={row.prop} className="p-4 space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="font-mono text-[13px] font-medium text-foreground">
                  {row.prop}
                </dt>
                {row.defaultValue !== '—' ? (
                  <span className="font-mono text-[12px] text-subtle">
                    {row.defaultValue}
                  </span>
                ) : null}
              </div>
              <dd>
                <code className="inline-block rounded-md border border-tok-type/20 bg-tok-type/10 px-1.5 py-0.5 font-mono text-[12px] text-tok-type">
                  {row.type}
                </code>
              </dd>
              <dd className="pt-0.5 text-[13px] leading-[21px] text-muted-foreground">
                {row.description}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Page footer */}
      <footer className="border-t border-border pt-6 flex flex-wrap items-center justify-between gap-3 text-[13px] text-subtle">
        <span>
          MIT License · {NPM_PACKAGE} {version}
        </span>
        <div className="flex items-center gap-4">
          <a
            href={registryPath}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
          >
            <span>{registryPath}</span>
            <ArrowUpRight className="size-3" strokeWidth={1.5} />
          </a>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
          >
            <span>GitHub</span>
            <ArrowUpRight className="size-3" strokeWidth={1.5} />
          </a>
        </div>
      </footer>
    </div>
  );
}
