import { deleteValue, getAll, putValue, STORES } from '../storage/db';
import { pickImages } from './recipeImage';

/** A recipe picture as cached locally, so the list shows it offline. Drive stays the source of truth. */
export interface StoredImage {
  /** Drive file id. */
  id: string;
  fileName: string;
  modifiedTime: string;
  blob: Blob;
}

export interface RemoteImageFile {
  id: string;
  name: string;
  modifiedTime: string;
}

/** Where pictures come from; implemented by Google Drive ("Stirwise/bilder"), faked in tests. */
export interface ImageSource {
  /** Files in the picture folder; empty if the folder does not exist yet. */
  listImageFiles(): Promise<RemoteImageFile[]>;
  readBlob(id: string): Promise<Blob>;
}

export interface ImageStore {
  loadAll(): Promise<StoredImage[]>;
  save(image: StoredImage): Promise<void>;
  remove(id: string): Promise<void>;
}

export class IndexedDbImageStore implements ImageStore {
  constructor(private readonly db: IDBDatabase) {}

  loadAll(): Promise<StoredImage[]> {
    return getAll<StoredImage>(this.db, STORES.images);
  }

  save(image: StoredImage): Promise<void> {
    return putValue(this.db, STORES.images, image);
  }

  remove(id: string): Promise<void> {
    return deleteValue(this.db, STORES.images, id);
  }
}

export interface ImageSyncReport {
  downloaded: number;
  removed: number;
}

/**
 * Brings the local picture cache in line with Drive: downloads new and changed pictures (only the one that
 * counts per recipe), removes the rest. Local pictures are only touched after the listing succeeded.
 */
export async function syncImages(source: ImageSource, store: ImageStore): Promise<ImageSyncReport> {
  const wanted = [...pickImages(await source.listImageFiles()).values()];
  const local = new Map((await store.loadAll()).map((image) => [image.id, image]));
  const report: ImageSyncReport = { downloaded: 0, removed: 0 };

  for (const file of wanted) {
    const cached = local.get(file.id);
    local.delete(file.id);
    if (cached && cached.modifiedTime === file.modifiedTime && cached.fileName === file.name) continue;
    const blob = await source.readBlob(file.id);
    await store.save({ id: file.id, fileName: file.name, modifiedTime: file.modifiedTime, blob });
    report.downloaded++;
  }

  for (const stale of local.values()) {
    await store.remove(stale.id);
    report.removed++;
  }
  return report;
}
