import type { DriveFile } from '../lib/drive/driveClient';
import {
  canSyncSilently,
  DriveImageSource,
  DriveRecipeSource,
  ensureSignedIn,
  type SavedPicture,
} from '../lib/drive/driveSession';
import { IndexedDbImageStore, syncImages } from '../lib/images/imageSync';
import { matchKey, pickImages } from '../lib/images/recipeImage';
import { buildCatalog, type CatalogEntry } from '../lib/recipes/catalog';
import { IndexedDbRecipeStore, type StoredRecipeFile } from '../lib/recipes/recipeStore';
import { syncRecipes, type SyncReport } from '../lib/recipes/sync';
import { getValue, openDatabase, putValue, STORES } from '../lib/storage/db';

const LAST_SYNC_KEY = 'lastSync';
/** Background syncs (start, back online, back in the app) run at most this often. */
const BACKGROUND_SYNC_INTERVAL_MS = 10 * 60_000;

/**
 * The recipe collection as the UI sees it: loaded from the local cache at start, refreshed from Drive in the
 * background when possible and on request. Cooking never depends on Drive; without a sync the cached recipes
 * stay usable.
 */
class Library {
  entries = $state<CatalogEntry[]>([]);
  loaded = $state(false);
  syncing = $state(false);
  lastSync = $state<number | null>(null);
  lastReport = $state<SyncReport | null>(null);
  error = $state('');
  /** Object URLs of the cached pictures, by recipe name without extension (see matchKey). */
  imageUrls = $state<Record<string, string>>({});

  private store: IndexedDbRecipeStore | null = null;
  private imageStore: IndexedDbImageStore | null = null;
  private db: IDBDatabase | null = null;

  async load(): Promise<void> {
    try {
      this.db = await openDatabase();
      this.store = new IndexedDbRecipeStore(this.db);
      this.entries = buildCatalog(await this.store.loadAll());
      this.lastSync = (await getValue<number>(this.db, STORES.settings, LAST_SYNC_KEY)) ?? null;
      this.imageStore = new IndexedDbImageStore(this.db);
      await this.refreshImages();
    } catch (error) {
      this.error = `Lokaler Speicher nicht verfügbar: ${message(error)}`;
    } finally {
      this.loaded = true;
    }
  }

  /** Must be started from a user gesture: without a valid token it opens the Google sign-in popup. */
  sync(): Promise<void> {
    return this.run(false);
  }

  /**
   * Syncs without asking: only when online and a token from an earlier sign-in is still valid, because
   * a new sign-in needs a popup. Failures stay quiet; the cached recipes remain in use.
   */
  syncInBackground(): Promise<void> {
    const recent = this.lastSync !== null && Date.now() - this.lastSync < BACKGROUND_SYNC_INTERVAL_MS;
    if (recent || !navigator.onLine || !canSyncSilently()) return Promise.resolve();
    return this.run(true);
  }

  private async run(silent: boolean): Promise<void> {
    if (this.syncing || !this.store || !this.db) return;
    this.syncing = true;
    if (!silent) this.error = '';
    try {
      const drive = await ensureSignedIn();
      this.lastReport = await syncRecipes(new DriveRecipeSource(drive), this.store);
      this.entries = buildCatalog(await this.store.loadAll());
      this.lastSync = Date.now();
      await putValue(this.db, STORES.settings, this.lastSync, LAST_SYNC_KEY);
      await this.syncPictures(drive, silent);
    } catch (error) {
      if (silent) console.warn('Background sync failed', error);
      else this.error = message(error);
    } finally {
      this.syncing = false;
    }
  }

  /** Pictures are extra: if they fail, the recipes are still synced and usable. */
  private async syncPictures(
    drive: Awaited<ReturnType<typeof ensureSignedIn>>,
    silent: boolean,
  ): Promise<void> {
    if (!this.imageStore) return;
    try {
      await syncImages(new DriveImageSource(drive), this.imageStore);
      await this.refreshImages();
    } catch (error) {
      if (silent) console.warn('Picture sync failed', error);
      else this.error = `Bilder konnten nicht abgeglichen werden: ${message(error)}`;
    }
  }

  /** Picture of a recipe for display, or undefined if it has none (yet). */
  imageUrl(recipeFileName: string): string | undefined {
    return this.imageUrls[matchKey(recipeFileName)];
  }

  /** Caches a picture just saved to Drive, so it shows right away. */
  async pictureSaved(saved: SavedPicture, jpeg: Blob): Promise<void> {
    if (!this.imageStore) return;
    for (const id of saved.trashedIds) await this.imageStore.remove(id);
    const { id, name, modifiedTime } = saved.file;
    await this.imageStore.save({ id, fileName: name, modifiedTime, blob: jpeg });
    await this.refreshImages();
  }

  async picturesRemoved(ids: string[]): Promise<void> {
    if (!this.imageStore) return;
    for (const id of ids) await this.imageStore.remove(id);
    await this.refreshImages();
  }

  /** Follows a rename in Drive, so the picture stays with its recipe. */
  async picturesRenamed(files: DriveFile[]): Promise<void> {
    if (!this.imageStore) return;
    const cached = new Map((await this.imageStore.loadAll()).map((image) => [image.id, image]));
    for (const file of files) {
      const image = cached.get(file.id);
      if (image)
        await this.imageStore.save({ ...image, fileName: file.name, modifiedTime: file.modifiedTime });
    }
    await this.refreshImages();
  }

  private async refreshImages(): Promise<void> {
    if (!this.imageStore) return;
    const urls: Record<string, string> = {};
    const cached = (await this.imageStore.loadAll()).map((image) => ({ ...image, name: image.fileName }));
    for (const [key, image] of pickImages(cached).entries()) {
      urls[key] = URL.createObjectURL(image.blob);
    }
    const old = Object.values(this.imageUrls);
    this.imageUrls = urls;
    // Revoke after the views switched to the new URLs.
    setTimeout(() => old.forEach((url) => URL.revokeObjectURL(url)), 1000);
  }

  /** Stores a recipe just saved to Drive (new or edited), so it shows right away without a sync. */
  async addSaved(file: StoredRecipeFile): Promise<void> {
    if (!this.store) return;
    await this.store.save(file);
    this.entries = buildCatalog(await this.store.loadAll());
  }

  /** Forgets a recipe deleted in Drive, without waiting for the next sync. */
  async removeLocal(id: string): Promise<void> {
    if (!this.store) return;
    await this.store.remove(id);
    this.entries = buildCatalog(await this.store.loadAll());
  }

  find(id: string): CatalogEntry | undefined {
    return this.entries.find((entry) => entry.id === id);
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const library = new Library();
