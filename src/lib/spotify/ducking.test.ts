import { describe, expect, it } from 'vitest';
import { MusicDucker, RESTORE_AFTER_MS, type PlaybackVolume, type VolumeControl } from './ducking';

class FakeSpeaker implements VolumeControl {
  playing: PlaybackVolume | null = { deviceId: 'echo', volume: 60 };
  calls: string[] = [];
  failSet = false;

  current(): Promise<PlaybackVolume | null> {
    return Promise.resolve(this.playing ? { ...this.playing } : null);
  }

  set(deviceId: string, volume: number): Promise<void> {
    if (this.failSet) return Promise.reject(new Error('offline'));
    this.calls.push(`${deviceId}:${volume}`);
    if (this.playing?.deviceId === deviceId) this.playing.volume = volume;
    return Promise.resolve();
  }
}

function setup(percent = 25) {
  const speaker = new FakeSpeaker();
  const errors: unknown[] = [];
  const ducker = new MusicDucker(
    speaker,
    () => percent,
    (error) => errors.push(error),
  );
  return { speaker, ducker, errors };
}

describe('MusicDucker', () => {
  it('lowers the music while needed and restores it after a pause', async () => {
    const { speaker, ducker } = setup();
    await ducker.update(true, 0);
    expect(speaker.calls).toEqual(['echo:15']);
    expect(ducker.isLowered).toBe(true);

    await ducker.update(true, 500);
    await ducker.update(false, 1000);
    await ducker.update(false, 500 + RESTORE_AFTER_MS - 1);
    expect(speaker.calls).toEqual(['echo:15']);

    await ducker.update(false, 500 + RESTORE_AFTER_MS);
    expect(speaker.calls).toEqual(['echo:15', 'echo:60']);
    expect(ducker.isLowered).toBe(false);
  });

  it('does nothing when no music plays', async () => {
    const { speaker, ducker } = setup();
    speaker.playing = null;
    await ducker.update(true, 0);
    await ducker.update(false, RESTORE_AFTER_MS);
    expect(speaker.calls).toEqual([]);
  });

  it('leaves the volume alone if it was changed by hand meanwhile', async () => {
    const { speaker, ducker } = setup();
    await ducker.update(true, 0);
    speaker.playing = { deviceId: 'echo', volume: 40 };
    await ducker.update(false, RESTORE_AFTER_MS);
    expect(speaker.calls).toEqual(['echo:15']);
  });

  it('does not lower when the target is not below the current volume', async () => {
    const { speaker, ducker } = setup(100);
    await ducker.update(true, 0);
    expect(speaker.calls).toEqual([]);
  });

  it('reports failures instead of throwing and starts over', async () => {
    const { speaker, ducker, errors } = setup();
    speaker.failSet = true;
    await ducker.update(true, 0);
    expect(errors).toHaveLength(1);
    await ducker.update(false, RESTORE_AFTER_MS);
    speaker.failSet = false;
    await ducker.update(true, 2 * RESTORE_AFTER_MS);
    expect(speaker.calls).toEqual(['echo:15']);
  });

  it('can be awaited before speaking', async () => {
    const { speaker, ducker } = setup();
    const done = ducker.update(true, 0);
    expect(speaker.calls).toEqual([]);
    await done;
    expect(speaker.calls).toEqual(['echo:15']);
  });
});
