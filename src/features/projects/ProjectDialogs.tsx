import * as React from 'react';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  useToast,
} from '@/design/primitives';
import type { ProjectDocument } from '@/domain/project';

interface RenameDialogProps {
  project: ProjectDocument | null;
  onOpenChange: (open: boolean) => void;
  onRename: (name: string) => Promise<void>;
}

export function RenameProjectDialog({ project, onOpenChange, onRename }: RenameDialogProps) {
  const [name, setName] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (project) {
      setName(project.name);
      setError(null);
      setBusy(false);
    }
  }, [project]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a project name.');
      return;
    }
    setBusy(true);
    try {
      await onRename(trimmed);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The project could not be renamed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={project !== null} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Rename project</DialogTitle>
            <DialogDescription>Names are used in the project list and backup filenames.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Project name" htmlFor="project-name" error={error ?? undefined}>
              <Input
                id="project-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                autoFocus
                aria-invalid={error ? true : undefined}
              />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} type="button">
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={busy}>
              Save name
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface DeleteDialogProps {
  project: ProjectDocument | null;
  onOpenChange: (open: boolean) => void;
  onDelete: (id: string) => Promise<void>;
}

export function DeleteProjectDialog({ project, onOpenChange, onDelete }: DeleteDialogProps) {
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (project) {
      setBusy(false);
      setError(null);
    }
  }, [project]);

  const confirm = async () => {
    if (!project) return;
    setBusy(true);
    try {
      await onDelete(project.id);
      toast({ title: 'Project deleted', description: project.name, tone: 'success' });
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The project could not be deleted.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={project !== null} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Delete “{project?.name}”?</DialogTitle>
          <DialogDescription>
            This removes the project and its imported media from this browser. Exported clips and backups are
            not affected. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <DialogBody>
            <p role="alert" className="text-xs text-[var(--danger)]">
              {error}
            </p>
          </DialogBody>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void confirm()} loading={busy} loadingLabel="Deleting…">
            Delete project
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
