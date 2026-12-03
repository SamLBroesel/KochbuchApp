import { describe, expect, it } from 'vitest';
import { normalizeUtterance, recognizeCommand } from './commands';

describe('normalizeUtterance', () => {
  it('lowercases and strips punctuation and filler words', () => {
    expect(normalizeUtterance('Äh, Weiter bitte!')).toBe('weiter');
    expect(normalizeUtterance('  Hey Koch   nächster  Schritt. ')).toBe('nächster schritt');
  });
});

describe('recognizeCommand', () => {
  it.each([
    ['Weiter', 'next'],
    ['nächster Schritt', 'next'],
    ['äh weiter', 'next'],
    ['Weiter bitte.', 'next'],
    ['zurück', 'previous'],
    ['Noch mal', 'repeat'],
    ['wiederholen', 'repeat'],
    ['Stopp!', 'stop'],
    ['Pause', 'stop'],
    ['ja', 'yes'],
    ['Ja, bitte', 'yes'],
    ['nein', 'no'],
  ])('"%s" → %s', (text, kind) => {
    expect(recognizeCommand(text)).toEqual({ kind });
  });

  it('returns null for free questions, which go to the language model', () => {
    expect(recognizeCommand('Was nehme ich statt Buttermilch?')).toBeNull();
    expect(recognizeCommand('weiter rühren oder nicht')).toBeNull();
  });

  it('returns null for empty or filler-only input', () => {
    expect(recognizeCommand('')).toBeNull();
    expect(recognizeCommand('äh hm')).toBeNull();
  });
});
