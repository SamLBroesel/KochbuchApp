/**
 * Timers store their end time, never a running countdown. The remaining time is always derived from
 * `endsAt - now`, so a timer survives throttled tabs, a switched-off screen and page reloads.
 */
export interface CookingTimer {
  id: string;
  name: string;
  /** Index of the recipe step the timer belongs to; null for free timers ("Timer 5 Minuten Ofen"). */
  stepIndex: number | null;
  startedAt: number;
  endsAt: number;
}

export interface StartTimerInput {
  id: string;
  name: string;
  stepIndex: number | null;
  durationMs: number;
  now: number;
}

export function startTimer(input: StartTimerInput): CookingTimer {
  if (!Number.isFinite(input.durationMs) || input.durationMs <= 0) {
    throw new RangeError(`Timer duration must be positive, got ${input.durationMs}`);
  }
  return {
    id: input.id,
    name: input.name,
    stepIndex: input.stepIndex,
    startedAt: input.now,
    endsAt: input.now + input.durationMs,
  };
}

export function remainingMs(timer: CookingTimer, now: number): number {
  return Math.max(0, timer.endsAt - now);
}

export function isExpired(timer: CookingTimer, now: number): boolean {
  return now >= timer.endsAt;
}

/** Formats a duration for the timer bar: "4:05" below one hour, "1:02:03" above. Rounds up to whole seconds. */
export function formatRemaining(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`;
  }
  return `${minutes}:${seconds}`;
}
