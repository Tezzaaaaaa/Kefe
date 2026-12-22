import * as React from 'react';
import type { ControlDefinition, ControlOption } from '@/engine/contracts';
import { Field, Input, Select, Slider, Switch } from '@/design/primitives';
import type { FaderTone } from '@/design/primitives';
import { cn } from '@/lib/cn';

/** Gives each renderer fader a rail colour that matches what it controls. */
function faderTone(control: ControlDefinition): FaderTone {
  const text = `${control.key} ${control.label}`.toLowerCase();
  if (/hue|spectrum/.test(text)) return 'hue';
  if (/speed|tempo|rate|motion/.test(text)) return 'speed';
  if (/dark|fade|shadow|vignette|blur/.test(text)) return 'dark';
  if (/warm|glow|heat|ember|fire/.test(text)) return 'warm';
  if (/cool|tint|saturat|colou?r/.test(text)) return 'cool';
  return 'mint';
}

/* ------------------------------------------------------------------ colour */

const HEX = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i;

interface ColorFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}

/** Swatch + hex entry. Invalid values are rejected rather than stored. */
export function ColorField({ id, label, value, onChange }: ColorFieldProps) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);

  const commit = (next: string) => {
    if (HEX.test(next)) onChange(next.toLowerCase());
    else setDraft(value);
  };

  return (
    <div className="flex items-center justify-between gap-2 py-0.5">
      <label htmlFor={id} className="text-xs font-medium text-[var(--text-secondary)]">
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <input
          aria-label={`${label} colour picker`}
          type="color"
          value={HEX.test(value) ? value : '#000000'}
          onChange={(event) => onChange(event.target.value)}
          className="size-7 cursor-pointer rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-transparent p-0.5 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-[2px] [&::-webkit-color-swatch]:border-0"
        />
        <input
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit(draft);
          }}
          spellCheck={false}
          maxLength={7}
          className="numeric h-7 w-[86px] rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)]"
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- renderer UI */

interface RendererControlsProps {
  controls: ControlDefinition[];
  config: Record<string, string | number | boolean>;
  onChange: (key: string, value: number | string | boolean) => void;
  idPrefix: string;
}

/**
 * Renders an inspector for a renderer's declared controls. Adding a control to
 * a renderer automatically produces a consistent, accessible editor.
 */
export function RendererControls({ controls, config, onChange, idPrefix }: RendererControlsProps) {
  if (controls.length === 0) return null;
  const groups: { group: string | null; controls: ControlDefinition[] }[] = [];
  for (const control of controls) {
    const group = control.group ?? null;
    const last = groups[groups.length - 1];
    if (last && last.group === group) last.controls.push(control);
    else groups.push({ group, controls: [control] });
  }

  return (
    <div className="grid gap-4">
      {groups.map((section, sectionIndex) => (
        <div key={section.group ?? `section-${sectionIndex}`} className="grid gap-3">
          {section.group ? <p className="eyebrow">{section.group}</p> : null}
          {section.controls.map((control) => {
            const id = `${idPrefix}-${control.key}`;
            const value = config[control.key] ?? control.default;
            if (control.type === 'slider') {
              return (
                <Slider
                  key={control.key}
                  id={id}
                  label={control.label}
                  value={typeof value === 'number' ? value : Number(control.default)}
                  min={control.min}
                  max={control.max}
                  step={control.step}
                  format={
                    control.format ??
                    ((next: number) => (control.max !== undefined && control.max <= 1
                      ? `${Math.round(next * 100)}%`
                      : String(Math.round(next * 10) / 10)))
                  }
                  hint={control.hint}
                  tone={faderTone(control)}
                  onValueChange={(next) => onChange(control.key, next)}
                />
              );
            }
            if (control.type === 'switch') {
              return (
                <Switch
                  key={control.key}
                  id={id}
                  label={control.label}
                  description={control.hint}
                  checked={Boolean(value)}
                  onCheckedChange={(next) => onChange(control.key, next)}
                />
              );
            }
            if (control.type === 'text') {
              return (
                <Field key={control.key} label={control.label} htmlFor={id} hint={control.hint}>
                  <Input
                    id={id}
                    aria-label={control.label}
                    value={String(value)}
                    onChange={(event) => onChange(control.key, event.target.value)}
                  />
                </Field>
              );
            }
            if (control.type === 'select') {
              const options: ControlOption[] = control.options ?? [];
              return (
                <Field key={control.key} label={control.label} htmlFor={id} hint={control.hint}>
                  <Select
                    id={id}
                    aria-label={control.label}
                    value={String(value)}
                    onValueChange={(next) => onChange(control.key, next)}
                    options={options}
                  />
                </Field>
              );
            }
            return (
              <ColorField
                key={control.key}
                id={id}
                label={control.label}
                value={typeof value === 'string' ? value : String(control.default)}
                onChange={(next) => onChange(control.key, next)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ option picker */

export interface PickerItem {
  id: string;
  name: string;
  description: string;
  category: string;
  disabled?: boolean;
}

interface TreatmentPickerProps {
  label: string;
  items: PickerItem[];
  value: string;
  onSelect: (id: string) => void;
  columns?: 1 | 2;
}

/** Radio-style catalogue picker used by effects, backgrounds and visualisers. */
export function TreatmentPicker({ label, items, value, onSelect, columns = 1 }: TreatmentPickerProps) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('grid gap-1.5', columns === 2 && 'sm:grid-cols-2')}>
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={item.disabled}
            onClick={() => onSelect(item.id)}
            className={cn(
              'group relative flex flex-col gap-0.5 rounded-[var(--r-md)] border p-2.5 text-left transition-colors duration-[var(--duration-fast)]',
              selected
                ? 'border-[var(--border-strong)] bg-[var(--surface-3)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-2)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]',
              item.disabled && 'cursor-not-allowed opacity-45',
            )}
          >
            <span className="flex items-center gap-1.5">
              <span className="text-sm font-medium text-[var(--text-primary)]">{item.name}</span>
              <span className="ml-auto rounded-[var(--r-full)] border border-[var(--border-subtle)] px-1.5 py-px text-2xs text-[var(--text-tertiary)]">
                {item.category}
              </span>
            </span>
            <span className="text-2xs leading-relaxed text-[var(--text-tertiary)]">{item.description}</span>
            {selected ? (
              <span
                className="absolute -top-px left-2.5 h-[2px] w-8 rounded-full bg-[var(--brand)]"
                aria-hidden="true"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
