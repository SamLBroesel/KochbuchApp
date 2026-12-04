import type { Ingredient, Recipe } from '../recipe/types';
import { isExpired, isPaused, remainingMs, type CookingTimer } from '../timer/timer';
import { editDistance } from '../voice/fuzzy';
import { spokenIngredient } from './spoken';

/**
 * Spoken answers to the fixed voice commands that ask something: "Wie viel Mehl?", "Wie lange noch?".
 * Pure functions, unit-testable.
 */

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function words(text: string): string[] {
  return normalize(text)
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 0);
}

/**
 * Spoken and written words match loosely: singular and plural ("Zwiebel"/"Zwiebeln", "Ei"/"Eier")
 * and compounds ("Paprika"/"Paprikapulver", "Pulver"/"Paprikapulver").
 */
function wordsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long.startsWith(short)) return short.length >= 4 || long.length - short.length <= 2;
  if (short.length >= 5 && long.endsWith(short)) return true;
  // Misheard words: Vosk heard "Charlotten" for "Schalotten" (measured).
  const allowed = short.length >= 7 ? 2 : short.length >= 4 ? 1 : 0;
  return allowed > 0 && editDistance(a, b, allowed) <= allowed;
}

/**
 * How well a name fits the spoken query, 0 for no match. Exact words count double, so "Pfeffer"
 * prefers "schwarzer Pfeffer" over "Cayennepfeffer".
 */
export function matchScore(name: string, query: string): number {
  const nameWords = words(name);
  return words(query).reduce((score, word) => {
    if (nameWords.includes(word)) return score + 2;
    return nameWords.some((candidate) => wordsMatch(word, candidate)) ? score + 1 : score;
  }, 0);
}

export interface IngredientMatch {
  ingredient: Ingredient;
  stepIndex: number;
}

/** All uses of the ingredient in the recipe that fit the query best, in step order. */
export function findIngredient(recipe: Recipe, query: string): IngredientMatch[] {
  const scored = recipe.steps.flatMap((step, stepIndex) =>
    step.ingredients.map((ingredient) => ({
      ingredient,
      stepIndex,
      score: matchScore(ingredient.name, query),
    })),
  );
  const best = Math.max(0, ...scored.map((entry) => entry.score));
  if (best === 0) return [];
  return scored
    .filter((entry) => entry.score === best)
    .map(({ ingredient, stepIndex }) => ({ ingredient, stepIndex }));
}

function amountSentence(ingredient: Ingredient): string {
  if (!ingredient.amount) return `${ingredient.name}, ohne feste Menge.`;
  return `${spokenIngredient(ingredient)}.`;
}

/**
 * "300 bis 350 Gramm Schalotten." for the current step; uses in other steps are named with their step,
 * so "Wie viel Butter?" answers every use.
 */
export function ingredientAmountAnswer(recipe: Recipe, query: string, currentStep: number | null): string {
  const matches = findIngredient(recipe, query);
  if (matches.length === 0) return `${capitalizeFirst(query)} kommt in diesem Rezept nicht vor.`;

  const here = matches.filter((match) => match.stepIndex === currentStep);
  if (here.length > 0) return here.map((match) => amountSentence(match.ingredient)).join(' ');

  return matches
    .map((match) => `In Schritt ${match.stepIndex + 1}: ${amountSentence(match.ingredient)}`)
    .join(' ');
}

function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "8 Minuten", "eine Stunde und 20 Minuten", "40 Sekunden". Rounds up so a running timer never says "0". */
export function spokenDuration(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  if (totalSeconds < 60) return totalSeconds === 1 ? 'eine Sekunde' : `${totalSeconds} Sekunden`;
  const totalMinutes = Math.ceil(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const minutePart = minutes === 1 ? 'eine Minute' : `${minutes} Minuten`;
  if (hours === 0) return minutePart;
  const hourPart = hours === 1 ? 'eine Stunde' : `${hours} Stunden`;
  return minutes === 0 ? hourPart : `${hourPart} und ${minutePart}`;
}

/** One sentence per timer, soonest first: "Nudeln: noch 8 Minuten. Rotwein ist fertig." */
export function timersStatusAnswer(timers: readonly CookingTimer[], now: number): string {
  if (timers.length === 0) return 'Es läuft gerade kein Timer.';
  return [...timers]
    .sort((a, b) => a.endsAt - b.endsAt)
    .map((timer) => {
      const left = spokenDuration(remainingMs(timer, now));
      if (isPaused(timer)) return `${timer.name}: angehalten, noch ${left}.`;
      if (!isExpired(timer, now)) return `${timer.name}: noch ${left}.`;
      if (timer.rangeEndsAt !== null && now < timer.rangeEndsAt) return `${timer.name}: bitte prüfen.`;
      return `${timer.name} ist fertig.`;
    })
    .join(' ');
}

/** Timers whose name fits the spoken name best. */
export function findTimers(timers: readonly CookingTimer[], name: string): CookingTimer[] {
  const scored = timers.map((timer) => ({ timer, score: matchScore(timer.name, name) }));
  const best = Math.max(0, ...scored.map((entry) => entry.score));
  return best === 0 ? [] : scored.filter((entry) => entry.score === best).map((entry) => entry.timer);
}

/** "Timer Nudeln läuft, 10 Minuten." */
export function freeTimerConfirmation(name: string, durationMs: number): string {
  return `Timer ${name} läuft, ${spokenDuration(durationMs)}.`;
}
