import * as React from 'react';
import type { LyricLine } from '@/domain/project';
import { Field, Select, Slider } from '@/design/primitives';
import { formatClock } from '@/lib/format';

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
  const words = text.trim().split(/\s+/).filter(Boolean);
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
  peaks,
  durationSeconds,
  onSeek,
  onChange,
}: {
  lines: LyricLine[];
  value: string;
  wordsPerFrame: number;
  defaultColour: string;
  peaks: Float32Array | null;
  durationSeconds: number;
  onSeek: (seconds: number) => void;
  onChange: (value: string) => void;
}) {
  const frameMap = React.useMemo(() => parseMap(value), [value]);
  const dragRef = React.useRef<{
    lineIndex: number;
    frameIndex: number;
    startX: number;
    trackWidth: number;
    startLeft: number;
    pairTotal: number;
    totalWeight: number;
  } | null>(null);

  const beginBoundaryDrag = (
    event: React.PointerEvent<HTMLButtonElement>,
    lineIndex: number,
    frameIndex: number,
    weights: number[],
  ) => {
    const trackWidth = event.currentTarget.parentElement?.getBoundingClientRect().width ?? 0;
    if (trackWidth <= 0) return;
    const startLeft = weights[frameIndex] ?? 1;
    const startRight = weights[frameIndex + 1] ?? 1;
    dragRef.current = {
      lineIndex,
      frameIndex,
      startX: event.clientX,
      trackWidth,
      startLeft,
      pairTotal: startLeft + startRight,
      totalWeight: weights.reduce((sum, weight) => sum + weight, 0),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const moveBoundaryDrag = (event: React.PointerEvent<HTMLButtonElement>, lineIndex: number, frameIndex: number) => {
    const drag = dragRef.current;
    if (!drag || drag.lineIndex !== lineIndex || drag.frameIndex !== frameIndex) return;
    const delta = ((event.clientX - drag.startX) / drag.trackWidth) * drag.totalWeight;
    const left = Math.max(0.25, Math.min(drag.pairTotal - 0.25, drag.startLeft + delta));
    const right = drag.pairTotal - left;
    const next: FrameMap = { ...frameMap };
    const current = [...(next[String(lineIndex)] ?? [])];
    current[frameIndex] = { colour: defaultColour, ...current[frameIndex], weight: left };
    current[frameIndex + 1] = { colour: defaultColour, ...current[frameIndex + 1], weight: right };
    next[String(lineIndex)] = current;
    onChange(JSON.stringify(next));
  };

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
          const startSeconds = line.startMs / 1000;
          const endSeconds = Math.max(startSeconds + 0.1, (lines[lineIndex + 1]?.startMs ?? durationSeconds * 1000) / 1000);
          const fromPeak = Math.max(0, Math.min(peaks?.length ?? 0, Math.floor((startSeconds / Math.max(0.1, durationSeconds)) * (peaks?.length ?? 0))));
          const toPeak = Math.max(fromPeak + 1, Math.min(peaks?.length ?? 0, Math.ceil((endSeconds / Math.max(0.1, durationSeconds)) * (peaks?.length ?? 0))));
          const waveform = peaks && peaks.length ? Array.from({ length: 96 }, (_, sample) => {
            const index = Math.min(peaks.length - 1, fromPeak + Math.floor((sample / 96) * (toPeak - fromPeak)));
            return peaks[index] ?? 0;
          }) : [];
          const weights = frames.map((_, index) => settings[index]?.weight ?? 1);
          const totalWeight = weights.reduce((sum, weight) => sum + weight, 0) || 1;
          return (
            <details key={line.id} className="group rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)]">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-2 [&::-webkit-details-marker]:hidden">
                <span className="numeric w-7 shrink-0 text-2xs text-[var(--text-tertiary)]">{String(lineIndex + 1).padStart(2, '0')}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-secondary)]">{line.text}</span>
                <span className="numeric text-2xs text-[var(--text-tertiary)]">{frames.length} frames</span>
                <span className="text-2xs text-[var(--text-tertiary)] group-open:rotate-90">›</span>
              </summary>
              <div className="grid gap-3 border-t border-[var(--border-subtle)] p-2.5">
                <div className="grid gap-1.5">
                  <div className="flex items-center justify-between text-2xs text-[var(--text-tertiary)]">
                    <span>Audio waveform · {formatClock(startSeconds)}–{formatClock(endSeconds)}</span>
                    <button type="button" className="underline underline-offset-2 hover:text-[var(--text-primary)]" onClick={() => onSeek(startSeconds)}>Preview line</button>
                  </div>
                  {waveform.length ? (
                    <svg viewBox="0 0 192 28" preserveAspectRatio="none" className="h-7 w-full overflow-hidden rounded-[var(--r-xs)] bg-[var(--surface-1)]" role="img" aria-label={`Audio waveform for lyric line ${lineIndex + 1}`}>
                      {waveform.map((peak, sample) => (
                        <rect key={sample} x={sample * 2} y={14 - Math.max(1, peak * 13)} width="1.35" height={Math.max(2, peak * 26)} rx="0.5" fill="currentColor" opacity="0.65" />
                      ))}
                    </svg>
                  ) : (
                    <p className="rounded-[var(--r-xs)] bg-[var(--surface-1)] px-2 py-2 text-2xs text-[var(--text-tertiary)]">Import audio to display its waveform.</p>
                  )}
                  <div className="flex h-7 overflow-hidden rounded-[var(--r-xs)] border border-[var(--border-subtle)]">
                    {frames.map((frame, frameIndex) => {
                      const setting = settings[frameIndex] ?? {};
                      const colour = setting.colour ?? defaultColour;
                      const swatch = ({ green: "#8ace00", black: "#000000", white: "#ffffff", pink: "#ff006e", pumpkin: "#ff6b35" } as Record<string, string>)[colour] ?? "#8ace00";
                      return (
                        <React.Fragment key={frameIndex}>
                          <button type="button" title={`${frame} · ${((weights[frameIndex] ?? 1) / totalWeight * (endSeconds - startSeconds)).toFixed(2)}s`} onClick={() => onSeek(startSeconds + weights.slice(0, frameIndex).reduce((sum, weight) => sum + weight, 0) / totalWeight * (endSeconds - startSeconds))} className="min-w-0 border-r border-black/15 px-1 text-[9px] font-semibold text-black/80" style={{ flex: `${weights[frameIndex] ?? 1} 1 0%`, backgroundColor: swatch, color: colour === "black" ? "#ffffff" : "#000000" }}>
                            <span className="block truncate">{frame}</span>
                          </button>
                          {frameIndex < frames.length - 1 ? (
                            <button
                              type="button"
                              aria-label={`Resize timing between ${frame} and ${frames[frameIndex + 1]}`}
                              title="Drag to adjust this frame boundary"
                              onPointerDown={(event) => beginBoundaryDrag(event, lineIndex, frameIndex, weights)}
                              onPointerMove={(event) => moveBoundaryDrag(event, lineIndex, frameIndex)}
                              onPointerUp={() => { dragRef.current = null; }}
                              onPointerCancel={() => { dragRef.current = null; }}
                              className="z-10 flex w-2 shrink-0 cursor-col-resize touch-none items-center justify-center bg-[var(--surface-3)]"
                            >
                              <span className="h-3 w-px bg-[var(--text-tertiary)]" />
                            </button>
                          ) : null}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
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
