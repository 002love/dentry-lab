import { Check, Copy } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { highlightCode, type SupportedLang } from '@/lib/shiki';
import { cn } from '@/lib/utils';

export async function copyTextToClipboard(text: string): Promise<boolean> {
  let ok = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch {
    ok = false;
  }

  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch {
      ok = false;
    }
  }
  return ok;
}

export interface CodeBlockProps {
  code: string;
  lang: SupportedLang;
  filename?: string;
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  className?: string;
  bodyClassName?: string;
  copyButtonId?: string;
  codeContainerId?: string;
  compact?: boolean;
  borderless?: boolean;
  hideHeader?: boolean;
}

export function CodeBlock({
  code,
  lang,
  filename,
  headerLeft,
  headerRight,
  className,
  bodyClassName,
  copyButtonId,
  codeContainerId,
  compact = false,
  borderless = false,
  hideHeader = false,
}: CodeBlockProps) {
  const [html, setHtml] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const timerRef = useRef<number | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    highlightCode(code, lang)
      .then((rendered) => {
        if (active) setHtml(rendered);
      })
      .catch(() => {
        if (active) setHtml(null);
      });
    return () => {
      active = false;
    };
  }, [code, lang]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = scrollWrapRef.current;
    if (!el || compact) {
      setHasOverflow(false);
      return;
    }
    const check = () => {
      setHasOverflow(el.scrollHeight > el.clientHeight + 2);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [html, code, compact]);

  const handleCopy = useCallback(async () => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1500);
    }
  }, [code]);

  const copyButton = (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          id={copyButtonId}
          onClick={handleCopy}
          aria-label={copied ? 'Copied' : 'Copy code'}
          className={cn(
            'press inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 cursor-pointer',
            copied && 'text-foreground'
          )}
        >
          <span className="icon-swap" aria-hidden="true">
            <Copy
              data-shown={copied ? 'false' : 'true'}
              className="size-3.5"
              strokeWidth={1.5}
            />
            <Check
              data-shown={copied ? 'true' : 'false'}
              className="size-3.5"
              strokeWidth={1.75}
            />
          </span>
          <span role="status" className="sr-only">
            {copied ? 'Copied' : ''}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent>{copied ? 'Copied' : 'Copy'}</TooltipContent>
    </Tooltip>
  );

  if (compact) {
    return (
      <div
        className={cn(
          'flex items-center justify-between gap-2 px-4 py-3',
          !borderless && 'rounded-[8px] border border-border bg-card',
          className
        )}
      >
        <div className="scroll-fade-x flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto pr-5">
          <span
            aria-hidden="true"
            className="select-none font-mono text-[13px] text-faint shrink-0"
          >
            $
          </span>
          <div
            id={codeContainerId}
            className="shiki-inline min-w-0 font-mono text-[13px] text-foreground whitespace-nowrap"
          >
            {html ? (
              <div dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <span>{code}</span>
            )}
          </div>
        </div>
        {copyButton}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative flex flex-col overflow-hidden',
        !borderless && 'rounded-xl border border-border bg-card',
        className
      )}
    >
      {!hideHeader ? (
        <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
          <div className="flex items-center gap-3 min-w-0">
            {headerLeft ?? (
              <span className="font-mono text-[12px] text-subtle truncate">
                {filename ?? lang}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerRight}
            {copyButton}
          </div>
        </div>
      ) : null}

      <div
        ref={scrollWrapRef}
        id={codeContainerId}
        className={cn('shiki-wrap flex-1 overflow-auto', bodyClassName)}
      >
        {html ? (
          <div dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre className="m-0 px-5 py-5 font-mono text-[13px] leading-[1.62] text-foreground/90">
            <code>{code}</code>
          </pre>
        )}
      </div>

      {/* Subtle bottom gradient cue only when content actually scrolls */}
      {hasOverflow ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-card/90 to-transparent"
        />
      ) : null}
    </div>
  );
}
