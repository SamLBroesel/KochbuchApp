/**
 * Data model of a parsed recipe. The format is Cooklang with own extensions (ranges, step titles, tips);
 * see CLAUDE.md "Datenformat". The format is not final yet and may grow during phase 3.
 */

/** A numeric amount; single values have min === max. `source` keeps the written form, e.g. "1/2" or "2.5". */
export interface NumericAmount {
  kind: 'numeric';
  min: number;
  max: number;
  source: string;
}

/** A non-numeric amount such as "etwas"; kept as written, cannot be scaled. */
export interface TextAmount {
  kind: 'text';
  text: string;
}

export type Amount = NumericAmount | TextAmount;

export interface Ingredient {
  name: string;
  amount: Amount | null;
  unit: string | null;
  /** Text in parentheses after the ingredient, without the "optional" marker. */
  note: string | null;
  optional: boolean;
}

export interface Cookware {
  name: string;
}

export interface TimerSpec {
  /** Name from the recipe ("Schmoren"); null for unnamed timers like ~{5%Minuten}. */
  name: string | null;
  amount: NumericAmount;
  unit: string;
  /** Duration in milliseconds; for ranges the timer runs to the lower bound, then asks to check. */
  minMs: number;
  maxMs: number;
}

export type StepSegment =
  | { type: 'text'; text: string }
  | { type: 'ingredient'; index: number }
  | { type: 'cookware'; index: number }
  | { type: 'timer'; index: number };

export interface Step {
  title: string | null;
  /** The step text split into plain text and references into the arrays below, in reading order. */
  segments: StepSegment[];
  ingredients: Ingredient[];
  cookware: Cookware[];
  timers: TimerSpec[];
  tips: string[];
}

export interface RecipeMetadata {
  title: string | null;
  tags: string[];
  servings: NumericAmount | null;
  source: string | null;
  /** Any other metadata keys, kept as written. */
  other: Record<string, string>;
}

export interface Recipe {
  metadata: RecipeMetadata;
  /** Tips before the first step: shown before cooking starts. */
  tips: string[];
  steps: Step[];
  /** Ingredient list of the whole recipe, in order of first appearance. */
  ingredients: Ingredient[];
}

export interface ParseWarning {
  /** 1-based line number in the source file. */
  line: number;
  message: string;
}

export interface ParseResult {
  recipe: Recipe;
  warnings: ParseWarning[];
}
