import { describe, expect, it } from 'vitest';
import { parseAmount, parseNumber, parseNumericAmount, usesDecimalComma } from './amount';

describe('parseNumber', () => {
  it.each([
    ['500', 500],
    ['2.5', 2.5],
    ['1/2', 0.5],
    [' 3 / 4 ', 0.75],
  ])('%s → %d', (text, expected) => {
    expect(parseNumber(text)).toBe(expected);
  });

  it.each(['', 'etwas', '2,5', '1/0', '-1', '1.'])('rejects "%s"', (text) => {
    expect(parseNumber(text)).toBeNull();
  });
});

describe('parseNumericAmount', () => {
  it('parses a single value and keeps the written form', () => {
    expect(parseNumericAmount('1/2')).toEqual({ kind: 'numeric', min: 0.5, max: 0.5, source: '1/2' });
  });

  it.each([
    ['300-350', 300, 350],
    ['1-2', 1, 2],
    ['2-2.5', 2, 2.5],
    ['1/2-1', 0.5, 1],
  ])('parses range %s', (text, min, max) => {
    expect(parseNumericAmount(text)).toMatchObject({ kind: 'numeric', min, max, source: text });
  });

  it.each(['', 'etwas', '3-2', '1-2-3', 'a-b'])('rejects "%s"', (text) => {
    expect(parseNumericAmount(text)).toBeNull();
  });
});

describe('parseAmount', () => {
  it('returns null for an empty amount', () => {
    expect(parseAmount('')).toBeNull();
  });

  it('keeps non-numeric text', () => {
    expect(parseAmount('etwas')).toEqual({ kind: 'text', text: 'etwas' });
  });
});

describe('usesDecimalComma', () => {
  it('detects "2,5" but not a plain list', () => {
    expect(usesDecimalComma('2,5')).toBe(true);
    expect(usesDecimalComma('2.5')).toBe(false);
  });
});
