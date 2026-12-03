/**
 * German number words as recognized speech delivers them: digits ("5", "2,5"), words ("fünf",
 * "fünfundvierzig", also split as "fünf und vierzig"), and halves ("halbe", "anderthalb", "zweieinhalb").
 */

const UNITS: Readonly<Record<string, number>> = {
  null: 0,
  ein: 1,
  eins: 1,
  eine: 1,
  einen: 1,
  einer: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
};

const TEENS_AND_TENS: Readonly<Record<string, number>> = {
  zehn: 10,
  elf: 11,
  zwölf: 12,
  dreizehn: 13,
  vierzehn: 14,
  fünfzehn: 15,
  sechzehn: 16,
  siebzehn: 17,
  achtzehn: 18,
  neunzehn: 19,
  zwanzig: 20,
  dreißig: 30,
  dreissig: 30,
  vierzig: 40,
  fünfzig: 50,
  sechzig: 60,
  siebzig: 70,
  achtzig: 80,
  neunzig: 90,
  hundert: 100,
};

const TENS: ReadonlySet<number> = new Set([20, 30, 40, 50, 60, 70, 80, 90]);

/** Compound unit stems: "ein" in "einundzwanzig", "sieben"/"sieb" etc. */
const COMPOUND_UNITS: Readonly<Record<string, number>> = {
  ein: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
};

/** Parses one word: digits, a number word or a compound like "fünfundvierzig" / "zweieinhalb". */
export function parseNumberWord(word: string): number | null {
  const text = word.toLowerCase().trim();
  if (/^\d+([.,]\d+)?$/.test(text)) return Number(text.replace(',', '.'));
  if (text === 'halb' || text === 'halbe' || text === 'halben') return 0.5;
  if (text === 'anderthalb' || text === 'eineinhalb') return 1.5;

  const half = /^(.+)einhalb$/.exec(text);
  if (half) {
    const whole = parseNumberWord(half[1] ?? '');
    return whole === null ? null : whole + 0.5;
  }

  const direct = UNITS[text] ?? TEENS_AND_TENS[text];
  if (direct !== undefined) return direct;

  const compound = /^(.+?)und(.+)$/.exec(text);
  if (compound) {
    const unit = COMPOUND_UNITS[compound[1] ?? ''];
    const tens = TEENS_AND_TENS[compound[2] ?? ''];
    if (unit !== undefined && tens !== undefined && TENS.has(tens)) return tens + unit;
  }
  return null;
}

export interface ParsedNumber {
  value: number;
  /** Number of tokens used, starting at the given index. */
  length: number;
}

/**
 * Reads a number starting at tokens[index]. Handles split compounds ("fünf und vierzig"),
 * "eine halbe" (0.5) and "zwei und eine halbe" is not needed for timers, so it is not supported.
 */
export function readNumber(tokens: readonly string[], index: number): ParsedNumber | null {
  const first = tokens[index];
  if (first === undefined) return null;

  const a = parseNumberWord(first);
  const second = tokens[index + 1];
  const third = tokens[index + 2];

  // "fünf und vierzig" → 45
  if (a !== null && a < 10 && second === 'und' && third !== undefined) {
    const tens = parseNumberWord(third);
    if (tens !== null && TENS.has(tens)) return { value: tens + a, length: 3 };
  }
  // "eine halbe" → 0.5
  if (a === 1 && second !== undefined && parseNumberWord(second) === 0.5 && /^ein/.test(first)) {
    return { value: 0.5, length: 2 };
  }
  return a === null ? null : { value: a, length: 1 };
}
