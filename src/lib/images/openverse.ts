/**
 * Picture search without an API key: Openverse (openverse.org) indexes openly licensed pictures from
 * Wikimedia Commons, Flickr and others. Its API and most of the image hosts allow the browser to download,
 * so a hit can be saved into Drive. Anonymous use is rate-limited, which is plenty for an occasional search.
 */

const API = 'https://api.openverse.org/v1/images/';

export interface ImageHit {
  id: string;
  title: string;
  /** Small preview from Openverse, always downloadable; fallback if the original refuses. */
  thumbnail: string;
  /** The original picture at its source. */
  url: string;
  /** Page of the picture at its source, for the license details. */
  landingUrl: string;
  creator: string;
  license: string;
}

export function openverseSearchUrl(query: string, pageSize = 20): string {
  const params = new URLSearchParams({ q: query, page_size: String(pageSize), mature: 'false' });
  return `${API}?${params.toString()}`;
}

interface OpenverseResult {
  id?: unknown;
  title?: unknown;
  url?: unknown;
  thumbnail?: unknown;
  foreign_landing_url?: unknown;
  creator?: unknown;
  license?: unknown;
  license_version?: unknown;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export function parseOpenverse(json: unknown): ImageHit[] {
  const results = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  return (results as OpenverseResult[])
    .map((result) => ({
      id: text(result.id),
      title: text(result.title),
      thumbnail: text(result.thumbnail),
      url: text(result.url),
      landingUrl: text(result.foreign_landing_url),
      creator: text(result.creator),
      license: [text(result.license).toUpperCase(), text(result.license_version)].filter(Boolean).join(' '),
    }))
    .filter((hit) => hit.id && hit.url && hit.thumbnail);
}

export async function searchOpenverse(
  query: string,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Promise<ImageHit[]> {
  let response: Response;
  try {
    response = await fetchFn(openverseSearchUrl(query));
  } catch (error) {
    throw new Error('Die Bildersuche ist nicht erreichbar. Besteht eine Internetverbindung?', {
      cause: error,
    });
  }
  if (response.status === 429) throw new Error('Zu viele Suchanfragen. Bitte in einer Minute noch einmal.');
  if (!response.ok) throw new Error(`Die Bildersuche antwortet mit Fehler ${response.status}.`);
  return parseOpenverse(await response.json());
}
