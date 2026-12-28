import { ArrowUpRight, Info, RotateCcw, TriangleAlert } from 'lucide-react';
import { Badge, Button, Divider, SectionLabel } from '@/design/primitives';
import { getBackground, listBackgrounds } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { navigate } from '@/app/router';
import { RendererControls, TreatmentPicker } from '../Controls';
import { useEditor } from '../EditorContext';
import { backgroundPreviewFrame } from '@/features/libraries/previewFrames';

export function BackgroundStep() {
  ensureRenderersRegistered();
  const { project, patch, video, setStep } = useEditor();
  const backgrounds = listBackgrounds();
  const renderer = getBackground(project.background.id);
  const needsVideo = project.background.id === 'project-video';
  const missingVideo = needsVideo && !video;

  return (
    <div className="grid gap-5">
      <section className="grid gap-2.5">
        <SectionLabel aside={<Badge tone="outline">{backgrounds.length}</Badge>}>Background</SectionLabel>
        <TreatmentPicker
          label="Background"
          value={project.background.id}
          items={backgrounds.map((background) => ({
            id: background.id,
            name: background.name,
            description: background.description,
            category: background.category,
            preview: backgroundPreviewFrame(background, 0),
            disabled: background.id === 'project-video' && !video,
          }))}
          onSelect={(id) => {
            const next = getBackground(id);
            if (!next) return;
            patch({ background: { id: next.id, config: { ...next.defaultConfig } } });
          }}
        />
        {missingVideo ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--r-sm)] border border-[var(--warning)]/30 bg-[var(--warning-soft)] px-2.5 py-2"
          >
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-[var(--warning)]" aria-hidden="true" />
            <div className="min-w-0 flex-1 text-2xs leading-relaxed text-[var(--text-secondary)]">
              <p>This background needs a video in the project.</p>
              <Button size="sm" variant="outline" className="mt-1.5" onClick={() => setStep('media')}>
                Import a video
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      {renderer ? (
        <>
          <Divider />
          <section className="grid gap-2.5">
            <SectionLabel
              aside={
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    patch({ background: { id: renderer.id, config: { ...renderer.defaultConfig } } })
                  }
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Reset
                </Button>
              }
            >
              {renderer.name} settings
            </SectionLabel>
            <RendererControls
              idPrefix={`background-${renderer.id}`}
              controls={renderer.controls}
              config={project.background.config}
              onChange={(key, value) =>
                patch({
                  background: {
                    ...project.background,
                    config: { ...project.background.config, [key]: value },
                  },
                })
              }
            />
          </section>
        </>
      ) : null}

      <Divider />
      <section className="grid gap-2">
        <SectionLabel>About backgrounds</SectionLabel>
        <p className="flex items-start gap-1.5 text-2xs leading-relaxed text-[var(--text-tertiary)]">
          <Info className="mt-px size-3 shrink-0" aria-hidden="true" />
          Procedural backgrounds are generated in the browser and exported with the composition. Stock footage is
          not bundled: the footage library links to external collections you can download and import yourself.
        </p>
        <Button variant="outline" size="sm" onClick={() => navigate({ name: 'footage' })} className="justify-start">
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
          Open footage library
        </Button>
      </section>
    </div>
  );
}
