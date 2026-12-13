import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(__dirname, '..');
const distDir = resolve(appDir, 'dist');
const docs = JSON.parse(readFileSync(resolve(appDir, 'src/lib/docs-content.json'), 'utf8'));
const labPkg = JSON.parse(
  readFileSync(resolve(appDir, '../../packages/lab/package.json'), 'utf8'),
);

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderHomeRootHtml() {
  const effectLinks = docs.effects
    .map(
      (ef) => `<article class="rounded-[6px] border border-border bg-card p-5 space-y-2">
        <div class="font-mono text-[12px] text-subtle">${escapeHtml(ef.technique)}</div>
        <h3 class="text-[17px] font-medium text-foreground"><a href="/effects/${escapeHtml(ef.id)}/">${escapeHtml(ef.name)}</a></h3>
        <p class="text-[14px] leading-[1.55] text-muted-foreground">${escapeHtml(ef.summary)}</p>
        <p class="font-mono text-[12px] text-subtle">${escapeHtml(ef.subpath)}</p>
      </article>`,
    )
    .join('\n');

  const formatsHtml = docs.formats
    .map(
      (f) => `<div class="py-3 space-y-1">
        <dt class="font-mono text-[12.5px] text-foreground">${escapeHtml(f.label)}</dt>
        <dd class="text-[13.5px] leading-[1.55] text-muted-foreground">${escapeHtml(f.detail)}</dd>
      </div>`,
    )
    .join('\n');

  const stepsHtml = docs.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('\n');
  const limitsHtml = docs.limitations.map((l) => `<li>${escapeHtml(l)}</li>`).join('\n');

  const faqHtml = docs.faq
    .map(
      (item) => `<div class="py-4 space-y-1.5">
        <h3 class="text-[15px] font-medium text-foreground">${escapeHtml(item.question)}</h3>
        <p class="text-[14px] leading-[1.6] text-muted-foreground">${escapeHtml(item.answer)}</p>
      </div>`,
    )
    .join('\n');

  return `<div class="min-h-screen bg-background text-foreground">
  <header class="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between px-5 sm:px-8 border-b border-border">
    <a href="/" class="font-mono text-[14px] font-medium text-foreground">dentry/lab</a>
    <nav class="flex items-center gap-4 text-[13px] text-muted-foreground">
      <a href="/effects/spectral/">Effects</a>
      <a href="/llms.txt">llms.txt</a>
      <a href="https://github.com/002love/dentry-lab">GitHub</a>
    </nav>
  </header>

  <main class="mx-auto w-full max-w-[1280px] px-5 sm:px-8 space-y-16 py-12">
    <section class="max-w-[760px] space-y-4">
      <h1 class="text-[40px] sm:text-[54px] font-medium tracking-[-0.04em] leading-[1.05] text-foreground">WebGL2 transitions for live React DOM.</h1>
      <p class="text-[16px] leading-[1.6] text-muted-foreground">Seven GPU shader and procedural SVG effects that animate state changes on real cards and buttons without DOM snapshots or layout shift. 0 runtime dependencies, 1 shared WebGL2 context, React 18+ and Vanilla TypeScript.</p>
      <pre class="p-3 rounded-[6px] border border-border bg-card font-mono text-[13px]"><code>pnpm add @dentryrocks/lab</code></pre>
    </section>

    <section id="effects" class="border-t border-border pt-12 space-y-6">
      <h2 class="text-[28px] font-medium tracking-[-0.03em] text-foreground">Seven transitions, one React API.</h2>
      <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">${effectLinks}</div>
    </section>

    <section id="documentation" class="border-t border-border pt-12 max-w-[760px] space-y-8">
      <div class="space-y-3">
        <h2 class="text-[26px] font-medium tracking-[-0.03em] text-foreground">${escapeHtml(docs.overview.heading)}</h2>
        ${docs.overview.paragraphs.map((p) => `<p class="text-[14.5px] leading-[1.6] text-muted-foreground">${escapeHtml(p)}</p>`).join('\n')}
      </div>

      <div class="space-y-3">
        <h3 class="text-[15px] font-medium text-foreground">Input &amp; Output Formats</h3>
        <dl class="divide-y divide-border border-y border-border">${formatsHtml}</dl>
      </div>

      <div class="space-y-3">
        <h3 class="text-[15px] font-medium text-foreground">${escapeHtml(docs.concreteExample.heading)}</h3>
        <p class="font-mono text-[12px] text-subtle">${escapeHtml(docs.concreteExample.inputLabel)}</p>
        <pre class="p-4 rounded-[6px] border border-border bg-card overflow-x-auto font-mono text-[13px] leading-[1.6]"><code>${escapeHtml(docs.concreteExample.input)}</code></pre>
        <p class="font-mono text-[12px] text-subtle">${escapeHtml(docs.concreteExample.outputLabel)}</p>
        <pre class="p-4 rounded-[6px] border border-border bg-card overflow-x-auto font-mono text-[13px] leading-[1.6]"><code>${escapeHtml(docs.concreteExample.output)}</code></pre>
      </div>

      <div class="space-y-3">
        <h3 class="text-[15px] font-medium text-foreground">How to Use</h3>
        <ol class="list-decimal pl-5 space-y-2 text-[14px] leading-[1.6] text-muted-foreground">${stepsHtml}</ol>
      </div>

      <div class="space-y-3">
        <h3 class="text-[15px] font-medium text-foreground">Limits &amp; Constraints</h3>
        <ul class="list-disc pl-5 space-y-2 text-[14px] leading-[1.6] text-muted-foreground">${limitsHtml}</ul>
      </div>
    </section>

    <section id="faq" class="border-t border-border pt-12 max-w-[760px] space-y-4">
      <h2 class="text-[24px] font-medium tracking-[-0.02em] text-foreground">Frequently Asked Questions</h2>
      <div class="divide-y divide-border border-y border-border">${faqHtml}</div>
    </section>
  </main>

  <footer class="mx-auto w-full max-w-[1280px] px-5 sm:px-8 border-t border-border py-8 text-[13px] text-subtle flex flex-wrap justify-between gap-4">
    <span>@dentryrocks/lab v${escapeHtml(labPkg.version)} · MIT License</span>
    <div class="flex flex-wrap gap-5">
      <a href="https://www.npmjs.com/package/@dentryrocks/lab">npm</a>
      <a href="https://github.com/002love/dentry-lab">GitHub</a>
      <a href="/llms.txt">llms.txt</a>
      <a href="/llms-full.txt">llms-full.txt</a>
      <a href="/sitemap.xml">sitemap.xml</a>
      <a href="https://dentry.rocks/">dentry.rocks</a>
    </div>
  </footer>
</div>`;
}

function renderEffectRootHtml(effect) {
  const otherLinks = docs.effects
    .filter((other) => other.id !== effect.id)
    .map(
      (other) =>
        `<li><a href="/effects/${escapeHtml(other.id)}/">${escapeHtml(other.name)}</a> — ${escapeHtml(other.summary)}</li>`,
    )
    .join('\n');

  return `<div class="min-h-screen bg-background text-foreground">
  <header class="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between px-5 sm:px-8 border-b border-border">
    <div class="flex items-center gap-2 font-mono text-[14px]">
      <a href="/" class="font-medium text-foreground">dentry/lab</a>
      <span class="text-subtle">/ effects / ${escapeHtml(effect.id)}</span>
    </div>
    <nav class="flex items-center gap-4 text-[13px] text-muted-foreground">
      <a href="/">All effects</a>
      <a href="/llms.txt">llms.txt</a>
      <a href="https://github.com/002love/dentry-lab">GitHub</a>
    </nav>
  </header>

  <main class="mx-auto w-full max-w-[960px] px-5 sm:px-8 py-12 space-y-10">
    <article class="space-y-8">
      <header class="space-y-3">
        <p class="font-mono text-[12px] text-subtle">${escapeHtml(effect.technique)} · ${escapeHtml(effect.subpath)}</p>
        <h1 class="text-[32px] sm:text-[42px] font-medium tracking-[-0.03em] leading-[1.1] text-foreground">${escapeHtml(effect.name)}</h1>
        <p class="text-[16px] leading-[1.6] text-muted-foreground">${escapeHtml(effect.summary)}</p>
      </header>

      <section class="space-y-2.5">
        <h2 class="text-[18px] font-medium text-foreground">Install</h2>
        <pre class="p-4 rounded-[6px] border border-border bg-card overflow-x-auto font-mono text-[13px] leading-[1.6]"><code>pnpm add @dentryrocks/lab
# or via shadcn CLI:
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/${escapeHtml(effect.registrySlug)}.json</code></pre>
      </section>

      <section class="space-y-2.5">
        <h2 class="text-[18px] font-medium text-foreground">React Usage (${escapeHtml(effect.component)})</h2>
        <pre class="p-4 rounded-[6px] border border-border bg-card overflow-x-auto font-mono text-[13px] leading-[1.6]"><code>${escapeHtml(effect.reactCode)}</code></pre>
      </section>

      <section class="space-y-2.5">
        <h2 class="text-[18px] font-medium text-foreground">Vanilla TypeScript Usage</h2>
        <pre class="p-4 rounded-[6px] border border-border bg-card overflow-x-auto font-mono text-[13px] leading-[1.6]"><code>${escapeHtml(effect.vanillaCode)}</code></pre>
      </section>

      <section class="space-y-2.5">
        <h2 class="text-[18px] font-medium text-foreground">Key Options &amp; Presets</h2>
        <p class="text-[14.5px] leading-[1.6] text-muted-foreground">${escapeHtml(effect.props)}</p>
      </section>

      <section class="space-y-2.5">
        <h2 class="text-[18px] font-medium text-foreground">Limits &amp; Runtime Behavior</h2>
        <ul class="list-disc pl-5 space-y-2 text-[14px] leading-[1.6] text-muted-foreground">
          ${docs.limitations.map((l) => `<li>${escapeHtml(l)}</li>`).join('\n')}
        </ul>
      </section>

      <section class="space-y-2.5 border-t border-border pt-6">
        <h2 class="text-[18px] font-medium text-foreground">Other @dentryrocks/lab Effects</h2>
        <ul class="list-disc pl-5 space-y-2 text-[14px] leading-[1.6] text-muted-foreground">${otherLinks}</ul>
      </section>
    </article>
  </main>

  <footer class="mx-auto w-full max-w-[960px] px-5 sm:px-8 border-t border-border py-8 text-[13px] text-subtle flex flex-wrap justify-between gap-4">
    <a href="/">← Back to dentry/lab</a>
    <div class="flex gap-4 font-mono">
      <a href="/r/${escapeHtml(effect.registrySlug)}.json">/r/${escapeHtml(effect.registrySlug)}.json</a>
      <a href="/llms.txt">/llms.txt</a>
      <a href="https://dentry.rocks/">dentry.rocks</a>
    </div>
  </footer>
</div>`;
}

function renderEffectPageHtml(effect, headAssetTags) {
  const canonicalUrl = `https://lab.dentry.rocks/effects/${effect.id}/`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: `${effect.name} (@dentryrocks/lab)`,
        description: effect.description,
        url: canonicalUrl,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        codeRepository: 'https://github.com/002love/dentry-lab',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'dentry/lab', item: 'https://lab.dentry.rocks/' },
          { '@type': 'ListItem', position: 2, name: effect.name, item: canonicalUrl },
        ],
      },
    ],
  };

  return `<!doctype html>
<html lang="en" data-type="software" data-radius="sharp">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="page-type" content="software" />
    <meta name="site-kind" content="software" />
    <meta name="theme-color" content="#0c0d0e" />
    <title>${escapeHtml(effect.title)}</title>
    <meta name="description" content="${escapeHtml(effect.description)}" />
    <link rel="canonical" href="${canonicalUrl}" />
    <meta property="og:site_name" content="dentry/lab" />
    <meta property="og:url" content="${canonicalUrl}" />
    <meta property="og:title" content="${escapeHtml(effect.title)}" />
    <meta property="og:description" content="${escapeHtml(effect.description)}" />
    <meta property="og:type" content="website" />
    <meta property="og:image" content="https://lab.dentry.rocks/og.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="https://lab.dentry.rocks/og.png" />
    <meta name="twitter:title" content="${escapeHtml(effect.title)}" />
    <meta name="twitter:description" content="${escapeHtml(effect.description)}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
    ${headAssetTags}
  </head>
  <body>
    <div id="root">${renderEffectRootHtml(effect)}</div>
  </body>
</html>
`;
}

function renderEffectMarkdown(effect) {
  const canonicalUrl = `https://lab.dentry.rocks/effects/${effect.id}/`;
  return `# ${effect.name} (\`${effect.subpath}\`)

> ${effect.summary}

- Canonical URL: ${canonicalUrl}
- Technique: ${effect.technique}
- Registry Item: https://lab.dentry.rocks/r/${effect.registrySlug}.json
- Full API Reference: https://lab.dentry.rocks/llms-full.txt

## Install

\`\`\`bash
pnpm add @dentryrocks/lab
# or shadcn CLI
pnpm dlx shadcn@latest add https://lab.dentry.rocks/r/${effect.registrySlug}.json
\`\`\`

## React Usage (\`${effect.component}\`)

\`\`\`tsx
${effect.reactCode}
\`\`\`

## Vanilla TypeScript Usage

\`\`\`ts
${effect.vanillaCode}
\`\`\`

## Key Options & Presets

${effect.props}

## Limits & Runtime Notes

${docs.limitations.map((l) => `- ${l}`).join('\n')}
`;
}

// 1. Inject prerendered SSR HTML into dist/index.html
const indexPath = resolve(distDir, 'index.html');
const indexHtml = readFileSync(indexPath, 'utf8');

if (!indexHtml.includes('<div id="root"></div>')) {
  throw new Error('Expected <div id="root"></div> in dist/index.html');
}

// Extract built module script and stylesheet tags injected by Vite into <head>
const assetMatches = indexHtml.match(
  /<script type="module"[^>]*><\/script>|<link rel="stylesheet"[^>]*>/g,
);
const headAssetTags = assetMatches ? assetMatches.join('\n    ') : '';

const prerenderedIndex = indexHtml.replace(
  '<div id="root"></div>',
  `<div id="root">${renderHomeRootHtml()}</div>`,
);
writeFileSync(indexPath, prerenderedIndex, 'utf8');

// 2. Generate per-effect static pages (HTML with full interactive Vite bundle + Markdown)
for (const effect of docs.effects) {
  const outDir = resolve(distDir, 'effects', effect.id);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, 'index.html'), renderEffectPageHtml(effect, headAssetTags), 'utf8');
  writeFileSync(resolve(outDir, 'index.md'), renderEffectMarkdown(effect), 'utf8');
}

console.log(`Prerendered dist/index.html and ${docs.effects.length} effect pages.`);
