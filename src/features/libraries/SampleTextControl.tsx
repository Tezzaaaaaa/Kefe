import { Type, RotateCcw } from 'lucide-react';
import { Button, Field, Input, Popover, PopoverContent, PopoverTrigger } from '@/design/primitives';
import { DEFAULT_SAMPLE_TEXT, type SampleText } from './libraryPreferences';

/** Edits the copy every treatment preview shows; changes apply across the library at once. */
export function SampleTextControl({ sample, onChange }: { sample: SampleText; onChange: (next: SampleText) => void }) {
  const customised = JSON.stringify(sample) !== JSON.stringify(DEFAULT_SAMPLE_TEXT);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="secondary" size="md" className="shrink-0">
          <Type className="size-3.5" aria-hidden="true" />
          Sample text
          {customised ? <span className="size-1.5 rounded-full bg-[var(--brand)]" aria-label="Customised" role="img" /> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="grid w-[min(340px,calc(100vw-2rem))] gap-3.5 p-4">
        <div className="grid gap-1">
          <p className="text-sm font-semibold text-[var(--text-primary)]">Sample text</p>
          <p className="text-xs leading-relaxed text-[var(--text-tertiary)]">
            Every preview in the library uses this copy. Leave the lyric empty to keep each treatment’s own showcase line.
          </p>
        </div>
        <Field label="Lyric line" htmlFor="sample-line">
          <Input
            id="sample-line"
            value={sample.line}
            maxLength={120}
            placeholder="Each treatment’s own line"
            onChange={(event) => onChange({ ...sample, line: event.target.value })}
          />
        </Field>
        <Field label="Song title" htmlFor="sample-title">
          <Input
            id="sample-title"
            value={sample.title}
            maxLength={60}
            placeholder="Shown under the artist"
            onChange={(event) => onChange({ ...sample, title: event.target.value })}
          />
        </Field>
        <Field label="Artist" htmlFor="sample-artist">
          <Input
            id="sample-artist"
            value={sample.artist}
            maxLength={60}
            placeholder="Shown at the top of the card"
            onChange={(event) => onChange({ ...sample, artist: event.target.value })}
          />
        </Field>
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" disabled={!customised} onClick={() => onChange(DEFAULT_SAMPLE_TEXT)}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset to defaults
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
