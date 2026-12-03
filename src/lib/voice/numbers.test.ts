import { describe, expect, it } from 'vitest';
import { parseNumberWord, readNumber } from './numbers';

describe('parseNumberWord', () => {
  it.each([
    ['5', 5],
    ['2,5', 2.5],
    ['eins', 1],
    ['eine', 1],
    ['fünf', 5],
    ['zwölf', 12],
    ['siebzehn', 17],
    ['zwanzig', 20],
    ['dreißig', 30],
    ['fünfundvierzig', 45],
    ['einundzwanzig', 21],
    ['halbe', 0.5],
    ['anderthalb', 1.5],
    ['eineinhalb', 1.5],
    ['zweieinhalb', 2.5],
  ])('%s → %d', (word, expected) => {
    expect(parseNumberWord(word)).toBe(expected);
  });

  it.each(['mehl', '', 'undzwanzig', 'fünfundzehn'])('rejects "%s"', (word) => {
    expect(parseNumberWord(word)).toBeNull();
  });
});

describe('readNumber', () => {
  it('joins split compounds', () => {
    expect(readNumber(['fünf', 'und', 'vierzig', 'minuten'], 0)).toEqual({ value: 45, length: 3 });
  });

  it('reads "eine halbe"', () => {
    expect(readNumber(['eine', 'halbe', 'stunde'], 0)).toEqual({ value: 0.5, length: 2 });
  });

  it('reads a single word and returns null for non-numbers', () => {
    expect(readNumber(['zehn', 'minuten'], 0)).toEqual({ value: 10, length: 1 });
    expect(readNumber(['ofen'], 0)).toBeNull();
    expect(readNumber([], 0)).toBeNull();
  });
});
