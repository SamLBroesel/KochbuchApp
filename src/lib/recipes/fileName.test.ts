import { describe, expect, it } from 'vitest';
import { normalizeRecipeFileName, recipeFileName } from './fileName';

describe('recipeFileName', () => {
  it.each([
    ['Omas Apfelkuchen', 'Omas Apfelkuchen.cook'],
    ['Pasta: schnell / einfach?', 'Pasta schnell einfach.cook'],
    [null, 'Neues Rezept.cook'],
    ['   ', 'Neues Rezept.cook'],
  ])('%s → %s', (title, name) => {
    expect(recipeFileName(title)).toBe(name);
  });
});

describe('normalizeRecipeFileName', () => {
  it.each([
    ['Gulasch', 'Gulasch.cook'],
    ['Gulasch.cook', 'Gulasch.cook'],
    [' Gulasch.COOK ', 'Gulasch.cook'],
    ['Gulasch / scharf.cook', 'Gulasch scharf.cook'],
  ])('%s → %s', (input, name) => {
    expect(normalizeRecipeFileName(input)).toBe(name);
  });
});
