import { needsRefresh, refreshBody, SPOTIFY_TOKEN_URL, tokensFromResponse, type SpotifyTokens } from './auth';
import type { PlaybackVolume, VolumeControl } from './ducking';

const API = 'https://api.spotify.com/v1';

/** Spotify rejected the sign-in for good (revoked, client ID changed): the user has to connect again. */
export class SpotifySignInError extends Error {}

interface PlayerResponse {
  is_playing?: boolean;
  device?: { id?: string | null; volume_percent?: number | null; supports_volume?: boolean };
}

/**
 * Reads and sets the volume of the device Spotify plays on (Echo, Connect speaker, phone …).
 * Refreshes the access token when needed and hands new tokens to `onTokens` for storage.
 */
export class SpotifyClient implements VolumeControl {
  constructor(
    private tokens: SpotifyTokens,
    private readonly onTokens: (tokens: SpotifyTokens) => void,
    private readonly fetchFn: typeof fetch = (...args) => fetch(...args),
    private readonly now: () => number = Date.now,
  ) {}

  async current(): Promise<PlaybackVolume | null> {
    const response = await this.request(`${API}/me/player`, { method: 'GET' });
    // 204: no active device.
    if (response.status === 204) return null;
    const player = (await response.json()) as PlayerResponse;
    const device = player.device;
    if (!player.is_playing || !device?.id || device.supports_volume === false) return null;
    if (typeof device.volume_percent !== 'number') return null;
    return { deviceId: device.id, volume: device.volume_percent };
  }

  async set(deviceId: string, volume: number): Promise<void> {
    const params = new URLSearchParams({
      volume_percent: String(Math.max(0, Math.min(100, Math.round(volume)))),
      device_id: deviceId,
    });
    await this.request(`${API}/me/player/volume?${params.toString()}`, { method: 'PUT' });
  }

  private async request(url: string, init: RequestInit, retried = false): Promise<Response> {
    if (needsRefresh(this.tokens, this.now())) await this.refresh();
    const response = await this.fetchFn(url, {
      ...init,
      headers: { Authorization: `Bearer ${this.tokens.accessToken}` },
    });
    if (response.status === 401 && !retried) {
      await this.refresh();
      return this.request(url, init, true);
    }
    if (!response.ok) throw new Error(await describeFailure(response));
    return response;
  }

  private async refresh(): Promise<void> {
    const response = await this.fetchFn(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: refreshBody(this.tokens),
    });
    const json: unknown = await response.json().catch(() => null);
    if (response.status === 400 || response.status === 401) {
      throw new SpotifySignInError('Die Spotify-Anmeldung ist abgelaufen. Bitte neu verbinden.');
    }
    if (!response.ok) throw new Error(`Spotify-Anmeldung fehlgeschlagen (${response.status}).`);
    this.tokens = tokensFromResponse(json, this.tokens.clientId, this.now(), this.tokens.refreshToken);
    this.onTokens(this.tokens);
  }
}

async function describeFailure(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: { reason?: string } } | null;
  const reason = body?.error?.reason ?? '';
  if (response.status === 403 && reason === 'PREMIUM_REQUIRED') {
    return 'Für die Lautstärkeregelung braucht Spotify ein Premium-Konto.';
  }
  if (response.status === 403) {
    return 'Spotify erlaubt die Lautstärkeregelung auf diesem Gerät nicht.';
  }
  if (response.status === 404) return 'Spotify findet kein aktives Abspielgerät.';
  if (response.status === 429) return 'Spotify bremst gerade zu viele Anfragen.';
  return `Spotify antwortet mit Fehler ${response.status}.`;
}
