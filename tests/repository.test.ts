import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DB_NAME,
  STORE_PROJECTS,
  requestToPromise,
  resetDatabaseConnection,
  withStore,
} from '@/data/idb';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults } from '@/features/registry';
import type { ProjectDocument } from '@/domain/project';

async function resetDatabase(): Promise<void> {
  resetDatabaseConnection();
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function makeRepository(): ProjectRepository {
  return new ProjectRepository({ defaults: { ...catalogueDefaults() } });
}

const audioFile = () => new File([new Uint8Array([1, 2, 3, 4])], 'demo.wav', { type: 'audio/wav' });

describe('ProjectRepository', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('creates and loads a project', async () => {
    const repository = makeRepository();
    const created = await repository.create({ name: 'First piece' });
    expect(created.id).toMatch(/^project_/);

    const listed = await repository.list();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.name).toBe('First piece');

    const loaded = await repository.get(created.id);
    expect(loaded?.effect.id).toBe(created.effect.id);
    expect(await repository.get('does-not-exist')).toBeNull();
  });

  it('saves edits and updates the timestamp', async () => {
    const repository = makeRepository();
    const created = await repository.create({ name: 'Timed' });
    await new Promise((resolve) => setTimeout(resolve, 2));
    const saved = await repository.save({
      ...created,
      lyrics: { lines: [{ id: 'l1', text: 'Hello', startMs: 1000 }], offsetMs: 0 },
    });
    expect(saved.updatedAt).toBeGreaterThanOrEqual(created.updatedAt);
    const reloaded = await repository.get(created.id);
    expect(reloaded?.lyrics.lines[0]?.text).toBe('Hello');
  });

  it('renames and validates names', async () => {
    const repository = makeRepository();
    const created = await repository.create();
    const renamed = await repository.rename(created.id, '  New name  ');
    expect(renamed.name).toBe('New name');
    await expect(repository.rename(created.id, '   ')).rejects.toThrow(/name is required/i);
  });

  it('duplicates including media but with a separate asset', async () => {
    const repository = makeRepository();
    const created = await repository.create({ name: 'Original' });
    const media = await repository.attachMedia(created.id, audioFile(), {
      kind: 'audio',
      durationSeconds: 12,
      sampleRate: 44100,
      channels: 2,
    });
    const withMedia = await repository.save({ ...created, media });
    expect(withMedia.media).not.toBeNull();

    const copy = await repository.duplicate(withMedia.id);
    expect(copy.id).not.toBe(withMedia.id);
    expect(copy.name).toBe('Original copy');
    expect(copy.media?.assetId).not.toBe(withMedia.media?.assetId);

    const originalAsset = await repository.getAsset(withMedia.media!.assetId);
    const copyAsset = await repository.getAsset(copy.media!.assetId);
    expect(originalAsset?.sizeBytes).toBe(4);
    expect(copyAsset?.projectId).toBe(copy.id);

    await repository.delete(withMedia.id);
    expect(await repository.getAsset(withMedia.media!.assetId)).toBeNull();
    expect(await repository.getAsset(copy.media!.assetId)).not.toBeNull();
  });

  it('replaces the previous asset when media is re-imported', async () => {
    const repository = makeRepository();
    const created = await repository.create();
    const first = await repository.attachMedia(created.id, audioFile(), { kind: 'audio', durationSeconds: 5 });
    const second = await repository.attachMedia(created.id, audioFile(), { kind: 'audio', durationSeconds: 6 }, first.assetId);
    expect(await repository.getAsset(first.assetId)).toBeNull();
    expect(await repository.getAsset(second.assetId)).not.toBeNull();
  });

  it('detaches media and deletes its blob', async () => {
    const repository = makeRepository();
    const created = await repository.create();
    const media = await repository.attachMedia(created.id, audioFile(), { kind: 'audio', durationSeconds: 5 });
    const saved = await repository.save({ ...created, media });
    const detached = await repository.detachMedia(saved);
    expect(detached.media).toBeNull();
    expect(await repository.getAsset(media.assetId)).toBeNull();
  });

  it('persists across repository instances', async () => {
    const first = makeRepository();
    const created = await first.create({ name: 'Durable' });
    const second = makeRepository();
    const reloaded = await second.get(created.id);
    expect(reloaded?.name).toBe('Durable');
  });

  it('skips corrupted records rather than failing the whole list', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const repository = makeRepository();
    await repository.create({ name: 'Healthy' });
    await withStore(STORE_PROJECTS, 'readwrite', (store) => {
      store.put({ id: 'broken', schemaVersion: 'banana' });
      store.put({ id: 'from-the-future', schemaVersion: 99 });
    });
    const listed = await repository.list();
    expect(listed.map((project) => project.name)).toContain('Healthy');
    expect(listed).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('migrates legacy records on read and writes the current schema back', async () => {
    const repository = makeRepository();
    await withStore(STORE_PROJECTS, 'readwrite', (store) => {
      store.put({ id: 'legacy', name: 'Legacy', lyrics: { lines: [{ text: 'Old line', startMs: 500 }] } });
    });
    const loaded = await repository.get('legacy');
    expect(loaded?.schemaVersion).toBe(2);
    expect(loaded?.lyrics.lines[0]?.text).toBe('Old line');

    const saved = await repository.save(loaded as ProjectDocument);
    const raw = await withStore(STORE_PROJECTS, 'readonly', (store) =>
      requestToPromise(store.get('legacy') as IDBRequest<{ schemaVersion: number }>),
    );
    expect(raw.schemaVersion).toBe(2);
    expect(saved.id).toBe('legacy');
  });
});
