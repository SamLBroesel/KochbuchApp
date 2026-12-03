import { describe, expect, it } from 'vitest';
import { allTags, buildCatalog, filterCatalog } from './catalog';
import type { StoredRecipeFile } from './recipeStore';

function file(id: string, title: string | null, tags: string[], body: string): StoredRecipeFile {
  const header = ['---', title ? `title: ${title}` : '', `tags: [${tags.join(', ')}]`, '---'].join('\n');
  return { id, fileName: `${id}.cook`, modifiedTime: 't', text: `${header}\n\n${body}` };
}

const catalog = buildCatalog([
  file('3', 'Rindergulasch', ['Fleisch', 'Hauptgericht'], '@Rindergulasch{500%g} mit @Paprikapulver{1%EL}.'),
  file('1', 'Apfelstrudel', ['Dessert'], '@Äpfel{4} schälen, @Mehl{250%g}.'),
  file('2', 'Kürbissuppe', ['Suppe', 'vegetarisch', 'hauptgericht'], '@Hokkaido{1} und @Süßkartoffel{1}.'),
  file('4', null, [], 'Kochen.'),
]);

describe('buildCatalog', () => {
  it('sorts by title, German collation, and falls back to the file name', () => {
    expect(catalog.map((entry) => entry.title)).toEqual([
      '4',
      'Apfelstrudel',
      'Kürbissuppe',
      'Rindergulasch',
    ]);
  });

  it('keeps parse warnings per recipe', () => {
    expect(catalog[0]?.warnings.some((warning) => warning.message.includes('Kein Titel'))).toBe(true);
  });
});

describe('allTags', () => {
  it('lists each tag once regardless of case', () => {
    expect(allTags(catalog)).toEqual(['Dessert', 'Fleisch', 'Hauptgericht', 'Suppe', 'vegetarisch']);
  });
});

describe('filterCatalog', () => {
  const titles = (query: string, tags: string[] = []) =>
    filterCatalog(catalog, query, tags).map((entry) => entry.title);

  it('returns everything without filters', () => {
    expect(titles('')).toHaveLength(4);
  });

  it('matches title and ingredients, ignoring case and umlauts', () => {
    expect(titles('gulasch')).toEqual(['Rindergulasch']);
    expect(titles('paprika')).toEqual(['Rindergulasch']);
    expect(titles('apfel')).toEqual(['Apfelstrudel']);
    expect(titles('kurbis')).toEqual(['Kürbissuppe']);
    expect(titles('susskartoffel')).toEqual(['Kürbissuppe']);
  });

  it('requires all words', () => {
    expect(titles('mehl apfel')).toEqual(['Apfelstrudel']);
    expect(titles('mehl paprika')).toEqual([]);
  });

  it('requires all selected tags, case-insensitive', () => {
    expect(titles('', ['Hauptgericht'])).toEqual(['Kürbissuppe', 'Rindergulasch']);
    expect(titles('', ['Hauptgericht', 'Suppe'])).toEqual(['Kürbissuppe']);
    expect(titles('suppe', ['Fleisch'])).toEqual([]);
  });
});
