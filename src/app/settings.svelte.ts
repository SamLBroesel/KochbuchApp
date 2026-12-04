import { DEFAULT_MODEL } from '../lib/import/models';
import { deleteValue, getValue, openDatabase, putValue, STORES } from '../lib/storage/db';

const AUTO_READ_KEY = 'autoRead';
const VOICE_CONTROL_KEY = 'voiceControl';
const API_KEY_KEY = 'claudeApiKey';
const MODEL_KEY = 'claudeModel';

/** User settings, stored locally in IndexedDB. */
class Settings {
  /** Read each step aloud when it is shown. */
  autoRead = $state(true);
  /** Listen for "Hey Koch" in cooking mode. Off by default: it needs the microphone and a 45 MB model. */
  voiceControl = $state(false);
  /** Claude API key, entered by the user. Kept only in IndexedDB on this device; never logged or synced. */
  apiKey = $state('');
  /** Claude model for the recipe import. */
  model = $state(DEFAULT_MODEL);
  loaded = $state(false);

  private db: IDBDatabase | null = null;

  async load(): Promise<void> {
    try {
      this.db = await openDatabase();
      this.autoRead = (await getValue<boolean>(this.db, STORES.settings, AUTO_READ_KEY)) ?? true;
      this.voiceControl = (await getValue<boolean>(this.db, STORES.settings, VOICE_CONTROL_KEY)) ?? false;
      this.apiKey = (await getValue<string>(this.db, STORES.settings, API_KEY_KEY)) ?? '';
      this.model = (await getValue<string>(this.db, STORES.settings, MODEL_KEY)) ?? DEFAULT_MODEL;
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

  async setApiKey(value: string): Promise<void> {
    this.apiKey = value.trim();
    if (!this.db) return;
    if (this.apiKey) await putValue(this.db, STORES.settings, this.apiKey, API_KEY_KEY);
    else await deleteValue(this.db, STORES.settings, API_KEY_KEY);
  }

  async setModel(value: string): Promise<void> {
    this.model = value.trim() || DEFAULT_MODEL;
    if (this.db) await putValue(this.db, STORES.settings, this.model, MODEL_KEY);
  }

  async setVoiceControl(value: boolean): Promise<void> {
    this.voiceControl = value;
    if (this.db) await putValue(this.db, STORES.settings, value, VOICE_CONTROL_KEY);
  }
}

export const settings = new Settings();
