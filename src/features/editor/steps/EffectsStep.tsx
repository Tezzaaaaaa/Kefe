import * as React from 'react';
import { BookmarkPlus, RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Divider,
  Field,
  Input,
  SectionLabel,
  Slider,
  useToast,
} from '@/design/primitives';
import { readNumber } from '@/engine/contracts';
import { MAX_VISIBLE_WORDS, visibleWordCount } from '@/engine/text';
import { listLyricEffects } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { getLyricEffect } from '@/engine/registries';
import { TypographyControls } from '@/features/typography/TypographyControls';
import { createPreset, loadPresets, removePreset, type TypePreset } from '@/features/typography/presets';
import { RendererControls, TreatmentPicker } from '../Controls';
import { BratFrameEditor } from '../BratFrameEditor';
import { useEditor } from '../EditorContext';
import { useCatalogueOrder } from '@/features/libraries/useCatalogueOrder';
import { defaultTypography } from '@/domain/project';
import { effectPreviewFrame } from '@/features/libraries/previewFrames';
import { recordEffectUse } from '@/features/libraries/libraryPreferences';
import { motionPreviewFrame } from '@/features/libraries/previewFrames';
import {
  DEFAULT_MOTION_CONFIG,
  KINETIC_MOTIONS,
  MOTION_CONTROLS,
  getKineticMotion,
} from '@/engine/motions';

export function EffectsStep() {
  ensureRenderersRegistered();
  const { project, patch, clock, seek } = useEditor();
  const { toast } = useToast();
  const effects = listLyricEffects();
  const previewTypography = React.useMemo(() => ({ ...defaultTypography(), sizePct: 7.2, weight: 600 }), []);
  const { ordered: orderedEffects } = useCatalogueOrder(effects, 'kefe.lyric-effects.order.v2');
  const renderer = getLyricEffect(project.effect.id);
  const [presets, setPresets] = React.useState<TypePreset[]>(() => loadPresets());
  const [presetName, setPresetName] = React.useState('');
  const darkFade = readNumber(project.effect.config, 'darkFade', 0);
  const visibleWords = visibleWordCount(project.effect.config);
  const wordSync = Boolean(renderer?.wordSync);
  const selectedMotion = getKineticMotion(project.effect.motionId);

  const patchConfig = (key: string, value: number | string | boolean) =>
    patch({ effect: { ...project.effect, config: { ...project.effect.config, [key]: value } } });

  const savePreset = () => {
    try {
      const next = createPreset({
        name: presetName,
        typography: project.typography,
        effectId: project.effect.id,
        effectConfig: project.effect.config,
        motionId: project.effect.motionId,
        motionConfig: project.effect.motionConfig,
      });
      setPresets(next);
      setPresetName('');
      toast({ title: 'Preset saved', tone: 'success' });
    } catch (error) {
      toast({
        title: 'Preset not saved',
        description: error instanceof Error ? error.message : undefined,
        tone: 'danger',
      });
    }
  };

  return (
    <div className="grid gap-5">
      {renderer ? (
        <>
          <section className="grid gap-2.5">
            <SectionLabel
              aside={
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    patch({ effect: { ...project.effect, id: renderer.id, config: { ...renderer.defaultConfig, darkFade, visibleWords } } })
                  }
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Reset
                </Button>
              }
            >
              {renderer.name} settings
            </SectionLabel>
            <Slider
              id="effect-dark-fade"
              label="Dark fade"
              tone="dark"
              value={darkFade}
              min={0}
              max={1}
              step={0.01}
              format={(value: number) => `${Math.round(value * 100)}%`}
              hint="Dims the stage behind this treatment, so its type reads clearly over a visualiser."
              onValueChange={(value) => patchConfig('darkFade', value)}
            />
            {wordSync ? (
              <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
                Word-synced treatment · the full line and its word clock are used automatically.
              </p>
            ) : (
              <Slider
                id="effect-visible-words"
                label="Words on screen"
                tone="mint"
                value={visibleWords}
                min={1}
                max={MAX_VISIBLE_WORDS}
                step={1}
                format={(value) => `${Math.round(value)} ${Math.round(value) === 1 ? 'word' : 'words'}`}
                hint="Controls how many words from the current lyric line appear at once across every treatment."
                onValueChange={(value) => patchConfig('visibleWords', value)}
              />
            )}
            <RendererControls
              idPrefix={`effect-${renderer.id}`}
              controls={renderer.controls}
              config={project.effect.config}
              onChange={patchConfig}
            />
            {renderer.id === 'brat' ? (
              <>
                <Divider />
                <BratFrameEditor
                  lines={project.lyrics.lines}
                  value={String(project.effect.config.bratFrameMap ?? '{}')}
                  wordsPerFrame={project.effect.config.bratWordsPerFrame === 'all'
                    ? Math.max(1, ...project.lyrics.lines.map((line) => line.text.trim().split(/\s+/).filter(Boolean).length))
                    : Math.max(1, Number(project.effect.config.bratWordsPerFrame ?? 1) || 1)}
                  defaultColour={String(project.effect.config.bratPalette ?? 'green')}
                  peaks={clock.peaks}
                  durationSeconds={clock.duration}
                  onSeek={seek}
                  onChange={(value) => patchConfig('bratFrameMap', value)}
                />
              </>
            ) : null}
          </section>
        </>
      ) : null}

      <Divider />
      <section className="grid gap-2.5">
        <SectionLabel aside={<Badge tone="outline">{effects.length}</Badge>}>Choose a lyric treatment</SectionLabel>
        <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
          The current treatment is selected. Picking another one keeps your dark fade and loads its settings above
          this list.
        </p>
        <TreatmentPicker
          label="Lyric treatment"
          value={project.effect.id}
          items={orderedEffects.map((effect) => ({
            id: effect.id,
            name: effect.name,
            description: effect.description,
            category: effect.category,
            preview: effectPreviewFrame(effect, 0, previewTypography),
            cycle: effect.previewCycle ?? 4,
            effectId: effect.id,
          }))}
          onSelect={(id) => {
            const next = getLyricEffect(id);
            if (!next) return;
            recordEffectUse(next.id);
            patch({ effect: { ...project.effect, id: next.id, config: { ...next.defaultConfig, darkFade, visibleWords } } });
          }}
        />
      </section>

      <Divider />
      <section className="grid gap-2.5">
        <SectionLabel aside={<Badge tone="outline">{selectedMotion ? selectedMotion.name : 'None'}</Badge>}>
          Kinetic motion
        </SectionLabel>
        <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
          Optional movement layered over the treatment above. It replaces how the finished layer travels,
          masks and pulses through each line — the treatment's look stays exactly as authored. Previews
          show your current treatment under each motion.
        </p>
        {renderer ? (
          <>
            <TreatmentPicker
              label="Kinetic motion"
              value={selectedMotion ? selectedMotion.id : 'none'}
              items={[
                {
                  id: 'none',
                  name: 'None',
                  description: 'No motion layer — the treatment plays exactly as authored.',
                  category: 'Off',
                },
                ...KINETIC_MOTIONS.map((motion) => ({
                  id: motion.id,
                  name: motion.name,
                  description: motion.description,
                  category: 'Motion',
                  preview: motionPreviewFrame(renderer, motion, previewTypography),
                  cycle: renderer.previewCycle ?? 4,
                })),
              ]}
              onSelect={(id) => {
                if (id === 'none') {
                  patch({ effect: { id: project.effect.id, config: project.effect.config } });
                  return;
                }
                patch({
                  effect: {
                    ...project.effect,
                    motionId: id,
                    motionConfig: project.effect.motionConfig ?? { ...DEFAULT_MOTION_CONFIG },
                  },
                });
              }}
            />
            {selectedMotion ? (
              <RendererControls
                idPrefix="kinetic-motion"
                controls={MOTION_CONTROLS}
                config={project.effect.motionConfig ?? DEFAULT_MOTION_CONFIG}
                onChange={(key, value) =>
                  patch({
                    effect: {
                      ...project.effect,
                      motionConfig: { ...(project.effect.motionConfig ?? DEFAULT_MOTION_CONFIG), [key]: value },
                    },
                  })
                }
              />
            ) : null}
            {project.effect.motionId && !selectedMotion ? (
              <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
                The saved motion “{project.effect.motionId}” is not available in this catalogue, so the
                treatment is playing unlayered.{' '}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => patch({ effect: { id: project.effect.id, config: project.effect.config } })}
                >
                  Remove it
                </Button>
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
            Choose a lyric treatment above to preview motions over it.
          </p>
        )}
      </section>

      <Divider />
      <section className="grid gap-2.5">
        <SectionLabel>Typography</SectionLabel>
        <TypographyControls
          idPrefix="type"
          typography={project.typography}
          onChange={(next) => patch({ typography: { ...project.typography, ...next } })}
        />
      </section>

      <Divider />
      <section className="grid gap-2.5">
        <SectionLabel aside={<Badge tone="outline">{presets.length}</Badge>}>Type presets</SectionLabel>
        <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
          Presets store this treatment, its settings and the typography above. They are held in this browser for
          reuse across projects.
        </p>
        <div className="flex items-end gap-1.5">
          <Field label="Preset name" htmlFor="preset-name" className="min-w-0 flex-1">
            <Input
              id="preset-name"
              value={presetName}
              onChange={(event) => setPresetName(event.target.value)}
              placeholder="e.g. Cinema serif"
              maxLength={64}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && presetName.trim()) savePreset();
              }}
            />
          </Field>
          <Button variant="secondary" onClick={savePreset} disabled={!presetName.trim()}>
            <BookmarkPlus className="size-3.5" aria-hidden="true" />
            Save
          </Button>
        </div>
        {presets.length === 0 ? (
          <p className="rounded-[var(--r-sm)] border border-dashed border-[var(--border-strong)] px-2.5 py-2 text-2xs text-[var(--text-tertiary)]">
            No presets saved yet.
          </p>
        ) : (
          <ul className="grid gap-1">
            {presets.map((preset) => (
              <li
                key={preset.id}
                className="flex items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2 py-1.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[var(--text-primary)]">{preset.name}</p>
                  <p className="truncate text-2xs text-[var(--text-tertiary)]">
                    {preset.effectId} · {preset.typography.familyId}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Apply preset ${preset.name}`}
                  onClick={() => {
                    patch({
                      typography: { ...preset.typography },
                      effect: {
                        id: preset.effectId,
                        config: { ...preset.effectConfig },
                        ...(preset.motionId ? { motionId: preset.motionId } : {}),
                        ...(preset.motionConfig ? { motionConfig: { ...preset.motionConfig } } : {}),
                      },
                    });
                    toast({ title: 'Preset applied', description: preset.name, tone: 'success' });
                  }}
                >
                  <Save className="size-3.5" aria-hidden="true" />
                  Apply
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Delete preset ${preset.name}`}
                  onClick={() => {
                    try {
                      setPresets(removePreset(preset.id));
                      toast({ title: 'Preset deleted', tone: 'info' });
                    } catch (error) {
                      toast({
                        title: 'Preset not deleted',
                        description: error instanceof Error ? error.message : undefined,
                        tone: 'danger',
                      });
                    }
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
