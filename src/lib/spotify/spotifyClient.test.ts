import { describe, expect, it } from 'vitest';
import type { SpotifyTokens } from './auth';
import { SpotifyClient, SpotifySignInError } from './spotifyClient';

const TOKENS: SpotifyTokens = { clientId: 'id', accessToken: 'a1', refreshToken: 'r1', expiresAt: 3_600_000 };

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

function setup(responses: Response[], now = 0) {
  const requests: { url: string; method: string; auth: string; body: string }[] = [];
  const stored: SpotifyTokens[] = [];
  const fetchFn = (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    requests.push({
      url: String(input),
      method: init?.method ?? 'GET',
      auth: headers.Authorization ?? '',
      body: init?.body ? String(init.body) : '',
    });
    const next = responses.shift();
    return next ? Promise.resolve(next) : Promise.reject(new Error('unexpected request'));
  };
  const client = new SpotifyClient(
    TOKENS,
    (tokens) => stored.push(tokens),
    fetchFn as typeof fetch,
    () => now,
  );
  return { client, requests, stored };
}

const PLAYING = { is_playing: true, device: { id: 'echo', volume_percent: 60, supports_volume: true } };

describe('SpotifyClient', () => {
  it('reads the playing device and its volume', async () => {
    const { client, requests } = setup([json(200, PLAYING)]);
    expect(await client.current()).toEqual({ deviceId: 'echo', volume: 60 });
    expect(requests[0]).toMatchObject({ url: 'https://api.spotify.com/v1/me/player', auth: 'Bearer a1' });
  });

  it('treats no device, paused music and fixed volume as nothing playing', async () => {
    const paused = { ...PLAYING, is_playing: false };
    const fixed = { is_playing: true, device: { id: 'tv', volume_percent: null, supports_volume: false } };
    const { client } = setup([json(204), json(200, paused), json(200, fixed)]);
    expect(await client.current()).toBeNull();
    expect(await client.current()).toBeNull();
    expect(await client.current()).toBeNull();
  });

  it('sets the volume on the given device', async () => {
    const { client, requests } = setup([json(204)]);
    await client.set('echo', 14.6);
    expect(requests[0]?.method).toBe('PUT');
    expect(requests[0]?.url).toBe(
      'https://api.spotify.com/v1/me/player/volume?volume_percent=15&device_id=echo',
    );
  });

  it('refreshes an expired token first and stores the new one', async () => {
    const { client, requests, stored } = setup(
      [json(200, { access_token: 'a2', expires_in: 3600 }), json(200, PLAYING)],
      3_590_000,
    );
    await client.current();
    expect(requests[0]?.url).toBe('https://accounts.spotify.com/api/token');
    expect(requests[0]?.body).toContain('refresh_token=r1');
    expect(requests[1]?.auth).toBe('Bearer a2');
    expect(stored[0]).toMatchObject({ accessToken: 'a2', refreshToken: 'r1' });
  });

  it('refreshes once on 401 and retries', async () => {
    const { client, requests } = setup([
      json(401),
      json(200, { access_token: 'a2', refresh_token: 'r2', expires_in: 3600 }),
      json(200, PLAYING),
    ]);
    expect(await client.current()).toEqual({ deviceId: 'echo', volume: 60 });
    expect(requests.map((r) => r.auth)).toEqual(['Bearer a1', '', 'Bearer a2']);
  });

  it('reports a revoked sign-in', async () => {
    const { client } = setup([json(401), json(400, { error: 'invalid_grant' })]);
    await expect(client.current()).rejects.toBeInstanceOf(SpotifySignInError);
  });

  it('explains missing Premium in German', async () => {
    const { client } = setup([json(403, { error: { status: 403, reason: 'PREMIUM_REQUIRED' } })]);
    await expect(client.set('echo', 10)).rejects.toThrow('Premium');
  });
});
