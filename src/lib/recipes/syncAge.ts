/** How old the local recipe cache is. Pure functions, unit-testable. */

/** After this the recipe list asks for a sync. */
export const STALE_AFTER_MS = 24 * 60 * 60_000;

export function isSyncStale(lastSync: number | null, now: number): boolean {
  return lastSync === null || now - lastSync >= STALE_AFTER_MS;
}

/** "gerade eben", "vor 5 Minuten", "vor 3 Stunden", "gestern", "vor 4 Tagen". */
export function formatSyncAge(lastSync: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - lastSync) / 60_000);
  if (minutes < 1) return 'gerade eben';
  if (minutes < 60) return minutes === 1 ? 'vor einer Minute' : `vor ${minutes} Minuten`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? 'vor einer Stunde' : `vor ${hours} Stunden`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'gestern' : `vor ${days} Tagen`;
}
