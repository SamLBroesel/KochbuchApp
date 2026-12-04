import { describe, expect, it } from 'vitest';
import GULASCH from '../../../docs/beispiele/Rindergulasch.cook?raw';
import {
  correctionRequest,
  extractCookText,
  IMPORT_SYSTEM_PROMPT,
  importNotes,
  importRequest,
  reviewCookText,
  revisionRequest,
} from './cookPrompt';

describe('IMPORT_SYSTEM_PROMPT', () => {
  it('contains the reference recipe as example', () => {
    expect(IMPORT_SYSTEM_PROMPT).toContain('title: Rindergulasch');
    expect(IMPORT_SYSTEM_PROMPT).toContain('~Schmoren{2-2.5%Stunden}');
  });

  it('puts the source text into the request', () => {
    expect(importRequest('  Pfannkuchen: Mehl, Milch, Eier  ')).toMatch(
      /:\n\nPfannkuchen: Mehl, Milch, Eier$/,
    );
  });
});

describe('extractCookText', () => {
  it('keeps a clean reply and ends it with a newline', () => {
    expect(extractCookText('---\ntitle: X\n---\n\nSchritt.')).toBe('---\ntitle: X\n---\n\nSchritt.\n');
  });

  it('removes a code fence', () => {
    expect(extractCookText('```cooklang\n---\ntitle: X\n---\n\nSchritt.\n```')).toBe(
      '---\ntitle: X\n---\n\nSchritt.\n',
    );
  });

  it('drops text before the front matter', () => {
    expect(extractCookText('Hier ist die Datei:\n\n---\ntitle: X\n---\nSchritt.')).toBe(
      '---\ntitle: X\n---\nSchritt.\n',
    );
  });
});

describe('reviewCookText', () => {
  it('finds nothing in the reference recipe', () => {
    expect(reviewCookText(GULASCH)).toEqual([]);
  });

  it('reports parser warnings with line numbers', () => {
    const issues = reviewCookText('---\ntitle: X\n---\n\n@Mehl{2,5%kg} sieben.');
    expect(issues).toEqual(['Zeile 5: Menge „2,5“ bei „Mehl“: Dezimalzahlen mit Punkt schreiben (2.5).']);
  });

  it('reports a recipe without any marked ingredient', () => {
    expect(reviewCookText('---\ntitle: X\n---\n\nMehl sieben.')).toEqual([
      'Es ist keine einzige Zutat mit @ markiert.',
    ]);
  });
});

describe('revisionRequest', () => {
  it('wraps the file and adds the instruction', () => {
    const request = revisionRequest('---\ntitle: X\n---\n\nText.\n', '  für 4 Personen ');
    expect(request).toContain('<datei>\n---\ntitle: X\n---\n\nText.\n</datei>');
    expect(request).toContain('Ändere sie so: für 4 Personen\n');
  });
});

describe('correctionRequest', () => {
  it('lists the issues', () => {
    expect(correctionRequest(['A', 'B'])).toContain('- A\n- B\n');
  });
});

describe('importNotes', () => {
  it('collects comment lines', () => {
    expect(
      importNotes('---\ntitle: X\n---\n-- Unklar: Menge Zucker\nText\n  -- zweiter Hinweis\n--\n'),
    ).toEqual(['Unklar: Menge Zucker', 'zweiter Hinweis']);
  });
});
