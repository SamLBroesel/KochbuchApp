import { containsWakePhrase, textAfterWakePhrase } from './wakeWord';

/**
 * Turns the stream of Vosk results into "wake" and "command" events. Pure logic with explicit time,
 * so it is unit-testable.
 *
 * - "Hey Koch" in a partial result wakes at once (a beep can sound while the user keeps talking).
 * - The command is the text after the wake phrase in the final result ("Hey Koch, weiter" in one breath),
 *   or the next final result if the user paused after "Hey Koch".
 * - Without a command within the timeout the session falls asleep again.
 */

export type WakeEvent = { type: 'wake' } | { type: 'command'; text: string } | { type: 'timeout' };

export const COMMAND_TIMEOUT_MS = 7000;

export class WakeCommandSession {
  private deadline: number | null = null;
  /** The wake phrase was heard in a partial result of the utterance still in progress. */
  private wokeInUtterance = false;

  constructor(private readonly timeoutMs = COMMAND_TIMEOUT_MS) {}

  /** Whether the session waits for a command after "Hey Koch". */
  get awake(): boolean {
    return this.deadline !== null;
  }

  partial(text: string, now: number): WakeEvent[] {
    if (this.awake) {
      // The user is still talking: keep waiting for the end of the utterance.
      this.deadline = now + this.timeoutMs;
      return [];
    }
    if (!containsWakePhrase(text)) return [];
    this.wokeInUtterance = true;
    this.deadline = now + this.timeoutMs;
    return [{ type: 'wake' }];
  }

  final(text: string, now: number): WakeEvent[] {
    const events: WakeEvent[] = [];
    const wokeInUtterance = this.wokeInUtterance;
    this.wokeInUtterance = false;
    const after = textAfterWakePhrase(text);

    if (after !== null) {
      if (!this.awake) events.push({ type: 'wake' });
      if (after.length > 0) {
        this.deadline = null;
        events.push({ type: 'command', text: after });
      } else {
        this.deadline = now + this.timeoutMs;
      }
      return events;
    }

    // No wake phrase: a command only if "Hey Koch" was said in an earlier utterance. If the partial
    // results of this utterance contained it but the final one does not, Vosk revised its guess; keep
    // waiting rather than acting on text that may not be meant for the app.
    if (this.awake && !wokeInUtterance && text.trim().length > 0) {
      this.deadline = null;
      events.push({ type: 'command', text });
    }
    return events;
  }

  /** Call regularly; reports when the wait for a command has run out. */
  tick(now: number): WakeEvent[] {
    if (this.deadline === null || now < this.deadline) return [];
    this.deadline = null;
    this.wokeInUtterance = false;
    return [{ type: 'timeout' }];
  }

  /** Forgets everything, e.g. when the app starts speaking. */
  reset(): void {
    this.deadline = null;
    this.wokeInUtterance = false;
  }
}
