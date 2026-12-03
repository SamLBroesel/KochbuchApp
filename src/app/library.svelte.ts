import { DriveRecipeSource, ensureSignedIn } from '../lib/drive/driveSession';
import { buildCatalog, type CatalogEntry } from '../lib/recipes/catalog';
import { IndexedDbRecipeStore } from '../lib/recipes/recipeStore';
import { syncRecipes, type SyncReport } from '../lib/recipes/sync';
import { getValue, openDatabase, putValue, STORES } from '../lib/storage/db';

const LAST_SYNC_KEY = 'lastSync';

/**
 * The recipe collection as the UI sees it: loaded from the local cache at start, refreshed from Drive on request.
 * Cooking never depends on Drive; without a sync the cached recipes stay usable.
 */
class Library {
  entries = $state<CatalogEntry[]>([]);
  loaded = $state(false);
  syncing = $state(false);
  lastSync = $state<number | null>(null);
  lastReport = $state<SyncReport | null>(null);
  error = $state('');

  private store: IndexedDbRecipeStore | null = null;
  private db: IDBDatabase | null = null;

  async load(): Promise<void> {
    try {
      this.db = await openDatabase();
      this.store = new IndexedDbRecipeStore(this.db);
      this.entries = buildCatalog(await this.store.loadAll());
      this.lastSync = (await getValue<number>(this.db, STORES.settings, LAST_SYNC_KEY)) ?? null;
    } catch (error) {
      this.error = `Lokaler Speicher nicht verfügbar: ${message(error)}`;
    } finally {
      this.loaded = true;
    }
  }

  /** Must be started from a user gesture: the first sync opens the Google sign-in popup. */
  async sync(): Promise<void> {
    if (this.syncing || !this.store || !this.db) return;
    this.syncing = true;
    this.error = '';
    try {
      const drive = await ensureSignedIn();
      this.lastReport = await syncRecipes(new DriveRecipeSource(drive), this.store);
      this.entries = buildCatalog(await this.store.loadAll());
      this.lastSync = Date.now();
      await putValue(this.db, STORES.settings, this.lastSync, LAST_SYNC_KEY);
    } catch (error) {
      this.error = message(error);
    } finally {
      this.syncing = false;
    }
  }

  find(id: string): CatalogEntry | undefined {
    return this.entries.find((entry) => entry.id === id);
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const library = new Library();
