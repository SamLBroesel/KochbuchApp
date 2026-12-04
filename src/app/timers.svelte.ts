import { preloadAlarmSound, ringAlarm } from '../lib/alarm';
import { openDatabase } from '../lib/storage/db';
import {
  expiryAnnouncement,
  pauseTimer,
  resumeTimer,
  timersToAnnounce,
  type CookingTimer,
} from '../lib/timer/timer';
import { TimerStore } from '../lib/timer/timerStore';
import { SpeechController } from '../lib/voice/speech';

const TICK_MS = 1000;

/**
 * All cooking timers of the app, independent of the current view: they keep running when switching recipes,
 * are stored in IndexedDB and restored after a reload. A timer that expired while the app was closed or
 * frozen rings as soon as the app runs again. Expired timers stay in the list until removed.
 */
class Timers {
  list = $state<CookingTimer[]>([]);
  now = $state(Date.now());
  ringing = $state(false);

  private store: TimerStore | null = null;
  private readonly speech = new SpeechController();
  private stopAlarm: (() => void) | null = null;
  private interval: ReturnType<typeof setInterval> | undefined;

  async init(): Promise<void> {
    void preloadAlarmSound();
    try {
      this.store = new TimerStore(await openDatabase());
      this.list = (await this.store.loadAll()).sort((a, b) => a.endsAt - b.endsAt);
    } catch (error) {
      console.error('Timers could not be restored', error);
    }
    clearInterval(this.interval);
    this.interval = setInterval(() => this.tick(), TICK_MS);
    document.addEventListener('visibilitychange', () => this.tick());
    this.tick();
  }

  async start(timer: CookingTimer): Promise<void> {
    this.list = [...this.list, timer].sort((a, b) => a.endsAt - b.endsAt);
    await this.persist(timer);
  }

  /** IndexedDB cannot store Svelte state proxies, so a plain snapshot is saved. */
  private async persist(timer: CookingTimer): Promise<void> {
    try {
      await this.store?.save($state.snapshot(timer));
    } catch (error) {
      console.error(`Timer „${timer.name}“ could not be saved`, error);
    }
  }

  async remove(id: string): Promise<void> {
    const removed = this.list.find((timer) => timer.id === id);
    this.list = this.list.filter((timer) => timer.id !== id);
    // Removing a timer that has rung also stops its alarm.
    if (removed && removed.announcedAt !== null) this.silence();
    await this.store?.remove(id);
  }

  /** Pauses a running timer or continues a paused one. */
  async togglePause(id: string): Promise<void> {
    const timer = this.list.find((item) => item.id === id);
    if (timer) await this.update(timer, timer.pausedAt != null ? resumeTimer : pauseTimer);
  }

  async pause(id: string): Promise<void> {
    const timer = this.list.find((item) => item.id === id);
    if (timer) await this.update(timer, pauseTimer);
  }

  async resume(id: string): Promise<void> {
    const timer = this.list.find((item) => item.id === id);
    if (timer) await this.update(timer, resumeTimer);
  }

  private async update(
    timer: CookingTimer,
    change: (timer: CookingTimer, now: number) => CookingTimer,
  ): Promise<void> {
    const id = timer.id;
    const changed = change(timer, Date.now());
    if (changed === timer) return;
    this.list = this.list
      .map((item) => (item.id === id ? changed : item))
      .sort((a, b) => a.endsAt - b.endsAt);
    await this.persist(changed);
  }

  silence(): void {
    this.stopAlarm?.();
    this.stopAlarm = null;
    this.ringing = false;
    this.speech.stopSpeaking();
  }

  private tick(): void {
    this.now = Date.now();
    const due = timersToAnnounce(this.list, this.now);
    if (due.length === 0) return;

    const announcedAt = this.now;
    const dueIds = new Set(due.map((timer) => timer.id));
    this.list = this.list.map((timer) => (dueIds.has(timer.id) ? { ...timer, announcedAt } : timer));
    for (const timer of this.list) {
      if (dueIds.has(timer.id)) void this.persist(timer);
    }
    this.ring(due.map(expiryAnnouncement).join(' '));
  }

  private ring(announcement: string): void {
    this.stopAlarm?.();
    const alarm = ringAlarm(() => this.speech.speak(announcement));
    this.stopAlarm = alarm.stop;
    this.ringing = true;
    void alarm.finished.then(() => {
      if (this.stopAlarm === alarm.stop) {
        this.stopAlarm = null;
        this.ringing = false;
      }
    });
  }
}

export const timers = new Timers();
