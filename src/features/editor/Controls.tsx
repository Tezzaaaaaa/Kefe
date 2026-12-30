import * as React from 'react';
import type { ControlDefinition } from '@/engine/contracts';
import { Button, Field, Input, Select, Slider, Switch } from '@/design/primitives';
import type { FaderTone } from '@/design/primitives';
import { cn } from '@/lib/cn';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { RendererThumb } from '@/features/libraries/RendererThumb';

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
  hint?: string;
}

/** Swatch + hex entry. Invalid values are rejected rather than stored. */
export function ColorField({ id, label, value, onChange, hint }: ColorFieldProps) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);

  const commit = (next: string) => {
    if (HEX.test(next)) onChange(next.toLowerCase());
    else setDraft(value);
  };

  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-[var(--text-secondary)]">
        {label}
      </label>
      <div className="flex items-center justify-between gap-2">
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
      {hint ? <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">{hint}</p> : null}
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

/** Infer a useful section for older renderer schemas that predate named groups. */
function inferredGroup(control: ControlDefinition): string {
  const key = `${control.key} ${control.label}`.toLowerCase();
  if (/audio|react|sensitivity|gain|bass|treble|mid|beat|pulse/.test(key)) return 'Audio response';
  if (/speed|motion|drift|rotation|spin|flow|travel|stagger|tempo|rate|bounce|smoothing/.test(key)) return 'Motion';
  if (/position|placement|align|scale|size|spacing|padding|margin|width|height|layout|words|rows|lines/.test(key)) return 'Layout';
  if (/text|caption|label|font|letter|word|cursor|case|type/.test(key)) return 'Typography';
  return 'Appearance';
}

/**
 * Compact shadcnspace inspector. Every renderer keeps its own controls, while
 * the presentation, section hierarchy and control rhythm stay consistent.
 */
export function RendererControls({ controls, config, onChange, idPrefix }: RendererControlsProps) {
  if (controls.length === 0) {
    return (
      <p className="rounded-[var(--r-md)] border border-dashed border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-3 text-xs leading-relaxed text-[var(--text-tertiary)]">
        This renderer uses its built-in design and shared stage settings; there are no additional renderer-specific controls.
      </p>
    );
  }

  const groups: { group: string; controls: ControlDefinition[] }[] = [];
  for (const control of controls) {
    const group = control.group?.trim() || inferredGroup(control);
    const existing = groups.find((section) => section.group === group);
    if (existing) existing.controls.push(control);
    else groups.push({ group, controls: [control] });
  }

  return (
    <div className="grid gap-3">
      {groups.map((section) => (
        <section
          key={section.group}
          aria-label={section.group}
          className="grid min-w-0 gap-3 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="eyebrow">{section.group}</h4>
            <span className="numeric text-2xs text-[var(--text-tertiary)]">{section.controls.length}</span>
          </div>
          <div className="grid min-w-0 gap-x-4 gap-y-4 sm:grid-cols-2">
            {section.controls.map((control) => {
              const id = `${idPrefix}-${control.key}`;
              const value = config[control.key] ?? control.default;
              const fullWidth = control.type === 'switch' || control.type === 'text';
              const className = fullWidth ? 'sm:col-span-2' : undefined;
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
                    format={control.format ?? ((next: number) => (control.max !== undefined && control.max <= 1
                      ? `${Math.round(next * 100)}%`
                      : String(Math.round(next * 10) / 10)))}
                    hint={control.hint}
                    tone={faderTone(control)}
                    className={className}
                    onValueChange={(next) => onChange(control.key, next)}
                  />
                );
              }
              if (control.type === 'switch') {
                return (
                  <div key={control.key} className={className}>
                    <Switch
                      id={id}
                      label={control.label}
                      description={control.hint}
                      checked={Boolean(value)}
                      onCheckedChange={(next) => onChange(control.key, next)}
                    />
                  </div>
                );
              }
              if (control.type === 'text') {
                return (
                  <Field key={control.key} label={control.label} htmlFor={id} hint={control.hint} className={className}>
                    <Input id={id} aria-label={control.label} value={String(value)}
                      onChange={(event) => onChange(control.key, event.target.value)} />
                  </Field>
                );
              }
              if (control.type === 'select') {
                return (
                  <Field key={control.key} label={control.label} htmlFor={id} hint={control.hint}>
                    <Select id={id} aria-label={control.label} value={String(value)}
                      onValueChange={(next) => onChange(control.key, next)} options={control.options ?? []} />
                  </Field>
                );
              }
              return (
                <ColorField key={control.key} id={id} label={control.label}
                  value={typeof value === 'string' ? value : String(control.default)}
                  hint={control.hint} onChange={(next) => onChange(control.key, next)} />
              );
            })}
          </div>
        </section>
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
  preview?: (ctx: CanvasRenderingContext2D, width: number, height: number, time: number) => void;
  /** Loop length for the live preview, when the treatment declares one. */
  cycle?: number;
}

interface TreatmentPickerProps {
  label: string;
  items: PickerItem[];
  value: string;
  onSelect: (id: string) => void;
  columns?: 1 | 2;
  selectionNavigation?: boolean;
}

/** Horizontal, scroll-snap carousel shared by the studio's visualiser, lyric and background pickers. */
export function TreatmentPicker({ label, items, value, onSelect, selectionNavigation = false }: TreatmentPickerProps) {
  const trackRef = React.useRef<HTMLDivElement>(null);
  const selectedIndex = items.findIndex((item) => item.id === value);
  const previousIndex = items.reduce((found, item, index) => index < selectedIndex && !item.disabled ? index : found, -1);
  const nextIndex = items.findIndex((item, index) => index > selectedIndex && !item.disabled);

  const selectAndReveal = (index: number) => {
    const item = items[index];
    if (!item || item.disabled) return;
    const cards = trackRef.current?.querySelectorAll<HTMLElement>('[role="radio"]');
    cards?.[index]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    onSelect(item.id);
  };

  const scroll = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    const card = track.querySelector<HTMLElement>('[role="radio"]');
    const distance = card ? card.getBoundingClientRect().width + 8 : track.clientWidth * 0.8;
    track.scrollBy({ left: direction * distance * 2, behavior: 'smooth' });
  };

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        {selectionNavigation ? (
          <>
            <span className="numeric text-2xs text-[var(--text-tertiary)]" aria-live="polite">
              {selectedIndex >= 0 ? selectedIndex + 1 : 0} / {items.length}
            </span>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" onClick={() => selectAndReveal(previousIndex)} disabled={previousIndex < 0}>
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Back
              </Button>
              <Button size="sm" variant="outline" onClick={() => selectAndReveal(nextIndex)} disabled={nextIndex < 0}>
                Next
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </>
        ) : (
          <div className="ml-auto flex items-center gap-1">
            <Button size="icon-sm" variant="ghost" aria-label={`Scroll ${label.toLowerCase()} options left`} onClick={() => scroll(-1)}>
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <Button size="icon-sm" variant="ghost" aria-label={`Scroll ${label.toLowerCase()} options right`} onClick={() => scroll(1)}>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      <div
        ref={trackRef}
        role="radiogroup"
        aria-label={label}
        tabIndex={0}
        className="flex w-full min-w-0 max-w-full gap-2 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:thin] snap-x snap-mandatory scroll-smooth"
      >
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
                'group relative flex w-[min(78vw,260px)] shrink-0 snap-start flex-col overflow-hidden rounded-[var(--r-md)] border text-left transition-colors duration-[var(--duration-fast)]',
                selected
                  ? 'border-[var(--border-strong)] bg-[var(--surface-3)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-2)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]',
                item.disabled && 'cursor-not-allowed opacity-45',
              )}
            >
              {item.preview ? (
                <RendererThumb draw={item.preview} label={`${item.name} preview`} cycle={item.cycle ?? 6} className="aspect-[16/9] border-b border-[var(--border-subtle)]" />
              ) : null}
              <span className="flex w-full items-center gap-1.5 px-3 pt-2.5">
                <span className="min-w-0 truncate text-sm font-medium text-[var(--text-primary)]">{item.name}</span>
                <span className="ml-auto max-w-[45%] shrink-0 truncate rounded-[var(--r-full)] border border-[var(--border-subtle)] px-1.5 py-px text-2xs text-[var(--text-tertiary)]">
                  {item.category}
                </span>
              </span>
              <span className="line-clamp-2 px-3 pb-3 text-2xs leading-relaxed text-[var(--text-tertiary)]">{item.description}</span>
              {selected ? (
                <span
                  className="absolute -top-px left-3 h-[2px] w-8 rounded-full bg-[var(--brand)]"
                  aria-hidden="true"
                />
              ) : null}
            </button>
          );
        })}
      </div>
      <p className="text-2xs text-[var(--text-tertiary)]">{selectionNavigation ? "Use Back and Next to change the selected option, or swipe to browse" : "Swipe or scroll to browse"} · {items.length} options</p>
    </div>
  );
}
