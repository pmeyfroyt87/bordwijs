// A small wrapper around IndexedDB, the browser's built-in database. All data
// stays on this phone. Every store holds records with a string `id`.

import type { SettingKey, SettingRecord } from './model';

const DB_NAME = 'bordwijs';
const DB_VERSION = 1;

/** All stores. Later phases fill the ones that are still empty in phase 1. */
export const STORES = [
  'profiles',
  'gymDays',
  'settings',
  'usage',
  'pantry',
  'log',
  'weights',
  'recipes',
  'shopping',
] as const;

export type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });
}

export function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return request(db.transaction(store).objectStore(store).getAll()) as Promise<T[]>;
}

export async function get<T>(store: StoreName, id: string): Promise<T | undefined> {
  const db = await openDb();
  return request(db.transaction(store).objectStore(store).get(id)) as Promise<T | undefined>;
}

export async function put<T extends { id: string }>(store: StoreName, value: T): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  await done(tx);
}

export async function remove(store: StoreName, id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(id);
  await done(tx);
}

/** Every record in every store, for a backup. */
export async function dumpAll(): Promise<Record<StoreName, unknown[]>> {
  const db = await openDb();
  const tx = db.transaction([...STORES]);
  const entries = await Promise.all(
    STORES.map(async (name) => [name, await request(tx.objectStore(name).getAll())] as const),
  );
  return Object.fromEntries(entries) as Record<StoreName, unknown[]>;
}

/** Replace the contents of all stores in one go; if anything fails, nothing changes. */
export async function replaceAll(data: Record<StoreName, unknown[]>): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([...STORES], 'readwrite');
  for (const name of STORES) {
    const store = tx.objectStore(name);
    store.clear();
    for (const record of data[name]) store.put(record);
  }
  await done(tx);
}

export async function getSetting<T>(key: SettingKey): Promise<T | undefined> {
  const record = await get<SettingRecord>('settings', key);
  return record?.value as T | undefined;
}

export async function setSetting(key: SettingKey, value: unknown): Promise<void> {
  await put<SettingRecord>('settings', { id: key, value });
}

export async function deleteSetting(key: SettingKey): Promise<void> {
  await remove('settings', key);
}
