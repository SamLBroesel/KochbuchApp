/**
 * Recognizes fixed voice commands from recognized text without any browser API, so it is unit-testable.
 * Phase 1 covers navigation, stop and yes/no; the full command list from docs/konzept.md follows in phase 3.
 */
export type VoiceCommandKind = 'next' | 'previous' | 'repeat' | 'stop' | 'yes' | 'no';

export interface VoiceCommand {
  kind: VoiceCommandKind;
}

// "mal" is a filler word, so "noch mal" arrives here as "noch".
const FILLER_WORDS = new Set([
  'äh',
  'ähm',
  'öhm',
  'hm',
  'hmm',
  'bitte',
  'mal',
  'jetzt',
  'doch',
  'ok',
  'okay',
  'dann',
  'hey',
  'koch',
]);

const PHRASES: ReadonlyArray<{ kind: VoiceCommandKind; phrases: readonly string[] }> = [
  { kind: 'next', phrases: ['weiter', 'nächster schritt', 'nächster', 'nächste', 'vorwärts', 'mach weiter'] },
  { kind: 'previous', phrases: ['zurück', 'vorheriger schritt', 'vorheriger', 'ein schritt zurück'] },
  { kind: 'repeat', phrases: ['wiederholen', 'wiederhole', 'nochmal', 'noch', 'noch einmal'] },
  { kind: 'stop', phrases: ['stopp', 'stop', 'pause', 'halt', 'ruhe'] },
  { kind: 'yes', phrases: ['ja', 'jawohl', 'genau', 'gerne', 'starten', 'start'] },
  { kind: 'no', phrases: ['nein', 'nee', 'überspringen', 'kein timer'] },
];

export function normalizeUtterance(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?;:"„“”()-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0 && !FILLER_WORDS.has(word))
    .join(' ');
}

export function recognizeCommand(text: string): VoiceCommand | null {
  const normalized = normalizeUtterance(text);
  if (normalized.length === 0) {
    return null;
  }
  const match = PHRASES.find(({ phrases }) => phrases.includes(normalized));
  return match ? { kind: match.kind } : null;
}
