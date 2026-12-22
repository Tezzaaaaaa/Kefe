import { Pause, Play, Repeat, RotateCcw, Volume1, Volume2, VolumeX } from 'lucide-react';
import { IconButton, Slider, Tooltip } from '@/design/primitives';
import { formatClock } from '@/lib/format';
import type { PlaybackState } from './usePlayback';

interface TransportBarProps {
  playback: PlaybackState;
  disabled?: boolean;
}

/** Transport controls under the preview: play, restart, loop, volume, time. */
export function TransportBar({ playback, disabled }: TransportBarProps) {
  const { playing, time, duration, loop, volume } = playback;
  const percent = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;

  const volumeIcon =
    volume === 0 ? (
      <VolumeX className="size-4" aria-hidden="true" />
    ) : volume < 0.5 ? (
      <Volume1 className="size-4" aria-hidden="true" />
    ) : (
      <Volume2 className="size-4" aria-hidden="true" />
    );

  return (
    <div className="flex h-[var(--transport-h)] shrink-0 items-center gap-2 border-t border-[var(--border-subtle)] bg-[var(--surface-1)] px-3">
      <Tooltip label={playing ? 'Pause' : 'Play'} shortcut="Space">
        <button
          type="button"
          onClick={playback.toggle}
          disabled={disabled}
          aria-label={playing ? 'Pause composition' : 'Play composition'}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--text-inverse)] transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {playing ? (
            <Pause className="size-4" aria-hidden="true" />
          ) : (
            <Play className="size-4 translate-x-[1px]" aria-hidden="true" />
          )}
        </button>
      </Tooltip>

      <IconButton
        label="Return to start"
        icon={<RotateCcw className="size-4" aria-hidden="true" />}
        size="icon-sm"
        onClick={playback.restart}
        disabled={disabled}
        shortcut="Home"
      />

      <IconButton
        label={loop ? 'Disable loop' : 'Loop composition'}
        icon={<Repeat className="size-4" aria-hidden="true" />}
        size="icon-sm"
        variant={loop ? 'secondary' : 'ghost'}
        aria-pressed={loop}
        onClick={() => playback.setLoop(!loop)}
        disabled={disabled}
      />

      <div className="ml-1 flex min-w-0 items-baseline gap-1">
        <span className="numeric text-sm font-medium text-[var(--text-primary)]">{formatClock(time)}</span>
        <span className="numeric text-xs text-[var(--text-tertiary)]">/ {formatClock(duration)}</span>
      </div>

      <div className="mx-2 hidden h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--surface-3)] sm:block">
        <div
          className="h-full bg-[var(--text-secondary)] transition-[width] duration-100 ease-linear"
          style={{ width: `${percent}%` }}
          aria-hidden="true"
        />
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <span className="hidden text-[var(--text-tertiary)] sm:flex">{volumeIcon}</span>
        <div className="hidden w-24 sm:block">
          <Slider
            label="Volume"
            aria-label="Preview volume"
            hideLabel
            tone="cool"
            value={Math.round(volume * 100)}
            min={0}
            max={100}
            step={1}
            onValueChange={(value) => playback.setVolume(value / 100)}
            format={(value) => `${value}%`}
          />
        </div>
      </div>
    </div>
  );
}
