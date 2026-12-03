import type { RecipeFileStore } from './recipeStore';

/** Where recipe files come from; implemented by Google Drive, faked in tests. */
export interface RecipeSource {
  listRecipeFiles(): Promise<RemoteRecipeFile[]>;
  readText(id: string): Promise<string>;
}

export interface RemoteRecipeFile {
  id: string;
  name: string;
  modifiedTime: string;
}

export interface SyncReport {
  added: number;
  updated: number;
  removed: number;
  unchanged: number;
}

export const RECIPE_FILE_EXTENSION = '.cook';

/**
 * Brings the local cache in line with the source: downloads new and changed files, removes deleted ones.
 * Only files ending in ".cook" count as recipes. Local files are only touched after the listing succeeded,
 * so a failing network never empties the cache.
 */
export async function syncRecipes(source: RecipeSource, store: RecipeFileStore): Promise<SyncReport> {
  const remote = (await source.listRecipeFiles()).filter((file) =>
    file.name.toLowerCase().endsWith(RECIPE_FILE_EXTENSION),
  );
  const local = new Map((await store.loadAll()).map((file) => [file.id, file]));
  const report: SyncReport = { added: 0, updated: 0, removed: 0, unchanged: 0 };

  for (const file of remote) {
    const cached = local.get(file.id);
    local.delete(file.id);
    if (cached && cached.modifiedTime === file.modifiedTime && cached.fileName === file.name) {
      report.unchanged++;
      continue;
    }
    const text = await source.readText(file.id);
    await store.save({ id: file.id, fileName: file.name, modifiedTime: file.modifiedTime, text });
    if (cached) report.updated++;
    else report.added++;
  }

  for (const removed of local.values()) {
    await store.remove(removed.id);
    report.removed++;
  }
  return report;
}
