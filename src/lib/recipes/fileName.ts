import { RECIPE_FILE_EXTENSION } from './sync';

/** "Omas Apfelkuchen.cook" from the title; characters Drive or file systems dislike are dropped. */
export function recipeFileName(title: string | null): string {
  const base = (title ?? '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .trim();
  return `${base || 'Neues Rezept'}${RECIPE_FILE_EXTENSION}`;
}

/** A file name as typed by the user, cleaned up and with exactly one ".cook" at the end. */
export function normalizeRecipeFileName(input: string): string {
  return recipeFileName(input.trim().replace(/\.cook$/i, ''));
}
