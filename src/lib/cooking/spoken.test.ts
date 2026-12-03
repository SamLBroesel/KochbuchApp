import GULASCH from '../../../docs/beispiele/Rindergulasch.cook?raw';
import { describe, expect, it } from 'vitest';
import { parseAmount } from '../recipe/amount';
import { parseRecipe } from '../recipe/parser';
import {
  spokenAmount,
  spokenIngredient,
  spokenStepText,
  spokenUnit,
  stepAnnouncement,
  stepIngredientsAnnouncement,
} from './spoken';

const { recipe } = parseRecipe(GULASCH);
const step = (index: number) => recipe.steps[index]!;

describe('spokenAmount', () => {
  it.each([
    ['500', '500'],
    ['2.5', '2,5'],
    ['1/2', 'einhalb'],
    ['3/4', 'drei Viertel'],
    ['300-350', '300 bis 350'],
    ['2-2.5', '2 bis 2,5'],
    ['1/2-1', 'einhalb bis 1'],
    ['etwas', 'etwas'],
  ])('%s → %s', (text, expected) => {
    expect(spokenAmount(parseAmount(text))).toBe(expected);
  });
});

describe('spokenUnit', () => {
  it.each([
    ['g', 'Gramm'],
    ['EL', 'Esslöffel'],
    ['TL', 'Teelöffel'],
    ['ml', 'Milliliter'],
    ['Messerspitze', 'Messerspitze'],
    ['Bund', 'Bund'],
  ])('%s → %s', (unit, expected) => {
    expect(spokenUnit(unit)).toBe(expected);
  });
});

describe('spokenIngredient', () => {
  it('writes out amount, unit, note and optional marker', () => {
    const [, butterschmalz, schalotten] = recipe.ingredients;
    expect(spokenIngredient(schalotten!)).toBe('300 bis 350 Gramm Schalotten');
    expect(spokenIngredient(butterschmalz!)).toBe('1 bis 2 Esslöffel Butterschmalz, oder Öl');
    const zucker = recipe.ingredients.find((item) => item.name === 'Zucker')!;
    expect(spokenIngredient(zucker)).toBe('einhalb Teelöffel Zucker, optional');
    const salz = recipe.ingredients.find((item) => item.name === 'Salz')!;
    expect(spokenIngredient(salz)).toBe('Salz');
  });
});

describe('spokenStepText', () => {
  it('replaces markers with names and spoken timer durations', () => {
    expect(spokenStepText(step(4))).toBe(
      'Mit Deckel auf kleiner Hitze 2 bis 2,5 Stunden sanft köcheln lassen, bis das Fleisch weich ist. ' +
        'Gelegentlich umrühren und bei Bedarf etwas Brühe nachgießen.',
    );
  });
});

describe('stepAnnouncement', () => {
  it('starts with progress and title and ends with the step tips', () => {
    const text = stepAnnouncement(step(1), 2, 6);
    expect(text).toMatch(/^Schritt 2 von 6\. Schalotten rösten\. Schalotten fein würfeln/);
    expect(text).toContain('10 bis 15 Minuten goldbraun braten');
    expect(text).toMatch(/Tipp: Der Zucker unterstützt die Karamellisierung .*\.$/);
  });

  it('omits the title if the step has none', () => {
    const { recipe: untitled } = parseRecipe('---\ntitle: A\n---\n\nWasser kochen.');
    expect(stepAnnouncement(untitled.steps[0]!, 1, 1)).toBe('Schritt 1 von 1. Wasser kochen.');
  });
});

describe('stepIngredientsAnnouncement', () => {
  it('lists the ingredients of the step', () => {
    expect(stepIngredientsAnnouncement(step(0))).toBe(
      'Du brauchst: 500 Gramm Rindergulasch; 1 bis 2 Esslöffel Butterschmalz, oder Öl.',
    );
  });

  it('says so if the step needs no ingredients', () => {
    expect(stepIngredientsAnnouncement(step(4))).toContain('keine neuen Zutaten');
  });
});
