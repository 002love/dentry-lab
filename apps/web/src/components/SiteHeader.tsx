import { ArrowUpRight, Menu, Search, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GITHUB_REPO, GITHUB_URL, NPM_PACKAGE, NPM_URL } from '@/codeGen';
import { BrandMark } from '@/components/BrandMark';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useLabVersion } from '@/lib/useLabVersion';

interface SiteHeaderProps {
  onOpenMobileNav: () => void;
  onOpenSearch: () => void;
  onNavigateHome: () => void;
}

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

function formatStars(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(count);
}

function getSearchShortcutLabel(): string {
  if (typeof navigator === 'undefined') return '⌘K';
  const isApple = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  return isApple ? '⌘K' : 'Ctrl K';
}

export function SiteHeader({
  onOpenMobileNav,
  onOpenSearch,
  onNavigateHome,
}: SiteHeaderProps) {
  const [stars, setStars] = useState<number | null>(null);
  const version = useLabVersion();
  const shortcutLabel = getSearchShortcutLabel();

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    ) {
      return;
    }

    const cacheKey = `gh-stars:${GITHUB_REPO}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached !== null) {
        const parsed = Number(cached);
        if (Number.isFinite(parsed)) {
          setStars(parsed);
          return;
        }
      }
    } catch {
      // Ignore storage restrictions
    }

    const controller = new AbortController();
    fetch(`https://api.github.com/repos/${GITHUB_REPO}`, {
      signal: controller.signal,
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { stargazers_count?: number } | null) => {
        if (data && typeof data.stargazers_count === 'number') {
          setStars(data.stargazers_count);
          try {
            sessionStorage.setItem(cacheKey, String(data.stargazers_count));
          } catch {
            // Ignore storage restrictions
          }
        }
      })
      .catch(() => {
        // Silent fallback when private or rate-limited
      });

    return () => controller.abort();
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-12 w-full items-center justify-between border-b border-border bg-background/85 px-4 backdrop-blur-md lg:px-5">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className="press inline-flex size-8 -ml-1.5 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 lg:hidden cursor-pointer"
        >
          <Menu className="size-4" strokeWidth={1.5} />
        </button>

        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome();
          }}
          className="inline-flex items-center gap-2 text-foreground no-underline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 rounded-sm"
        >
          <BrandMark className="size-3.5 text-foreground shrink-0" />
          <span className="font-mono text-[13px] font-medium tracking-[-0.02em]">
            dentry<span className="text-subtle">/</span>lab
          </span>
        </a>

        <Tooltip>
          <TooltipTrigger asChild>
            <a
              id="npm-version-link"
              href={NPM_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center rounded-sm px-1 py-0.5 font-mono text-[12px] text-subtle tabular-nums transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            >
              v{version}
            </a>
          </TooltipTrigger>
          <TooltipContent>
            {NPM_PACKAGE} v{version} on npm
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="flex items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              id="btn-command-search"
              onClick={onOpenSearch}
              aria-label={`Search lab (${shortcutLabel})`}
              className="press inline-flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer"
            >
              <Search className="size-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden sm:inline-flex items-center rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] leading-none text-subtle">
                {shortcutLabel}
              </kbd>
            </button>
          </TooltipTrigger>
          <TooltipContent>Search effects &amp; presets ({shortcutLabel})</TooltipContent>
        </Tooltip>

        <span className="h-3.5 w-px bg-border" aria-hidden="true" />

        <Tooltip>
          <TooltipTrigger asChild>
            <a
              id="github-link"
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="press inline-flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            >
              <GitHubIcon className="size-3.5 text-foreground/90" />
              {stars !== null ? (
                <span className="inline-flex items-center gap-1 font-mono text-[12px] tabular-nums text-foreground/90">
                  <Star className="size-3 text-subtle" strokeWidth={1.5} />
                  <span id="github-stars">{formatStars(stars)}</span>
                </span>
              ) : (
                <>
                  <span className="hidden sm:inline text-foreground/90">GitHub</span>
                  <span id="github-stars" className="sr-only">
                    Star on GitHub
                  </span>
                  <ArrowUpRight className="size-3.5 text-subtle" strokeWidth={1.5} />
                </>
              )}
            </a>
          </TooltipTrigger>
          <TooltipContent>{GITHUB_REPO} on GitHub</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
