import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../storage/db';
import { IndexedDbImageStore, syncImages, type ImageSource, type RemoteImageFile } from './imageSync';

class FakeSource implements ImageSource {
  reads: string[] = [];
  constructor(public files: RemoteImageFile[]) {}

  async listImageFiles(): Promise<RemoteImageFile[]> {
    return this.files;
  }

  async readBlob(id: string): Promise<Blob> {
    this.reads.push(id);
    return new Blob([`bytes of ${id}`], { type: 'image/jpeg' });
  }
}

describe('syncImages', () => {
  let store: IndexedDbImageStore;

  beforeEach(async () => {
    store = new IndexedDbImageStore(await openDatabase(new IDBFactory()));
  });

  it('downloads the picture per recipe and skips other files', async () => {
    const source = new FakeSource([
      { id: 'a', name: 'Gulasch.jpg', modifiedTime: 't1' },
      { id: 'old', name: 'Gulasch.png', modifiedTime: 't0' },
      { id: 'n', name: 'Notiz.txt', modifiedTime: 't1' },
    ]);
    expect(await syncImages(source, store)).toEqual({ downloaded: 1, removed: 0 });
    expect(source.reads).toEqual(['a']);
    const [image] = await store.loadAll();
    expect(image?.fileName).toBe('Gulasch.jpg');
    expect(await image?.blob.text()).toBe('bytes of a');
  });

  it('downloads only changed pictures and removes deleted ones', async () => {
    const source = new FakeSource([
      { id: 'a', name: 'Gulasch.jpg', modifiedTime: 't1' },
      { id: 'b', name: 'Suppe.jpg', modifiedTime: 't1' },
    ]);
    await syncImages(source, store);
    source.reads = [];
    source.files = [{ id: 'a', name: 'Gulasch.jpg', modifiedTime: 't2' }];
    expect(await syncImages(source, store)).toEqual({ downloaded: 1, removed: 1 });
    expect(source.reads).toEqual(['a']);
    source.reads = [];
    expect(await syncImages(source, store)).toEqual({ downloaded: 0, removed: 0 });
    expect(source.reads).toEqual([]);
  });

  it('keeps the cache when listing fails', async () => {
    await syncImages(new FakeSource([{ id: 'a', name: 'Gulasch.jpg', modifiedTime: 't1' }]), store);
    const failing: ImageSource = {
      listImageFiles: () => Promise.reject(new Error('offline')),
      readBlob: () => Promise.reject(new Error('offline')),
    };
    await expect(syncImages(failing, store)).rejects.toThrow('offline');
    expect(await store.loadAll()).toHaveLength(1);
  });
});
