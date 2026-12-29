import type { LyricRenderer, LyricFrame } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';

type Look = {
  id: string;
  name: string;
  description: string;
  category: string;
  bg: string;
  accent: string;
  titleFont: string;
  lyricFont: string;
  treatment: 'cinema' | 'particles' | 'chrome' | 'embers' | 'script' | 'neon' | 'editorial' | 'gothic' | 'paper' | 'brutal';
  sampleTitle: string;
  sampleArtist: string;
};

const LOOKS: Look[] = [
  { id: 'cinematic-noir', name: 'Cinematic Noir', sampleTitle: 'After the Last Light', sampleArtist: 'The Night Tapes', description: 'A complete film-title opening, restrained serif lyric typography and elegant intertitles.', category: 'Editorial', bg: '#090b10', accent: '#d7bd8a', titleFont: 'Georgia, serif', lyricFont: 'Georgia, serif', treatment: 'cinema' },
  { id: 'stardust', name: 'Stardust', sampleTitle: 'Starlight', sampleArtist: 'M83', description: 'A luminous particle-built title reveal with glowing, softly breathing lyric lines.', category: 'Neon & Light', bg: '#071321', accent: '#9adfff', titleFont: '700 1em Arial, sans-serif', lyricFont: 'Arial, sans-serif', treatment: 'particles' },
  { id: 'liquid-chrome', name: 'Liquid Chrome', sampleTitle: 'Silverline', sampleArtist: 'The Midnight', description: 'Reflective silver title lettering, metallic highlights and precise futuristic lyric motion.', category: 'Typography', bg: '#090d13', accent: '#dbe5f0', titleFont: 'Arial, sans-serif', lyricFont: 'Arial, sans-serif', treatment: 'chrome' },
  { id: 'ember-ash', name: 'Ember & Ash', sampleTitle: 'Burning Gold', sampleArtist: 'Hozier', description: 'A burning cinematic title reveal with warm sparks and lyrics that glow into view.', category: 'Neon & Light', bg: '#160b09', accent: '#ffad69', titleFont: 'Georgia, serif', lyricFont: 'Georgia, serif', treatment: 'embers' },
  { id: 'romantic-script', name: 'Romantic Script', sampleTitle: 'A Thousand Years', sampleArtist: 'Christina Perri', description: 'An elegant handwritten-style opening with delicate ornaments and expressive lyric reveals.', category: 'Handwriting & Ink', bg: '#21171d', accent: '#e8c5b7', titleFont: 'Georgia, serif', lyricFont: 'Georgia, serif', treatment: 'script' },
  { id: 'neon-electric', name: 'Neon Electric', sampleTitle: 'Electric Feel', sampleArtist: 'MGMT', description: 'A neon-lit artist and song reveal with electric frames, glowing lyrics and beat pulses.', category: 'Neon & Light', bg: '#080b20', accent: '#69eaff', titleFont: 'Arial, sans-serif', lyricFont: 'Arial, sans-serif', treatment: 'neon' },
  { id: 'editorial', name: 'Editorial', sampleTitle: 'The Louvre', sampleArtist: 'Lorde', description: 'A luxury magazine-style cover opening followed by refined, grid-led kinetic lyrics.', category: 'Editorial', bg: '#eee8dc', accent: '#bd4539', titleFont: 'Georgia, serif', lyricFont: 'Georgia, serif', treatment: 'editorial' },
  { id: 'gothic-atmosphere', name: 'Gothic Atmosphere', sampleTitle: 'Skin and Bones', sampleArtist: 'David Kushner', description: 'Midnight mist, dramatic serif titles and haunting, slow-moving lyric transitions.', category: 'Editorial', bg: '#0b1019', accent: '#b8c5d7', titleFont: 'Georgia, serif', lyricFont: 'Georgia, serif', treatment: 'gothic' },
  { id: 'paper-brush', name: 'Paper & Brush', sampleTitle: 'Bloom', sampleArtist: 'The Paper Kites', description: 'A tactile paper-and-ink title sequence with painted accents and expressive lyrics.', category: 'Handwriting & Ink', bg: '#e2d8c6', accent: '#203d49', titleFont: 'Georgia, serif', lyricFont: 'Georgia, serif', treatment: 'paper' },
  { id: 'brutalist-pop', name: 'Brutalist Pop', sampleTitle: 'Greedy', sampleArtist: 'Tate McRae', description: 'Oversized graphic title typography, hard colour blocks and punchy lyric choreography.', category: 'Typography', bg: '#f1ecdf', accent: '#e34836', titleFont: 'Impact, Arial Narrow, sans-serif', lyricFont: 'Impact, Arial Narrow, sans-serif', treatment: 'brutal' },
];

function clamp(value: number, min = 0, max = 1): number { return Math.min(max, Math.max(min, value)); }

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function particles(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, colour: string): void {
  for (let i = 0; i < 90; i += 1) {
    const seed = i * 17.13;
    const x = ((Math.sin(seed * 2.2) * 0.5 + 0.5) * w + Math.sin(time * 0.25 + seed) * w * 0.025 + w) % w;
    const y = ((Math.cos(seed * 1.8) * 0.5 + 0.5) * h - time * (8 + i % 9 * 2) + h * 3) % h;
    ctx.globalAlpha = 0.18 + (i % 5) * 0.1;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + i % 3 * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawOpening(frame: LyricFrame, look: Look, title: string, artist: string, duration: number): void {
  const { ctx, width: w, height: h, time, reduceMotion } = frame;
  const p = clamp(time / Math.min(1.15, duration * 0.35));
  const exit = clamp((duration - time) / 0.55);
  const alpha = p * exit;
  const light = look.treatment === 'editorial' || look.treatment === 'paper' || look.treatment === 'brutal';
  const ink = light ? '#17191b' : '#f7f3ec';
  const centerX = w / 2;
  const centerY = h / 2;
  const scale = w / 1920;
  ctx.save();
  ctx.fillStyle = look.bg;
  ctx.fillRect(0, 0, w, h);

  if (look.treatment === 'cinema') {
    const g = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, w * 0.65);
    g.addColorStop(0, '#25252a'); g.addColorStop(1, '#050609');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h * 0.105); ctx.fillRect(0, h * 0.895, w, h * 0.105);
    ctx.strokeStyle = 'rgba(215,189,138,.55)'; ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath(); ctx.moveTo(w * .34, h * .69); ctx.lineTo(w * .66, h * .69); ctx.stroke();
  } else if (look.treatment === 'particles' || look.treatment === 'embers') {
    const g = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, w * .65);
    g.addColorStop(0, look.treatment === 'embers' ? '#542315' : '#153b59'); g.addColorStop(1, look.bg);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    particles(ctx, w, h, time, look.accent);
  } else if (look.treatment === 'chrome') {
    const g = ctx.createRadialGradient(centerX, h * .3, 0, centerX, centerY, w * .7);
    g.addColorStop(0, '#414b59'); g.addColorStop(.5, '#151a22'); g.addColorStop(1, '#030509');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(220,235,250,.16)'; ctx.lineWidth = Math.max(1, scale);
    for (let i = 0; i < 6; i += 1) { ctx.beginPath(); ctx.ellipse(centerX, centerY, w * (.16 + i * .07), h * (.1 + i * .04), Math.sin(time * .15 + i) * .12, 0, Math.PI * 2); ctx.stroke(); }
  } else if (look.treatment === 'neon') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#070a1c'); g.addColorStop(.5, '#151331'); g.addColorStop(1, '#09071b');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.shadowColor = look.accent; ctx.shadowBlur = w * .025; ctx.strokeStyle = 'rgba(105,234,255,.48)'; ctx.lineWidth = Math.max(1, scale * 2);
    ctx.strokeRect(w * .12, h * .18, w * .76, h * .64); ctx.shadowBlur = 0;
  } else if (look.treatment === 'editorial') {
    ctx.fillStyle = '#eee8dc'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = look.accent; ctx.fillRect(w * .075, h * .15, w * .012, h * .7);
    ctx.strokeStyle = 'rgba(20,20,20,.13)'; ctx.lineWidth = Math.max(1, scale);
    for (let i = 0; i < 8; i += 1) { ctx.beginPath(); ctx.moveTo(w * (.14 + i * .09), h * .12); ctx.lineTo(w * (.14 + i * .09), h * .88); ctx.stroke(); }
  } else if (look.treatment === 'gothic') {
    const g = ctx.createRadialGradient(centerX, h * .45, 0, centerX, centerY, w * .7);
    g.addColorStop(0, '#29364a'); g.addColorStop(.5, '#111a29'); g.addColorStop(1, '#03050a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i += 1) { const x = w * (.18 + i * .16 + Math.sin(time * .15 + i) * .025); const g2 = ctx.createRadialGradient(x, h * (.25 + i % 2 * .4), 0, x, h * .4, w * .25); g2.addColorStop(0, 'rgba(170,190,220,.12)'); g2.addColorStop(1, 'rgba(170,190,220,0)'); ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h); }
    ctx.strokeStyle = 'rgba(190,205,225,.25)'; ctx.strokeRect(w * .1, h * .1, w * .8, h * .8);
  } else if (look.treatment === 'paper') {
    ctx.fillStyle = '#e2d8c6'; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.translate(centerX, centerY); ctx.rotate(-.035); ctx.fillStyle = '#203d49'; ctx.fillRect(-w * .43, h * .12, w * .86, h * .18); ctx.restore();
    ctx.strokeStyle = 'rgba(30,40,40,.18)'; ctx.lineWidth = Math.max(1, scale);
    for (let i = 0; i < 32; i += 1) { const y = h * (.12 + i * .024); ctx.beginPath(); ctx.moveTo(w * .07, y); ctx.lineTo(w * .93, y + Math.sin(i) * h * .002); ctx.stroke(); }
  } else {
    ctx.fillStyle = '#f1ecdf'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e34836'; ctx.fillRect(w * .65, 0, w * .35, h);
    ctx.fillStyle = '#171717'; ctx.fillRect(0, h * .78, w * .72, h * .22);
  }

  ctx.globalAlpha = alpha;
  ctx.textBaseline = 'middle';
  ctx.textAlign = look.treatment === 'editorial' || look.treatment === 'paper' || look.treatment === 'brutal' ? 'left' : 'center';
  const left = look.treatment === 'editorial' || look.treatment === 'paper' ? w * .16 : look.treatment === 'brutal' ? w * .08 : centerX;
  const titleY = centerY + (reduceMotion ? 0 : (1 - p) * h * .05);
  const size = Math.max(20, w * (look.treatment === 'brutal' ? .095 : look.treatment === 'script' ? .064 : .056));
  const font = look.treatment === 'brutal' ? '900 ' + size + 'px Impact, Arial Narrow, sans-serif' : look.treatment === 'script' ? 'italic 500 ' + size + 'px Georgia, serif' : '700 ' + size + 'px ' + look.titleFont;
  ctx.font = '600 ' + Math.max(11, w * .014) + 'px Arial, sans-serif';
  ctx.fillStyle = look.accent;
  ctx.fillText(artist.toUpperCase(), left, titleY - h * .13, w * .78);
  ctx.font = font;
  ctx.fillStyle = ink;
  ctx.shadowColor = look.accent;
  ctx.shadowBlur = look.treatment === 'neon' ? w * .045 : look.treatment === 'embers' || look.treatment === 'particles' ? w * .018 : 0;
  if (look.treatment === 'chrome') {
    const metal = ctx.createLinearGradient(0, titleY - size, 0, titleY + size);
    metal.addColorStop(0, '#fff'); metal.addColorStop(.28, '#778392'); metal.addColorStop(.5, '#fff'); metal.addColorStop(.72, '#697481'); metal.addColorStop(1, '#fff');
    ctx.fillStyle = metal;
  }
  ctx.fillText(title.toUpperCase(), left, titleY, w * .82);
  ctx.shadowBlur = 0;
  if (look.treatment === 'brutal') {
    ctx.textAlign = 'left'; ctx.font = '700 ' + Math.max(10, w * .013) + 'px Arial, sans-serif'; ctx.fillStyle = '#f1ecdf'; ctx.fillText('OFFICIAL LYRIC VIDEO', w * .08, h * .88);
  } else if (look.treatment === 'script') {
    ctx.strokeStyle = look.accent; ctx.lineWidth = Math.max(1, scale); ctx.beginPath(); ctx.moveTo(w * .28, h * .72); ctx.lineTo(w * .72, h * .72); ctx.stroke();
  } else if (look.treatment === 'editorial') {
    ctx.textAlign = 'left'; ctx.font = '500 ' + Math.max(9, w * .011) + 'px Arial, sans-serif'; ctx.fillStyle = '#333'; ctx.fillText('A SONG IN MOTION', w * .16, h * .78);
  }
  ctx.restore();
}

function drawLyrics(frame: LyricFrame, look: Look): void {
  const { ctx, width: w, height: h, line, typography, audio, time, reduceMotion } = frame;
  const text = line.text.trim();
  if (!text) return;
  const light = look.treatment === 'editorial' || look.treatment === 'paper' || look.treatment === 'brutal';
  const ink = light ? '#17191b' : '#f7f3ec';
  const size = Math.max(22, h * (look.treatment === 'brutal' ? .105 : .066) * (1 + audio.bass * .025));
  const family = look.lyricFont;
  ctx.save();
  if (look.treatment === 'editorial' || look.treatment === 'paper') {
    ctx.fillStyle = look.treatment === 'editorial' ? '#eee8dc' : '#e2d8c6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = look.accent; ctx.fillRect(w * .075, 0, w * .012, h);
  } else if (look.treatment === 'brutal') {
    ctx.fillStyle = '#f1ecdf'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#e34836'; ctx.fillRect(w * .65, 0, w * .35, h);
  } else {
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, look.bg); g.addColorStop(1, '#050609'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  if (look.treatment === 'particles' || look.treatment === 'embers') particles(ctx, w, h, time, look.accent);
  const upper = look.treatment === 'brutal' || look.treatment === 'neon' || look.treatment === 'chrome';
  const content = upper ? text.toUpperCase() : text;
  const weight = look.treatment === 'brutal' ? 900 : 700;
  ctx.font = weight + ' ' + size + 'px ' + family;
  const rows = wrap(ctx, content, w * (look.treatment === 'brutal' ? .8 : .78)).slice(0, 4);
  const lineHeight = size * (look.treatment === 'brutal' ? .98 : 1.2);
  const total = rows.length * lineHeight;
  const x = typography.align === 'left' ? w * .12 : typography.align === 'right' ? w * .88 : w / 2;
  const anchor = h * (typography.position === 'upper' ? .32 : typography.position === 'lower' ? .72 : .52);
  const enter = reduceMotion ? 1 : 1 - Math.pow(1 - clamp(line.progress / .24), 3);
  const drift = look.treatment === 'brutal' ? (1 - enter) * h * .12 : (1 - enter) * h * .035;
  ctx.textAlign = typography.align;
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = clamp(Math.min(line.progress * 8 + .08, (1 - line.progress) * 8 + .08));
  if (look.treatment === 'neon' || look.treatment === 'embers' || look.treatment === 'particles') {
    ctx.shadowColor = look.accent; ctx.shadowBlur = w * (look.treatment === 'neon' ? .035 : .014);
  }
  rows.forEach((row, index) => {
    const y = anchor - total / 2 + lineHeight * (index + .5) + drift;
    if (look.treatment === 'chrome') {
      const metal = ctx.createLinearGradient(0, y - size, 0, y + size); metal.addColorStop(0, '#fff'); metal.addColorStop(.5, '#9ca9b8'); metal.addColorStop(1, '#fff'); ctx.fillStyle = metal;
    } else ctx.fillStyle = look.treatment === 'neon' || look.treatment === 'embers' ? look.accent : ink;
    ctx.fillText(row, x, y, w * .82);
    if (look.treatment === 'neon' && line.progress > .03) {
      const width = ctx.measureText(row).width * clamp(line.progress);
      ctx.globalAlpha *= .32; ctx.fillText(row, x, y - 2, w * .82); ctx.globalAlpha /= .32;
      ctx.strokeStyle = look.accent; ctx.lineWidth = Math.max(1, size * .018);
      ctx.beginPath(); ctx.moveTo(x - width / 2, y + size * .72); ctx.lineTo(x - width / 2 + width, y + size * .72); ctx.stroke();
    }
  });
  if (look.treatment === 'cinema' || look.treatment === 'gothic') {
    ctx.shadowBlur = 0; ctx.globalAlpha = .42; ctx.strokeStyle = look.accent; ctx.lineWidth = Math.max(1, w * .0008);
    ctx.beginPath(); ctx.moveTo(w * .3, anchor + total * .72); ctx.lineTo(w * .7, anchor + total * .72); ctx.stroke();
  }
  ctx.restore();
}

function createRenderer(look: Look): LyricRenderer {
  const controls = [
    { key: 'songTitle', label: 'Song title', type: 'text' as const, default: look.sampleTitle, group: 'Opening card' },
    { key: 'artistName', label: 'Artist', type: 'text' as const, default: look.sampleArtist, group: 'Opening card' },
    { key: 'introDuration', label: 'Opening duration', type: 'slider' as const, min: 2, max: 8, step: .5, default: 4, format: (v: number) => v.toFixed(1) + 's', group: 'Opening card' },
    { key: 'accent', label: 'Accent colour', type: 'color' as const, default: look.accent, group: 'Appearance' },
  ];
  return {
    kind: 'lyric',
    id: 'premium-' + look.id,
    name: look.name,
    description: look.description,
    category: look.category,
    controls,
    defaultConfig: { songTitle: String(controls[0]!.default), artistName: String(controls[1]!.default), introDuration: 4, accent: look.accent },
    previewCycle: 6,
    openingCard: true,
    draw(frame) {
      const duration = Math.max(2, Math.min(8, readNumber(frame.config, 'introDuration', 4)));
      const accent = readString(frame.config, 'accent', look.accent);
      const styled = { ...look, accent };
      if (frame.time < duration) {
        drawOpening(frame, styled, readString(frame.config, 'songTitle', 'MIDNIGHT CITY'), readString(frame.config, 'artistName', 'M83'), duration);
      } else {
        drawLyrics(frame, styled);
      }
    },
  };
}

export const PREMIUM_OPENING_EFFECTS: LyricRenderer[] = LOOKS.map(createRenderer);
