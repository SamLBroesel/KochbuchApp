import type { Amount, NumericAmount } from './types';

/**
 * Parses a single number as written in a recipe file: integer, decimal with dot ("2.5") or fraction ("1/2").
 * Returns null if the text is not such a number.
 */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  const fraction = /^(\d+)\s*\/\s*(\d+)$/.exec(trimmed);
  if (fraction) {
    const denominator = Number(fraction[2]);
    return denominator === 0 ? null : Number(fraction[1]) / denominator;
  }
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return null;
}

/** Parses "500", "1/2", "2.5", ranges "1-2" / "2-2.5" / "1/2-1" into a numeric amount, else null. */
export function parseNumericAmount(text: string): NumericAmount | null {
  const source = text.trim();
  if (source === '') return null;
  const single = parseNumber(source);
  if (single !== null) return { kind: 'numeric', min: single, max: single, source };

  const range = /^([^-]+)-([^-]+)$/.exec(source);
  if (!range) return null;
  const min = parseNumber(range[1] ?? '');
  const max = parseNumber(range[2] ?? '');
  if (min === null || max === null || min > max) return null;
  return { kind: 'numeric', min, max, source };
}

/** Like parseNumericAmount, but keeps non-numeric text ("etwas") as a text amount. Empty → null. */
export function parseAmount(text: string): Amount | null {
  const source = text.trim();
  if (source === '') return null;
  return parseNumericAmount(source) ?? { kind: 'text', text: source };
}

/** True if the text uses a decimal comma ("2,5"), which the file format does not allow. */
export function usesDecimalComma(text: string): boolean {
  return /\d,\d/.test(text);
}
