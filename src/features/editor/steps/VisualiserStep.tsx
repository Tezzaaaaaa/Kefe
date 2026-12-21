import { Badge, Divider, SectionLabel, Switch } from '@/design/primitives';
import { getVisualiser, listVisualisers } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { RendererControls, TreatmentPicker } from '../Controls';
import { useEditor } from '../EditorContext';

export function VisualiserStep() {
  ensureRenderersRegistered();
  const { project, patch } = useEditor();
  const visualisers = listVisualisers();
  const renderer = getVisualiser(project.visualiser.id);
  const hasAudio = project.media?.kind === 'audio';

  return (
    <div className="grid gap-5">
      <section className="grid gap-2.5">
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
        <div className={project.visualiser.enabled ? '' : 'pointer-events-none opacity-45'}>
          <TreatmentPicker
            label="Visualiser"
            value={project.visualiser.id}
            items={visualisers.map((visualiser) => ({
              id: visualiser.id,
              name: visualiser.name,
              description: visualiser.description,
              category: visualiser.category,
            }))}
            onSelect={(id) => {
              const next = getVisualiser(id);
              if (!next) return;
              patch({
                visualiser: {
                  enabled: project.visualiser.enabled,
                  id: next.id,
                  config: { ...next.defaultConfig },
                },
              });
            }}
          />
        </div>
      </section>

      {renderer ? (
        <>
          <Divider />
          <section className={project.visualiser.enabled ? 'grid gap-2.5' : 'pointer-events-none grid gap-2.5 opacity-45'}>
            <SectionLabel>{renderer.name} settings</SectionLabel>
            <RendererControls
              idPrefix={`visualiser-${renderer.id}`}
              controls={renderer.controls}
              config={project.visualiser.config}
              onChange={(key, value) =>
                patch({
                  visualiser: {
                    ...project.visualiser,
                    config: { ...project.visualiser.config, [key]: value },
                  },
                })
              }
            />
          </section>
        </>
      ) : null}
    </div>
  );
}
