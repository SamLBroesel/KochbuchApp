import { getValue, openDatabase, putValue, STORES } from '../lib/storage/db';

const AUTO_READ_KEY = 'autoRead';
const VOICE_CONTROL_KEY = 'voiceControl';

/** User settings, stored locally in IndexedDB. */
class Settings {
  /** Read each step aloud when it is shown. */
  autoRead = $state(true);
  /** Listen for "Hey Koch" in cooking mode. Off by default: it needs the microphone and a 45 MB model. */
  voiceControl = $state(false);
  loaded = $state(false);

  private db: IDBDatabase | null = null;

  async load(): Promise<void> {
    try {
      this.db = await openDatabase();
      this.autoRead = (await getValue<boolean>(this.db, STORES.settings, AUTO_READ_KEY)) ?? true;
      this.voiceControl = (await getValue<boolean>(this.db, STORES.settings, VOICE_CONTROL_KEY)) ?? false;
    } catch (error) {
      console.warn('Settings could not be loaded', error);
    } finally {
      this.loaded = true;
    }
  }

  async setAutoRead(value: boolean): Promise<void> {
    this.autoRead = value;
    if (this.db) await putValue(this.db, STORES.settings, value, AUTO_READ_KEY);
  }

  async setVoiceControl(value: boolean): Promise<void> {
    this.voiceControl = value;
    if (this.db) await putValue(this.db, STORES.settings, value, VOICE_CONTROL_KEY);
  }
}

export const settings = new Settings();
