import { describe, expect, it } from 'vitest';
import GULASCH from '../../../docs/beispiele/Rindergulasch.cook?raw';
import { parseRecipe } from '../recipe/parser';
import { startTimer } from '../timer/timer';
import {
  findTimers,
  freeTimerConfirmation,
  ingredientAmountAnswer,
  matchScore,
  spokenDuration,
  timersStatusAnswer,
} from './voiceAnswers';

const recipe = parseRecipe(GULASCH).recipe;
const MINUTE = 60_000;

describe('matchScore', () => {
  it.each([
    ['Zwiebeln', 'zwiebel'],
    ['Eier', 'ei'],
    ['Paprikapulver', 'paprika'],
    ['Paprikapulver', 'pulver'],
    ['Möhren', 'mohren'],
    ['Weißwein', 'weisswein'],
    // Real Vosk output for "Schalotten".
    ['Schalotten', 'charlotten'],
  ])('"%s" matches "%s"', (name, query) => {
    expect(matchScore(name, query)).toBeGreaterThan(0);
  });

  it.each([
    ['Weißwein', 'ei'],
    ['Mehl', 'milch'],
    ['Eigelb', 'ei'],
    ['Salz', 'saft'],
    ['Zucker', 'butter'],
  ])('"%s" does not match "%s"', (name, query) => {
    expect(matchScore(name, query)).toBe(0);
  });
});

describe('ingredientAmountAnswer', () => {
  it('answers for the current step', () => {
    expect(ingredientAmountAnswer(recipe, 'schalotten', 1)).toBe('300 bis 350 Gramm Schalotten.');
  });

  it('names the step when the ingredient belongs to another step', () => {
    expect(ingredientAmountAnswer(recipe, 'schalotte', 0)).toBe(
      'In Schritt 2: 300 bis 350 Gramm Schalotten.',
    );
  });

  it('prefers the exact word over a compound', () => {
    expect(ingredientAmountAnswer(recipe, 'pfeffer', null)).toMatch(
      /^In Schritt \d: schwarzer Pfeffer, ohne feste Menge\.$/,
    );
  });

  it('says so when the recipe has no such ingredient', () => {
    expect(ingredientAmountAnswer(recipe, 'mehl', 1)).toBe('Mehl kommt in diesem Rezept nicht vor.');
  });
});

describe('spokenDuration', () => {
  it.each([
    [40_000, '40 Sekunden'],
    [1_000, 'eine Sekunde'],
    [60_000, 'eine Minute'],
    [7 * MINUTE + 1, '8 Minuten'],
    [80 * MINUTE, 'eine Stunde und 20 Minuten'],
    [120 * MINUTE, '2 Stunden'],
  ])('%d ms → %s', (ms, text) => {
    expect(spokenDuration(ms)).toBe(text);
  });
});

describe('timer answers', () => {
  const now = 1_000_000;
  const nudeln = startTimer({ id: 'a', name: 'Nudeln', durationMs: 8 * MINUTE, now });
  const rotwein = startTimer({ id: 'b', name: 'Rotwein', durationMs: MINUTE, now: now - 2 * MINUTE });
  const schmoren = startTimer({
    id: 'c',
    name: 'Schmoren',
    durationMs: MINUTE,
    maxDurationMs: 10 * MINUTE,
    now: now - 2 * MINUTE,
  });

  it('reads all timers, soonest first', () => {
    expect(timersStatusAnswer([nudeln, rotwein, schmoren], now)).toBe(
      'Rotwein ist fertig. Schmoren: bitte prüfen. Nudeln: noch 8 Minuten.',
    );
    expect(timersStatusAnswer([], now)).toBe('Es läuft gerade kein Timer.');
    expect(timersStatusAnswer([{ ...nudeln, pausedAt: now }], now + 60 * 60_000)).toBe(
      'Nudeln: angehalten, noch 8 Minuten.',
    );
  });

  it('finds timers by spoken name', () => {
    expect(findTimers([nudeln, rotwein], 'nudel')).toEqual([nudeln]);
    expect(findTimers([nudeln, rotwein], 'braten')).toEqual([]);
  });

  it('confirms a free timer', () => {
    expect(freeTimerConfirmation('Nudeln', 10 * MINUTE)).toBe('Timer Nudeln läuft, 10 Minuten.');
  });
});
