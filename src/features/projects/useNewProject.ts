import * as React from 'react';
import { useProjectRepository } from '@/app/services';
import { navigate } from '@/app/router';
import { useToast } from '@/design/primitives';
import { usePreferences } from '@/app/preferences';

/** Creates a project, opens it, and reports the result. */
export function useNewProject() {
  const repository = useProjectRepository();
  const { toast } = useToast();
  const { defaultAspect, defaultResolution, defaultFps, defaultBitrate, defaultIncludeAudio } = usePreferences();
  const [creating, setCreating] = React.useState(false);

  const create = React.useCallback(
    async (name?: string) => {
      if (creating) return null;
      setCreating(true);
      try {
        const created = await repository.create({ name, aspect: defaultAspect });
        const doc = await repository.update(created.id, {
          export: { ...created.export, resolution: defaultResolution, fps: defaultFps, bitrateMbps: defaultBitrate, includeAudio: defaultIncludeAudio },
        });
        navigate({ name: 'editor', projectId: doc.id });
        toast({ title: 'Project created', description: doc.name, tone: 'success' });
        return doc;
      } catch (error) {
        toast({
          title: 'Could not create the project',
          description: error instanceof Error ? error.message : 'Unknown storage error.',
          tone: 'danger',
          duration: 0,
        });
        return null;
      } finally {
        setCreating(false);
      }
    },
    [creating, repository, toast, defaultAspect, defaultResolution, defaultFps, defaultBitrate, defaultIncludeAudio],
  );

  return { create, creating };
}
