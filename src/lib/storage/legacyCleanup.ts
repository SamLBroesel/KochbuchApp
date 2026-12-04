/**
 * The app was called "Kochbuch" before it became Stirwise. Its local storage then used the old name; the
 * data itself lives in Drive, so the old copies are simply removed once: the cached recipes and pictures,
 * the speech model cache (45 MB) and settings and sign-ins in localStorage. Everything is fetched again
 * under the new names (recipes by syncing, keys and sign-ins entered again).
 */

export const LEGACY_DATABASE = 'kochbuch';
export const LEGACY_CACHE = 'kochbuch-models-v1';
export const LEGACY_KEY_PREFIX = 'kochbuch.';

export interface LegacyStorage {
  deleteDatabase(name: string): Promise<void>;
  deleteCache(name: string): Promise<void>;
  keys(): string[];
  removeKey(key: string): void;
}

/** Removes what the old name left behind. Never throws: a leftover must not keep the app from starting. */
export async function removeLegacyStorage(storage: LegacyStorage): Promise<string[]> {
  const removed: string[] = [];
  for (const key of storage.keys().filter((name) => name.startsWith(LEGACY_KEY_PREFIX))) {
    storage.removeKey(key);
    removed.push(key);
  }
  const attempts: [string, () => Promise<void>][] = [
    [`IndexedDB ${LEGACY_DATABASE}`, () => storage.deleteDatabase(LEGACY_DATABASE)],
    [`Cache ${LEGACY_CACHE}`, () => storage.deleteCache(LEGACY_CACHE)],
  ];
  for (const [label, attempt] of attempts) {
    try {
      await attempt();
      removed.push(label);
    } catch (error) {
      console.warn(`Could not remove old ${label}`, error);
    }
  }
  return removed;
}

/** The browser's storage, for removeLegacyStorage. */
export function browserLegacyStorage(): LegacyStorage {
  return {
    deleteDatabase: (name) =>
      new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error ?? new Error('deleteDatabase failed'));
        // Blocked only if another tab still has it open; it is deleted once that tab closes.
        request.onblocked = () => resolve();
      }),
    deleteCache: async (name) => {
      if ('caches' in globalThis) await caches.delete(name);
    },
    keys: () => Object.keys(localStorage),
    removeKey: (key) => localStorage.removeItem(key),
  };
}
