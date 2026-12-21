import * as React from 'react';
import * as SliderPrimitive from '@radix-ui/react-slider';
import { cn } from '@/lib/cn';

export interface SliderProps {
  id?: string;
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  /** Formats the readout, e.g. `v => `${v}%``. */
  format?: (value: number) => string;
  onValueChange: (value: number) => void;
  disabled?: boolean;
  hint?: string;
  className?: string;
  /** Hides the visible label; an accessible name is still required. */
  hideLabel?: boolean;
  'aria-label'?: string;
}

/**
 * Labelled slider with a numeric readout. Radix handles keyboard, pointer and
 * touch interaction; Arrow keys step, Home/End jump to the bounds.
 */
export function Slider({
  id,
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  format,
  onValueChange,
  disabled,
  hint,
  className,
  hideLabel,
  ...aria
}: SliderProps) {
  const labelId = React.useId();
  const readout = format ? format(value) : String(Math.round(value * 100) / 100);
  return (
    <div className={cn('grid gap-1.5', className)}>
      {hideLabel ? null : (
        <div className="flex items-baseline justify-between gap-3">
          <span id={labelId} className="text-xs font-medium text-[var(--text-secondary)]">
            {label}
          </span>
          <span className="numeric text-xs text-[var(--text-tertiary)]" aria-hidden="true">
            {readout}
          </span>
        </div>
      )}
      <SliderPrimitive.Root
        id={id}
        className="relative flex h-4 w-full touch-none items-center select-none data-[disabled]:opacity-45"
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={(next) => {
          const first = next[0];
          if (typeof first === 'number') onValueChange(first);
        }}
      >
        <SliderPrimitive.Track className="relative h-[3px] w-full grow rounded-[var(--r-full)] bg-[var(--border-strong)]">
          <SliderPrimitive.Range className="absolute h-full rounded-[var(--r-full)] bg-[var(--text-primary)]" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-label={aria['aria-label'] ?? label}
          aria-labelledby={hideLabel ? undefined : labelId}
          className={cn(
            'block size-3 rounded-full border border-[var(--border-strong)] bg-[var(--surface-1)] shadow-sm',
            'transition-transform duration-[var(--duration-fast)] hover:scale-110',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
          )}
        />
      </SliderPrimitive.Root>
      {hint ? <p className="text-2xs text-[var(--text-tertiary)]">{hint}</p> : null}
    </div>
  );
}
