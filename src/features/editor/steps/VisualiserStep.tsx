import { Badge, Divider, SectionLabel, Slider, Switch } from '@/design/primitives';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/design/primitives';
import { readNumber } from '@/engine/contracts';
import { getVisualiser, listVisualisers } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { RendererControls, TreatmentPicker } from '../Controls';
import { useEditor } from '../EditorContext';
import { useCatalogueOrder } from '@/features/libraries/useCatalogueOrder';
import { byVisualiserRank } from '@/features/libraries/visualiserRank';
import { visualiserPreviewFrame } from '@/features/libraries/previewFrames';

export function VisualiserStep() {
  ensureRenderersRegistered();
  const { project, patch } = useEditor();
  const visualisers = byVisualiserRank(listVisualisers());
  const { ordered: orderedVisualisers } = useCatalogueOrder(visualisers, 'kefe.visualisers.order.v2');
  const renderer = getVisualiser(project.visualiser.id);
  const hasAudio = project.media?.kind === 'audio';
  const darkFade = readNumber(project.visualiser.config, 'darkFade', 0);

  const patchConfig = (key: string, value: number | string | boolean) =>
    patch({
      visualiser: {
        ...project.visualiser,
        config: { ...project.visualiser.config, [key]: value },
      },
    });

  return (
    <div className="grid min-w-0 gap-5">
      <section className="grid min-w-0 gap-2.5">
        <SectionLabel aside={<Badge tone={project.visualiser.enabled ? 'success' : 'outline'}>{project.visualiser.enabled ? 'On' : 'Off'}</Badge>}>
          Visualiser
        </SectionLabel>
        <Switch
          label="Show visualiser"
          description="Draws over the backdrop and behind the lyric treatment, so both layers read together."
          checked={project.visualiser.enabled}
          onCheckedChange={(checked) =>
            patch({ visualiser: { ...project.visualiser, enabled: checked } })
          }
        />
        {!hasAudio ? (
          <p className="rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 text-2xs leading-relaxed text-[var(--text-tertiary)]">
            No audio is attached, so the visualiser runs on an idle signal. Import an audio track in Media to hear
            and see the real response.
          </p>
        ) : null}
        <div className="grid gap-3 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3">
          <p className="eyebrow">Stage & readability</p>
          <Slider
            id="visualiser-dark-fade"
            label="Dark fade"
            tone="dark"
            value={darkFade}
            min={0}
            max={1}
            step={0.01}
            format={(value: number) => `${Math.round(value * 100)}%`}
            hint="Fades the visualiser towards black, so lyric type stays legible in front of it."
            onValueChange={(value) => patchConfig('darkFade', value)}
          />
        </div>
      </section>

      {/* Configuration stays available while output is hidden; disabling a layer
          must never lock its controls or prevent choosing a different renderer. */}
      {renderer ? (
        <>
          <Divider />
          <section className="grid gap-2.5">
            <SectionLabel
              aside={
                <div className="flex items-center gap-1.5">
                  <Badge tone="outline">{renderer.controls.length} controls</Badge>
                  <Button size="sm" variant="ghost" onClick={() =>
                    patch({ visualiser: { ...project.visualiser, config: { ...renderer.defaultConfig, darkFade } } })
                  }>
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Reset
                  </Button>
                </div>
              }
            >{renderer.name} settings</SectionLabel>
            <RendererControls
              idPrefix={`visualiser-${renderer.id}`}
              controls={renderer.controls}
              config={project.visualiser.config}
              onChange={patchConfig}
            />
          </section>
        </>
      ) : null}

      <Divider />
      <section className="grid gap-2.5">
        <SectionLabel aside={<Badge tone="outline">{visualisers.length}</Badge>}>Choose a visualiser</SectionLabel>
        {!project.visualiser.enabled ? (
          <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
            Output is hidden. You can still choose and configure a visualiser; turn it on whenever you are ready to preview it.
          </p>
        ) : null}
        <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
          The current visualiser is selected. Picking another one keeps your dark fade and loads its own settings
          above this list.
        </p>
        <TreatmentPicker
          label="Visualiser"
          selectionNavigation
          value={project.visualiser.id}
          items={orderedVisualisers.map((visualiser) => ({
            id: visualiser.id,
            name: visualiser.name,
            description: visualiser.description,
            category: visualiser.category,
            preview: visualiserPreviewFrame(visualiser, 0),
          }))}
          onSelect={(id) => {
            const next = getVisualiser(id);
            if (!next) return;
            patch({
              visualiser: {
                enabled: project.visualiser.enabled,
                id: next.id,
                config: { ...next.defaultConfig, darkFade },
              },
            });
          }}
        />
      </section>
    </div>
  );
}
