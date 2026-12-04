/**
 * Hash-based routes, so the static GitHub Pages build needs no server-side rewrites:
 *   #/                  recipe list
 *   #/rezept/<id>       recipe detail
 *   #/kochen/<id>       cooking mode
 *   #/bearbeiten/<id>   edit a recipe
 *   #/importieren       new recipe from free text
 *   #/einstellungen     settings
 *   #/prototyp          phase 1 prototype panels
 */
export type Route =
  | { name: 'list' }
  | { name: 'recipe'; id: string }
  | { name: 'cooking'; id: string }
  | { name: 'edit'; id: string }
  | { name: 'import' }
  | { name: 'settings' }
  | { name: 'prototype' };

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '');
  const [first, second] = path.split('/');
  if (first === 'rezept' && second) return { name: 'recipe', id: decodeURIComponent(second) };
  if (first === 'kochen' && second) return { name: 'cooking', id: decodeURIComponent(second) };
  if (first === 'bearbeiten' && second) return { name: 'edit', id: decodeURIComponent(second) };
  if (first === 'importieren') return { name: 'import' };
  if (first === 'einstellungen') return { name: 'settings' };
  if (first === 'prototyp') return { name: 'prototype' };
  return { name: 'list' };
}

export function routeHref(route: Route): string {
  switch (route.name) {
    case 'list':
      return '#/';
    case 'recipe':
      return `#/rezept/${encodeURIComponent(route.id)}`;
    case 'cooking':
      return `#/kochen/${encodeURIComponent(route.id)}`;
    case 'edit':
      return `#/bearbeiten/${encodeURIComponent(route.id)}`;
    case 'import':
      return '#/importieren';
    case 'settings':
      return '#/einstellungen';
    case 'prototype':
      return '#/prototyp';
  }
}
