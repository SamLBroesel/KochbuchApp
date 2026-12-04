import { describe, expect, it } from 'vitest';
import { openverseSearchUrl, parseOpenverse, searchOpenverse } from './openverse';

const RESPONSE = {
  result_count: 2,
  results: [
    {
      id: 'abc',
      title: 'Gulasch',
      url: 'https://upload.wikimedia.org/wikipedia/commons/4/49/Gulasch.jpg',
      thumbnail: 'https://api.openverse.org/v1/images/abc/thumb/',
      foreign_landing_url: 'https://commons.wikimedia.org/w/index.php?curid=504621',
      creator: 'Kobako',
      license: 'by-sa',
      license_version: '2.5',
    },
    { id: 'broken', title: 'ohne Adresse' },
  ],
};

describe('openverse', () => {
  it('builds the search URL', () => {
    const url = new URL(openverseSearchUrl('Rindergulasch'));
    expect(url.origin + url.pathname).toBe('https://api.openverse.org/v1/images/');
    expect(url.searchParams.get('q')).toBe('Rindergulasch');
    expect(url.searchParams.get('mature')).toBe('false');
  });

  it('parses hits and drops incomplete ones', () => {
    expect(parseOpenverse(RESPONSE)).toEqual([
      {
        id: 'abc',
        title: 'Gulasch',
        url: 'https://upload.wikimedia.org/wikipedia/commons/4/49/Gulasch.jpg',
        thumbnail: 'https://api.openverse.org/v1/images/abc/thumb/',
        landingUrl: 'https://commons.wikimedia.org/w/index.php?curid=504621',
        creator: 'Kobako',
        license: 'BY-SA 2.5',
      },
    ]);
    expect(parseOpenverse(null)).toEqual([]);
    expect(parseOpenverse({ results: 'kaputt' })).toEqual([]);
  });

  it('explains failures in German', async () => {
    const offline = () => Promise.reject(new TypeError('Failed to fetch'));
    await expect(searchOpenverse('x', offline as typeof fetch)).rejects.toThrow('Internetverbindung');
    const limited = () => Promise.resolve(new Response('', { status: 429 }));
    await expect(searchOpenverse('x', limited as typeof fetch)).rejects.toThrow('Zu viele');
    const ok = () => Promise.resolve(new Response(JSON.stringify(RESPONSE), { status: 200 }));
    expect(await searchOpenverse('x', ok as typeof fetch)).toHaveLength(1);
  });
});
