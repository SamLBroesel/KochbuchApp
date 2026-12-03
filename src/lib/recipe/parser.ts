import { parseAmount, parseNumericAmount, usesDecimalComma } from './amount';
import { msPerTimeUnit } from './duration';
import type {
  Ingredient,
  ParseResult,
  ParseWarning,
  Recipe,
  RecipeMetadata,
  Step,
  StepSegment,
} from './types';

/**
 * Parser for recipe files: Cooklang with own extensions (see CLAUDE.md "Datenformat").
 *
 * Structure of a file, line by line:
 *   ---            front matter with title, tags, servings, source (simple "key: value" lines)
 *   = Title        title of the following step
 *   > text         tip: before the first step → general tip, otherwise → tip of the preceding step
 *   text           step text; consecutive lines form one step, a blank line ends it
 *   -- comment     removed
 *
 * Inline markers: @ingredient{amount%unit}(note), #cookware{}, ~timer{duration%unit}.
 * The parser never throws on content problems: it returns what it understood plus warnings with line numbers.
 */

/** Characters that end a multi-word name before "{": another marker, braces or sentence punctuation. */
const MULTI_WORD_NAME = /^(\p{L}[^@#~{}.,;:!?()]*?)\{/u;
const SINGLE_WORD_NAME = /^[\p{L}\p{N}_]+/u;
const OPTIONAL_NOTE = /^optional\b\s*,?\s*/i;

interface StepDraft {
  title: string | null;
  lines: Array<{ text: string; line: number }>;
}

class RecipeParser {
  private readonly warnings: ParseWarning[] = [];
  private readonly metadata: RecipeMetadata = {
    title: null,
    tags: [],
    servings: null,
    source: null,
    other: {},
  };
  private readonly generalTips: string[] = [];
  private readonly steps: Step[] = [];
  private readonly ingredients: Ingredient[] = [];
  private readonly seenIngredientNames = new Set<string>();

  private pendingTitle: { text: string; line: number } | null = null;
  private stepDraft: StepDraft | null = null;
  private tipLines: string[] = [];

  parse(source: string): ParseResult {
    const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/);
    const bodyStart = this.parseFrontMatter(lines);

    for (let index = bodyStart; index < lines.length; index++) {
      this.parseBodyLine(lines[index] ?? '', index + 1);
    }
    this.flushStep();
    this.flushTip();
    if (this.pendingTitle) {
      this.warn(this.pendingTitle.line, `Schritt-Titel „${this.pendingTitle.text}“ ohne folgenden Schritt.`);
    }
    if (!this.metadata.title) this.warn(1, 'Kein Titel im Kopfbereich (title: …).');
    if (this.steps.length === 0) this.warn(1, 'Das Rezept enthält keine Schritte.');

    const recipe: Recipe = {
      metadata: this.metadata,
      tips: this.generalTips,
      steps: this.steps,
      ingredients: this.ingredients,
    };
    return { recipe, warnings: this.warnings };
  }

  // ---------------------------------------------------------------- front matter and metadata

  /** Parses the "---" block if present and returns the index of the first body line. */
  private parseFrontMatter(lines: string[]): number {
    const first = lines.findIndex((line) => line.trim() !== '');
    if (first === -1 || lines[first]?.trim() !== '---') return 0;

    const end = lines.findIndex((line, index) => index > first && line.trim() === '---');
    if (end === -1) {
      this.warn(first + 1, 'Kopfbereich wird nicht mit „---“ abgeschlossen.');
      return 0;
    }

    let listKey: string | null = null;
    for (let index = first + 1; index < end; index++) {
      const line = lines[index] ?? '';
      const listItem = /^\s+-\s+(.*)$/.exec(line);
      if (listItem && listKey) {
        this.addListValue(listKey, listItem[1] ?? '');
        continue;
      }
      listKey = null;
      if (line.trim() === '' || line.trim().startsWith('#')) continue;

      const entry = /^([^:]+):\s*(.*)$/.exec(line);
      if (!entry) {
        this.warn(index + 1, `Unverständliche Zeile im Kopfbereich: „${line.trim()}“.`);
        continue;
      }
      const key = (entry[1] ?? '').trim().toLowerCase();
      const value = (entry[2] ?? '').trim();
      if (value === '') listKey = key;
      else this.setMetadata(key, value, index + 1);
    }
    return end + 1;
  }

  private setMetadata(key: string, value: string, line: number): void {
    switch (key) {
      case 'title':
        this.metadata.title = unquote(value);
        break;
      case 'tags':
        this.metadata.tags = splitList(value);
        break;
      case 'servings': {
        const servings = parseNumericAmount(value);
        if (servings) this.metadata.servings = servings;
        else this.warn(line, `Portionen „${value}“ sind keine Zahl und kein Bereich wie „2-3“.`);
        break;
      }
      case 'source':
        this.metadata.source = unquote(value);
        break;
      default:
        this.metadata.other[key] = unquote(value);
    }
  }

  private addListValue(key: string, value: string): void {
    if (key === 'tags') this.metadata.tags.push(unquote(value.trim()));
    else
      this.metadata.other[key] = [this.metadata.other[key], unquote(value.trim())].filter(Boolean).join(', ');
  }

  // ---------------------------------------------------------------- body: titles, tips, steps

  private parseBodyLine(rawLine: string, line: number): void {
    const text = stripComment(rawLine).trim();
    if (text === '') {
      if (rawLine.trim() !== '' && rawLine.trim().startsWith('--')) return; // comment-only line, not a separator
      this.flushStep();
      this.flushTip();
      return;
    }

    if (text.startsWith('>>')) {
      // Legacy Cooklang metadata in the body: ">> servings: 4".
      this.flushStep();
      const entry = /^>>\s*([^:]+):\s*(.*)$/.exec(text);
      if (entry) this.setMetadata((entry[1] ?? '').trim().toLowerCase(), (entry[2] ?? '').trim(), line);
      else this.warn(line, `Unverständliche Metadaten-Zeile: „${text}“.`);
      return;
    }

    if (text.startsWith('>')) {
      this.flushStep();
      this.tipLines.push(text.replace(/^>\s?/, '').trim());
      return;
    }

    if (text.startsWith('=')) {
      this.flushStep();
      this.flushTip();
      if (this.pendingTitle) {
        this.warn(
          this.pendingTitle.line,
          `Schritt-Titel „${this.pendingTitle.text}“ ohne folgenden Schritt.`,
        );
      }
      const title = text.replace(/^=+/, '').replace(/=+$/, '').trim();
      this.pendingTitle = title === '' ? null : { text: title, line };
      return;
    }

    this.flushTip();
    this.stepDraft ??= { title: this.pendingTitle?.text ?? null, lines: [] };
    this.pendingTitle = null;
    this.stepDraft.lines.push({ text, line });
  }

  private flushTip(): void {
    if (this.tipLines.length === 0) return;
    const tip = this.tipLines.join(' ').trim();
    this.tipLines = [];
    if (tip === '') return;
    const lastStep = this.steps[this.steps.length - 1];
    if (lastStep) lastStep.tips.push(tip);
    else this.generalTips.push(tip);
  }

  private flushStep(): void {
    const draft = this.stepDraft;
    this.stepDraft = null;
    if (!draft) return;

    const step: Step = {
      title: draft.title,
      segments: [],
      ingredients: [],
      cookware: [],
      timers: [],
      tips: [],
    };
    draft.lines.forEach(({ text, line }, index) => {
      if (index > 0) appendText(step.segments, ' ');
      this.parseStepText(text, line, step);
    });
    this.steps.push(step);
  }

  // ---------------------------------------------------------------- inline markers

  private parseStepText(text: string, line: number, step: Step): void {
    let position = 0;
    while (position < text.length) {
      const char = text[position] ?? '';
      const consumed =
        char === '@' || char === '#' || char === '~' ? this.parseMarker(text, position, line, step) : 0;
      if (consumed > 0) {
        position += consumed;
      } else {
        appendText(step.segments, char);
        position++;
      }
    }
  }

  /** Parses a marker at `start`; returns the number of characters consumed, or 0 if it is plain text. */
  private parseMarker(text: string, start: number, line: number, step: Step): number {
    const marker = text[start];
    const rest = text.slice(start + 1);

    let name: string;
    let braceOffset: number | null; // offset of "{" within rest
    const multiWord = MULTI_WORD_NAME.exec(rest);
    if (marker === '~' && rest.startsWith('{')) {
      name = '';
      braceOffset = 0;
    } else if (multiWord) {
      name = (multiWord[1] ?? '').trim();
      braceOffset = (multiWord[1] ?? '').length;
    } else {
      const singleWord = SINGLE_WORD_NAME.exec(rest);
      if (!singleWord || !/^\p{L}/u.test(singleWord[0])) return 0;
      name = singleWord[0];
      braceOffset = null;
    }

    let content: string | null = null;
    let consumed = 1 + name.length;
    if (braceOffset !== null) {
      const close = rest.indexOf('}', braceOffset);
      if (close === -1) {
        this.warn(line, `Fehlende „}“ nach „${marker}${name}{“.`);
        return 0;
      }
      content = rest.slice(braceOffset + 1, close);
      consumed = 1 + close + 1;
    }

    const [amountText = '', unitText = ''] = content === null ? [] : splitOnce(content, '%');

    if (marker === '@') {
      let note: string | null = null;
      if (text[start + consumed] === '(') {
        const close = text.indexOf(')', start + consumed);
        if (close === -1) {
          this.warn(line, `Fehlende „)“ beim Zusatz zu „${name}“.`);
        } else {
          note = text.slice(start + consumed + 1, close).trim();
          consumed = close + 1 - start;
        }
      }
      this.addIngredient(step, name, amountText, unitText, note, line);
    } else if (marker === '#') {
      step.cookware.push({ name });
      step.segments.push({ type: 'cookware', index: step.cookware.length - 1 });
    } else if (!this.addTimer(step, name, amountText, unitText, line)) {
      return 0;
    }
    return consumed;
  }

  private addIngredient(
    step: Step,
    name: string,
    amountText: string,
    unitText: string,
    rawNote: string | null,
    line: number,
  ): void {
    if (usesDecimalComma(amountText)) {
      this.warn(line, `Menge „${amountText}“ bei „${name}“: Dezimalzahlen mit Punkt schreiben (2.5).`);
    }
    const optional = rawNote !== null && OPTIONAL_NOTE.test(rawNote);
    const note = rawNote === null ? null : rawNote.replace(OPTIONAL_NOTE, '').trim() || null;
    const ingredient: Ingredient = {
      name,
      amount: parseAmount(amountText),
      unit: unitText.trim() || null,
      note,
      optional,
    };

    const key = name.toLowerCase();
    if (this.seenIngredientNames.has(key)) {
      this.warn(line, `Zutat „${name}“ ist mehrfach mit @ markiert; beim zweiten Mal ohne @ schreiben.`);
    }
    this.seenIngredientNames.add(key);

    step.ingredients.push(ingredient);
    step.segments.push({ type: 'ingredient', index: step.ingredients.length - 1 });
    this.ingredients.push(ingredient);
  }

  /** Adds a timer; returns false (and warns) if duration or unit cannot be understood. */
  private addTimer(step: Step, name: string, amountText: string, unitText: string, line: number): boolean {
    const label = name || 'ohne Namen';
    const amount = parseNumericAmount(amountText);
    const msPerUnit = msPerTimeUnit(unitText);
    if (!amount) {
      this.warn(line, `Timer „${label}“: Dauer „${amountText}“ ist keine Zahl und kein Bereich.`);
      return false;
    }
    if (msPerUnit === null) {
      this.warn(line, `Timer „${label}“: unbekannte Zeiteinheit „${unitText}“ (Sekunden, Minuten, Stunden).`);
      return false;
    }
    step.timers.push({
      name: name || null,
      amount,
      unit: unitText.trim(),
      minMs: amount.min * msPerUnit,
      maxMs: amount.max * msPerUnit,
    });
    step.segments.push({ type: 'timer', index: step.timers.length - 1 });
    return true;
  }

  private warn(line: number, message: string): void {
    this.warnings.push({ line, message });
  }
}

export function parseRecipe(source: string): ParseResult {
  return new RecipeParser().parse(source);
}

// ---------------------------------------------------------------- helpers

function appendText(segments: StepSegment[], text: string): void {
  const last = segments[segments.length - 1];
  if (last?.type === 'text') last.text += text;
  else segments.push({ type: 'text', text });
}

/** Removes a Cooklang line comment ("-- …") at the start of the line or after whitespace. */
function stripComment(line: string): string {
  return line.replace(/(^|\s)--(\s.*)?$/, '');
}

function splitOnce(text: string, separator: string): [string, string] {
  const index = text.indexOf(separator);
  return index === -1 ? [text, ''] : [text.slice(0, index), text.slice(index + 1)];
}

function unquote(value: string): string {
  return value.replace(/^(["'])(.*)\1$/, '$2');
}

function splitList(value: string): string[] {
  return value
    .replace(/^\[/, '')
    .replace(/\]$/, '')
    .split(',')
    .map((item) => unquote(item.trim()))
    .filter((item) => item.length > 0);
}
