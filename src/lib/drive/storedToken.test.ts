import { describe, expect, it } from 'vitest';
import {
  grantsWriteAccess,
  parseStoredToken,
  SCOPE_FULL,
  serializeToken,
  TOKEN_SAFETY_MARGIN_MS,
} from './storedToken';

const now = 1_000_000_000;

describe('grantsWriteAccess', () => {
  it('needs the full drive scope, not just read-only', () => {
    expect(grantsWriteAccess(`openid ${SCOPE_FULL}`)).toBe(true);
    expect(grantsWriteAccess('https://www.googleapis.com/auth/drive.readonly')).toBe(false);
    expect(grantsWriteAccess('')).toBe(false);
  });
});

describe('parseStoredToken', () => {
  it('returns a token that is valid for a while', () => {
    const token = { accessToken: 'abc', expiresAt: now + 30 * 60_000, scope: SCOPE_FULL };
    expect(parseStoredToken(serializeToken(token), now)).toEqual(token);
  });

  it('reads tokens stored without scope as read-only', () => {
    const json = JSON.stringify({ accessToken: 'abc', expiresAt: now + 30 * 60_000 });
    expect(parseStoredToken(json, now)?.scope).toBe('');
  });

  it('rejects expired tokens and those about to expire', () => {
    const token = { accessToken: 'abc', scope: '' };
    expect(parseStoredToken(serializeToken({ ...token, expiresAt: now - 1 }), now)).toBeNull();
    expect(
      parseStoredToken(serializeToken({ ...token, expiresAt: now + TOKEN_SAFETY_MARGIN_MS }), now),
    ).toBeNull();
  });

  it('rejects missing or malformed values', () => {
    expect(parseStoredToken(null, now)).toBeNull();
    expect(parseStoredToken('kein json', now)).toBeNull();
    expect(parseStoredToken('{"accessToken":"","expiresAt":9999999999999}', now)).toBeNull();
    expect(parseStoredToken('{"accessToken":"abc"}', now)).toBeNull();
  });
});
