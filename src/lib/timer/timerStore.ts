import { deleteValue, getAll, putValue, STORES } from '../storage/db';
import type { CookingTimer } from './timer';

/** Persists running timers so they are restored after a reload or after Android discarded the tab. */
export class TimerStore {
  constructor(private readonly db: IDBDatabase) {}

  loadAll(): Promise<CookingTimer[]> {
    return getAll<CookingTimer>(this.db, STORES.timers);
  }

  save(timer: CookingTimer): Promise<void> {
    return putValue(this.db, STORES.timers, timer);
  }

  remove(id: string): Promise<void> {
    return deleteValue(this.db, STORES.timers, id);
  }
}
