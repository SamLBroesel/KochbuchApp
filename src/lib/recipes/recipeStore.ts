import { deleteValue, getAll, putValue, STORES } from '../storage/db';

/** A recipe file as cached locally. Drive is the source of truth; this is the offline copy. */
export interface StoredRecipeFile {
  /** Drive file id. */
  id: string;
  fileName: string;
  /** Drive modifiedTime (RFC 3339), used to detect changes. */
  modifiedTime: string;
  text: string;
}

export interface RecipeFileStore {
  loadAll(): Promise<StoredRecipeFile[]>;
  save(file: StoredRecipeFile): Promise<void>;
  remove(id: string): Promise<void>;
}

export class IndexedDbRecipeStore implements RecipeFileStore {
  constructor(private readonly db: IDBDatabase) {}

  loadAll(): Promise<StoredRecipeFile[]> {
    return getAll<StoredRecipeFile>(this.db, STORES.recipes);
  }

  save(file: StoredRecipeFile): Promise<void> {
    return putValue(this.db, STORES.recipes, file);
  }

  remove(id: string): Promise<void> {
    return deleteValue(this.db, STORES.recipes, id);
  }
}
