import { DB_NAME, resetDatabaseConnection } from '@/data/idb';

export async function resetDatabase(): Promise<void> {
  resetDatabaseConnection();
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}
