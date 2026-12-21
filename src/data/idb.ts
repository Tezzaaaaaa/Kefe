/**
 * Minimal, typed IndexedDB access layer.
 *
 * The schema is versioned with IndexedDB's own `onupgradeneeded` hook so future
 * releases can migrate stored data without external tooling.
 */

export const DB_NAME = 'kefe-studio';
export const DB_VERSION = 1;

export const STORE_PROJECTS = 'projects';
export const STORE_ASSETS = 'assets';

let dbPromise: Promise<IDBDatabase> | null = null;
let dbInstance: IDBDatabase | null = null;

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

export function openDatabase(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error('This browser does not expose IndexedDB, so projects cannot be stored.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const projects = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        projects.createIndex('updatedAt', 'updatedAt');
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        const assets = db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
        assets.createIndex('projectId', 'projectId');
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      dbInstance = db;
      db.onversionchange = () => {
        db.close();
        dbInstance = null;
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('Failed to open the local database'));
    request.onblocked = () =>
      reject(new Error('The local database is open in another tab. Close other Kefe Studio tabs and retry.'));
  }).catch((error: unknown) => {
    dbPromise = null;
    throw error;
  });

  return dbPromise;
}

/** Close and forget the cached connection; used by tests and hard resets. */
export function resetDatabaseConnection(): void {
  dbInstance?.close();
  dbInstance = null;
  dbPromise = null;
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export async function withStore<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, tx: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  const db = await openDatabase();
  const tx = db.transaction(store, mode);
  const result = await run(tx.objectStore(store), tx);
  await transactionDone(tx);
  return result;
}

export function describeStorageError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'QuotaExceededError') {
      return 'The browser storage quota is full. Remove a project or export a backup to free space.';
    }
    if (error.name === 'SecurityError') {
      return 'Browser storage is blocked. Private browsing or site settings may prevent saving.';
    }
    return `${error.name}: ${error.message}`;
  }
  if (error instanceof Error) return error.message;
  return 'An unknown storage error occurred.';
}
