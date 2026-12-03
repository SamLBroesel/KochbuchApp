import type { Amount, Ingredient, NumericAmount, Step, TimerSpec } from '../recipe/types';

/**
 * Builds the German text the app reads aloud. Speech synthesis reads symbols unreliably ("–", "EL", "1/2"),
 * so ranges, fractions and units are written out here. Pure functions, unit-testable.
 */

const SPOKEN_FRACTIONS: Readonly<Record<string, string>> = {
  '1/2': 'einhalb',
  '1/3': 'ein Drittel',
  '2/3': 'zwei Drittel',
  '1/4': 'ein Viertel',
  '3/4': 'drei Viertel',
  '1/8': 'ein Achtel',
};

const SPOKEN_UNITS: Readonly<Record<string, string>> = {
  g: 'Gramm',
  kg: 'Kilogramm',
  mg: 'Milligramm',
  ml: 'Milliliter',
  cl: 'Zentiliter',
  dl: 'Deziliter',
  l: 'Liter',
  el: 'Esslöffel',
  tl: 'Teelöffel',
  msp: 'Messerspitze',
  'msp.': 'Messerspitze',
  stk: 'Stück',
  'stk.': 'Stück',
  pck: 'Päckchen',
  'pck.': 'Päckchen',
  min: 'Minuten',
  'min.': 'Minuten',
  std: 'Stunden',
  'std.': 'Stunden',
  h: 'Stunden',
  s: 'Sekunden',
  sek: 'Sekunden',
  'sek.': 'Sekunden',
};

function spokenNumber(text: string): string {
  const trimmed = text.trim();
  return SPOKEN_FRACTIONS[trimmed.replace(/\s+/g, '')] ?? trimmed.replace(/\./g, ',');
}

export function spokenNumericAmount(amount: NumericAmount): string {
  const [first, second] = amount.source.split('-');
  if (second === undefined) return spokenNumber(first ?? amount.source);
  return `${spokenNumber(first ?? '')} bis ${spokenNumber(second)}`;
}

export function spokenAmount(amount: Amount | null): string {
  if (!amount) return '';
  return amount.kind === 'numeric' ? spokenNumericAmount(amount) : amount.text;
}

export function spokenUnit(unit: string): string {
  return SPOKEN_UNITS[unit.trim().toLowerCase()] ?? unit.trim();
}

/** "300 bis 350 Gramm Schalotten", "Salz", "einhalb Teelöffel Zucker, optional". */
export function spokenIngredient(ingredient: Ingredient): string {
  const quantity = [spokenAmount(ingredient.amount), ingredient.unit ? spokenUnit(ingredient.unit) : '']
    .filter(Boolean)
    .join(' ');
  const parts = [quantity ? `${quantity} ${ingredient.name}` : ingredient.name];
  if (ingredient.note) parts.push(ingredient.note);
  if (ingredient.optional) parts.push('optional');
  return parts.join(', ');
}

export function spokenTimerDuration(timer: TimerSpec): string {
  return `${spokenNumericAmount(timer.amount)} ${spokenUnit(timer.unit)}`;
}

/** The step text with markers replaced by spoken words: ingredient names and timer durations. */
export function spokenStepText(step: Step): string {
  return step.segments
    .map((segment) => {
      switch (segment.type) {
        case 'text':
          return segment.text;
        case 'ingredient':
          return step.ingredients[segment.index]?.name ?? '';
        case 'cookware':
          return step.cookware[segment.index]?.name ?? '';
        case 'timer': {
          const timer = step.timers[segment.index];
          return timer ? spokenTimerDuration(timer) : '';
        }
      }
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Full announcement of a step: "Schritt 2 von 6. Schalotten rösten. <text> Tipp: <tip>" */
export function stepAnnouncement(step: Step, stepNumber: number, stepCount: number): string {
  const parts = [`Schritt ${stepNumber} von ${stepCount}.`];
  if (step.title) parts.push(`${step.title}.`);
  parts.push(spokenStepText(step));
  for (const tip of step.tips) parts.push(`Tipp: ${tip}`);
  return parts.join(' ');
}

/** "Du brauchst: 300 bis 350 Gramm Schalotten, …" or a friendly note if the step needs nothing. */
export function stepIngredientsAnnouncement(step: Step): string {
  if (step.ingredients.length === 0) return 'Für diesen Schritt brauchst du keine neuen Zutaten.';
  return `Du brauchst: ${step.ingredients.map(spokenIngredient).join('; ')}.`;
}
