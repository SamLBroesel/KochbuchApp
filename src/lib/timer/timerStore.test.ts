import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../storage/db';
import { startTimer } from './timer';
import { TimerStore } from './timerStore';

describe('TimerStore', () => {
  let factory: IDBFactory;

  beforeEach(() => {
    factory = new IDBFactory();
  });

  it('restores saved timers after the database is reopened (page reload)', async () => {
    const sauce = startTimer({ id: 'a', name: 'Sauce', stepIndex: 2, durationMs: 60_000, now: 0 });
    const oven = startTimer({ id: 'b', name: 'Ofen', stepIndex: null, durationMs: 120_000, now: 0 });

    const first = await openDatabase(factory);
    const store = new TimerStore(first);
    await store.save(sauce);
    await store.save(oven);
    first.close();

    const reopened = new TimerStore(await openDatabase(factory));
    const restored = await reopened.loadAll();
    expect(restored.sort((x, y) => x.id.localeCompare(y.id))).toEqual([sauce, oven]);
  });

  it('removes a timer by id', async () => {
    const store = new TimerStore(await openDatabase(factory));
    await store.save(startTimer({ id: 'a', name: 'Sauce', stepIndex: 2, durationMs: 60_000, now: 0 }));
    await store.remove('a');
    expect(await store.loadAll()).toEqual([]);
  });
});
