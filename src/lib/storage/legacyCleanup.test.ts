import { describe, expect, it, vi } from 'vitest';
import { removeLegacyStorage, type LegacyStorage } from './legacyCleanup';

function fakeStorage(keys: string[], failCache = false) {
  const remaining = new Set(keys);
  const deleted: string[] = [];
  const storage: LegacyStorage = {
    deleteDatabase: (name) => {
      deleted.push(`db:${name}`);
      return Promise.resolve();
    },
    deleteCache: (name) =>
      failCache ? Promise.reject(new Error('no')) : (deleted.push(`cache:${name}`), Promise.resolve()),
    keys: () => [...remaining],
    removeKey: (key) => remaining.delete(key),
  };
  return { storage, remaining, deleted };
}

describe('removeLegacyStorage', () => {
  it('removes the old database, model cache and keys, and keeps the new ones', async () => {
    const { storage, remaining, deleted } = fakeStorage([
      'kochbuch.driveToken',
      'kochbuch.spotify',
      'stirwise.driveToken',
      'other',
    ]);
    const removed = await removeLegacyStorage(storage);
    expect([...remaining]).toEqual(['stirwise.driveToken', 'other']);
    expect(deleted).toEqual(['db:kochbuch', 'cache:kochbuch-models-v1']);
    expect(removed).toHaveLength(4);
  });

  it('goes on when one part fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { storage, deleted } = fakeStorage([], true);
    const removed = await removeLegacyStorage(storage);
    expect(deleted).toEqual(['db:kochbuch']);
    expect(removed).toEqual(['IndexedDB kochbuch']);
    warn.mockRestore();
  });
});
