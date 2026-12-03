import { describe, expect, it } from 'vitest';
import { containsWakePhrase } from './wakeWord';

describe('containsWakePhrase', () => {
  it.each([
    'hey koch',
    'Hey Koch!',
    // Real Vosk output for a synthesized "Hey Koch".
    'das wasser kocht gleich harry koch weiter',
    'hei koch',
    // Real Vosk output for the Windows voice Hedda saying "Hey Koch, weiter".
    'herr die koch weiter',
    'herr koch',
  ])('detects "%s"', (text) => {
    expect(containsWakePhrase(text)).toBe(true);
  });

  it.each([
    '',
    'koch',
    // Real Vosk output for sentences that a grammar-limited recognizer mistook for the wake phrase.
    'das wasser kocht gleich',
    'ich koche heute gulasch',
    'der koch hat gesagt',
    'hey kocht das schon',
    'koch hey',
    'sehr gut der koch',
    'hey das schmeckt koch',
  ])('ignores "%s"', (text) => {
    expect(containsWakePhrase(text)).toBe(false);
  });
});
