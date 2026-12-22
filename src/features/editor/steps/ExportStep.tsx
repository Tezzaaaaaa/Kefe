import * as React from 'react';
import {
  CircleStop,
  Download,
  FileImage,
  Info,
  MonitorPlay,
  RotateCcw,
  TriangleAlert,
  Video,
} from 'lucide-react';
import {
  Badge,
  Button,
  Divider,
  Field,
  ProgressBar,
  SectionLabel,
  Select,
  Slider,
  Switch,
  useToast,
} from '@/design/primitives';
import { formatBytes, formatClock } from '@/lib/format';
import { downloadBlob, createFileName, triggerDownload } from '@/lib/download';
import {
  estimateFileSizeBytes,
  recordingCapabilities,
} from '@/features/export/capabilities';
import {
  RecordingCancelledError,
  startRecording,
  type RecordingResult,
  type RecordingSession,
} from '@/features/export/recorder';
import { outputDimensions } from '@/domain/project';
import { getLyricEffect } from '@/engine/registries';
import { renderPosterFrame } from '../PreviewCanvas';
import { useEditor } from '../EditorContext';

export function ExportStep() {
  const editor = useEditor();
  const { project, patch, canvasRef, clock, video, reduceMotion, setRecordingResolution } = editor;
  const { toast } = useToast();
  const capabilities = React.useMemo(() => recordingCapabilities(), []);
  const [formatMime, setFormatMime] = React.useState(capabilities.formats[0]?.mimeType ?? '');
  const format = capabilities.formats.find((entry) => entry.mimeType === formatMime) ?? capabilities.formats[0];

  const [status, setStatus] = React.useState<'idle' | 'recording' | 'saving'>('idle');
  const [progress, setProgress] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<RecordingResult | null>(null);
  const [resultUrl, setResultUrl] = React.useState<string | null>(null);
  const [posterBusy, setPosterBusy] = React.useState(false);
  const sessionRef = React.useRef<RecordingSession | null>(null);

  const dimensions = React.useMemo(
    () => outputDimensions(project.aspect, project.export.resolution),
    [project.aspect, project.export.resolution],
  );
  const duration = clock.duration;
  const hasAudio = project.media?.kind === 'audio';
  const includeAudio = project.export.includeAudio && hasAudio;
  const estimatedBytes = estimateFileSizeBytes(project.export.bitrateMbps, duration, includeAudio);
  const effectName = getLyricEffect(project.effect.id)?.name ?? 'Treatment';
  const recording = status === 'recording';

  React.useEffect(() => {
    setRecordingResolution(recording ? dimensions : null);
  }, [dimensions, recording, setRecordingResolution]);

  React.useEffect(
    () => () => {
      sessionRef.current?.cancel();
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    },
    // Only revoke the URL that was current when it changed.
    [resultUrl],
  );

  const beginRecording = async () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      setError('The preview canvas is not ready. Wait a moment and try again.');
      return;
    }
    if (!format) {
      setError('No recording format is available in this browser.');
      return;
    }
    if (duration < 0.5) {
      setError('Add media or timed lyrics so the composition is long enough to record.');
      return;
    }
    setError(null);
    setResult(null);
    setProgress(0);
    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
      setResultUrl(null);
    }
    setStatus('recording');

    // Give the canvas a beat to resize to export resolution before capture.
    await new Promise((resolve) => setTimeout(resolve, 250));

    const session = startRecording({
      canvas,
      clock,
      mimeType: format.mimeType,
      extension: format.extension,
      fps: project.export.fps,
      bitrateMbps: project.export.bitrateMbps,
      includeAudio,
      duration,
      width: dimensions.width,
      height: dimensions.height,
      onProgress: (elapsed, total) => setProgress(total > 0 ? Math.min(1, elapsed / total) : 0),
    });
    sessionRef.current = session;

    try {
      const output = await session.result;
      setResult(output);
      setStatus('saving');
      const filename = createFileName(project.name, output.extension);
      downloadBlob(filename, output.blob);
      setResultUrl(URL.createObjectURL(output.blob));
      toast({
        title: 'Recording complete',
        description: `${filename} · ${formatBytes(output.fileSizeBytes)}`,
        tone: 'success',
      });
    } catch (cause) {
      if (cause instanceof RecordingCancelledError) {
        toast({ title: 'Recording cancelled', tone: 'info' });
      } else {
        setError(cause instanceof Error ? cause.message : 'The recording failed.');
        toast({
          title: 'Recording failed',
          description: cause instanceof Error ? cause.message : undefined,
          tone: 'danger',
          duration: 0,
        });
      }
    } finally {
      setStatus('idle');
      sessionRef.current = null;
    }
  };

  const exportPoster = async () => {
    setPosterBusy(true);
    try {
      const canvas = renderPosterFrame({
        project,
        timeSeconds: clock.time(),
        durationSeconds: clock.duration,
        width: dimensions.width,
        height: dimensions.height,
        video,
        reduceMotion,
      });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('The browser could not encode the poster image.');
      downloadBlob(createFileName(`${project.name}-poster`, 'png'), blob);
      toast({ title: 'Poster exported', description: 'Current frame saved as PNG.', tone: 'success' });
    } catch (cause) {
      toast({
        title: 'Poster export failed',
        description: cause instanceof Error ? cause.message : undefined,
        tone: 'danger',
      });
    } finally {
      setPosterBusy(false);
    }
  };

  return (
    <div className="grid gap-5">
      <section className="grid gap-2.5">
        <SectionLabel aside={<Badge tone="outline">Real-time capture</Badge>}>Export video</SectionLabel>
        <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
          Kefe Studio records the live composition — preview and export share one renderer. The composition plays
          from the start for its full length while the browser encodes it, so a {formatClock(duration)} piece
          takes about that long to record.
        </p>

        {!capabilities.supported ? (
          <div role="alert" className="flex items-start gap-2 rounded-[var(--r-sm)] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-2.5 py-2">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-[var(--danger)]" aria-hidden="true" />
            <p className="text-2xs leading-relaxed text-[var(--text-secondary)]">{capabilities.reason}</p>
          </div>
        ) : null}

        <Field label="Format" htmlFor="export-format" hint="Only formats this browser reports as supported are listed.">
          <Select
            id="export-format"
            aria-label="Export format"
            value={format?.mimeType ?? ''}
            onValueChange={setFormatMime}
            disabled={!capabilities.supported || recording}
            options={capabilities.formats.map((entry) => ({ value: entry.mimeType, label: entry.label }))}
            placeholder="No format available"
          />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Resolution" htmlFor="export-resolution">
            <Select
              id="export-resolution"
              aria-label="Export resolution"
              value={String(project.export.resolution)}
              onValueChange={(value) =>
                patch({ export: { ...project.export, resolution: Number(value) === 720 ? 720 : 1080 } })
              }
              disabled={recording}
              options={[
                { value: '720', label: '720p' },
                { value: '1080', label: '1080p' },
              ]}
            />
          </Field>
          <Field label="Frame rate" htmlFor="export-fps">
            <Select
              id="export-fps"
              aria-label="Export frame rate"
              value={String(project.export.fps)}
              onValueChange={(value) =>
                patch({ export: { ...project.export, fps: Number(value) === 60 ? 60 : 30 } })
              }
              disabled={recording}
              options={[
                { value: '30', label: '30 fps' },
                { value: '60', label: '60 fps' },
              ]}
            />
          </Field>
        </div>

        <Slider
          label="Video bitrate"
          tone="base"
          value={project.export.bitrateMbps}
          min={2}
          max={24}
          step={1}
          format={(value) => `${value} Mbps`}
          onValueChange={(value) => patch({ export: { ...project.export, bitrateMbps: value } })}
          disabled={recording}
          hint="Higher bitrates preserve motion and grain at larger file sizes."
        />

        <Switch
          label="Include audio track"
          description={
            hasAudio
              ? 'Opus or AAC at 128 kbps, depending on the browser.'
              : 'Attach an audio file in Media to include sound.'
          }
          checked={includeAudio}
          disabled={!hasAudio || recording}
          onCheckedChange={(checked) => patch({ export: { ...project.export, includeAudio: checked } })}
        />

        <dl className="grid grid-cols-2 gap-2 rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-2.5">
          <div>
            <dt className="text-2xs text-[var(--text-tertiary)]">Output</dt>
            <dd className="numeric mt-0.5 text-xs text-[var(--text-primary)]">
              {dimensions.width} × {dimensions.height}
            </dd>
          </div>
          <div>
            <dt className="text-2xs text-[var(--text-tertiary)]">Duration</dt>
            <dd className="numeric mt-0.5 text-xs text-[var(--text-primary)]">{formatClock(duration)}</dd>
          </div>
          <div>
            <dt className="text-2xs text-[var(--text-tertiary)]">Estimated size</dt>
            <dd className="numeric mt-0.5 text-xs text-[var(--text-primary)]">≈ {formatBytes(estimatedBytes)}</dd>
          </div>
          <div>
            <dt className="text-2xs text-[var(--text-tertiary)]">Treatment</dt>
            <dd className="mt-0.5 truncate text-xs text-[var(--text-primary)]">{effectName}</dd>
          </div>
        </dl>

        {status === 'recording' ? (
          <div className="grid gap-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--surface-3)] p-3">
            <div className="flex items-center gap-2">
              <span className="size-2 animate-pulse rounded-full bg-[var(--brand)]" aria-hidden="true" />
              <p className="text-xs font-medium text-[var(--text-primary)]">Recording composition…</p>
              <span className="numeric ml-auto text-2xs text-[var(--text-tertiary)]">
                {Math.round(progress * 100)}%
              </span>
            </div>
            <ProgressBar value={progress * 100} label="Recording progress" />
            <div className="flex items-center justify-between gap-2">
              <p className="text-2xs text-[var(--text-tertiary)]">
                The preview is playing. Keep this tab in the foreground until recording finishes.
              </p>
              <Button size="sm" variant="danger" onClick={() => sessionRef.current?.cancel()}>
                <CircleStop className="size-3.5" aria-hidden="true" />
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="primary"
            onClick={() => void beginRecording()}
            disabled={!capabilities.supported || !format || status === 'saving'}
            loading={status === 'saving'}
            loadingLabel="Finishing…"
          >
            <Video className="size-3.5" aria-hidden="true" />
            Record {formatClock(duration)} clip
          </Button>
        )}

        {error ? (
          <p role="alert" className="text-2xs leading-relaxed text-[var(--danger)]">
            {error}
          </p>
        ) : null}

        {result ? (
          <div className="grid gap-2 rounded-[var(--r-md)] border border-[var(--success)]/30 bg-[var(--success-soft)] p-3">
            <p className="text-xs font-medium text-[var(--text-primary)]">Clip recorded</p>
            <p className="text-2xs text-[var(--text-secondary)]">
              {result.width} × {result.height} · {formatBytes(result.fileSizeBytes)} ·{' '}
              {result.mimeType.split(';')[0]} · {formatClock(result.durationSeconds)}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (!resultUrl) return;
                  triggerDownload(createFileName(project.name, result.extension), resultUrl);
                }}
              >
                <Download className="size-3.5" aria-hidden="true" />
                Save again
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void beginRecording()}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Record again
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      <Divider />

      <section className="grid gap-2.5">
        <SectionLabel>Still frame</SectionLabel>
        <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
          Export the frame at the current playhead as a PNG at the configured resolution. Useful for thumbnails
          and artwork.
        </p>
        <Button variant="secondary" onClick={() => void exportPoster()} loading={posterBusy} loadingLabel="Rendering…">
          <FileImage className="size-3.5" aria-hidden="true" />
          Export poster PNG
        </Button>
      </section>

      <Divider />

      <section className="grid gap-2">
        <SectionLabel>What this export is</SectionLabel>
        <ul className="grid gap-1.5 text-2xs leading-relaxed text-[var(--text-tertiary)]">
          {[
            'Capture is realtime and runs in this browser; closing the tab cancels it.',
            'Video quality and frame rate depend on the device, browser and encoder.',
            'MP4 is offered only where the browser supports recording it; WebM is the common output.',
            'Audio is captured from the live Web Audio graph at 128 kbps.',
            'For compositing or frame-exact delivery, record with the treatment and background you intend to publish.',
          ].map((item) => (
            <li key={item} className="flex items-start gap-1.5">
              <Info className="mt-px size-3 shrink-0" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-1.5 text-2xs text-[var(--text-tertiary)]">
          <MonitorPlay className="size-3" aria-hidden="true" />
          Preview and export share the same renderer, so the recording matches the stage.
        </p>
      </section>
    </div>
  );
}
