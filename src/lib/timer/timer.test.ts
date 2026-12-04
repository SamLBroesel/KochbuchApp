import { describe, expect, it } from 'vitest';
import {
  expiryAnnouncement,
  formatRemaining,
  isExpired,
  isPaused,
  pauseTimer,
  remainingMs,
  resumeTimer,
  startTimer,
  timersToAnnounce,
} from './timer';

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
      recipeId: null,
      recipeTitle: null,
      stepIndex: 4,
      sourceKey: null,
      startedAt: 1_000,
      endsAt: 1_000 + 45 * MINUTE,
      rangeEndsAt: null,
      announcedAt: null,
    });
  });

  it('rings at the lower bound of a range and keeps the upper bound', () => {
    const timer = startTimer({
      id: 't',
      name: 'Schmoren',
      durationMs: 120 * MINUTE,
      maxDurationMs: 150 * MINUTE,
      now: 0,
    });
    expect(timer.endsAt).toBe(120 * MINUTE);
    expect(timer.rangeEndsAt).toBe(150 * MINUTE);
  });

  it('rejects a range that ends before it starts', () => {
    expect(() => startTimer({ id: 't', name: 'x', durationMs: 10, maxDurationMs: 5, now: 0 })).toThrow(
      RangeError,
    );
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

describe('timersToAnnounce', () => {
  const make = (id: string, minutes: number) =>
    startTimer({ id, name: id, durationMs: minutes * MINUTE, now: 0 });

  it('returns expired, not yet announced timers, earliest first', () => {
    const announced = { ...make('a', 1), announcedAt: MINUTE };
    const timers = [make('late', 3), announced, make('early', 2), make('running', 10)];
    expect(timersToAnnounce(timers, 5 * MINUTE).map((timer) => timer.id)).toEqual(['early', 'late']);
  });
});

describe('expiryAnnouncement', () => {
  it('names the timer and its step', () => {
    const timer = startTimer({ id: 't', name: 'Rotwein', stepIndex: 2, durationMs: MINUTE, now: 0 });
    expect(expiryAnnouncement(timer)).toBe('Rotwein ist fertig. Aus Schritt 3.');
  });

  it('asks to check after the lower bound of a range', () => {
    const timer = startTimer({
      id: 't',
      name: 'Schmoren',
      stepIndex: 4,
      durationMs: MINUTE,
      maxDurationMs: 2 * MINUTE,
      now: 0,
    });
    expect(expiryAnnouncement(timer)).toBe(
      'Schmoren: Die kürzeste Zeit ist um, bitte prüfen. Aus Schritt 5.',
    );
  });

  it('omits the step for free timers', () => {
    expect(expiryAnnouncement(startTimer({ id: 't', name: 'Ofen', durationMs: MINUTE, now: 0 }))).toBe(
      'Ofen ist fertig.',
    );
  });
});

describe('pauseTimer / resumeTimer', () => {
  const running = startTimer({
    id: 't',
    name: 'Nudeln',
    durationMs: 10 * MINUTE,
    maxDurationMs: 12 * MINUTE,
    now: 0,
  });

  it('freezes the remaining time while paused', () => {
    const paused = pauseTimer(running, 4 * MINUTE);
    expect(isPaused(paused)).toBe(true);
    expect(remainingMs(paused, 4 * MINUTE)).toBe(6 * MINUTE);
    expect(remainingMs(paused, 60 * MINUTE)).toBe(6 * MINUTE);
    expect(isExpired(paused, 60 * MINUTE)).toBe(false);
    expect(timersToAnnounce([paused], 60 * MINUTE)).toEqual([]);
  });

  it('moves the end time by the paused duration on resume', () => {
    const resumed = resumeTimer(pauseTimer(running, 4 * MINUTE), 9 * MINUTE);
    expect(isPaused(resumed)).toBe(false);
    expect(resumed.endsAt).toBe(15 * MINUTE);
    expect(resumed.rangeEndsAt).toBe(17 * MINUTE);
    expect(remainingMs(resumed, 9 * MINUTE)).toBe(6 * MINUTE);
  });

  it('leaves expired and running timers alone', () => {
    expect(pauseTimer(running, 10 * MINUTE)).toBe(running);
    expect(resumeTimer(running, 5 * MINUTE)).toBe(running);
  });
});
