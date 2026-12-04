import { parseRecipe } from '../recipe/parser';
import type { ParseWarning, Recipe } from '../recipe/types';
import type { StoredRecipeFile } from './recipeStore';

/** A cached recipe file together with its parsed content, as the list and detail views use it. */
export interface CatalogEntry {
  id: string;
  fileName: string;
  /** Drive modifiedTime of the cached version; editing checks it before overwriting. */
  modifiedTime: string;
  /** The .cook source, for editing. */
  text: string;
  title: string;
  recipe: Recipe;
  warnings: ParseWarning[];
}

const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

export function buildCatalog(files: StoredRecipeFile[]): CatalogEntry[] {
  return files
    .map((file) => {
      const { recipe, warnings } = parseRecipe(file.text);
      const title = recipe.metadata.title ?? file.fileName.replace(/\.cook$/i, '');
      return {
        id: file.id,
        fileName: file.fileName,
        modifiedTime: file.modifiedTime,
        text: file.text,
        title,
        recipe,
        warnings,
      };
    })
    .sort((a, b) => collator.compare(a.title, b.title));
}

/** All tags in the catalog, sorted, each once; if spellings differ in case, the capitalized one wins. */
export function allTags(entries: CatalogEntry[]): string[] {
  const tags = new Map<string, string>();
  const isCapitalized = (tag: string) => tag[0] !== undefined && tag[0] !== tag[0].toLowerCase();
  for (const entry of entries) {
    for (const tag of entry.recipe.metadata.tags) {
      const key = tag.toLowerCase();
      const known = tags.get(key);
      if (known === undefined || (!isCapitalized(known) && isCapitalized(tag))) tags.set(key, tag);
    }
  }
  return [...tags.values()].sort(collator.compare);
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss');
}

/**
 * Filters by free text (matches title or any ingredient, case- and umlaut-insensitive, all words must match)
 * and by tags (recipe must carry every selected tag).
 */
export function filterCatalog(
  entries: CatalogEntry[],
  query: string,
  selectedTags: string[],
): CatalogEntry[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const tags = selectedTags.map((tag) => tag.toLowerCase());

  return entries.filter((entry) => {
    const entryTags = entry.recipe.metadata.tags.map((tag) => tag.toLowerCase());
    if (!tags.every((tag) => entryTags.includes(tag))) return false;
    if (words.length === 0) return true;
    const haystack = normalize(
      [entry.title, ...entry.recipe.ingredients.map((ingredient) => ingredient.name)].join(' '),
    );
    return words.every((word) => haystack.includes(word));
  });
}
