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
]);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 0);
}

export function containsWakePhrase(text: string): boolean {
  const tokens = words(text);
  for (let index = 1; index < tokens.length; index++) {
    if (tokens[index] === WAKE_WORD && GREETING_VARIANTS.has(tokens[index - 1] ?? '')) {
      return true;
    }
  }
  return false;
}
