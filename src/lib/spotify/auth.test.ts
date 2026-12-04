import { describe, expect, it } from 'vitest';
import {
  authorizeUrl,
  base64Url,
  challengeFor,
  codeExchangeBody,
  createVerifier,
  needsRefresh,
  parseRedirect,
  parseStoredTokens,
  refreshBody,
  tokensFromResponse,
} from './auth';

describe('PKCE', () => {
  it('encodes base64url without padding', () => {
    expect(base64Url(new Uint8Array([251, 255, 191]))).toBe('-_-_');
    expect(base64Url(new Uint8Array([1]))).toBe('AQ');
  });

  it('creates a verifier from the allowed alphabet', () => {
    const verifier = createVerifier((bytes) => bytes.fill(255));
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
  });

  it('computes the S256 challenge (RFC 7636 example)', async () => {
    const challenge = await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk', crypto.subtle);
    expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('builds the authorize URL with the playback scopes', () => {
    const url = new URL(
      authorizeUrl({ clientId: 'abc', redirectUri: 'https://x.github.io/k/', challenge: 'ch', state: 's1' }),
    );
    expect(url.origin + url.pathname).toBe('https://accounts.spotify.com/authorize');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('redirect_uri')).toBe('https://x.github.io/k/');
    expect(url.searchParams.get('scope')).toBe('user-read-playback-state user-modify-playback-state');
  });

  it('builds token request bodies', () => {
    const exchange = codeExchangeBody({ clientId: 'abc', code: 'c', redirectUri: 'r', verifier: 'v' });
    expect(exchange.get('grant_type')).toBe('authorization_code');
    expect(exchange.get('code_verifier')).toBe('v');
    const refresh = refreshBody({ clientId: 'abc', accessToken: 'a', refreshToken: 'r1', expiresAt: 0 });
    expect(refresh.toString()).toBe('grant_type=refresh_token&refresh_token=r1&client_id=abc');
  });
});

describe('tokens', () => {
  it('reads a token response and keeps the old refresh token if none is sent', () => {
    const first = tokensFromResponse(
      { access_token: 'a1', refresh_token: 'r1', expires_in: 3600 },
      'id',
      1000,
    );
    expect(first).toEqual({ clientId: 'id', accessToken: 'a1', refreshToken: 'r1', expiresAt: 3_601_000 });
    const refreshed = tokensFromResponse({ access_token: 'a2', expires_in: 3600 }, 'id', 2000, 'r1');
    expect(refreshed.refreshToken).toBe('r1');
    expect(() => tokensFromResponse({ error: 'invalid_grant' }, 'id', 0)).toThrow('Zugangsschlüssel');
  });

  it('refreshes shortly before expiry', () => {
    const tokens = { clientId: 'id', accessToken: 'a', refreshToken: 'r', expiresAt: 100_000 };
    expect(needsRefresh(tokens, 30_000)).toBe(false);
    expect(needsRefresh(tokens, 40_000)).toBe(true);
  });

  it('parses stored tokens defensively', () => {
    const tokens = { clientId: 'id', accessToken: 'a', refreshToken: 'r', expiresAt: 5 };
    expect(parseStoredTokens(JSON.stringify(tokens))).toEqual(tokens);
    expect(parseStoredTokens('{"clientId":"id"}')).toBeNull();
    expect(parseStoredTokens('kaputt')).toBeNull();
    expect(parseStoredTokens(null)).toBeNull();
  });
});

describe('parseRedirect', () => {
  it('recognizes code, error and nothing', () => {
    expect(parseRedirect('?code=abc&state=s1')).toEqual({ kind: 'code', code: 'abc', state: 's1' });
    expect(parseRedirect('?error=access_denied&state=s1')).toEqual({
      kind: 'error',
      error: 'access_denied',
      state: 's1',
    });
    expect(parseRedirect('')).toEqual({ kind: 'none' });
  });
});
