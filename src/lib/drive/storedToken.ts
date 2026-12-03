/**
 * The Google access token is kept locally with its expiry, so a reload within its lifetime (one hour) can sync
 * in the background: a fresh token needs the sign-in popup, and browsers block popups without a tap.
 * The token only grants read access to Drive and expires by itself; it never leaves the device.
 */

export interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

/** Tokens this close to expiry are not used any more; a sync must not fail halfway. */
export const TOKEN_SAFETY_MARGIN_MS = 2 * 60_000;

export function serializeToken(token: StoredToken): string {
  return JSON.stringify(token);
}

/** The stored token if it is well-formed and still valid for a while, else null. */
export function parseStoredToken(json: string | null, now: number): StoredToken | null {
  if (!json) return null;
  try {
    const value = JSON.parse(json) as Partial<StoredToken>;
    if (typeof value.accessToken !== 'string' || value.accessToken.length === 0) return null;
    if (typeof value.expiresAt !== 'number' || value.expiresAt - TOKEN_SAFETY_MARGIN_MS <= now) return null;
    return { accessToken: value.accessToken, expiresAt: value.expiresAt };
  } catch {
    return null;
  }
}
