import { describe, expect, it } from 'vitest';
import { parseRoute, routeHref, type Route } from './routes';

describe('parseRoute', () => {
  it.each<[string, Route]>([
    ['', { name: 'list' }],
    ['#/', { name: 'list' }],
    ['#/unbekannt', { name: 'list' }],
    ['#/rezept/abc123', { name: 'recipe', id: 'abc123' }],
    ['#/rezept/', { name: 'list' }],
    ['#/kochen/abc123', { name: 'cooking', id: 'abc123' }],
    ['#/bearbeiten/abc123', { name: 'edit', id: 'abc123' }],
    ['#/importieren', { name: 'import' }],
    ['#/einstellungen', { name: 'settings' }],
    ['#/prototyp', { name: 'prototype' }],
    ['#/prototyp/', { name: 'prototype' }],
  ])('%s', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });

  it('round-trips ids with special characters', () => {
    const route: Route = { name: 'recipe', id: 'a/b c' };
    expect(parseRoute(routeHref(route))).toEqual(route);
  });
});
