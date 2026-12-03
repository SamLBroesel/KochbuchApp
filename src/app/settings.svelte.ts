import { getValue, openDatabase, putValue, STORES } from '../lib/storage/db';

const AUTO_READ_KEY = 'autoRead';

/** User settings, stored locally in IndexedDB. */
class Settings {
  /** Read each step aloud when it is shown. */
  autoRead = $state(true);

  private db: IDBDatabase | null = null;

  async load(): Promise<void> {
    try {
      this.db = await openDatabase();
      this.autoRead = (await getValue<boolean>(this.db, STORES.settings, AUTO_READ_KEY)) ?? true;
    } catch (error) {
      console.warn('Settings could not be loaded', error);
    }
  }

  async setAutoRead(value: boolean): Promise<void> {
    this.autoRead = value;
    if (this.db) await putValue(this.db, STORES.settings, value, AUTO_READ_KEY);
  }
}

export const settings = new Settings();
