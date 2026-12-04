/**
 * Lowers the music while the app speaks or listens, and restores it afterwards ("ducking").
 * Independent of Spotify and of the browser: the volume control is injected, so it is unit-testable.
 */

export interface PlaybackVolume {
  deviceId: string;
  /** 0–100 */
  volume: number;
}

export interface VolumeControl {
  /** Volume of the device that is playing right now, or null if nothing plays. */
  current(): Promise<PlaybackVolume | null>;
  set(deviceId: string, volume: number): Promise<void>;
}

/** Music stays low this long after the last reason, so short pauses between sentences don't pump. */
export const RESTORE_AFTER_MS = 1500;
/** Volume read back after restoring may differ a little from what was set. */
const VOLUME_TOLERANCE = 3;

type State = 'idle' | 'ducking' | 'ducked' | 'restoring';

export class MusicDucker {
  private state: State = 'idle';
  private saved: { deviceId: string; original: number; lowered: number } | null = null;
  private lastNeeded = Number.NEGATIVE_INFINITY;
  private pending: Promise<void> = Promise.resolve();

  /**
   * @param percent volume while lowered, in percent of the normal volume
   * @param onError failures are reported, never thrown: music control must not disturb cooking
   */
  constructor(
    private readonly control: VolumeControl,
    private readonly percent: () => number,
    private readonly onError: (error: unknown) => void = () => {},
  ) {}

  get isLowered(): boolean {
    return this.saved !== null;
  }

  /**
   * Call regularly with whether quiet is needed now. Resolves when a running change is done,
   * so a caller can wait for the music to be low before speaking.
   */
  update(needed: boolean, now: number): Promise<void> {
    if (needed) {
      this.lastNeeded = now;
      if (this.state === 'idle') this.pending = this.duck();
    } else if (this.state === 'ducked' && now - this.lastNeeded >= RESTORE_AFTER_MS) {
      this.pending = this.restore();
    }
    return this.pending;
  }

  private async duck(): Promise<void> {
    this.state = 'ducking';
    try {
      const playing = await this.control.current();
      if (!playing) return;
      const lowered = Math.round((playing.volume * this.percent()) / 100);
      if (lowered >= playing.volume) return;
      await this.control.set(playing.deviceId, lowered);
      this.saved = { deviceId: playing.deviceId, original: playing.volume, lowered };
    } catch (error) {
      this.onError(error);
    } finally {
      this.state = 'ducked';
    }
  }

  private async restore(): Promise<void> {
    this.state = 'restoring';
    const saved = this.saved;
    try {
      if (!saved) return;
      const now = await this.control.current().catch(() => null);
      // If the volume was changed by hand meanwhile, or music moved to another device, leave it alone.
      const untouched =
        now === null ||
        (now.deviceId === saved.deviceId && Math.abs(now.volume - saved.lowered) <= VOLUME_TOLERANCE);
      if (untouched) await this.control.set(saved.deviceId, saved.original);
    } catch (error) {
      this.onError(error);
    } finally {
      this.saved = null;
      this.state = 'idle';
    }
  }
}
