/**
 * Project backup format.
 *
 * Backups are JSON documents without media blobs: they are small, readable and
 * portable. Importing a backup always creates a new project so a restore can
 * never overwrite existing work.
 */
import { migrateProject } from '@/domain/migrations';
import { PROJECT_SCHEMA_VERSION, type ProjectDocument } from '@/domain/project';
import { createId } from '@/lib/id';
import type { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults } from '@/features/registry';
import { downloadTextFile } from '@/lib/download';

export interface ProjectBackup {
  format: 'kefe-studio-project';
  schemaVersion: number;
  exportedAt: string;
  project: ProjectDocument;
  note: string;
}

export function serialiseProject(project: ProjectDocument): string {
  const backup: ProjectBackup = {
    format: 'kefe-studio-project',
    schemaVersion: PROJECT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    project: { ...project, media: null },
    note: 'Media files are not included. Re-import them after restoring this project.',
  };
  return JSON.stringify(backup, null, 2);
}

export function slugifyProjectName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'kefe-project';
}

export { downloadTextFile } from '@/lib/download';

export function downloadProjectBackup(project: ProjectDocument): void {
  downloadTextFile(`${slugifyProjectName(project.name)}.kefe.json`, serialiseProject(project));
}

export interface ImportResult {
  project: ProjectDocument;
  hadMedia: boolean;
}

export async function importProjectBackup(file: File, repository: ProjectRepository): Promise<ImportResult> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const candidate =
    typeof parsed === 'object' && parsed !== null && 'project' in parsed
      ? (parsed as { project: unknown }).project
      : parsed;
  const hadMedia =
    typeof candidate === 'object' &&
    candidate !== null &&
    'media' in candidate &&
    (candidate as { media: unknown }).media !== null;

  const now = Date.now();
  const migrated = migrateProject(candidate, { ...catalogueDefaults(), now });
  const restored: ProjectDocument = {
    ...migrated,
    id: createId('project'),
    name: `${migrated.name} (restored)`.slice(0, 120),
    createdAt: now,
    updatedAt: now,
    media: null,
  };
  const saved = await repository.save(restored);
  return { project: saved, hadMedia };
}
