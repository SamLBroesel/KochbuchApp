import { describe, expect, it } from 'vitest';
import { formatRemaining, isExpired, remainingMs, startTimer } from './timer';

const MINUTE = 60_000;

describe('startTimer', () => {
  it('stores the end time instead of a countdown', () => {
    const timer = startTimer({
      id: 't1',
      name: 'Schmoren',
      stepIndex: 4,
      durationMs: 45 * MINUTE,
      now: 1_000,
    });
    expect(timer).toEqual({
      id: 't1',
      name: 'Schmoren',
      stepIndex: 4,
      startedAt: 1_000,
      endsAt: 1_000 + 45 * MINUTE,
    });
  });

  it('rejects non-positive durations', () => {
    expect(() => startTimer({ id: 't', name: 'x', stepIndex: null, durationMs: 0, now: 0 })).toThrow(
      RangeError,
    );
    expect(() => startTimer({ id: 't', name: 'x', stepIndex: null, durationMs: NaN, now: 0 })).toThrow(
      RangeError,
    );
  });
});

describe('remainingMs', () => {
  const timer = startTimer({ id: 't', name: 'Ofen', stepIndex: null, durationMs: 5 * MINUTE, now: 0 });

  it('is derived from end time minus now, independent of how often it is polled', () => {
    expect(remainingMs(timer, 0)).toBe(5 * MINUTE);
    // A throttled page that wakes up after 3 minutes sees the correct value at once.
    expect(remainingMs(timer, 3 * MINUTE)).toBe(2 * MINUTE);
  });

  it('never goes negative', () => {
    expect(remainingMs(timer, 10 * MINUTE)).toBe(0);
  });

  it('marks the timer as expired exactly at its end time', () => {
    expect(isExpired(timer, 5 * MINUTE - 1)).toBe(false);
    expect(isExpired(timer, 5 * MINUTE)).toBe(true);
  });
});

describe('formatRemaining', () => {
  it.each([
    [0, '0:00'],
    [1, '0:01'],
    [65_000, '1:05'],
    [45 * MINUTE, '45:00'],
    [150 * MINUTE, '2:30:00'],
    [3_723_000, '1:02:03'],
  ])('%i ms → %s', (ms, expected) => {
    expect(formatRemaining(ms)).toBe(expected);
  });
});
