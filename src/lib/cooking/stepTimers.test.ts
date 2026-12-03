import GULASCH from '../../../docs/beispiele/Rindergulasch.cook?raw';
import { describe, expect, it } from 'vitest';
import { parseRecipe } from '../recipe/parser';
import {
  offerableTimerIndices,
  startStepTimer,
  stepTimerName,
  timerOfferQuestion,
  timerSourceKey,
} from './stepTimers';

const { recipe } = parseRecipe(GULASCH);
const schalotten = recipe.steps[1]!; // two timers: Schalotten 10-15 min, Tomatenmark 1-2 min
const schmoren = recipe.steps[4]!; // Schmoren 2-2.5 h

describe('timer names and offer', () => {
  it('uses the timer name, else the step title', () => {
    expect(stepTimerName(schalotten.timers[0]!, schalotten)).toBe('Schalotten');
    const { recipe: unnamed } = parseRecipe('---\ntitle: A\n---\n\n= Ruhen\n~{5%Minuten} ruhen lassen.');
    const step = unnamed.steps[0]!;
    expect(stepTimerName(step.timers[0]!, step)).toBe('Ruhen');
  });

  it('asks in spoken form', () => {
    expect(timerOfferQuestion(schalotten.timers[0]!, schalotten)).toBe(
      'Timer für Schalotten, 10 bis 15 Minuten, starten?',
    );
    expect(timerOfferQuestion(schmoren.timers[0]!, schmoren)).toBe(
      'Timer für Schmoren, 2 bis 2,5 Stunden, starten?',
    );
  });
});

describe('startStepTimer', () => {
  it('runs to the lower bound and links timer, recipe and step', () => {
    const timer = startStepTimer(schmoren.timers[0]!, schmoren, {
      id: 't1',
      now: 1_000,
      recipeId: 'r1',
      recipeTitle: 'Rindergulasch',
      stepIndex: 4,
      timerIndex: 0,
    });
    expect(timer).toMatchObject({
      name: 'Schmoren',
      recipeId: 'r1',
      recipeTitle: 'Rindergulasch',
      stepIndex: 4,
      sourceKey: 'r1:4:0',
      endsAt: 1_000 + 2 * 3_600_000,
      rangeEndsAt: 1_000 + 2.5 * 3_600_000,
    });
  });
});

describe('offerableTimerIndices', () => {
  const context = { id: 't', now: 0, recipeId: 'r1', recipeTitle: 'G', stepIndex: 1 };

  it('offers all timers of a fresh step', () => {
    expect(offerableTimerIndices(schalotten, 'r1', 1, [], new Set())).toEqual([0, 1]);
  });

  it('skips started and declined timers', () => {
    const started = startStepTimer(schalotten.timers[0]!, schalotten, { ...context, timerIndex: 0 });
    expect(offerableTimerIndices(schalotten, 'r1', 1, [started], new Set())).toEqual([1]);
    expect(
      offerableTimerIndices(schalotten, 'r1', 1, [started], new Set([timerSourceKey('r1', 1, 1)])),
    ).toEqual([]);
  });

  it('does not mix up the same step of another recipe', () => {
    const other = startStepTimer(schalotten.timers[0]!, schalotten, {
      ...context,
      recipeId: 'r2',
      timerIndex: 0,
    });
    expect(offerableTimerIndices(schalotten, 'r1', 1, [other], new Set())).toEqual([0, 1]);
  });
});
