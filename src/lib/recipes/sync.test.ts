import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../storage/db';
import { IndexedDbRecipeStore } from './recipeStore';
import { syncRecipes, type RecipeSource, type RemoteRecipeFile } from './sync';

class FakeSource implements RecipeSource {
  reads: string[] = [];
  constructor(
    public files: RemoteRecipeFile[],
    private readonly texts: Record<string, string>,
  ) {}

  async listRecipeFiles(): Promise<RemoteRecipeFile[]> {
    return this.files;
  }

  async readText(id: string): Promise<string> {
    this.reads.push(id);
    return this.texts[id] ?? '';
  }
}

describe('syncRecipes', () => {
  let store: IndexedDbRecipeStore;

  beforeEach(async () => {
    store = new IndexedDbRecipeStore(await openDatabase(new IDBFactory()));
  });

  it('downloads new recipe files and ignores other files', async () => {
    const source = new FakeSource(
      [
        { id: 'a', name: 'Gulasch.cook', modifiedTime: 't1' },
        { id: 'b', name: 'Notizen.txt', modifiedTime: 't1' },
      ],
      { a: 'Gulasch-Text' },
    );
    expect(await syncRecipes(source, store)).toEqual({ added: 1, updated: 0, removed: 0, unchanged: 0 });
    expect(await store.loadAll()).toEqual([
      { id: 'a', fileName: 'Gulasch.cook', modifiedTime: 't1', text: 'Gulasch-Text' },
    ]);
  });

  it('downloads only changed files on the next sync', async () => {
    const source = new FakeSource(
      [
        { id: 'a', name: 'A.cook', modifiedTime: 't1' },
        { id: 'b', name: 'B.cook', modifiedTime: 't1' },
      ],
      { a: 'A1', b: 'B1' },
    );
    await syncRecipes(source, store);

    source.reads = [];
    source.files = [
      { id: 'a', name: 'A.cook', modifiedTime: 't1' },
      { id: 'b', name: 'B.cook', modifiedTime: 't2' },
    ];
    expect(await syncRecipes(source, store)).toEqual({ added: 0, updated: 1, removed: 0, unchanged: 1 });
    expect(source.reads).toEqual(['b']);
  });

  it('picks up a renamed file even if its content time did not change', async () => {
    const source = new FakeSource([{ id: 'a', name: 'Alt.cook', modifiedTime: 't1' }], { a: 'A' });
    await syncRecipes(source, store);
    source.files = [{ id: 'a', name: 'Neu.cook', modifiedTime: 't1' }];
    expect((await syncRecipes(source, store)).updated).toBe(1);
    expect((await store.loadAll())[0]?.fileName).toBe('Neu.cook');
  });

  it('removes files deleted in the source', async () => {
    const source = new FakeSource([{ id: 'a', name: 'A.cook', modifiedTime: 't1' }], { a: 'A' });
    await syncRecipes(source, store);
    source.files = [];
    expect((await syncRecipes(source, store)).removed).toBe(1);
    expect(await store.loadAll()).toEqual([]);
  });

  it('keeps the cache untouched when listing fails', async () => {
    const source = new FakeSource([{ id: 'a', name: 'A.cook', modifiedTime: 't1' }], { a: 'A' });
    await syncRecipes(source, store);
    source.listRecipeFiles = () => Promise.reject(new Error('offline'));
    await expect(syncRecipes(source, store)).rejects.toThrow('offline');
    expect(await store.loadAll()).toHaveLength(1);
  });
});
