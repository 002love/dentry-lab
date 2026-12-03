import { Check, Copy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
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
  className?: string;
  maxHeightClass?: string;
  copyButtonId?: string;
  codeContainerId?: string;
  compact?: boolean;
}

export function CodeBlock({
  code,
  lang,
  filename,
  className,
  maxHeightClass = 'max-h-[420px]',
  copyButtonId,
  codeContainerId,
  compact = false,
}: CodeBlockProps) {
  const [html, setHtml] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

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

  const handleCopy = useCallback(async () => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    }
  }, [code]);

  if (compact) {
    return (
      <div
        className={cn(
          'relative flex items-center justify-between gap-3 rounded-lg border border-border bg-[#0b0b0e] px-3.5 py-2.5',
          className
        )}
      >
        <div
          id={codeContainerId}
          className="min-w-0 flex-1 overflow-x-auto font-mono text-[12.5px] text-zinc-200 whitespace-nowrap"
        >
          {code}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          id={copyButtonId}
          onClick={handleCopy}
          className={cn(
            'shrink-0 border border-border/80 bg-secondary/60',
            copied && 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
          )}
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </Button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-border bg-[#0b0b0e]',
        className
      )}
    >
      <div className="flex items-center justify-between border-b border-border bg-[#0f0f13] px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11.5px] text-muted-foreground">
            {filename ?? lang}
          </span>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="xs"
          id={copyButtonId}
          onClick={handleCopy}
          className={cn(
            copied && 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
          )}
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          <span>{copied ? 'Copied' : 'Copy Code'}</span>
        </Button>
      </div>

      <div
        id={codeContainerId}
        className={cn('shiki-wrap overflow-auto', maxHeightClass)}
      >
        {html ? (
          <div dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre className="m-0 p-4 font-mono text-[12.5px] leading-relaxed text-zinc-300">
            <code>{code}</code>
          </pre>
        )}
      </div>
    </div>
  );
}
