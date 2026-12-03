import { describe, expect, it } from 'vitest';
import { parseStoredToken, serializeToken, TOKEN_SAFETY_MARGIN_MS } from './storedToken';

const now = 1_000_000_000;

describe('parseStoredToken', () => {
  it('returns a token that is valid for a while', () => {
    const token = { accessToken: 'abc', expiresAt: now + 30 * 60_000 };
    expect(parseStoredToken(serializeToken(token), now)).toEqual(token);
  });

  it('rejects expired tokens and those about to expire', () => {
    expect(parseStoredToken(serializeToken({ accessToken: 'abc', expiresAt: now - 1 }), now)).toBeNull();
    expect(
      parseStoredToken(serializeToken({ accessToken: 'abc', expiresAt: now + TOKEN_SAFETY_MARGIN_MS }), now),
    ).toBeNull();
  });

  it('rejects missing or malformed values', () => {
    expect(parseStoredToken(null, now)).toBeNull();
    expect(parseStoredToken('kein json', now)).toBeNull();
    expect(parseStoredToken('{"accessToken":"","expiresAt":9999999999999}', now)).toBeNull();
    expect(parseStoredToken('{"accessToken":"abc"}', now)).toBeNull();
  });
});
