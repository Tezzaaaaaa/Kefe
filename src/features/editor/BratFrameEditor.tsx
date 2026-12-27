import * as React from 'react';
import type { LyricLine } from '@/domain/project';
import { Field, Select, Slider } from '@/design/primitives';

const PALETTE_OPTIONS = [
  { value: 'green', label: 'Green' },
  { value: 'black', label: 'Black' },
  { value: 'white', label: 'White' },
  { value: 'pink', label: 'Pink' },
  { value: 'pumpkin', label: 'Pumpkin' },
];

interface FrameSetting {
  colour?: string;
  weight?: number;
}

type FrameMap = Record<string, FrameSetting[]>;

function parseMap(value: string): FrameMap {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as FrameMap) : {};
  } catch {
    return {};
  }
}

function splitFrames(text: string, wordsPerFrame: number): string[] {
  const words = text.trim().split(/\\s+/).filter(Boolean);
  const size = Math.max(1, wordsPerFrame);
  const result: string[] = [];
  for (let index = 0; index < words.length; index += size) {
    result.push(words.slice(index, index + size).join(' '));
  }
  return result;
}

export function BratFrameEditor({
  lines,
  value,
  wordsPerFrame,
  defaultColour,
  onChange,
}: {
  lines: LyricLine[];
  value: string;
  wordsPerFrame: number;
  defaultColour: string;
  onChange: (value: string) => void;
}) {
  const frameMap = React.useMemo(() => parseMap(value), [value]);

  const updateFrame = (lineIndex: number, frameIndex: number, patch: FrameSetting) => {
    const next: FrameMap = { ...frameMap };
    const current = [...(next[String(lineIndex)] ?? [])];
    current[frameIndex] = { colour: defaultColour, weight: 1, ...current[frameIndex], ...patch };
    next[String(lineIndex)] = current;
    onChange(JSON.stringify(next));
  };

  if (!lines.length) {
    return (
      <p className="rounded-[var(--r-sm)] border border-dashed border-[var(--border-strong)] px-3 py-2 text-2xs text-[var(--text-tertiary)]">
        Add lyrics to create editable word frames.
      </p>
    );
  }

  return (
    <section className="grid gap-2.5">
      <div>
        <p className="text-xs font-medium text-[var(--text-secondary)]">Frame map</p>
        <p className="mt-0.5 text-2xs leading-relaxed text-[var(--text-tertiary)]">
          Set the colour and relative duration of every word frame. Frame timing is mapped across each lyric line.
        </p>
      </div>
      <div className="grid gap-1.5">
        {lines.map((line, lineIndex) => {
          const frames = splitFrames(line.text, wordsPerFrame);
          const settings = frameMap[String(lineIndex)] ?? [];
          return (
            <details key={line.id} className="group rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)]">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-2 [&::-webkit-details-marker]:hidden">
                <span className="numeric w-7 shrink-0 text-2xs text-[var(--text-tertiary)]">{String(lineIndex + 1).padStart(2, '0')}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-secondary)]">{line.text}</span>
                <span className="numeric text-2xs text-[var(--text-tertiary)]">{frames.length} frames</span>
                <span className="text-2xs text-[var(--text-tertiary)] group-open:rotate-90">›</span>
              </summary>
              <div className="grid gap-3 border-t border-[var(--border-subtle)] p-2.5">
                {frames.map((frame, frameIndex) => {
                  const setting = settings[frameIndex] ?? {};
                  return (
                    <div key={frameIndex} className="grid gap-2 rounded-[var(--r-xs)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-2">
                      <div className="flex items-center gap-2">
                        <span className="numeric w-5 text-2xs text-[var(--text-tertiary)]">{frameIndex + 1}</span>
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--text-primary)]">{frame}</span>
                      </div>
                      <Field label="Frame colour" htmlFor={`brat-frame-${lineIndex}-${frameIndex}`}>
                        <Select
                          id={`brat-frame-${lineIndex}-${frameIndex}`}
                          aria-label={`Colour for ${frame}`}
                          value={setting.colour ?? defaultColour}
                          onValueChange={(colour) => updateFrame(lineIndex, frameIndex, { colour })}
                          options={PALETTE_OPTIONS}
                        />
                      </Field>
                      <Slider
                        label="Duration weight"
                        tone="base"
                        value={setting.weight ?? 1}
                        min={0.25}
                        max={3}
                        step={0.05}
                        format={(weight) => `${weight.toFixed(2)}×`}
                        onValueChange={(weight) => updateFrame(lineIndex, frameIndex, { weight })}
                        hint="Relative to the other frames in this lyric line."
                      />
                    </div>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}
