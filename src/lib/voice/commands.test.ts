import { describe, expect, it } from 'vitest';
import { normalizeUtterance, recognizeCommand } from './commands';

const MINUTE = 60_000;

describe('normalizeUtterance', () => {
  it('lowercases and strips punctuation and filler words', () => {
    expect(normalizeUtterance('Äh, Weiter bitte!')).toBe('weiter');
    expect(normalizeUtterance('  Hey Koch   nächster  Schritt. ')).toBe('nächster schritt');
  });
});

describe('recognizeCommand: simple commands', () => {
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
    ['Timer starten', 'yes'],
    ['nein', 'no'],
    ['Was brauche ich?', 'ingredients'],
    ['was brauch ich für diesen Schritt', 'ingredients'],
    ['Welche Zutaten?', 'ingredients'],
    ['Zutaten', 'ingredients'],
    ['Wie lange noch?', 'timeRemaining'],
    ['wie viel Zeit noch', 'timeRemaining'],
    ['Restzeit', 'timeRemaining'],
  ])('"%s" → %s', (text, kind) => {
    expect(recognizeCommand(text)).toEqual({ kind });
  });
});

describe('recognizeCommand: go to step', () => {
  it.each([
    ['Gehe zu Schritt fünf', 5],
    ['geh zu Schritt 3', 3],
    ['Schritt zwölf', 12],
    ['spring zum Schritt eins', 1],
  ])('"%s" → step %d', (text, step) => {
    expect(recognizeCommand(text)).toEqual({ kind: 'goToStep', step });
  });

  it('rejects step sentences that are not a jump', () => {
    expect(recognizeCommand('Schritt')).toBeNull();
    expect(recognizeCommand('was passiert in Schritt drei')).toBeNull();
    expect(recognizeCommand('Schritt null')).toBeNull();
  });
});

describe('recognizeCommand: ingredient amount', () => {
  it.each([
    ['Wie viel Mehl?', 'mehl'],
    ['wieviel Salz brauche ich', 'salz'],
    ['Wie viele Schalotten?', 'schalotten'],
    ['wie viel von dem Paprikapulver kommt rein', 'paprikapulver'],
    ['wie viel schwarzer Pfeffer', 'schwarzer pfeffer'],
  ])('"%s" → %s', (text, query) => {
    expect(recognizeCommand(text)).toEqual({ kind: 'ingredientAmount', query });
  });
});

describe('recognizeCommand: free timer', () => {
  it.each([
    ['Timer zehn Minuten', 10 * MINUTE, null],
    ['Stelle einen Timer auf 5 Minuten', 5 * MINUTE, null],
    ['Timer fünf und vierzig Minuten für die Nudeln', 45 * MINUTE, 'Nudeln'],
    ['Nudeltimer acht Minuten', 8 * MINUTE, 'Nudel'],
    ['Timer eine halbe Stunde', 30 * MINUTE, null],
    ['Wecker eine Stunde und zwanzig Minuten Braten', 80 * MINUTE, 'Braten'],
    ['Timer dreißig Sekunden Ei', 30_000, 'Ei'],
    ['Timer anderthalb Stunden', 90 * MINUTE, null],
  ])('"%s"', (text, durationMs, name) => {
    expect(recognizeCommand(text)).toEqual({ kind: 'freeTimer', durationMs, name });
  });

  it('accepts a bare duration, which can only mean a timer', () => {
    expect(recognizeCommand('zehn Minuten für die Nudeln')).toEqual({
      kind: 'freeTimer',
      durationMs: 10 * MINUTE,
      name: 'Nudeln',
    });
  });

  it('takes a word close to "Timer" before a duration as "Timer" (real Vosk output)', () => {
    expect(recognizeCommand('wimmer zehn minuten für die nudeln')).toEqual({
      kind: 'freeTimer',
      durationMs: 10 * MINUTE,
      name: 'Nudeln',
    });
  });

  it('needs a duration', () => {
    expect(recognizeCommand('Timer für die Nudeln')).toBeNull();
    expect(recognizeCommand('nach zehn Minuten umrühren')).toBeNull();
  });
});

describe('recognizeCommand: stop timer', () => {
  it.each([
    ['Alarm aus', null],
    ['Timer stoppen', null],
    ['Nudeltimer stoppen', 'nudel'],
    ['Timer für die Nudeln löschen', 'nudeln'],
    ['stopp den Rotwein Timer', 'rotwein'],
    ['brich den Timer ab', null],
  ])('"%s" → %s', (text, name) => {
    expect(recognizeCommand(text)).toEqual({ kind: 'stopTimer', name });
  });
});

describe('recognizeCommand: pause and resume timer', () => {
  it.each([
    ['Timer anhalten', 'pauseTimer', null],
    ['Timer Nudeln anhalten', 'pauseTimer', 'nudeln'],
    ['halte den Nudeltimer an', 'pauseTimer', 'nudel'],
    ['Timer für die Sauce pausieren', 'pauseTimer', 'sauce'],
    ['Timer fortsetzen', 'resumeTimer', null],
    ['Nudeltimer weiter', 'resumeTimer', 'nudel'],
    ['setze den Timer Sauce fort', 'resumeTimer', 'sauce'],
    ['lass den Timer weiterlaufen', 'resumeTimer', null],
  ])('"%s" → %s %s', (text, kind, name) => {
    expect(recognizeCommand(text)).toEqual({ kind, name });
  });

  it('keeps bare "weiter" and "Pause" as their own commands', () => {
    expect(recognizeCommand('weiter')).toEqual({ kind: 'next' });
    expect(recognizeCommand('Pause')).toEqual({ kind: 'stop' });
  });
});

describe('recognizeCommand: misheard words', () => {
  it.each([
    ['heiter', 'next'],
    ['zurüc', 'previous'],
    ['wiederhohlen', 'repeat'],
  ])('"%s" → %s', (text, kind) => {
    expect(recognizeCommand(text)).toEqual({ kind });
  });

  it('stays strict for short words and sentences', () => {
    expect(recognizeCommand('jaa')).toBeNull();
    expect(recognizeCommand('heiter und sonnig')).toBeNull();
    expect(recognizeCommand('wappentier')).toBeNull();
  });
});

describe('recognizeCommand: free questions', () => {
  it('returns null for free questions, which go to the language model', () => {
    expect(recognizeCommand('Was nehme ich statt Buttermilch?')).toBeNull();
    expect(recognizeCommand('weiter rühren oder nicht')).toBeNull();
  });

  it('returns null for empty or filler-only input', () => {
    expect(recognizeCommand('')).toBeNull();
    expect(recognizeCommand('äh hm')).toBeNull();
  });
});
