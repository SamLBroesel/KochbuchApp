/**
 * Decides whether text recognized by Vosk contains the wake phrase "Hey Koch".
 *
 * Vosk runs with its full German vocabulary, not with a grammar: a grammar limited to "hey koch" force-fits
 * every utterance onto those words with confidence 1.0 (measured: "Ich koche heute Gulasch" → "hey koch hey
 * koch"). Free recognition keeps "kocht", "koche" and "koch" apart, but renders "hey" inconsistently
 * (measured: "harry"), so several spellings of the first word are accepted.
 * Pure logic, no browser API, so it is unit-testable.
 */

export const WAKE_PHRASE = 'hey koch';

const WAKE_WORD = 'koch';
// Measured renderings of "hey": "harry" (real voice), "herr" and "herr die" (Windows voice Hedda).
const GREETING_VARIANTS: ReadonlySet<string> = new Set([
  'hey',
  'hei',
  'hay',
  'he',
  'hee',
  'ey',
  'eh',
  'harry',
  'heh',
  'herr',
  'her',
]);
/** Vosk sometimes inserts a short word between greeting and "koch" ("herr die koch"). */
const MAX_INSERTED_WORD_LENGTH = 3;

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 0);
}

function isWakeAt(tokens: readonly string[], index: number): boolean {
  if (tokens[index] !== WAKE_WORD) return false;
  if (GREETING_VARIANTS.has(tokens[index - 1] ?? '')) return true;
  const inserted = tokens[index - 1] ?? '';
  return (
    inserted.length > 0 &&
    inserted.length <= MAX_INSERTED_WORD_LENGTH &&
    GREETING_VARIANTS.has(tokens[index - 2] ?? '')
  );
}

export function containsWakePhrase(text: string): boolean {
  const tokens = words(text);
  return tokens.some((_, index) => isWakeAt(tokens, index));
}

/**
 * The words after the last wake phrase ("hey koch weiter" → "weiter"), "" if nothing follows,
 * or null if the text has no wake phrase.
 */
export function textAfterWakePhrase(text: string): string | null {
  const tokens = words(text);
  for (let index = tokens.length - 1; index >= 1; index--) {
    if (isWakeAt(tokens, index)) return tokens.slice(index + 1).join(' ');
  }
  return null;
}
