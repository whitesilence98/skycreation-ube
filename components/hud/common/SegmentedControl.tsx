'use client';

import { cn } from '@/lib/cn';

export interface Segment<T extends string> {
  id: T;
  label: string;
}

/**
 * The two/three-button mode switch the asset panels use (MESH | TEX).
 *
 * `aria-pressed` on each button rather than a tablist: these are independent
 * toggles that swap the list below, not keyboard-arrow-navigable tabs, and the
 * existing panels already expose them this way.
 */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  segments: ReadonlyArray<Segment<T>>;
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn('flex items-stretch gap-1 p-1 rounded bg-surface border border-outline-variant', className)}
    >
      {segments.map((segment) => (
        <button
          key={segment.id}
          type="button"
          onClick={() => onChange(segment.id)}
          aria-pressed={value === segment.id}
          className={cn(
            'flex-1 min-h-[28px] px-2 rounded-sm font-mono text-[10px] uppercase transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary',
            value === segment.id
              ? 'bg-surface-container-high text-on-surface border border-outline-variant'
              : 'text-on-surface-variant hover:text-on-surface',
          )}
        >
          {segment.label}
        </button>
      ))}
    </div>
  );
}
