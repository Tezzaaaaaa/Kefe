import type { ProjectDocument } from '@/domain/project';

export interface SongIntroStyle {
  id: string;
  name: string;
  description: string;
  category: string;
}

export const SONG_INTRO_STYLES: SongIntroStyle[] = [
  { id: 'cinematic-noir', name: 'Cinematic Noir', description: 'Letterboxed film titles, restrained serif typography and a slow reveal.', category: 'Cinematic' },
  { id: 'stardust', name: 'Stardust', description: 'A field of luminous particles gathers around the song title.', category: 'Atmospheric' },
  { id: 'liquid-chrome', name: 'Liquid Chrome', description: 'Reflective metallic lettering with a polished studio sheen.', category: 'Futuristic' },
  { id: 'ember-ash', name: 'Ember & Ash', description: 'Warm glowing embers, smoke-dark tones and a burning title reveal.', category: 'Atmospheric' },
  { id: 'romantic-script', name: 'Romantic Script', description: 'Elegant italic lettering with delicate ornamental rules.', category: 'Elegant' },
  { id: 'neon-electric', name: 'Neon Electric', description: 'Electric cyan and magenta light with a vivid neon title.', category: 'Futuristic' },
  { id: 'editorial', name: 'Editorial', description: 'A luxury magazine cover composition with precise typographic hierarchy.', category: 'Editorial' },
  { id: 'gothic-atmosphere', name: 'Gothic Atmosphere', description: 'Deep midnight tones, mist and dramatic high-contrast type.', category: 'Cinematic' },
  { id: 'paper-brush', name: 'Paper & Brush', description: 'Tactile paper, a painted accent and expressive editorial lettering.', category: 'Artistic' },
  { id: 'brutalist-pop', name: 'Brutalist Pop', description: 'Oversized condensed type, hard geometry and punchy colour.', category: 'Graphic' },
];

export interface SongIntroSettings {
  enabled: boolean;
  styleId: string;
  title: string;
  artist: string;
  durationSeconds: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function drawParticles(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, warm: boolean) {
  for (let i = 0; i < 76; i += 1) {
    const seed = i * 17.31;
    const x = ((Math.sin(seed * 2.13) * 0.5 + 0.5) * width + Math.sin(time * 0.22 + seed) * width * 0.025 + width) % width;
    const y = ((Math.cos(seed * 1.71) * 0.5 + 0.5) * height - time * (8 + (i % 7) * 3) + height * 3) % height;
    const radius = 0.7 + (i % 4) * 0.55;
    ctx.globalAlpha = 0.18 + (i % 5) * 0.1;
    ctx.fillStyle = warm ? (i % 3 ? '#ffb36b' : '#ffe5b2') : (i % 3 ? '#8bdcff' : '#ffffff');
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMist(ctx: CanvasRenderingContext2D, width: number, height: number, time: number) {
  for (let i = 0; i < 5; i += 1) {
    const x = width * (0.18 + i * 0.19 + Math.sin(time * 0.18 + i) * 0.035);
    const y = height * (0.28 + (i % 2) * 0.42);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, width * 0.28);
    gradient.addColorStop(0, 'rgba(157,174,198,0.11)');
    gradient.addColorStop(1, 'rgba(157,174,198,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }
}

export function drawSongIntro(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  duration: number,
  intro: Pick<SongIntroSettings, 'styleId' | 'title' | 'artist'>,
): void {
  const style = intro.styleId;
  const t = Math.max(0, time);
  const enter = clamp(t / 0.85, 0, 1);
  const exit = clamp((duration - t) / 0.65, 0, 1);
  const reveal = enter * exit;
  const title = (intro.title || 'YOUR SONG').trim().toUpperCase();
  const artist = (intro.artist || 'ARTIST NAME').trim().toUpperCase();
  const centerX = width / 2;
  const centerY = height / 2;
  const scale = Math.min(width / 1920, height / 1080);

  ctx.save();
  ctx.globalAlpha = 0.98;
  ctx.fillStyle = '#08090d';
  ctx.fillRect(0, 0, width, height);

  if (style === 'stardust') {
    const glow = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, width * 0.62);
    glow.addColorStop(0, '#17344c');
    glow.addColorStop(0.52, '#0b1726');
    glow.addColorStop(1, '#03070d');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    drawParticles(ctx, width, height, t, false);
  } else if (style === 'liquid-chrome') {
    const glow = ctx.createRadialGradient(centerX, centerY * 0.72, 0, centerX, centerY, width * 0.7);
    glow.addColorStop(0, '#343c49');
    glow.addColorStop(0.45, '#11151c');
    glow.addColorStop(1, '#030405');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(220,232,244,0.12)';
    ctx.lineWidth = Math.max(1, scale);
    for (let i = 0; i < 7; i += 1) {
      ctx.beginPath();
      ctx.ellipse(centerX, centerY, width * (0.12 + i * 0.075), height * (0.08 + i * 0.045), Math.sin(t * 0.16 + i) * 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (style === 'ember-ash') {
    const glow = ctx.createRadialGradient(centerX, height * 0.66, 0, centerX, height * 0.66, width * 0.7);
    glow.addColorStop(0, '#572817');
    glow.addColorStop(0.42, '#21100e');
    glow.addColorStop(1, '#050506');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    drawParticles(ctx, width, height, t, true);
  } else if (style === 'romantic-script') {
    const glow = ctx.createLinearGradient(0, 0, width, height);
    glow.addColorStop(0, '#251a20');
    glow.addColorStop(0.52, '#392b31');
    glow.addColorStop(1, '#151116');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(229,194,177,0.5)';
    ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath();
    ctx.moveTo(width * 0.22, height * 0.34);
    ctx.bezierCurveTo(width * 0.35, height * 0.22, width * 0.65, height * 0.22, width * 0.78, height * 0.34);
    ctx.moveTo(width * 0.22, height * 0.69);
    ctx.bezierCurveTo(width * 0.35, height * 0.8, width * 0.65, height * 0.8, width * 0.78, height * 0.69);
    ctx.stroke();
  } else if (style === 'neon-electric') {
    const glow = ctx.createLinearGradient(0, 0, width, height);
    glow.addColorStop(0, '#090b22');
    glow.addColorStop(0.5, '#11152d');
    glow.addColorStop(1, '#09071b');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(30,220,255,0.34)';
    ctx.lineWidth = Math.max(1, scale * 2);
    ctx.strokeRect(width * 0.12, height * 0.18, width * 0.76, height * 0.64);
    ctx.strokeStyle = 'rgba(255,53,190,0.22)';
    ctx.strokeRect(width * 0.135, height * 0.195, width * 0.73, height * 0.61);
  } else if (style === 'editorial') {
    ctx.fillStyle = '#e9e2d5';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#c83d31';
    ctx.fillRect(width * 0.075, height * 0.16, width * 0.012, height * 0.68);
    ctx.strokeStyle = 'rgba(26,27,28,0.18)';
    ctx.lineWidth = Math.max(1, scale);
    for (let i = 0; i < 9; i += 1) {
      ctx.beginPath();
      ctx.moveTo(width * (0.12 + i * 0.095), height * 0.12);
      ctx.lineTo(width * (0.12 + i * 0.095), height * 0.88);
      ctx.stroke();
    }
  } else if (style === 'gothic-atmosphere') {
    const glow = ctx.createRadialGradient(width * 0.5, height * 0.46, 0, width * 0.5, height * 0.5, width * 0.68);
    glow.addColorStop(0, '#252b3a');
    glow.addColorStop(0.5, '#101521');
    glow.addColorStop(1, '#030408');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    drawMist(ctx, width, height, t);
    ctx.strokeStyle = 'rgba(210,218,231,0.22)';
    ctx.strokeRect(width * 0.09, height * 0.1, width * 0.82, height * 0.8);
  } else if (style === 'paper-brush') {
    ctx.fillStyle = '#ded4c2';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#182d38';
    ctx.save();
    ctx.translate(width * 0.5, height * 0.5);
    ctx.rotate(-0.035);
    ctx.fillRect(-width * 0.43, height * 0.13, width * 0.86, height * 0.16);
    ctx.restore();
    ctx.strokeStyle = 'rgba(35,43,44,0.28)';
    ctx.lineWidth = Math.max(1, scale);
    for (let i = 0; i < 28; i += 1) {
      const y = height * (0.12 + i * 0.027);
      ctx.beginPath();
      ctx.moveTo(width * 0.08, y);
      ctx.lineTo(width * 0.92, y + Math.sin(i * 0.8) * height * 0.003);
      ctx.stroke();
    }
  } else if (style === 'brutalist-pop') {
    ctx.fillStyle = '#f2eddf';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#e34432';
    ctx.fillRect(width * 0.64, 0, width * 0.36, height);
    ctx.fillStyle = '#141414';
    ctx.fillRect(0, height * 0.78, width * 0.72, height * 0.22);
  } else {
    const glow = ctx.createRadialGradient(width * 0.5, height * 0.4, 0, width * 0.5, height * 0.5, width * 0.75);
    glow.addColorStop(0, '#25262b');
    glow.addColorStop(0.55, '#111217');
    glow.addColorStop(1, '#030405');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(0, height * 0.18, width, height * 0.64);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(width * 0.12, height * 0.16, width * 0.76, Math.max(1, scale));
  }

  const isLight = style === 'editorial' || style === 'paper-brush' || style === 'brutalist-pop';
  const primary = isLight ? '#17191b' : '#f5f2ec';
  const accent = style === 'neon-electric' ? '#6cecff' : style === 'ember-ash' ? '#ffbd79' : style === 'editorial' ? '#c83d31' : style === 'paper-brush' ? '#f4ead6' : style === 'brutalist-pop' ? '#f4eddf' : '#d8c39b';
  const titleY = centerY + (style === 'brutalist-pop' ? height * 0.035 : 0) + (1 - enter) * height * 0.045;
  const titleSize = Math.max(20, width * (style === 'brutalist-pop' ? 0.092 : style === 'romantic-script' ? 0.064 : 0.057));
  const family = style === 'romantic-script' ? 'Georgia, serif' : style === 'editorial' || style === 'gothic-atmosphere' || style === 'cinematic-noir' ? 'Georgia, Times New Roman, serif' : 'Arial, Helvetica, sans-serif';

  ctx.globalAlpha = reveal;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowBlur = style === 'neon-electric' ? width * 0.035 : style === 'ember-ash' || style === 'stardust' ? width * 0.018 : 0;
  ctx.shadowColor = accent;
  if (style === 'editorial' || style === 'paper-brush' || style === 'brutalist-pop') {
    ctx.textAlign = 'left';
    ctx.font = '500 ' + Math.max(11, width * 0.013) + 'px Arial, sans-serif';
    ctx.fillStyle = style === 'editorial' ? '#333333' : style === 'brutalist-pop' ? '#141414' : '#1e292d';
    ctx.fillText(artist, width * (style === 'brutalist-pop' ? 0.08 : 0.16), height * (style === 'brutalist-pop' ? 0.18 : 0.28));
    ctx.font = (style === 'brutalist-pop' ? '900 ' : '700 ') + (style === 'brutalist-pop' ? Math.max(22, width * 0.095) : titleSize) + 'px ' + (style === 'brutalist-pop' ? 'Impact, Arial Narrow, sans-serif' : family);
    ctx.fillStyle = primary;
    ctx.fillText(title, width * (style === 'brutalist-pop' ? 0.08 : 0.16), style === 'brutalist-pop' ? height * 0.54 : titleY, width * 0.7);
  } else {
    ctx.font = (style === 'romantic-script' ? 'italic 500 ' : style === 'gothic-atmosphere' ? '500 ' : '700 ') + titleSize + 'px ' + family;
    ctx.fillStyle = primary;
    if (style === 'liquid-chrome') {
      const metal = ctx.createLinearGradient(0, titleY - titleSize, 0, titleY + titleSize);
      metal.addColorStop(0, '#ffffff');
      metal.addColorStop(0.25, '#7f8997');
      metal.addColorStop(0.48, '#f8fbff');
      metal.addColorStop(0.68, '#68717d');
      metal.addColorStop(1, '#ffffff');
      ctx.fillStyle = metal;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = Math.max(1, scale * 1.5);
      ctx.strokeText(title, centerX, titleY, width * 0.82);
    }
    if (style === 'neon-electric') ctx.shadowBlur = width * 0.05;
    if (style === 'ember-ash') ctx.shadowBlur = width * 0.035;
    ctx.fillText(title, centerX, titleY, width * 0.84);
    ctx.shadowBlur = 0;
    ctx.font = '600 ' + Math.max(10, width * 0.014) + 'px Arial, sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(artist, centerX, titleY + height * 0.12);
  }

  if (style === 'cinematic-noir') {
    ctx.globalAlpha = reveal * 0.8;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height * 0.1);
    ctx.fillRect(0, height * 0.9, width, height * 0.1);
    ctx.strokeStyle = 'rgba(216,195,155,0.45)';
    ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath();
    ctx.moveTo(width * 0.3, height * 0.67);
    ctx.lineTo(width * 0.7, height * 0.67);
    ctx.stroke();
  }
  if (style === 'brutalist-pop') {
    ctx.globalAlpha = reveal;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#141414';
    ctx.font = '700 ' + Math.max(10, width * 0.014) + 'px Arial, sans-serif';
    ctx.fillText(artist, width * 0.08, height * 0.18);
    ctx.font = '900 ' + Math.max(22, width * 0.095) + 'px Impact, Arial Narrow, sans-serif';
    ctx.fillStyle = '#141414';
    ctx.fillText(title, width * 0.08, height * 0.54, width * 0.82);
    ctx.fillStyle = '#f4eddf';
    ctx.font = '700 ' + Math.max(10, width * 0.013) + 'px Arial, sans-serif';
    ctx.fillText('NOW PLAYING', width * 0.08, height * 0.88);
  }
  ctx.restore();
}
