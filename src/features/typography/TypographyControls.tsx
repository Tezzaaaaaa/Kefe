import * as React from 'react';
import { AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine, Minus } from 'lucide-react';
import type { TypographySettings } from '@/domain/project';
import { Field, Select, Slider, Switch } from '@/design/primitives';
import { cn } from '@/lib/cn';
import { FONTS, getFont, nearestWeight } from './fonts';
import { FOUNDRY_LABEL } from './fontFaceTypes';
import { warmFont } from './fonts';
import { ColorField } from '@/features/editor/Controls';

interface TypographyControlsProps {
  typography: TypographySettings;
  onChange: (patch: Partial<TypographySettings>) => void;
  idPrefix: string;
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-[var(--text-secondary)]">{label}</span>
      <div role="group" aria-label={label} className="flex items-center gap-0.5 rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-0.5">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              aria-label={option.label}
              title={option.label}
              onClick={() => onChange(option.value)}
              className={cn(
                'flex h-[22px] items-center justify-center gap-1 rounded-[var(--r-xs)] px-1.5 text-2xs transition-colors',
                active
                  ? 'bg-[var(--surface-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]',
              )}
            >
              {option.icon}
              <span className={option.icon ? 'sr-only' : ''}>{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Typography inspector shared by every lyric treatment. */
export function TypographyControls({ typography, onChange, idPrefix }: TypographyControlsProps) {
  const font = getFont(typography.familyId);
  const weight = nearestWeight(typography.familyId, typography.weight);

  return (
    <div className="grid gap-3">
      <Field
        label="Typeface"
        htmlFor={`${idPrefix}-family`}
        hint={`${font.description} Source: ${FOUNDRY_LABEL[font.foundry]}.`}
      >
        <Select
          id={`${idPrefix}-family`}
          aria-label="Typeface"
          value={typography.familyId}
          onValueChange={(value) => {
            // Fetch the face before the canvas asks for it, so the first frame
            // after switching typeface is already set in the real font.
            warmFont(value);
            onChange({ familyId: value, weight: nearestWeight(value, typography.weight) });
          }}
          options={FONTS.map((entry) => ({
            value: entry.id,
            label: `${entry.label} · ${entry.category}`,
          }))}
        />
      </Field>

      {font.weights.length > 1 ? (
        <Field label="Weight" htmlFor={`${idPrefix}-weight`}>
          <Select
            id={`${idPrefix}-weight`}
            aria-label="Font weight"
            value={String(weight)}
            onValueChange={(value) => onChange({ weight: Number(value) })}
            options={font.weights.map((value) => ({
              value: String(value),
              label:
                value >= 700 ? `${value} · Bold` : value >= 600 ? `${value} · Semibold` : value >= 500 ? `${value} · Medium` : `${value} · Regular`,
            }))}
          />
        </Field>
      ) : null}

      <Slider
        label="Size"
        tone="mint"
        value={typography.sizePct}
        min={2}
        max={16}
        step={0.1}
        format={(value) => `${value.toFixed(1)}%`}
        onValueChange={(value) => onChange({ sizePct: value })}
      />
      <Slider
        label="Line height"
        tone="base"
        value={typography.lineHeight}
        min={0.85}
        max={2}
        step={0.01}
        format={(value) => value.toFixed(2)}
        onValueChange={(value) => onChange({ lineHeight: value })}
      />
      <Slider
        label="Tracking"
        tone="warm"
        value={typography.tracking}
        min={-0.08}
        max={0.35}
        step={0.005}
        format={(value) => `${value.toFixed(3)}em`}
        onValueChange={(value) => onChange({ tracking: value })}
      />

      <Field label="Case" htmlFor={`${idPrefix}-casing`}>
        <Select
          id={`${idPrefix}-casing`}
          aria-label="Letter case"
          value={typography.casing}
          onValueChange={(value) => onChange({ casing: value as TypographySettings['casing'] })}
          options={[
            { value: 'none', label: 'As written' },
            { value: 'upper', label: 'UPPERCASE' },
            { value: 'lower', label: 'lowercase' },
            { value: 'title', label: 'Title Case' },
          ]}
        />
      </Field>

      <Segmented
        label="Alignment"
        value={typography.align}
        options={[
          { value: 'left', label: 'Align left', icon: <AlignLeft className="size-3" aria-hidden="true" /> },
          { value: 'center', label: 'Align centre', icon: <AlignCenter className="size-3" aria-hidden="true" /> },
          { value: 'right', label: 'Align right', icon: <AlignRight className="size-3" aria-hidden="true" /> },
        ]}
        onChange={(value) => onChange({ align: value })}
      />
      <Segmented
        label="Vertical position"
        value={typography.position}
        options={[
          { value: 'upper', label: 'Upper third', icon: <ArrowUpToLine className="size-3" aria-hidden="true" /> },
          { value: 'center', label: 'Centre', icon: <Minus className="size-3" aria-hidden="true" /> },
          { value: 'lower', label: 'Lower third', icon: <ArrowDownToLine className="size-3" aria-hidden="true" /> },
        ]}
        onChange={(value) => onChange({ position: value })}
      />

      <ColorField
        id={`${idPrefix}-color`}
        label="Text colour"
        value={typography.color}
        onChange={(value) => onChange({ color: value })}
      />
      <ColorField
        id={`${idPrefix}-accent`}
        label="Accent colour"
        value={typography.accentColor}
        onChange={(value) => onChange({ accentColor: value })}
      />
      <Switch
        label="Drop shadow"
        checked={typography.shadow}
        onCheckedChange={(checked) => onChange({ shadow: checked })}
      />
    </div>
  );
}
