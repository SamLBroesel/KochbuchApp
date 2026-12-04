/**
 * Recognizes the fixed voice commands from recognized text without any browser API, so it is
 * unit-testable. Whatever is not recognized here is a free question (phase 4: language model).
 */
import { editDistance } from './fuzzy';
import { readNumber } from './numbers';

export type SimpleCommandKind =
  'next' | 'previous' | 'repeat' | 'stop' | 'yes' | 'no' | 'ingredients' | 'timeRemaining';

export type VoiceCommand =
  | { kind: SimpleCommandKind }
  /** 1-based step number as spoken. */
  | { kind: 'goToStep'; step: number }
  /** Lowercase ingredient as spoken, articles removed: "wie viel Mehl?" → "mehl". */
  | { kind: 'ingredientAmount'; query: string }
  /** Timer not taken from the recipe: "Timer zehn Minuten für die Nudeln". */
  | { kind: 'freeTimer'; durationMs: number; name: string | null }
  /** Lowercase timer name, or null for "Alarm aus" / "Timer stoppen". */
  | { kind: 'stopTimer'; name: string | null }
  /** "Timer Nudeln anhalten"; null name when no timer is named. */
  | { kind: 'pauseTimer'; name: string | null }
  /** "Timer Nudeln fortsetzen"; null name when no timer is named. */
  | { kind: 'resumeTimer'; name: string | null };

export type VoiceCommandKind = VoiceCommand['kind'];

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

const PHRASES: ReadonlyArray<{ kind: SimpleCommandKind; phrases: readonly string[] }> = [
  { kind: 'next', phrases: ['weiter', 'nächster schritt', 'nächster', 'nächste', 'vorwärts', 'mach weiter'] },
  { kind: 'previous', phrases: ['zurück', 'vorheriger schritt', 'vorheriger', 'ein schritt zurück'] },
  {
    kind: 'repeat',
    phrases: ['wiederholen', 'wiederhole', 'nochmal', 'noch', 'noch einmal', 'was war das', 'wie bitte'],
  },
  { kind: 'stop', phrases: ['stopp', 'stop', 'pause', 'halt', 'ruhe', 'sei still', 'still'] },
  {
    kind: 'yes',
    phrases: [
      'ja',
      'jawohl',
      'genau',
      'gerne',
      'starten',
      'start',
      'starte',
      'timer starten',
      'timer start',
      'starte den timer',
      'starte timer',
      'ja starten',
    ],
  },
  { kind: 'no', phrases: ['nein', 'nee', 'ne', 'überspringen', 'kein timer', 'nein danke'] },
];

const ARTICLES = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'vom', 'von', 'an', 'am', 'beim']);

const TIMER_WORDS = new Set(['timer', 'wecker', 'alarm', 'kurzzeitwecker']);
const TIMER_STOP_WORDS = new Set([
  'stopp',
  'stop',
  'stoppen',
  'stoppe',
  'aus',
  'ausschalten',
  'ausmachen',
  'beenden',
  'beende',
  'löschen',
  'lösche',
  'abbrechen',
  'brich',
  'ab',
  'entfernen',
]);

const TIMER_PAUSE_WORDS = new Set([
  'anhalten',
  'halte',
  'halt',
  'pausieren',
  'pausiere',
  'pause',
  'unterbrechen',
  'unterbreche',
]);
const TIMER_RESUME_WORDS = new Set([
  'fortsetzen',
  'setze',
  'setz',
  'fort',
  'weiter',
  'weiterlaufen',
  'laufen',
  'läuft',
  'fortfahren',
]);
const TIMER_PAUSE_FILLER = new Set(['lass', 'lasse', 'lassen', 'für', 'mit', 'wieder']);

/** Words around a free timer that are not part of its name. */
const TIMER_FILLER = new Set([
  'stelle',
  'stell',
  'setze',
  'setz',
  'starte',
  'start',
  'starten',
  'mach',
  'mache',
  'einen',
  'ein',
  'eine',
  'neuen',
  'neue',
  'auf',
  'für',
  'mit',
  'und',
  'lang',
  'lange',
  'zu',
  'ich',
  'brauche',
  'will',
  'möchte',
  ...ARTICLES,
]);

const MS_PER_UNIT: Readonly<Record<string, number>> = {
  sekunde: 1000,
  sekunden: 1000,
  minute: 60_000,
  minuten: 60_000,
  stunde: 3_600_000,
  stunden: 3_600_000,
};

export function normalizeUtterance(text: string): string {
  return tokenize(text).join(' ');
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[.,!?;:"„“”()-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0 && !FILLER_WORDS.has(word));
}

/** Splits "nudeltimer" into "nudel" + "timer" so the name is found either way. */
function splitTimerCompounds(tokens: readonly string[]): string[] {
  return tokens.flatMap((token) => {
    if (TIMER_WORDS.has(token)) return [token];
    const match = /^(\p{L}{3,})(timer|wecker)$/u.exec(token);
    return match ? [match[1] ?? '', match[2] ?? ''] : [token];
  });
}

function nameFrom(tokens: readonly string[], ignore: ReadonlySet<string>): string | null {
  const words = tokens.filter((token) => !ignore.has(token) && !TIMER_WORDS.has(token));
  return words.length > 0 ? words.join(' ') : null;
}

function capitalize(name: string): string {
  return name.replace(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) => space + letter.toUpperCase());
}

function recognizeStopTimer(tokens: readonly string[]): VoiceCommand | null {
  if (!tokens.some((t) => TIMER_WORDS.has(t)) || !tokens.some((t) => TIMER_STOP_WORDS.has(t))) return null;
  const ignore = new Set([...TIMER_STOP_WORDS, ...ARTICLES, 'für', 'den', 'mit']);
  return { kind: 'stopTimer', name: nameFrom(tokens, ignore) };
}

/** "Timer Nudeln anhalten", "Nudeltimer weiter": needs a timer word, so a bare "weiter" stays the next step. */
function recognizePauseOrResume(tokens: readonly string[]): VoiceCommand | null {
  if (!tokens.some((t) => TIMER_WORDS.has(t))) return null;
  const ignore = new Set([...TIMER_PAUSE_FILLER, ...ARTICLES]);
  if (tokens.some((t) => TIMER_PAUSE_WORDS.has(t))) {
    return { kind: 'pauseTimer', name: nameFrom(tokens, new Set([...ignore, ...TIMER_PAUSE_WORDS])) };
  }
  if (tokens.some((t) => TIMER_RESUME_WORDS.has(t))) {
    return { kind: 'resumeTimer', name: nameFrom(tokens, new Set([...ignore, ...TIMER_RESUME_WORDS])) };
  }
  return null;
}

function recognizeTimeRemaining(text: string): VoiceCommand | null {
  if (/\brestzeit\b/.test(text)) return { kind: 'timeRemaining' };
  if (/^(wie lange|wie ?viel zeit)\b/.test(text) && /\b(noch|timer|wecker)\b/.test(text)) {
    return { kind: 'timeRemaining' };
  }
  return null;
}

/** "zehn Minuten …": after "Hey Koch" a bare duration can only mean a timer. */
function startsWithDuration(tokens: readonly string[]): boolean {
  const number = readNumber(tokens, 0);
  const unit = number ? tokens[number.length] : undefined;
  return unit !== undefined && MS_PER_UNIT[unit] !== undefined;
}

/** "wimmer zehn Minuten": a word close to "Timer" right before a duration is taken as "Timer" (measured). */
function withMisheardTimerWord(tokens: readonly string[]): readonly string[] {
  const [first, ...rest] = tokens;
  if (first === undefined || TIMER_WORDS.has(first) || first.length < 4 || first.length > 7) return tokens;
  return editDistance(first, 'timer', 2) <= 2 && startsWithDuration(rest) ? ['timer', ...rest] : tokens;
}

function recognizeFreeTimer(spoken: readonly string[]): VoiceCommand | null {
  const tokens = withMisheardTimerWord(spoken);
  if (!tokens.some((t) => TIMER_WORDS.has(t)) && !startsWithDuration(tokens)) return null;
  let durationMs = 0;
  const used = new Set<number>();
  for (let i = 0; i < tokens.length; i++) {
    const number = readNumber(tokens, i);
    if (!number) continue;
    const unit = tokens[i + number.length];
    const ms = unit === undefined ? undefined : MS_PER_UNIT[unit];
    if (ms === undefined) continue;
    durationMs += number.value * ms;
    for (let k = i; k <= i + number.length; k++) used.add(k);
    i += number.length;
  }
  if (durationMs <= 0) return null;
  const rest = tokens.filter((_, index) => !used.has(index));
  const name = nameFrom(rest, TIMER_FILLER);
  return { kind: 'freeTimer', durationMs: Math.round(durationMs), name: name ? capitalize(name) : null };
}

function recognizeGoToStep(tokens: readonly string[]): VoiceCommand | null {
  const at = tokens.indexOf('schritt');
  if (at < 0) return null;
  const lead = tokens.slice(0, at);
  if (!lead.every((t) => ['gehe', 'geh', 'springe', 'spring', 'zu', 'zum', 'auf', 'nach'].includes(t))) {
    return null;
  }
  const number = readNumber(tokens, at + 1);
  if (!number || at + 1 + number.length !== tokens.length) return null;
  if (!Number.isInteger(number.value) || number.value < 1) return null;
  return { kind: 'goToStep', step: number.value };
}

function recognizeIngredientAmount(text: string): VoiceCommand | null {
  const match =
    /^wie ?viele? (.+?)(?: (?:brauche|brauch|nehme|nehm|benötige) ich| kommt (?:da )?rein| kommen (?:da )?rein)?(?: noch)?$/.exec(
      text,
    );
  if (!match) return null;
  const words = (match[1] ?? '').split(' ').filter((word) => !ARTICLES.has(word));
  if (words.length === 0 || words.includes('zeit')) return null;
  return { kind: 'ingredientAmount', query: words.join(' ') };
}

const INGREDIENTS =
  /^(?:was brauche? ich|welche zutaten(?: brauche? ich)?|zutaten)(?: (?:für )?(?:diesen|den) schritt| hier| dafür| noch)?$/;

/** A single misheard word, one letter off a one-word phrase: "heiter" → "weiter". */
function recognizeMisheardWord(tokens: readonly string[]): VoiceCommand | null {
  const [word] = tokens;
  if (tokens.length !== 1 || word === undefined || word.length < 5) return null;
  const match = PHRASES.find(({ phrases }) =>
    phrases.some(
      (phrase) => phrase.length >= 5 && !phrase.includes(' ') && editDistance(word, phrase, 1) <= 1,
    ),
  );
  return match ? { kind: match.kind } : null;
}

export function recognizeCommand(text: string): VoiceCommand | null {
  const tokens = splitTimerCompounds(tokenize(text));
  if (tokens.length === 0) return null;
  const normalized = tokens.join(' ');

  const phrase = PHRASES.find(({ phrases }) => phrases.includes(normalized));
  if (phrase) return { kind: phrase.kind };

  return (
    recognizeStopTimer(tokens) ??
    recognizePauseOrResume(tokens) ??
    recognizeTimeRemaining(normalized) ??
    recognizeFreeTimer(tokens) ??
    recognizeGoToStep(tokens) ??
    recognizeIngredientAmount(normalized) ??
    (INGREDIENTS.test(normalized) ? { kind: 'ingredients' } : null) ??
    recognizeMisheardWord(tokens)
  );
}
