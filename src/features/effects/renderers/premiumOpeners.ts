import type { LyricRenderer, LyricFrame } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';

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
  { id: 'cinematic-noir', name: 'Cinematic Noir', sampleTitle: 'After the Last Light', sampleArtist: 'The Night Tapes', description: 'A complete film-title opening, restrained serif lyric typography and elegant intertitles.', category: 'Editorial', bg: '#090b10', accent: '#d7bd8a', titleFont: '"Instrument Serif", "Playfair Display", Georgia, serif', lyricFont: '"Instrument Serif", "Playfair Display", Georgia, serif', treatment: 'cinema' },
  { id: 'stardust', name: 'Stardust', sampleTitle: 'Starlight', sampleArtist: 'M83', description: 'A luminous particle-built title reveal with glowing, softly breathing lyric lines.', category: 'Neon & Light', bg: '#071321', accent: '#9adfff', titleFont: '"Space Grotesk", "Inter", Arial, sans-serif', lyricFont: '"Space Grotesk", "Inter", Arial, sans-serif', treatment: 'particles' },
  { id: 'liquid-chrome', name: 'Liquid Chrome', sampleTitle: 'Silverline', sampleArtist: 'The Midnight', description: 'Reflective silver title lettering, metallic highlights and precise futuristic lyric motion.', category: 'Typography', bg: '#090d13', accent: '#dbe5f0', titleFont: '"Space Grotesk", "Inter", Arial, sans-serif', lyricFont: '"Space Grotesk", "Inter", Arial, sans-serif', treatment: 'chrome' },
  { id: 'ember-ash', name: 'Ember & Ash', sampleTitle: 'Burning Gold', sampleArtist: 'Hozier', description: 'A burning cinematic title reveal with warm sparks and lyrics that glow into view.', category: 'Neon & Light', bg: '#160b09', accent: '#ffad69', titleFont: '"Playfair Display", Georgia, serif', lyricFont: '"Playfair Display", Georgia, serif', treatment: 'embers' },
  { id: 'romantic-script', name: 'Romantic Script', sampleTitle: 'A Thousand Years', sampleArtist: 'Christina Perri', description: 'An elegant handwritten-style opening with delicate ornaments and expressive lyric reveals.', category: 'Handwriting & Ink', bg: '#21171d', accent: '#e8c5b7', titleFont: '"Caveat Brush", "Permanent Marker", cursive', lyricFont: '"Caveat Brush", "Permanent Marker", cursive', treatment: 'script' },
  { id: 'neon-electric', name: 'Neon Electric', sampleTitle: 'Electric Feel', sampleArtist: 'MGMT', description: 'A neon-lit artist and song reveal with electric frames, glowing lyrics and beat pulses.', category: 'Neon & Light', bg: '#080b20', accent: '#69eaff', titleFont: '"Space Grotesk", "Inter", Arial, sans-serif', lyricFont: '"Space Grotesk", "Inter", Arial, sans-serif', treatment: 'neon' },
  { id: 'editorial', name: 'Editorial', sampleTitle: 'The Louvre', sampleArtist: 'Lorde', description: 'A luxury magazine-style cover opening followed by refined, grid-led kinetic lyrics.', category: 'Editorial', bg: '#eee8dc', accent: '#bd4539', titleFont: '"Playfair Display", Georgia, serif', lyricFont: '"Instrument Serif", "Playfair Display", Georgia, serif', treatment: 'editorial' },
  { id: 'gothic-atmosphere', name: 'Gothic Atmosphere', sampleTitle: 'Skin and Bones', sampleArtist: 'David Kushner', description: 'Midnight mist, dramatic serif titles and haunting, slow-moving lyric transitions.', category: 'Editorial', bg: '#0b1019', accent: '#b8c5d7', titleFont: '"Instrument Serif", "Playfair Display", Georgia, serif', lyricFont: '"Instrument Serif", "Playfair Display", Georgia, serif', treatment: 'gothic' },
  { id: 'paper-brush', name: 'Paper & Brush', sampleTitle: 'Bloom', sampleArtist: 'The Paper Kites', description: 'A tactile paper-and-ink title sequence with painted accents and expressive lyrics.', category: 'Handwriting & Ink', bg: '#e2d8c6', accent: '#203d49', titleFont: '"Caveat Brush", "Permanent Marker", cursive', lyricFont: '"Caveat Brush", "Permanent Marker", cursive', treatment: 'paper' },
  { id: 'brutalist-pop', name: 'Brutalist Pop', sampleTitle: 'Greedy', sampleArtist: 'Tate McRae', description: 'Oversized graphic title typography, hard colour blocks and punchy lyric choreography.', category: 'Typography', bg: '#f1ecdf', accent: '#e34836', titleFont: '"Anton", Impact, "Arial Narrow", sans-serif', lyricFont: '"Anton", Impact, "Arial Narrow", sans-serif', treatment: 'brutal' },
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

function drawTrackedTitle(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, tracking: number, progress: number, align: CanvasTextAlign, colour: string | CanvasGradient, script = false): void {
  const chars = Array.from(text);
  const widths = chars.map((char) => ctx.measureText(char).width);
  const total = widths.reduce((sum, width) => sum + width, 0) + tracking * Math.max(0, chars.length - 1);
  let cursor = align === 'left' ? x : align === 'right' ? x - total : x - total / 2;
  chars.forEach((char, index) => {
    const local = clamp(progress * chars.length - index);
    if (local > 0) {
      ctx.save(); ctx.globalAlpha *= local; ctx.fillStyle = colour;
      const offset = (1 - local) * 14;
      if (script) {
        ctx.strokeStyle = colour; ctx.lineWidth = Math.max(1, ctx.measureText(char).width * .025);
        ctx.strokeText(char, cursor, y + offset);
      }
      ctx.fillText(char, cursor, y + offset);
      ctx.restore();
    }
    cursor += (widths[index] ?? 0) + tracking;
  });
}

function drawOpening(frame: LyricFrame, look: Look, title: string, artist: string, duration: number): void {
  const { ctx, width: w, height: h, time, reduceMotion } = frame;
  const motionTime = reduceMotion ? 0 : time;
  const motionTime = reduceMotion ? 0 : motionTime;
  const p = reduceMotion ? 1 : clamp(motionTime / Math.min(1.15, duration * 0.35));
  const exit = reduceMotion ? 1 : clamp((duration - motionTime) / 0.55);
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
    particles(ctx, w, h, motionTime, look.accent);
  } else if (look.treatment === 'chrome') {
    const g = ctx.createRadialGradient(centerX, h * .3, 0, centerX, centerY, w * .7);
    g.addColorStop(0, '#414b59'); g.addColorStop(.5, '#151a22'); g.addColorStop(1, '#030509');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(220,235,250,.16)'; ctx.lineWidth = Math.max(1, scale);
    for (let i = 0; i < 6; i += 1) { ctx.beginPath(); ctx.ellipse(centerX, centerY, w * (.16 + i * .07), h * (.1 + i * .04), Math.sin(motionTime * .15 + i) * .12, 0, Math.PI * 2); ctx.stroke(); }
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
    for (let i = 0; i < 5; i += 1) { const x = w * (.18 + i * .16 + Math.sin(motionTime * .15 + i) * .025); const g2 = ctx.createRadialGradient(x, h * (.25 + i % 2 * .4), 0, x, h * .4, w * .25); g2.addColorStop(0, 'rgba(170,190,220,.12)'); g2.addColorStop(1, 'rgba(170,190,220,0)'); ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h); }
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
  const align = look.treatment === 'editorial' || look.treatment === 'paper' || look.treatment === 'brutal' ? 'left' : 'center';
  ctx.font = '600 ' + Math.max(11, w * .014) + 'px Arial, sans-serif';
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  const artistText = artist.toUpperCase();
  const artistTracking = Math.max(1, w * .003);
  const artistWidth = ctx.measureText(artistText).width + artistTracking * Math.max(0, Array.from(artistText).length - 1);
  if (artistWidth > w * .76) ctx.font = '600 ' + Math.max(9, w * .014 * (w * .76 / artistWidth)) + 'px Arial, sans-serif';
  ctx.fillStyle = look.accent;
  drawTrackedTitle(ctx, artistText, left, titleY - h * .13, artistTracking, clamp(p * 1.6), align, look.accent);
  ctx.font = font;
  ctx.shadowColor = look.accent;
  ctx.shadowBlur = look.treatment === 'neon' ? w * .045 : look.treatment === 'embers' || look.treatment === 'particles' ? w * .018 : 0;
  let titleInk: string | CanvasGradient = ink;
  if (look.treatment === 'chrome') {
    const metal = ctx.createLinearGradient(0, titleY - size, 0, titleY + size);
    metal.addColorStop(0, '#fff'); metal.addColorStop(.2, '#778392'); metal.addColorStop(.42, '#fff'); metal.addColorStop(.62, '#697481'); metal.addColorStop(.82, '#fff'); metal.addColorStop(1, '#8794a2');
    titleInk = metal; ctx.fillStyle = metal;
  } else ctx.fillStyle = titleInk;
  const titleText = title.toUpperCase();
  const titleTracking = look.treatment === 'editorial' ? w * .003 : look.treatment === 'brutal' ? -w * .002 : w * .0015;
  const measuredTitle = ctx.measureText(titleText).width + titleTracking * Math.max(0, Array.from(titleText).length - 1);
  if (measuredTitle > w * .76) ctx.font = (look.treatment === 'brutal' ? '900 ' : look.treatment === 'script' ? 'italic 500 ' : '700 ') + Math.max(16, size * (w * .76 / measuredTitle)) + 'px ' + look.titleFont;
  drawTrackedTitle(ctx, titleText, left, titleY, titleTracking, clamp((p - .08) * 1.35), align, titleInk, look.treatment === 'script');
  ctx.shadowBlur = 0;
  if (look.treatment === 'chrome') {
    ctx.save(); ctx.globalAlpha = .16 * p; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, w * .001);
    ctx.beginPath(); ctx.moveTo(w * (.18 + p * .5), h * .18); ctx.lineTo(w * (.38 + p * .5), h * .82); ctx.stroke(); ctx.restore();
  } else if (look.treatment === 'gothic') {
    ctx.save(); ctx.globalAlpha = .38 * p; ctx.strokeStyle = look.accent; ctx.lineWidth = Math.max(1, w * .0008);
    for (let i = 0; i < 4; i += 1) { const x = w * (.2 + i * .2); ctx.beginPath(); ctx.arc(x, h * .5, h * (.22 + i * .025), Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); }
    ctx.restore();
  } else if (look.treatment === 'brutal') {
    ctx.textAlign = 'left'; ctx.font = '700 ' + Math.max(10, w * .013) + 'px Arial, sans-serif'; ctx.fillStyle = '#f1ecdf'; ctx.fillText('OFFICIAL LYRIC VIDEO', w * .08, h * .88);
  } else if (look.treatment === 'script') {
    ctx.strokeStyle = look.accent; ctx.lineWidth = Math.max(1, scale); ctx.beginPath(); ctx.moveTo(w * .28, h * .72); ctx.lineTo(w * .72, h * .72); ctx.stroke();
  } else if (look.treatment === 'editorial') {
    ctx.textAlign = 'left'; ctx.font = '500 ' + Math.max(9, w * .011) + 'px Arial, sans-serif'; ctx.fillStyle = '#333'; ctx.fillText('A SONG IN MOTION', w * .16, h * .78);
  }
  ctx.restore();
}

function drawAtmosphere(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, accent: string): void {
  ctx.save();
  ctx.globalAlpha = 0.045;
  for (let i = 0; i < 150; i += 1) {
    const x = ((i * 97.13 + Math.sin(time * 0.13 + i) * 8) % 997) / 997 * w;
    const y = ((i * 61.71 + Math.cos(time * 0.11 + i * 2) * 7) % 991) / 991 * h;
    ctx.fillStyle = i % 3 === 0 ? accent : '#ffffff';
    ctx.fillRect(x, y, Math.max(1, w * .0007), Math.max(1, h * .001));
  }
  const vignette = ctx.createRadialGradient(w * .5, h * .48, h * .08, w * .5, h * .5, Math.max(w, h) * .72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,.46)');
  ctx.globalAlpha = .72; ctx.fillStyle = vignette; ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawWordReveal(ctx: CanvasRenderingContext2D, words: string[], x: number, y: number, size: number, font: string, align: CanvasTextAlign, progress: number, accent: string, ink: string, treatment: Look['treatment'], time: number, beat: number): void {
  const gap = size * (treatment === 'editorial' ? .34 : .22);
  ctx.font = font;
  const widths = words.map((word) => ctx.measureText(word).width);
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, words.length - 1);
  let cursor = align === 'left' ? x : align === 'right' ? x - total : x - total / 2;
  const reveal = clamp(progress * 1.35 + .06);
  words.forEach((word, index) => {
    const width = widths[index] ?? 0;
    const start = index / Math.max(1, words.length);
    const local = clamp((reveal - start) * words.length);
    const alpha = clamp((local - (treatment === 'brutal' ? index * .018 : index * .012)) * 1.8);
    const lift = (1 - alpha) * size * (treatment === 'brutal' ? .48 : .2);
    ctx.save(); ctx.globalAlpha = alpha; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    if (treatment === 'script' || treatment === 'paper') {
      ctx.strokeStyle = accent; ctx.lineWidth = Math.max(1, size * .012);
      ctx.globalAlpha = alpha * .35; ctx.strokeText(word, cursor, y + lift, width + 8); ctx.globalAlpha = alpha;
    }
    if (treatment === 'chrome') {
      const metal = ctx.createLinearGradient(0, y - size * .6, 0, y + size * .6);
      metal.addColorStop(0, '#ffffff'); metal.addColorStop(.22, '#9ca9b8'); metal.addColorStop(.46, '#f8fbff');
      metal.addColorStop(.62, '#697887'); metal.addColorStop(.82, '#e7edf4'); metal.addColorStop(1, '#8794a2');
      ctx.fillStyle = metal; ctx.shadowColor = 'rgba(210,230,255,.45)'; ctx.shadowBlur = size * .12;
    } else if (treatment === 'neon' || treatment === 'embers' || treatment === 'particles') {
      ctx.fillStyle = treatment === 'particles' ? ink : accent;
      ctx.shadowColor = accent; ctx.shadowBlur = size * (treatment === 'neon' ? .34 : .2) * (1 + beat * .08);
    } else {
      ctx.fillStyle = ink;
      if (treatment === 'brutal') { ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = size * .08; ctx.shadowOffsetX = size * .035; ctx.shadowOffsetY = size * .045; }
    }
    ctx.fillText(word, cursor, y + lift, width + 8);
    if (treatment === 'neon' && local > .12) {
      ctx.globalAlpha = alpha * .85; ctx.strokeStyle = accent; ctx.lineWidth = Math.max(1, size * .018);
      ctx.beginPath(); ctx.moveTo(cursor, y + size * .56); ctx.lineTo(cursor + width * local, y + size * .56); ctx.stroke();
    }
    if (treatment === 'embers' && local > .25) {
      ctx.globalAlpha = alpha * .7;
      for (let p = 0; p < 3; p += 1) {
        const sx = cursor + width * (.2 + p * .28) + Math.sin(time * 2 + index + p) * size * .12;
        const sy = y - size * (.42 + ((time * .16 + p * .21) % .5));
        ctx.fillStyle = p % 2 ? '#fff0c2' : accent; ctx.beginPath(); ctx.arc(sx, sy, Math.max(1, size * .018), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore(); cursor += width + gap;
  });
}

function drawLyrics(frame: LyricFrame, look: Look): void {
  const { ctx, width: w, height: h, line, typography, audio, time, reduceMotion } = frame;
  const motionTime = reduceMotion ? 0 : time;
  const motionTime = reduceMotion ? 0 : motionTime;
  const text = line.text.trim();
  if (!text) return;
  const light = look.treatment === 'editorial' || look.treatment === 'paper' || look.treatment === 'brutal';
  const ink = light ? '#17191b' : '#f7f3ec';
  const size = Math.max(24, h * (look.treatment === 'brutal' ? .112 : look.treatment === 'editorial' ? .071 : .066) * (1 + audio.bass * .035));
  const anchor = h * (typography.position === 'upper' ? .32 : typography.position === 'lower' ? .72 : .52);
  const align = typography.align;
  const x = align === 'left' ? w * .12 : align === 'right' ? w * .88 : w / 2;
  const rows = wrap(ctx, text, w * (look.treatment === 'brutal' ? .82 : .78)).slice(0, 3);
  const lineHeight = size * (look.treatment === 'brutal' ? .98 : 1.22);
  const total = rows.length * lineHeight;
  const enter = reduceMotion ? 1 : 1 - Math.pow(1 - clamp(line.progress / .22), 4);
  const leave = reduceMotion ? 1 : clamp((1 - line.progress) / .12);
  const alpha = enter * leave;
  const drift = (1 - enter) * size * (look.treatment === 'brutal' ? 1.2 : .42);
  const weight = look.treatment === 'brutal' ? 900 : look.treatment === 'editorial' ? 500 : 700;
  const font = (look.treatment === 'script' ? 'italic ' : '') + weight + ' ' + size + 'px ' + look.lyricFont;
  ctx.save();
  if (look.treatment === 'editorial') {
    ctx.fillStyle = '#eee8dc'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#bd4539'; ctx.fillRect(w * .065, 0, w * .008, h);
    ctx.strokeStyle = 'rgba(23,25,27,.11)'; ctx.lineWidth = Math.max(1, w * .0007);
    for (let i = 0; i < 9; i += 1) { ctx.beginPath(); ctx.moveTo(w * (.14 + i * .085), h * .1); ctx.lineTo(w * (.14 + i * .085), h * .9); ctx.stroke(); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = 'rgba(23,25,27,.42)';
    ctx.font = '600 ' + Math.max(9, h * .018) + 'px Arial, sans-serif'; ctx.fillText('KEFE  /  LYRIC EDITION', w * .075, h * .07);
    ctx.textAlign = 'right'; ctx.fillText(String(Math.max(1, line.index + 1)).padStart(2, '0'), w * .925, h * .07);
    ctx.textAlign = align; ctx.fillStyle = 'rgba(189,69,57,.14)'; ctx.fillRect(w * .72, h * .72, w * .2, h * .18);
  } else if (look.treatment === 'paper') {
    ctx.fillStyle = '#e2d8c6'; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.translate(w * .5, h * .5); ctx.rotate(-.025); ctx.fillStyle = 'rgba(32,61,73,.08)'; ctx.fillRect(-w * .47, -h * .43, w * .94, h * .86); ctx.restore();
    ctx.strokeStyle = 'rgba(32,61,73,.16)'; ctx.lineWidth = Math.max(1, h * .001);
    for (let i = 0; i < 42; i += 1) { const yy = h * (.08 + i * .02); ctx.beginPath(); ctx.moveTo(w * .05, yy); ctx.lineTo(w * .95, yy + Math.sin(i * 2.1) * h * .003); ctx.stroke(); }
    ctx.fillStyle = look.accent; ctx.globalAlpha = .9; ctx.fillRect(w * .065, h * .08, w * .012, h * .84); ctx.globalAlpha = 1;
  } else if (look.treatment === 'brutal') {
    ctx.fillStyle = '#f1ecdf'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#e34836'; ctx.fillRect(w * .69, 0, w * .31, h);
    ctx.fillStyle = '#171717'; ctx.fillRect(0, h * .82, w * .76, h * .18);
    ctx.fillStyle = '#f1ecdf'; ctx.font = '800 ' + Math.max(9, h * .018) + 'px Arial, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('SIDE A  /  LIVE LYRIC', w * .07, h * .91);
  } else {
    const g = ctx.createRadialGradient(w * .48, h * .46, h * .02, w * .5, h * .5, Math.max(w, h) * .78);
    const mid = look.treatment === 'embers' ? '#482015' : look.treatment === 'gothic' ? '#202b3e' : look.treatment === 'neon' ? '#171532' : look.treatment === 'particles' ? '#12314a' : '#202630';
    g.addColorStop(0, mid); g.addColorStop(.55, look.bg); g.addColorStop(1, '#030407'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (look.treatment === 'cinema') {
      ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(0, 0, w, h * .085); ctx.fillRect(0, h * .915, w, h * .085);
      ctx.strokeStyle = 'rgba(215,189,138,.3)'; ctx.lineWidth = Math.max(1, w * .0008);
      ctx.beginPath(); ctx.moveTo(w * .08, h * .18); ctx.lineTo(w * .92, h * .18); ctx.stroke();
    }
    if (look.treatment === 'chrome') {
      const sweep = (motionTime * .13) % 1; const sheen = ctx.createLinearGradient(w * (sweep - .25), 0, w * (sweep + .25), h);
      sheen.addColorStop(0, 'rgba(255,255,255,0)'); sheen.addColorStop(.48, 'rgba(255,255,255,.09)'); sheen.addColorStop(.52, 'rgba(255,255,255,.02)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen; ctx.fillRect(0, 0, w, h);
    }
    if (look.treatment === 'neon') {
      ctx.save(); ctx.shadowColor = look.accent; ctx.shadowBlur = w * .035; ctx.strokeStyle = 'rgba(105,234,255,' + (.28 + audio.beat * .28) + ')';
      ctx.lineWidth = Math.max(1, w * .0014); ctx.strokeRect(w * .075, h * .13, w * .85, h * .74); ctx.restore();
      ctx.strokeStyle = 'rgba(105,234,255,.12)'; ctx.lineWidth = 1;
      for (let i = 0; i < 12; i += 1) { const yy = h * (.16 + i * .06); ctx.beginPath(); ctx.moveTo(w * .08, yy); ctx.lineTo(w * .92, yy); ctx.stroke(); }
    }
    if (look.treatment === 'gothic') {
      for (let i = 0; i < 6; i += 1) {
        const xx = w * (.12 + i * .15 + Math.sin(motionTime * .09 + i) * .018);
        const mist = ctx.createRadialGradient(xx, h * (.25 + (i % 2) * .45), 0, xx, h * .4, w * .24);
        mist.addColorStop(0, 'rgba(183,199,222,.12)'); mist.addColorStop(1, 'rgba(183,199,222,0)');
        ctx.fillStyle = mist; ctx.fillRect(0, 0, w, h);
      }
      ctx.strokeStyle = 'rgba(184,197,215,.3)'; ctx.lineWidth = Math.max(1, w * .001);
      ctx.beginPath(); ctx.ellipse(w * .5, h * .5, w * .34, h * .38, 0, Math.PI, Math.PI * 2); ctx.stroke();
    }
    if (look.treatment === 'particles' || look.treatment === 'embers') {
      particles(ctx, w, h, motionTime, look.accent);
      if (look.treatment === 'embers') for (let i = 0; i < 30; i += 1) {
        const px = ((i * 73 + Math.sin(motionTime * .35 + i) * 26) % 997) / 997 * w;
        const py = h - ((motionTime * (12 + i % 7 * 4) + i * 41) % h);
        ctx.globalAlpha = .16 + (i % 4) * .08; ctx.fillStyle = i % 3 ? '#ff9b52' : '#ffe3a3';
        ctx.beginPath(); ctx.ellipse(px, py, Math.max(1, w * .0012), Math.max(2, h * .006), -.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    drawAtmosphere(ctx, w, h, motionTime, look.accent);
  }
  ctx.globalAlpha = alpha; ctx.textBaseline = 'middle'; ctx.textAlign = align;
  if (look.treatment === 'editorial' || look.treatment === 'brutal') {
    ctx.font = '700 ' + Math.max(9, h * .018) + 'px Arial, sans-serif'; ctx.fillStyle = look.accent;
    ctx.fillText('VERSE  /  ' + String(Math.max(1, line.index + 1)).padStart(2, '0'), x, anchor - total * .82 - size * .4);
  }
  rows.forEach((row, rowIndex) => {
    const y = anchor - total / 2 + lineHeight * (rowIndex + .5) + drift;
    drawWordReveal(ctx, row.split(/\s+/).filter(Boolean), x, y, size, font, align, reduceMotion ? 1 : line.progress, look.accent, ink, look.treatment, motionTime + rowIndex * .07, audio.beat);
  });
  if (look.treatment === 'cinema' || look.treatment === 'gothic') {
    ctx.globalAlpha = alpha * .65; ctx.strokeStyle = look.accent; ctx.lineWidth = Math.max(1, size * .012);
    const ruleY = anchor + total * .72; ctx.beginPath(); ctx.moveTo(w * .32, ruleY); ctx.lineTo(w * .68, ruleY); ctx.stroke();
    ctx.fillStyle = look.accent; ctx.beginPath(); ctx.arc(w * .5, ruleY, Math.max(1.5, size * .025), 0, Math.PI * 2); ctx.fill();
  }
  if (look.treatment === 'script') {
    ctx.globalAlpha = alpha * .48; ctx.strokeStyle = look.accent; ctx.lineWidth = Math.max(1, size * .012);
    ctx.beginPath(); ctx.moveTo(w * .28, anchor + total * .7); ctx.quadraticCurveTo(w * .5, anchor + total * .88, w * .72, anchor + total * .7); ctx.stroke();
  }
  ctx.restore();
}

function drawOutro(frame: LyricFrame, look: Look, title: string, artist: string, duration: number, outroDuration: number): void {
  const { ctx, width: w, height: h, time, reduceMotion } = frame;
  const remaining = Math.max(0, duration - time);
  const span = Math.min(outroDuration, duration * .18);
  const progress = reduceMotion ? 1 : clamp((span - remaining) / .8);
  const fade = reduceMotion ? 1 : clamp((span - remaining) / .55);
  const light = look.treatment === 'editorial' || look.treatment === 'paper' || look.treatment === 'brutal';
  const ink = light ? '#17191b' : '#f7f3ec';
  ctx.save();
  const veil = ctx.createLinearGradient(0, h * .38, 0, h);
  veil.addColorStop(0, 'rgba(0,0,0,0)'); veil.addColorStop(1, light ? 'rgba(238,232,220,.92)' : 'rgba(2,4,8,.94)');
  ctx.globalAlpha = fade; ctx.fillStyle = veil; ctx.fillRect(0, 0, w, h);
  const left = look.treatment === 'editorial' || look.treatment === 'paper' || look.treatment === 'brutal';
  const x = left ? w * .12 : w * .5;
  const y = h * .78 + (reduceMotion ? 0 : (1 - progress) * h * .035);
  ctx.textAlign = left ? 'left' : 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = look.accent; ctx.font = '600 ' + Math.max(9, w * .012) + 'px Arial, sans-serif';
  drawTrackedTitle(ctx, 'KEFE  /  END CREDITS', x, y - h * .075, w * .002, progress, left ? 'left' : 'center', look.accent);
  ctx.fillStyle = ink; ctx.font = '700 ' + Math.max(14, w * .022) + 'px ' + look.titleFont;
  ctx.fillText(title.toUpperCase(), x, y - h * .025, w * .72);
  ctx.globalAlpha = fade * .68; ctx.font = '500 ' + Math.max(10, w * .013) + 'px Arial, sans-serif';
  ctx.fillText(artist, x, y + h * .035, w * .62);
  ctx.globalAlpha = fade * .45; ctx.strokeStyle = look.accent; ctx.lineWidth = Math.max(1, w * .0009);
  ctx.beginPath(); ctx.moveTo(left ? x : w * .38, y + h * .09); ctx.lineTo(left ? x + w * .24 : w * .62, y + h * .09); ctx.stroke();
  ctx.restore();
}

function createRenderer(look: Look): LyricRenderer {
  const controls = [
    { key: 'songTitle', label: 'Song title', type: 'text' as const, default: look.sampleTitle, group: 'Opening card' },
    { key: 'artistName', label: 'Artist', type: 'text' as const, default: look.sampleArtist, group: 'Opening card' },
    { key: 'introDuration', label: 'Opening duration', type: 'slider' as const, min: 2, max: 8, step: .5, default: 4, format: (v: number) => v.toFixed(1) + 's', group: 'Opening card' },
    { key: 'outroDuration', label: 'Closing credits', type: 'slider' as const, min: 1.5, max: 6, step: .5, default: 3, format: (v: number) => v.toFixed(1) + 's', group: 'Opening card' },
    { key: 'accent', label: 'Accent colour', type: 'color' as const, default: look.accent, group: 'Appearance' },
  ];
  return {
    kind: 'lyric',
    id: 'premium-' + look.id,
    name: look.name,
    description: look.description,
    category: look.category,
    controls,
    defaultConfig: { songTitle: String(controls[0]!.default), artistName: String(controls[1]!.default), introDuration: 4, outroDuration: 3, accent: look.accent },
    previewCycle: 8,
    openingCard: true,
    wordSync: true,
    fontStack: look.lyricFont,
    draw(frame) {
      ensureStackLoaded(look.titleFont);
      ensureStackLoaded(look.lyricFont);
      const duration = Math.max(2, Math.min(8, readNumber(frame.config, 'introDuration', 4)));
      const accent = readString(frame.config, 'accent', look.accent);
      const styled = { ...look, accent };
      const songTitle = readString(frame.config, 'songTitle', look.sampleTitle);
      const artistName = readString(frame.config, 'artistName', look.sampleArtist);
      const outroDuration = Math.max(1.5, Math.min(6, readNumber(frame.config, 'outroDuration', 3)));
      if (frame.time < duration) {
        drawOpening(frame, styled, songTitle, artistName, duration);
      } else {
        drawLyrics(frame, styled);
        if (frame.duration > duration + outroDuration && frame.time >= frame.duration - outroDuration) {
          drawOutro(frame, styled, songTitle, artistName, frame.duration, outroDuration);
        }
      }
    },
  };
}

export const PREMIUM_OPENING_EFFECTS: LyricRenderer[] = LOOKS.map(createRenderer);
