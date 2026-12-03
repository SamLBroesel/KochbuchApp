import { describe, expect, it } from 'vitest';
import { formatSyncAge, isSyncStale, STALE_AFTER_MS } from './syncAge';

const now = 1_000_000_000;
const MINUTE = 60_000;

describe('isSyncStale', () => {
  it('is stale without any sync or after a day', () => {
    expect(isSyncStale(null, now)).toBe(true);
    expect(isSyncStale(now - STALE_AFTER_MS, now)).toBe(true);
    expect(isSyncStale(now - STALE_AFTER_MS + 1, now)).toBe(false);
  });
});

describe('formatSyncAge', () => {
  it.each([
    [0, 'gerade eben'],
    [MINUTE, 'vor einer Minute'],
    [5 * MINUTE, 'vor 5 Minuten'],
    [60 * MINUTE, 'vor einer Stunde'],
    [3 * 60 * MINUTE + 5, 'vor 3 Stunden'],
    [24 * 60 * MINUTE, 'gestern'],
    [4 * 24 * 60 * MINUTE, 'vor 4 Tagen'],
  ])('%d ms → %s', (age, text) => {
    expect(formatSyncAge(now - age, now)).toBe(text);
  });
});
