import * as React from 'react';
import { Disc3, AudioLines, Upload, Play, Pause, Volume2, RotateCcw } from 'lucide-react';
import { Badge, Button, Card } from '@/design/primitives';

type PlayerKind = 'turntable' | 'motion';

function formatTime(value: number) {
  if (!Number.isFinite(value)) return '0:00';
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function MusicPlayer({ kind }: { kind: PlayerKind }) {
  const audioRef = React.useRef<HTMLAudioElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const audioContextRef = React.useRef<AudioContext | null>(null);
  const analyserRef = React.useRef<AnalyserNode | null>(null);
  const frameRef = React.useRef<number>(0);
  const objectUrlRef = React.useRef<string | null>(null);
  const [source, setSource] = React.useState('');
  const [fileName, setFileName] = React.useState('Choose a track to begin');
  const [playing, setPlaying] = React.useState(false);
  const [time, setTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [volume, setVolume] = React.useState(0.8);
  const isTurntable = kind === 'turntable';

  React.useEffect(() => () => {
    cancelAnimationFrame(frameRef.current);
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    void audioContextRef.current?.close();
  }, []);

  const attachAnalyser = React.useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audioContextRef.current) {
      const Context = window.AudioContext;
      if (!Context) return;
      const context = new Context();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;
      const sourceNode = context.createMediaElementSource(audio);
      sourceNode.connect(analyser);
      analyser.connect(context.destination);
      audioContextRef.current = context;
      analyserRef.current = analyser;
    }
    if (audioContextRef.current.state === 'suspended') void audioContextRef.current.resume();
  }, []);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const analyser = analyserRef.current;
    const data = new Uint8Array(analyser?.frequencyBinCount ?? 64);
    const draw = () => {
      const width = canvas.clientWidth * window.devicePixelRatio;
      const height = canvas.clientHeight * window.devicePixelRatio;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.clearRect(0, 0, width, height);
      const activeAnalyser = analyserRef.current;
      if (activeAnalyser) activeAnalyser.getByteFrequencyData(data);
      const count = isTurntable ? 48 : 72;
      const gap = isTurntable ? 3 : 2;
      const barWidth = (width - gap * (count - 1)) / count;
      for (let i = 0; i < count; i += 1) {
        const sample = activeAnalyser ? (data[Math.floor(i * data.length / count)] ?? 0) / 255 : 0.06 + Math.abs(Math.sin(i * 0.42)) * 0.12;
        const barHeight = Math.max(2, sample * height * (isTurntable ? 0.78 : 0.9));
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;
        const gradient = ctx.createLinearGradient(0, y, 0, y + barHeight);
        if (isTurntable) {
          gradient.addColorStop(0, '#e4b76d');
          gradient.addColorStop(1, '#8d5b31');
        } else {
          gradient.addColorStop(0, '#8ce7f0');
          gradient.addColorStop(0.55, '#8a7cff');
          gradient.addColorStop(1, '#d88cff');
        }
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, Math.min(4, barWidth / 2));
        ctx.fill();
      }
      frameRef.current = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frameRef.current);
  }, [isTurntable, source]);

  const chooseFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setSource(url);
    setFileName(file.name);
    setPlaying(false);
    setTime(0);
  };

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio || !source) return;
    attachAnalyser();
    if (audio.paused) {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      audio.pause();
      setPlaying(false);
    }
  };

  const reset = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setPlaying(false);
    setTime(0);
  };

  return (
    <Card className="overflow-hidden border border-[var(--border-subtle)] bg-[var(--surface-raised)]">
      <div className={isTurntable ? 'relative overflow-hidden bg-[#171512] p-5 sm:p-6' : 'relative overflow-hidden bg-[#090b16] p-5 sm:p-6'}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-white">
            {isTurntable ? <Disc3 className="size-4 text-[#d6a76a]" /> : <AudioLines className="size-4 text-[#8ce7f0]" />}
            <span className="text-xs font-semibold uppercase tracking-[0.2em]">{isTurntable ? 'TC-90 · Hi-Fi' : 'Motion · Audio Visualiser'}</span>
          </div>
          <Badge tone="outline">{source ? 'Track loaded' : 'Ready'}</Badge>
        </div>
        {isTurntable ? (
          <div className="mx-auto flex min-h-[250px] max-w-[560px] items-center justify-center rounded-2xl border border-[#6b5a43] bg-gradient-to-br from-[#5b5143] via-[#28231e] to-[#11100e] p-5 shadow-[inset_0_1px_0_#ffffff22,0_18px_45px_#0008]">
            <div className="relative flex aspect-square w-[min(58vw,230px)] items-center justify-center rounded-full border-[9px] border-[#b5a17e] bg-[radial-gradient(circle,#4b4b4b_0_4%,#171717_5%_11%,#353535_12%_13%,#101010_14%_100%)] shadow-[0_10px_28px_#000b]" style={{ animation: playing ? 'kefe-vinyl-spin 2.4s linear infinite' : 'none' }}>
              <div className="absolute inset-[12%] rounded-full border border-white/10" />
              <div className="absolute inset-[20%] rounded-full border border-white/10" />
              <div className="absolute inset-[28%] rounded-full border border-white/10" />
              <div className="flex size-[34%] items-center justify-center rounded-full border-4 border-[#d8bd8d] bg-gradient-to-br from-[#9d754b] to-[#39271a] text-[10px] font-bold tracking-widest text-[#f4e2c2]">TC-90</div>
            </div>
            <div className="absolute right-[13%] top-[18%] h-[145px] w-2 origin-top rounded-full bg-gradient-to-b from-[#e0d1ad] to-[#71634e] shadow-lg" style={{ transform: playing ? 'rotate(18deg)' : 'rotate(8deg)' }}>
              <span className="absolute -bottom-1 -left-1 size-4 rounded-sm bg-[#d2c3a1]" />
            </div>
            <div className="absolute bottom-4 left-6 text-[9px] uppercase tracking-[0.28em] text-[#d2c0a0]/70">Direct drive · Stereo</div>
          </div>
        ) : (
          <div className="relative flex min-h-[390px] flex-col items-center justify-center overflow-hidden border border-white/10 bg-black px-4 py-8 sm:min-h-[430px]">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,rgba(255,255,255,.075),transparent_58%)]" />
            <div className="relative z-10 flex w-full max-w-[540px] items-center justify-center gap-0 sm:gap-2">
              <div className="relative z-10 aspect-square w-[min(48vw,260px)] shrink-0 rounded-full border border-white/15 bg-[radial-gradient(circle,#090909_0_4%,#272727_4.5%_5%,#080808_5.5%_100%)] shadow-[0_24px_55px_rgba(0,0,0,.8)]" style={{ animation: playing ? 'kefe-vinyl-spin 2.2s linear infinite' : 'none' }}>
                <div className="absolute inset-[8%] rounded-full border border-white/10" />
                <div className="absolute inset-[13%] rounded-full border border-white/10" />
                <div className="absolute inset-[19%] rounded-full border border-white/10" />
                <div className="absolute inset-[26%] rounded-full border border-white/10" />
                <div className="absolute inset-[33%] rounded-full border border-white/10" />
                <div className="absolute inset-[40%] rounded-full border border-white/10" />
                <div className="absolute inset-[44%] rounded-full border border-white/10" />
                <div className="absolute inset-[46%] flex items-center justify-center rounded-full border border-white/20 bg-gradient-to-br from-[#d7d7d7] via-[#777] to-[#242424] text-[8px] font-bold uppercase tracking-[.18em] text-black">Motion</div>
                <div className="absolute inset-0 rounded-full bg-[linear-gradient(115deg,transparent_25%,rgba(255,255,255,.12)_48%,transparent_58%)]" />
              </div>
              <div className="relative -ml-3 aspect-square w-[min(38vw,205px)] shrink-0 rotate-[2deg] overflow-hidden border border-white/30 bg-[linear-gradient(145deg,#272727,#080808_65%,#171717)] shadow-[14px_20px_40px_rgba(0,0,0,.8)]">
                <div className="absolute inset-3 border border-white/10" />
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
                  <span className="text-[8px] uppercase tracking-[.35em] text-white/45">Studio Demo</span>
                  <span className="mt-2 text-2xl font-light tracking-[.2em] text-white/90">MOTION</span>
                  <span className="mt-1 text-[8px] uppercase tracking-[.28em] text-white/45">Audio Visualiser</span>
                  <div className="mt-5 h-px w-10 bg-white/40" />
                  <span className="mt-3 text-[7px] uppercase tracking-[.3em] text-white/35">33⅓ RPM · Stereo</span>
                </div>
              </div>
            </div>
            <canvas ref={canvasRef} className="relative z-10 mt-7 h-12 w-full max-w-[560px] opacity-90" aria-label="Live audio-reactive visualiser" />
            <div className="relative z-10 mt-2 flex w-full max-w-[560px] items-center justify-between text-[9px] uppercase tracking-[.24em] text-white/40"><span>Motion Audio Visualiser</span><span>{playing ? 'Live · Audio reactive' : 'Ready · Synth loop'}</span></div>
          </div>
        )}
        {isTurntable && <canvas ref={canvasRef} className="mt-4 h-12 w-full opacity-90" aria-label="Audio-reactive level display" />}
      </div>
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-sunken)] text-[var(--text-secondary)]">{isTurntable ? <Disc3 className="size-5" /> : <AudioLines className="size-5" />}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{fileName}</p>
            <p className="text-xs text-[var(--text-tertiary)]">{source ? 'Local audio · Ready to play' : 'MP3, M4A, WAV, FLAC, OGG'}</p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]">
            <Upload className="size-3.5" /> Load track
            <input type="file" accept="audio/*" className="sr-only" onChange={chooseFile} />
          </label>
        </div>
        <audio ref={audioRef} src={source || undefined} preload="metadata" onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)} onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)} onEnded={() => setPlaying(false)} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} />
        <div className="space-y-1.5">
          <input aria-label="Track position" type="range" min={0} max={duration || 1} step={0.1} value={Math.min(time, duration || 0)} onChange={(event) => { const next = Number(event.target.value); if (audioRef.current) audioRef.current.currentTime = next; setTime(next); }} className="w-full accent-[var(--accent)]" />
          <div className="flex justify-between text-[10px] tabular-nums text-[var(--text-tertiary)]"><span>{formatTime(time)}</span><span>{formatTime(duration)}</span></div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button size="icon" variant="secondary" disabled={!source} onClick={reset} aria-label="Reset track"><RotateCcw className="size-4" /></Button>
            <Button size="lg" disabled={!source} onClick={() => void togglePlayback()} className={isTurntable ? 'bg-[#b88952] text-[#17120d] hover:bg-[#d0a36d]' : ''}>{playing ? <Pause className="mr-2 size-4" /> : <Play className="mr-2 size-4" />}{playing ? 'Pause' : 'Play'}</Button>
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]"><Volume2 className="size-4" /><input aria-label="Volume" type="range" min={0} max={1} step={0.01} value={volume} onChange={(event) => { const next = Number(event.target.value); setVolume(next); if (audioRef.current) audioRef.current.volume = next; }} className="w-20 accent-[var(--accent)]" /></label>
        </div>
      </div>
    </Card>
  );
}

export function KefeMusicPlayersLibraryPage() {
  return (
    <div className="mx-auto w-full max-w-[var(--page-max)] px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      <style>{'@keyframes kefe-vinyl-spin{to{transform:rotate(360deg)}}'}</style>
      <header className="border-b border-[var(--border-subtle)] pb-5">
        <p className="eyebrow">Library</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">MiniPlayers</h1>
          <Badge tone="outline">2 players</Badge>
        </div>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">Standalone listening experiences. Load a local audio track and play it directly inside Kefe.</p>
      </header>
      <section aria-label="Music player collection" className="mt-6 grid gap-5 xl:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div><h2 className="text-sm font-semibold text-[var(--text-primary)]">TC-90 Hi-Fi</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">A vintage-inspired turntable and stereo deck.</p></div>
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black"><iframe title="TC-90 Hi-Fi original player" src={`${import.meta.env.BASE_URL}footage/pages/tc-90-hi-fi.html`} className="block h-[760px] w-full border-0" allow="autoplay" /></div>
        </div>
        <div className="min-w-0 space-y-3">
          <div><h2 className="text-sm font-semibold text-[var(--text-primary)]">Motion Audio Visualiser</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">Vinyl-and-sleeve stage with a live audio-reactive display.</p></div>
          <MusicPlayer kind="motion" />
        </div>
      </section>
    </div>
  );
}
