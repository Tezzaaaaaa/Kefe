/**
 * Dual-Colour Duet.
 *
 * Singer tags (`[A] …`, `[B] …`, `A: …`, `B: …`) and alternate-line modes give
 * each voice its own palette. A parenthesised part can instead be presented as
 * an independently timed backing-vocal line. The word clock is shared with the
 * rest of the karaoke suite, while the backing line gets its own synthetic
 * clock when the source does not contain separate harmony timings.
 */
import type { LayerConfig } from '@/domain/project';
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readString } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';
import {
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  HARMONY_COLOUR_CONTROL,
  HARMONY_CONTROL,
  HARMONY_SOURCE_CONTROL,
  INTENSITY_CONTROL,
  PROGRESS_CONTROL,
  SYNC_CONTROL,
  SUSTAIN_CONTROL,
  UPCOMING_CONTROL,
  drawWord,
  karaokeEnv,
  type KaraokeEnv,
  type WordLike,
  type WordState,
} from './timing';
import {
  drawSingerBadge,
  drawUpcomingPreview,
  duetModeOf,
  finishStage,
  harmonyColourOf,
  harmonySourceOf,
  parseSingerTag,
  readStageConfig,
  splitInlineHarmony,
} from './stage';

const DUET_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'duetMode',
    label: 'Duet mode',
    type: 'select',
    default: 'alternate',
    options: [
      { value: 'alternate', label: 'Alternate lines' },
      { value: 'tags', label: 'Singer tags' },
      { value: 'harmony', label: 'Lead + backing' },
    ],
    group: 'Voices',
  },
  { key: 'singerAColor', label: 'Singer A colour', type: 'color', default: '#f5f5f4', group: 'Voices' },
  { key: 'singerBColor', label: 'Singer B colour', type: 'color', default: '#38bdf8', group: 'Voices' },
  { key: 'singerALabel', label: 'Singer A name', type: 'text', default: 'SINGER A', group: 'Voices' },
  { key: 'singerBLabel', label: 'Singer B name', type: 'text', default: 'SINGER B', group: 'Voices' },
  HARMONY_CONTROL,
  HARMONY_SOURCE_CONTROL,
  HARMONY_COLOUR_CONTROL,
  SUSTAIN_CONTROL,
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
];

function voiceForLine(index: number, tag: 'A' | 'B' | null, mode: 'alternate' | 'tags' | 'harmony'): 'A' | 'B' {
  if (mode === 'tags' && tag) return tag;
  if (mode === 'harmony') return 'A';
  // Tags are also useful in alternate mode when the editor has already
  // imported them, but an untagged line follows the line parity.
  if (tag) return tag;
  return Math.max(0, index) % 2 === 0 ? 'A' : 'B';
}

function paintVoice(
  env: KaraokeEnv,
  word: WordLike & { state: WordState; startMs: number; endMs: number },
  colour: string,
  intensity: number,
  sustain: number,
  reduceMotion: boolean,
  alpha = 1,
): void {
  const active = word.state === 'active';
  const held = active && !reduceMotion && sustain > 0.01 && word.endMs - word.startMs >= 900;
  const pulse = held ? 1 + 0.025 * Math.sin(env.t / 250) * sustain : 1;
  drawWord(env, word, {
    fill: word.state === 'sung' ? withAlpha(colour, 0.86) : active ? colour : withAlpha(colour, 0.28),
    alpha,
    glow: active
      ? { colour, blur: env.layout.sizePx * 0.3 * (0.35 + intensity * 0.65) }
      : undefined,
    scale: active ? pulse : 1,
  });
}

export const DUAL_COLOUR_DUET_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-dual-colour-duet',
  name: 'Dual-Colour Duet',
  description: 'Two singer palettes with independent word highlighting, singer tags, alternate lines and backing vocals.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 6,
  controls: DUET_CONTROLS,
  defaultConfig: configFromControls(DUET_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const mode = duetModeOf(frame.config);
    const sourceText = frame.line.text.trim() || (frame.line.upcoming ? frame.line.nextText : '');
    const tag = parseSingerTag(sourceText);
    const inline = splitInlineHarmony(tag.text);
    const singer = voiceForLine(frame.line.index, tag.singer, mode);
    const colourA = readString(frame.config, 'singerAColor', '#f5f5f4');
    const colourB = readString(frame.config, 'singerBColor', '#38bdf8');
    const labelA = readString(frame.config, 'singerALabel', 'SINGER A');
    const labelB = readString(frame.config, 'singerBLabel', 'SINGER B');
    const harmonyEnabled = readBoolean(frame.config, 'harmony', false) || mode === 'harmony';
    const harmonySource = harmonySourceOf(frame.config);
    const harmonyColour = harmonyColourOf(frame.config, colourB);
    const showInlineHarmony = harmonyEnabled && harmonySource === 'inline' && inline.harmony !== null;
    const mainText = showInlineHarmony ? inline.lead : tag.text;
    const env = karaokeEnv(frame, {
      ...(mainText ? { text: mainText } : {}),
      offsetMs: stage.offsetMs,
      // Singer tags and inline harmony are metadata; align only the visible
      // lead words to the source clock and let any extra part fall back.
      wordTiming: true,
    });
    if (!env) return;

    const harmonyText = showInlineHarmony
      ? inline.harmony
      : harmonyEnabled && harmonySource === 'next'
        ? frame.line.nextText
        : harmonyEnabled && harmonySource === 'previous'
          ? frame.line.previousText
          : null;
    const harmonyEnv = harmonyText && harmonyText.trim()
      ? karaokeEnv(frame, { text: harmonyText, offsetMs: stage.offsetMs, wordTiming: false })
      : null;

    finishStage(frame, env, {
      scrim: 0.2,
      halo: true,
      intensity: stage.intensity * 0.65,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: stage.upcoming && !harmonyEnv ? 2 : 0,
      harmony: null,
    });

    const voiceColour = singer === 'B' ? colourB : colourA;
    const voiceLabel = singer === 'B' ? labelB : labelA;
    const size = env.layout.sizePx;
    for (const word of env.words) {
      paintVoice(env, word, voiceColour, stage.intensity, stage.sustain, frame.reduceMotion);
    }

    const align = frame.typography.align;
    const badgeX = align === 'right' ? frame.width * 0.9 : align === 'left' ? frame.width * 0.1 : frame.width * 0.9;
    const badgeAnchor = align === 'left' ? 'left' : 'right';
    drawSingerBadge(
      frame,
      env,
      badgeX,
      env.layout.anchor - env.layout.layout.totalHeight / 2 - size * 0.45,
      voiceLabel,
      voiceColour,
      badgeAnchor,
    );

    if (harmonyEnv) {
      const harmonyOffset = size * 1.35;
      const { ctx } = frame;
      ctx.save();
      ctx.translate(0, harmonyOffset);
      for (const word of harmonyEnv.words) {
        paintVoice(harmonyEnv, word, harmonyColour, stage.intensity * 0.65, stage.sustain, frame.reduceMotion, 0.72);
      }
      ctx.restore();
      drawSingerBadge(
        frame,
        harmonyEnv,
        badgeX,
        harmonyEnv.layout.anchor + harmonyOffset - harmonyEnv.layout.layout.totalHeight / 2 - harmonyEnv.layout.sizePx * 0.35,
        mode === 'harmony' ? labelB : 'BACKING',
        harmonyColour,
        badgeAnchor,
      );
      if (stage.upcoming) drawUpcomingPreview(frame, env, 1, harmonyOffset + size * 1.1, harmonyColour);
    }
  },
};
