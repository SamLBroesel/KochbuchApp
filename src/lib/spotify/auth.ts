/**
 * Spotify sign-in with Authorization Code + PKCE: works from the browser alone, without a server and
 * without a client secret. The client ID is public. Tokens stay in localStorage on this device.
 */

export const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
export const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
/** Read which device plays at what volume, and change the volume. Nothing else. */
export const SPOTIFY_SCOPES = ['user-read-playback-state', 'user-modify-playback-state'];

export interface SpotifyTokens {
  clientId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

/** Access tokens this close to expiry are refreshed first. */
const REFRESH_MARGIN_MS = 60_000;

export function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A random string from the PKCE alphabet (43–128 characters allowed). */
export function createVerifier(
  random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>,
  length = 64,
): string {
  return base64Url(random(new Uint8Array(length))).slice(0, 128);
}

export async function challengeFor(verifier: string, crypto: SubtleCrypto): Promise<string> {
  const digest = await crypto.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

export function authorizeUrl(options: {
  clientId: string;
  redirectUri: string;
  challenge: string;
  state: string;
}): string {
  const params = new URLSearchParams({
    client_id: options.clientId,
    response_type: 'code',
    redirect_uri: options.redirectUri,
    code_challenge_method: 'S256',
    code_challenge: options.challenge,
    state: options.state,
    scope: SPOTIFY_SCOPES.join(' '),
  });
  return `${SPOTIFY_AUTHORIZE_URL}?${params.toString()}`;
}

export function codeExchangeBody(options: {
  clientId: string;
  code: string;
  redirectUri: string;
  verifier: string;
}): URLSearchParams {
  return new URLSearchParams({
    grant_type: 'authorization_code',
    code: options.code,
    redirect_uri: options.redirectUri,
    client_id: options.clientId,
    code_verifier: options.verifier,
  });
}

export function refreshBody(tokens: SpotifyTokens): URLSearchParams {
  return new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: tokens.refreshToken,
    client_id: tokens.clientId,
  });
}

/** Builds stored tokens from a token response. A refresh may omit the refresh token: keep the old one. */
export function tokensFromResponse(
  json: unknown,
  clientId: string,
  now: number,
  previousRefreshToken = '',
): SpotifyTokens {
  const value = (json ?? {}) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (typeof value.access_token !== 'string' || !value.access_token) {
    throw new Error('Spotify hat keinen Zugangsschlüssel geliefert.');
  }
  const refreshToken = typeof value.refresh_token === 'string' ? value.refresh_token : previousRefreshToken;
  if (!refreshToken) throw new Error('Spotify hat keinen Erneuerungsschlüssel geliefert.');
  const expiresIn = typeof value.expires_in === 'number' ? value.expires_in : 3600;
  return { clientId, accessToken: value.access_token, refreshToken, expiresAt: now + expiresIn * 1000 };
}

export function needsRefresh(tokens: SpotifyTokens, now: number): boolean {
  return tokens.expiresAt - REFRESH_MARGIN_MS <= now;
}

export function parseStoredTokens(json: string | null): SpotifyTokens | null {
  if (!json) return null;
  try {
    const value = JSON.parse(json) as Partial<SpotifyTokens>;
    const strings = [value.clientId, value.accessToken, value.refreshToken];
    if (strings.some((item) => typeof item !== 'string' || !item)) return null;
    if (typeof value.expiresAt !== 'number') return null;
    return value as SpotifyTokens;
  } catch {
    return null;
  }
}

/** What Spotify sends back to the redirect URI: a code, or an error such as "access_denied". */
export type RedirectResult =
  | { kind: 'none' }
  | { kind: 'code'; code: string; state: string }
  | { kind: 'error'; error: string; state: string };

export function parseRedirect(search: string): RedirectResult {
  const params = new URLSearchParams(search);
  const state = params.get('state') ?? '';
  const code = params.get('code');
  const error = params.get('error');
  if (code) return { kind: 'code', code, state };
  if (error) return { kind: 'error', error, state };
  return { kind: 'none' };
}
