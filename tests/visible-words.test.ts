import { describe, expect, it } from 'vitest';
import { renderScene } from '@/engine/scene';
import { listLyricEffects, registerLyricEffect } from '@/engine/registries';
import { createProjectDocument, type LayerConfig } from '@/domain/project';
import { createSilentBands } from '@/engine/contracts';
import { ensureRenderersRegistered } from '@/features/registry';
import { createMockContext } from './helpers/canvas';

ensureRenderersRegistered();

const seen: string[] = [];
registerLyricEffect({
  kind: 'lyric',
  id: 'test-visible-words-effect',
  name: 'Test visible words',
  description: '',
  category: 'Test',
  controls: [],
  defaultConfig: {},
  draw: (frame) => {
    seen.push(frame.line.text);
  },
});

function renderWith(config: LayerConfig, timeSeconds: number, effectId = 'test-visible-words-effect') {
  const doc = createProjectDocument({
    id: 'visible-words-project',
    name: 'Visible words',
    effectId,
    effectConfig: config,
    backgroundId: 'none',
    backgroundConfig: {},
    visualiserId: 'none',
    visualiserConfig: {},
  });
  doc.effect = { id: effectId, config };
  doc.visualiser = { ...doc.visualiser, enabled: false };
  doc.lyrics.lines = [
    { id: 'a', text: 'One two three four five six', startMs: 1000 },
    { id: 'b', text: 'Next line here now', startMs: 5000 },
  ];
  renderScene(createMockContext(), 640, 360, {
    project: doc,
    timeSeconds,
    durationSeconds: 10,
    audio: createSilentBands(),
    fontStack: 'sans-serif',
    video: null,
    reduceMotion: false,
  });
}

describe('words-on-screen slider in renderScene', () => {
  it('feeds each treatment only the requested moving window of the active line', () => {
    seen.length = 0;
    renderWith({ visibleWords: 2 }, 1);
    renderWith({ visibleWords: 2 }, 3);
    renderWith({ visibleWords: 2 }, 5);
    expect(seen).toEqual(['One two', 'three four', 'Next line']);
  });

  it('shows the whole line when no slider value has been stored yet', () => {
    seen.length = 0;
    renderWith({}, 3);
    expect(seen).toEqual(['One two three four five six']);
  });

  it('clamps a stored zero to a single word', () => {
    seen.length = 0;
    renderWith({ visibleWords: 0 }, 1);
    expect(seen).toEqual(['One']);
  });

  it('applies the limit through the shared scene path for every registered treatment', () => {
    for (const effect of listLyricEffects()) {
      if (effect.hidden) continue;
      const captured: string[] = [];
      const original = effect.draw;
      effect.draw = (frame) => {
        captured.push(frame.line.text);
        original(frame);
      };
      try {
        renderWith({ visibleWords: 2, introDuration: 2 }, effect.openingCard ? 5 : 3, effect.id);
      } finally {
        effect.draw = original;
      }
      // Word-synced treatments need the complete line and its word clock;
      // all other treatments retain the moving words-on-screen window.
      expect(captured, effect.id).toEqual([effect.wordSync ? 'One two three four five six' : 'three four']);
    }
  });
});
