import * as React from 'react';
import { useProjectRepository } from '@/app/services';
import { navigate } from '@/app/router';
import { useToast } from '@/design/primitives';
import type { ProjectPatch } from '@/domain/project';

/** Creates a project preconfigured from a library entry. */
export function useCreateCatalogueProject() {
  const repository = useProjectRepository();
  const { toast } = useToast();
  const [pending, setPending] = React.useState<string | null>(null);

  const create = React.useCallback(
    async (id: string, name: string, patch: ProjectPatch) => {
      if (pending) return;
      setPending(id);
      try {
        const doc = await repository.create({ name });
        const updated = await repository.update(doc.id, patch);
        navigate({ name: 'editor', projectId: updated.id });
        toast({ title: 'Project created', description: name, tone: 'success' });
      } catch (error) {
        toast({
          title: 'Could not create the project',
          description: error instanceof Error ? error.message : undefined,
          tone: 'danger',
        });
      } finally {
        setPending(null);
      }
    },
    [pending, repository, toast],
  );

  return { create, pending };
}
