import { beforeEach, describe, expect, it } from 'vitest';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults } from '@/features/registry';
import { importProjectBackup, serialiseProject, slugifyProjectName } from '@/features/projects/transfer';
import { resetDatabase } from './helpers/db';

function makeRepository() {
  return new ProjectRepository({ defaults: { ...catalogueDefaults() } });
}

function backupFile(contents: string): File {
  return new File([contents], 'backup.kefe.json', { type: 'application/json' });
}

describe('project backups', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('serialises without media and with a format marker', async () => {
    const repository = makeRepository();
    const created = await repository.create({ name: 'Backed up' });
    const withLines = await repository.save({
      ...created,
      lyrics: { lines: [{ id: 'l', text: 'A line', startMs: 4000 }], offsetMs: 0 },
    });
    const json = JSON.parse(serialiseProject(withLines));
    expect(json.format).toBe('kefe-studio-project');
    expect(json.schemaVersion).toBe(2);
    expect(json.project.name).toBe('Backed up');
    expect(json.project.media).toBeNull();
    expect(json.note).toMatch(/media/i);
    expect(json.project.lyrics.lines[0].text).toBe('A line');
  });

  it('imports as a new project rather than overwriting', async () => {
    const repository = makeRepository();
    const created = await repository.create({ name: 'Source' });
    const result = await importProjectBackup(backupFile(serialiseProject(created)), repository);
    expect(result.project.id).not.toBe(created.id);
    expect(result.project.name).toBe('Source (restored)');
    expect(await repository.list()).toHaveLength(2);
    expect(result.hadMedia).toBe(false);
  });

  it('imports a raw project document too', async () => {
    const repository = makeRepository();
    const created = await repository.create({ name: 'Raw' });
    const result = await importProjectBackup(backupFile(JSON.stringify(created)), repository);
    expect(result.project.name).toMatch(/restored/);
  });

  it('rejects invalid JSON and newer schemas', async () => {
    const repository = makeRepository();
    await expect(importProjectBackup(backupFile('{oops'), repository)).rejects.toThrow(/valid JSON/i);
    await expect(
      importProjectBackup(backupFile(JSON.stringify({ schemaVersion: 99, id: 'future' })), repository),
    ).rejects.toThrow(/newer version/i);
  });

  it('slugifies names for filenames', () => {
    expect(slugifyProjectName('  Hello, World!  ')).toBe('hello-world');
    expect(slugifyProjectName('***')).toBe('kefe-project');
    expect(slugifyProjectName('a'.repeat(80))).toHaveLength(48);
  });
});
