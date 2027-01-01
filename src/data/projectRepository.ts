/**
 * Project + media asset persistence.
 *
 * Only the repository knows how documents are stored. UI features depend on
 * this explicit interface, which keeps IndexedDB details out of components and
 * makes the storage layer replaceable (for example by a future sync service).
 */
import {
  STORE_ASSETS,
  STORE_PROJECTS,
  describeStorageError,
  requestToPromise,
  withStore,
} from './idb';
import { createId } from '@/lib/id';
import {
  PROJECT_SCHEMA_VERSION,
  createProjectDocument,
  type MediaKind,
  type MediaReference,
  type ProjectDocument,
  type ProjectPatch,
} from '@/domain/project';
import { migrateProject, type NormaliseContext } from '@/domain/migrations';

export interface StoredAsset {
  id: string;
  projectId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: number;
}

export interface NewProjectOptions {
  name?: string;
  aspect?: ProjectDocument['aspect'];
  export?: Partial<ProjectDocument['export']>;
}

export interface ProjectRepositoryDeps {
  /** Defaults and id fallbacks supplied by the live registries. */
  defaults: NormaliseContext;
}

function storageError(error: unknown, action: string): Error {
  return new Error(`${action} failed. ${describeStorageError(error)}`);
}

export class ProjectRepository {
  constructor(private readonly deps: ProjectRepositoryDeps) {}

  private get ctx(): NormaliseContext {
    return this.deps.defaults;
  }

  async list(): Promise<ProjectDocument[]> {
    try {
      const records = await withStore(STORE_PROJECTS, 'readonly', (store) =>
        requestToPromise(store.getAll() as IDBRequest<unknown[]>),
      );
      const projects: ProjectDocument[] = [];
      for (const record of records) {
        try {
          projects.push(migrateProject(record, this.ctx));
        } catch (error) {
          console.warn('[kefe] Skipping unreadable project record', error);
        }
      }
      return projects.sort((a, b) => b.updatedAt - a.updatedAt);
    } catch (error) {
      throw storageError(error, 'Loading projects');
    }
  }

  async get(id: string): Promise<ProjectDocument | null> {
    try {
      const record = await withStore(STORE_PROJECTS, 'readonly', (store) =>
        requestToPromise(store.get(id) as IDBRequest<unknown>),
      );
      if (!record) return null;
      return migrateProject(record, { ...this.ctx });
    } catch (error) {
      throw storageError(error, 'Opening the project');
    }
  }

  async create(options: NewProjectOptions = {}): Promise<ProjectDocument> {
    const now = Date.now();
    const doc = createProjectDocument({
      id: createId('project'),
      name: options.name?.trim() || 'Untitled project',
      now,
      effectId: this.ctx.effectId,
      effectConfig: this.ctx.effectConfig,
      backgroundId: this.ctx.backgroundId,
      backgroundConfig: this.ctx.backgroundConfig,
      visualiserId: this.ctx.visualiserId,
      visualiserConfig: this.ctx.visualiserConfig,
    });
    if (options.aspect) doc.aspect = options.aspect;
    if (options.export) doc.export = { ...doc.export, ...options.export };
    await this.save(doc);
    return doc;
  }

  async save(doc: ProjectDocument): Promise<ProjectDocument> {
    const next: ProjectDocument = {
      ...doc,
      schemaVersion: PROJECT_SCHEMA_VERSION,
      updatedAt: Date.now(),
    };
    try {
      await withStore(STORE_PROJECTS, 'readwrite', (store) => {
        store.put(next);
      });
      return next;
    } catch (error) {
      throw storageError(error, 'Saving the project');
    }
  }

  async update(id: string, patch: ProjectPatch): Promise<ProjectDocument> {
    const existing = await this.get(id);
    if (!existing) throw new Error('The project no longer exists.');
    return this.save({ ...existing, ...patch, id: existing.id, createdAt: existing.createdAt });
  }

  async rename(id: string, name: string): Promise<ProjectDocument> {
    const trimmed = name.trim().slice(0, 120);
    if (!trimmed) throw new Error('A project name is required.');
    return this.update(id, { name: trimmed });
  }

  async duplicate(id: string): Promise<ProjectDocument> {
    const source = await this.get(id);
    if (!source) throw new Error('The project no longer exists.');
    const now = Date.now();
    const copyId = createId('project');
    const copy: ProjectDocument = {
      ...structuredCloneSafe(source),
      id: copyId,
      name: `${source.name} copy`.slice(0, 120),
      createdAt: now,
      updatedAt: now,
    };

    // Media blobs are copied so deleting either project cannot break the other.
    if (source.media) {
      const asset = await this.getAsset(source.media.assetId);
      if (asset) {
        const newAssetId = createId('asset');
        await this.putAsset({
          ...asset,
          id: newAssetId,
          projectId: copyId,
          createdAt: now,
        });
        copy.media = { ...(copy.media as MediaReference), assetId: newAssetId };
      } else {
        copy.media = null;
      }
    }

    await this.save(copy);
    return copy;
  }

  async delete(id: string): Promise<void> {
    try {
      await withStore(STORE_PROJECTS, 'readwrite', (store) => {
        store.delete(id);
      });
      const assets = await this.listAssets(id);
      await Promise.all(assets.map((asset) => this.deleteAsset(asset.id)));
    } catch (error) {
      throw storageError(error, 'Deleting the project');
    }
  }

  async putAsset(asset: StoredAsset): Promise<StoredAsset> {
    try {
      await withStore(STORE_ASSETS, 'readwrite', (store) => {
        store.put(asset);
      });
      return asset;
    } catch (error) {
      throw storageError(error, 'Storing the media file');
    }
  }

  async getAsset(id: string): Promise<StoredAsset | null> {
    try {
      const record = await withStore(STORE_ASSETS, 'readonly', (store) =>
        requestToPromise(store.get(id) as IDBRequest<StoredAsset | undefined>),
      );
      return record ?? null;
    } catch (error) {
      throw storageError(error, 'Reading the media file');
    }
  }

  async listAssets(projectId?: string): Promise<StoredAsset[]> {
    try {
      return await withStore(STORE_ASSETS, 'readonly', (store) =>
        projectId
          ? requestToPromise(store.index('projectId').getAll(projectId) as IDBRequest<StoredAsset[]>)
          : requestToPromise(store.getAll() as IDBRequest<StoredAsset[]>),
      );
    } catch (error) {
      throw storageError(error, 'Listing media files');
    }
  }

  async deleteAsset(id: string): Promise<void> {
    try {
      await withStore(STORE_ASSETS, 'readwrite', (store) => {
        store.delete(id);
      });
    } catch (error) {
      throw storageError(error, 'Removing the media file');
    }
  }

  /** Attach an imported file to a project, replacing any previous media. */
  async attachMedia(
    projectId: string,
    file: Blob,
    reference: Omit<MediaReference, 'assetId' | 'sizeBytes' | 'name' | 'mimeType' | 'importedAt'>,
    previousAssetId?: string,
  ): Promise<MediaReference> {
    const assetId = createId('asset');
    const now = Date.now();
    const name = file instanceof File ? file.name : `media-${now}`;
    await this.putAsset({
      id: assetId,
      projectId,
      name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      blob: file,
      createdAt: now,
    });
    if (previousAssetId && previousAssetId !== assetId) {
      await this.deleteAsset(previousAssetId);
    }
    return {
      ...reference,
      assetId,
      name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      importedAt: now,
    };
  }

  async detachMedia(project: ProjectDocument): Promise<ProjectDocument> {
    if (project.media) await this.deleteAsset(project.media.assetId);
    const next = await this.save({ ...project, media: null });
    return next;
  }
}

function structuredCloneSafe<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

export type MediaDescriptor = {
  kind: MediaKind;
  durationSeconds: number;
};
