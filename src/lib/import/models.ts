/** Claude models for the recipe import; the model can be changed in the settings. */
export const DEFAULT_MODEL = 'claude-opus-5-5';
export const SUGGESTED_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'] as const;

/** Models for which the API offers server-side fallbacks after a refusal. */
export const FALLBACK_MODELS: ReadonlySet<string> = new Set([
  'claude-opus-5-5',
  'claude-sonnet-5-5',
  'claude-fable-5-2',
]);
