import * as React from 'react';
import { ArrowUpRight, Disc3, Plus } from 'lucide-react';
import { Badge, Button, Card, Field, Input } from '@/design/primitives';
import { useCreateCatalogueProject } from './useCreateCatalogueProject';
import { SONG_INTRO_STYLES, drawSongIntro } from '@/engine/songIntro';

function SongIntroPreview({ styleId, title, artist }: { styleId: string; title: string; artist: string }) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = React.useState(false);
  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => setVisible(entries.some((entry) => entry.isIntersecting)), { rootMargin: '80px' });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  React.useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let frame = 0;
    let disposed = false;
    let lastDraw = 0;
    const start = performance.now();
    const draw = (now: number) => {
      if (disposed) return;
      frame = requestAnimationFrame(draw);
      if (document.hidden || now - lastDraw < 50) return;
      lastDraw = now;
      drawSongIntro(ctx, canvas.width, canvas.height, ((now - start) / 1000) % 4, 4, { styleId, title, artist });
    };
    frame = requestAnimationFrame(draw);
    return () => { disposed = true; cancelAnimationFrame(frame); };
  }, [artist, styleId, title, visible]);
  return <canvas ref={canvasRef} width={640} height={360} className="block aspect-video w-full" role="img" aria-label={styleId + ' animated song title preview'} />;
}

export function SongIntroLibraryPage() {
  const [title, setTitle] = React.useState('Midnight City');
  const [artist, setArtist] = React.useState('M83');
  const { create, pending } = useCreateCatalogueProject();

  return (
    <div className="mx-auto w-full max-w-[var(--page-max)] px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow">Library</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">Song Intro</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">Complete animated opening cards that introduce the artist and song before the lyrics begin. Every intro is rendered in the composition and included in video exports.</p>
        </div>
        <div className="grid w-full gap-2 sm:grid-cols-2 lg:w-[440px]">
          <Field label="Song title" htmlFor="intro-song-title"><Input id="intro-song-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} /></Field>
          <Field label="Artist" htmlFor="intro-artist"><Input id="intro-artist" value={artist} onChange={(event) => setArtist(event.target.value)} maxLength={100} /></Field>
        </div>
      </header>
      <div className="mt-4 flex items-center gap-2 text-xs text-[var(--text-tertiary)]"><Disc3 className="size-3.5" /> Ten complete opening directions · 16:9, 9:16 and square projects supported</div>
      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SONG_INTRO_STYLES.map((style) => (
          <Card key={style.id} className="flex min-w-0 flex-col overflow-hidden">
            <SongIntroPreview styleId={style.id} title={title} artist={artist} />
            <div className="flex flex-1 flex-col gap-2 border-t border-[var(--border-subtle)] p-3.5">
              <div className="flex items-center gap-2"><h2 className="text-sm font-semibold text-[var(--text-primary)]">{style.name}</h2><Badge tone="outline">{style.category}</Badge></div>
              <p className="min-h-9 text-xs leading-relaxed text-[var(--text-secondary)]">{style.description}</p>
              <Button size="sm" variant="secondary" className="mt-auto justify-start" loading={pending === style.id} disabled={!title.trim() || !artist.trim()} onClick={() => void create(style.id, title.trim() + ' — ' + artist.trim(), { intro: { enabled: true, styleId: style.id, title: title.trim(), artist: artist.trim(), durationSeconds: 4 } })}>
                <Plus className="size-3.5" aria-hidden="true" /> Create project with this intro <ArrowUpRight className="ml-auto size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
