/**
 * Minimal promise wrapper around IndexedDB. IndexedDB is the local cache; Google Drive stays the source of truth.
 */
export const DB_NAME = 'stirwise';
const DB_VERSION = 3;

export const STORES = {
  timers: 'timers',
  settings: 'settings',
  files: 'files',
  recipes: 'recipes',
  images: 'images',
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

export function openDatabase(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  const request = factory.open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains(STORES.timers)) db.createObjectStore(STORES.timers, { keyPath: 'id' });
    if (!db.objectStoreNames.contains(STORES.settings)) db.createObjectStore(STORES.settings);
    if (!db.objectStoreNames.contains(STORES.files)) db.createObjectStore(STORES.files, { keyPath: 'id' });
    if (!db.objectStoreNames.contains(STORES.recipes))
      db.createObjectStore(STORES.recipes, { keyPath: 'id' });
    if (!db.objectStoreNames.contains(STORES.images)) db.createObjectStore(STORES.images, { keyPath: 'id' });
  };
  return promisify(request);
}

export async function getAll<T>(db: IDBDatabase, store: StoreName): Promise<T[]> {
  return promisify(db.transaction(store, 'readonly').objectStore(store).getAll()) as Promise<T[]>;
}

export async function getValue<T>(
  db: IDBDatabase,
  store: StoreName,
  key: IDBValidKey,
): Promise<T | undefined> {
  return promisify(db.transaction(store, 'readonly').objectStore(store).get(key)) as Promise<T | undefined>;
}

export async function putValue(
  db: IDBDatabase,
  store: StoreName,
  value: unknown,
  key?: IDBValidKey,
): Promise<void> {
  await promisify(db.transaction(store, 'readwrite').objectStore(store).put(value, key));
}

export async function deleteValue(db: IDBDatabase, store: StoreName, key: IDBValidKey): Promise<void> {
  await promisify(db.transaction(store, 'readwrite').objectStore(store).delete(key));
}
