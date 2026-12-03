import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  dataAttrName?: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  dataAttrName,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      className={cn(
        'grid gap-0.5 rounded-[6px] bg-white/[0.045] p-0.5',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const dataProps = dataAttrName ? { [dataAttrName]: opt.value } : {};
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            {...dataProps}
            className={cn(
              'h-6 rounded-[4px] px-2 text-[12px] font-medium transition-[background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1',
              active
                ? 'bg-accent text-foreground shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
