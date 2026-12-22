import * as React from 'react';
import { cn } from '@/lib/cn';

/** Colour identity for a fader's gradient rail. */
export type FaderTone = 'base' | 'speed' | 'dark' | 'hue' | 'mint' | 'cool' | 'warm' | 'ember';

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
  /** Gradient rail identity. Defaults to mint. */
  tone?: FaderTone;
  'aria-label'?: string;
}

/** How many decimal places a step implies, so values stay exact. */
function decimalsFor(step: number): number {
  const text = String(step);
  const dot = text.indexOf('.');
  if (dot === -1) return 0;
  return Math.min(6, text.length - dot - 1);
}

/**
 * Gradient fader with a live numeric readout.
 *
 * A native `<input type="range">` sits over a painted 28px rail: the browser
 * owns pointer and touch dragging, and the keyboard handler below owns
 * Arrow/Home/End stepping so behaviour is identical in every browser and in
 * tests. The white thumb (34px) intentionally overhangs the rail, so a fader
 * must never live inside an `overflow: hidden` ancestor.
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
  tone = 'mint',
  ...aria
}: SliderProps) {
  const generatedId = React.useId();
  const controlId = id ?? `${generatedId}-slider`;
  const readout = format ? format(value) : String(Math.round(value * 100) / 100);
  const stepSize = step > 0 ? step : 1;
  const decimals = decimalsFor(stepSize);

  const commit = React.useCallback(
    (next: number) => {
      const clamped = Math.min(max, Math.max(min, next));
      onValueChange(Number(clamped.toFixed(decimals)));
    },
    [decimals, max, min, onValueChange],
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    const page = stepSize * 10;
    let next: number | undefined;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = value + stepSize;
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = value - stepSize;
        break;
      case 'PageUp':
        next = value + page;
        break;
      case 'PageDown':
        next = value - page;
        break;
      case 'Home':
        next = min;
        break;
      case 'End':
        next = max;
        break;
      default:
        return;
    }
    event.preventDefault();
    commit(next);
  };

  return (
    <div className={cn('grid gap-1.5', className)}>
      {hideLabel ? null : (
        <div className="flex items-baseline justify-between gap-3">
          <label
            htmlFor={controlId}
            className="cursor-pointer text-[0.625rem] font-medium tracking-[0.14em] text-[var(--text-tertiary)] uppercase"
          >
            {label}
          </label>
          <output
            htmlFor={controlId}
            className="numeric text-[0.6875rem] leading-none text-[var(--fader-accent)]"
          >
            {readout}
          </output>
        </div>
      )}
      <div className="kefe-fader" data-tone={tone} data-disabled={disabled ? 'true' : undefined}>
        <input
          id={controlId}
          type="range"
          min={min}
          max={max}
          step={stepSize}
          value={value}
          disabled={disabled}
          aria-label={aria['aria-label'] ?? (hideLabel ? label : undefined)}
          aria-valuenow={value}
          aria-valuetext={readout}
          onChange={(event) => {
            const next = event.currentTarget.valueAsNumber;
            commit(Number.isFinite(next) ? next : Number(event.currentTarget.value));
          }}
          onKeyDown={handleKeyDown}
        />
      </div>
      {hint ? <p className="text-2xs text-[var(--text-tertiary)]">{hint}</p> : null}
    </div>
  );
}
