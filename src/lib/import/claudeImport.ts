import type Anthropic from '@anthropic-ai/sdk';
import {
  correctionRequest,
  extractCookText,
  IMPORT_SYSTEM_PROMPT,
  importRequest,
  reviewCookText,
  revisionRequest,
} from './cookPrompt';
import { FALLBACK_MODELS } from './models';

/**
 * Converts a recipe in free text into a .cook file, or changes an existing one as described, via the Claude
 * API. Called straight from the browser with
 * the user's own API key (stored only on the device, never logged). If our parser finds problems in the
 * reply, the model gets one round to fix them. The SDK is loaded on demand, so it never slows down the
 * start of the app or cooking mode.
 */

export interface ClaudeOptions {
  apiKey: string;
  model: string;
  onProgress?: (status: string) => void;
}

export interface ImportResult {
  cookText: string;
  /** Problems still found after the correction round. */
  issues: string[];
  /** 1 without, 2 with correction round. */
  rounds: number;
}

export function convertRecipe(options: ClaudeOptions & { sourceText: string }): Promise<ImportResult> {
  return runWithReview(options, importRequest(options.sourceText), 'Claude wandelt das Rezept um …');
}

/** Applies a described change ("für 4 Personen", "Sahne durch Crème fraîche ersetzen") to a .cook file. */
export function reviseRecipe(
  options: ClaudeOptions & { cookText: string; instruction: string },
): Promise<ImportResult> {
  return runWithReview(
    options,
    revisionRequest(options.cookText, options.instruction),
    'Claude ändert das Rezept …',
  );
}

/** One request; if our parser finds problems in the reply, one correction round. */
async function runWithReview(options: ClaudeOptions, request: string, status: string): Promise<ImportResult> {
  const { default: AnthropicClient } = await import('@anthropic-ai/sdk');
  const client = new AnthropicClient({ apiKey: options.apiKey, dangerouslyAllowBrowser: true });
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: request }];

  try {
    options.onProgress?.(status);
    let reply = await ask(client, options.model, messages);
    let cookText = extractCookText(replyText(reply));
    let issues = reviewCookText(cookText);
    if (issues.length === 0) return { cookText, issues, rounds: 1 };

    options.onProgress?.(
      `Claude korrigiert ${issues.length === 1 ? 'ein Problem' : `${issues.length} Probleme`} …`,
    );
    // Append the whole reply (including thinking blocks) unchanged, then the feedback.
    messages.push({ role: 'assistant', content: reply.content });
    messages.push({ role: 'user', content: correctionRequest(issues) });
    reply = await ask(client, options.model, messages);
    cookText = extractCookText(replyText(reply));
    issues = reviewCookText(cookText);
    return { cookText, issues, rounds: 2 };
  } catch (error) {
    throw new Error(describeError(error, AnthropicClient), { cause: error });
  }
}

async function ask(
  client: Anthropic,
  model: string,
  messages: Anthropic.Beta.BetaMessageParam[],
): Promise<Anthropic.Beta.BetaMessage> {
  const fallback = FALLBACK_MODELS.has(model)
    ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
    : {};
  const reply = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    system: [{ type: 'text', text: IMPORT_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    messages,
    output_config: { effort: 'medium' },
    ...fallback,
  });
  if (reply.stop_reason === 'refusal') {
    throw new Error('Claude hat die Umwandlung abgelehnt. Bitte den Text prüfen und erneut versuchen.');
  }
  if (reply.stop_reason === 'max_tokens') {
    throw new Error(
      'Die Antwort war zu lang und wurde abgeschnitten. Ist der Text wirklich ein einzelnes Rezept?',
    );
  }
  return reply;
}

function replyText(reply: Anthropic.Beta.BetaMessage): string {
  return reply.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
}

/** German message for the UI; never includes request details (the API key travels in a header). */
function describeError(error: unknown, sdk: typeof Anthropic): string {
  if (error instanceof sdk.AuthenticationError) {
    return 'Der API-Schlüssel wird nicht akzeptiert. Bitte in den Einstellungen prüfen.';
  }
  if (error instanceof sdk.PermissionDeniedError) {
    return 'Der API-Schlüssel hat keine Berechtigung für dieses Modell.';
  }
  if (error instanceof sdk.NotFoundError) {
    return 'Das eingestellte Modell gibt es nicht. Bitte in den Einstellungen prüfen.';
  }
  if (error instanceof sdk.RateLimitError) {
    return 'Zu viele Anfragen in kurzer Zeit. Bitte gleich noch einmal versuchen.';
  }
  if (error instanceof sdk.BadRequestError) {
    return /credit balance/i.test(error.message)
      ? 'Das Guthaben des API-Kontos reicht nicht. Bitte in der Claude Console aufladen.'
      : `Claude hat die Anfrage abgelehnt: ${error.message}`;
  }
  if (error instanceof sdk.APIConnectionError) {
    return 'Claude ist nicht erreichbar. Besteht eine Internetverbindung?';
  }
  if (error instanceof sdk.APIError) {
    return `Fehler bei Claude (HTTP ${error.status ?? '?'}). Bitte später erneut versuchen.`;
  }
  return error instanceof Error ? error.message : String(error);
}
