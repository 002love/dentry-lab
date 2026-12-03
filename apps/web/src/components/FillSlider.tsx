import * as SliderPrimitive from '@radix-ui/react-slider';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export interface FillSliderProps {
  label: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  valueId?: string;
  onChange: (value: number) => void;
  /** Fires when user finishes dragging, commits typed input, or clicks reset dot */
  onCommit?: (value: number) => void;
  /** Optional parser when user edits the numeric value directly */
  parseInput?: (raw: string) => number | null;
}

export function FillSlider({
  label,
  value,
  defaultValue,
  min,
  max,
  step,
  displayValue,
  valueId,
  onChange,
  onCommit,
  parseInput,
}: FillSliderProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isModified = Math.abs(value - defaultValue) > step * 0.25;
  const defaultPct = Math.max(0, Math.min(100, ((defaultValue - min) / (max - min)) * 100));

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const startEditing = () => {
    setDraft(String(value));
    setEditing(true);
  };

  const commitDraft = () => {
    const parsed = parseInput ? parseInput(draft) : Number(draft.replace(/[^0-9.-]/g, ''));
    if (parsed !== null && Number.isFinite(parsed)) {
      const clamped = Math.max(min, Math.min(max, parsed));
      onChange(clamped);
      onCommit?.(clamped);
    }
    setEditing(false);
  };

  return (
    <div className="group relative flex h-7 w-full items-center rounded-[6px] select-none">
      <SliderPrimitive.Root
        aria-label={label}
        aria-valuetext={displayValue}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
        onValueCommit={([v]) => onCommit?.(v)}
        className="relative flex h-full w-full touch-none items-center cursor-ew-resize"
      >
        <SliderPrimitive.Track className="relative h-full w-full overflow-hidden rounded-[6px] bg-white/[0.06] transition-colors duration-150 group-hover:bg-white/[0.085]">
          <SliderPrimitive.Range className="absolute h-full bg-white/[0.14] transition-colors duration-150 group-hover:bg-white/[0.19]" />
          <span
            aria-hidden="true"
            style={{ left: `${defaultPct}%` }}
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/[0.18]"
          />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-valuetext={displayValue}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'F2') {
              e.preventDefault();
              startEditing();
            }
          }}
          className="block h-3.5 w-[2px] rounded-full bg-foreground/90 opacity-35 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
        />
      </SliderPrimitive.Root>

      {/* Label + tabular value overlay */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-2.5">
        <div className="flex items-center min-w-0">
          {isModified ? (
            <button
              type="button"
              title={`Reset ${label} to default`}
              aria-label={`Reset ${label} to default`}
              onClick={(e) => {
                e.stopPropagation();
                onChange(defaultValue);
                onCommit?.(defaultValue);
              }}
              className="pointer-events-auto flex size-6 -ml-2 mr-0.5 items-center justify-center rounded-md cursor-pointer group/dot focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px]"
            >
              <span className="size-1.5 rounded-full bg-foreground/75 transition-transform group-hover/dot:scale-125 group-hover/dot:bg-foreground" />
            </button>
          ) : null}
          <span
            className={cn(
              'truncate text-[12.5px] font-normal transition-colors duration-150',
              isModified
                ? 'text-foreground/90'
                : 'text-muted-foreground group-hover:text-foreground/90'
            )}
          >
            {label}
          </span>
        </div>

        {editing ? (
          <input
            ref={inputRef}
            type="text"
            inputMode="decimal"
            aria-label={`${label} value`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') commitDraft();
              if (e.key === 'Escape') setEditing(false);
            }}
            className="pointer-events-auto w-14 rounded bg-popover px-1 py-0.5 text-right font-mono text-[12px] text-foreground tabular-nums outline-1 outline-border-strong"
          />
        ) : (
          <span
            id={valueId}
            onDoubleClick={(e) => {
              e.stopPropagation();
              startEditing();
            }}
            title="Double-click or press Enter on slider to edit"
            className="pointer-events-auto cursor-text font-mono text-[12px] text-foreground/90 tabular-nums"
          >
            {displayValue}
          </span>
        )}
      </div>
    </div>
  );
}
