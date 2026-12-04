/**
 * Timers store their end time, never a running countdown. The remaining time is always derived from
 * `endsAt - now`, so a timer survives throttled tabs, a switched-off screen and page reloads.
 */
export interface CookingTimer {
  id: string;
  name: string;
  /** Recipe the timer was started from; null for free timers ("Timer 5 Minuten Ofen"). */
  recipeId: string | null;
  recipeTitle: string | null;
  /** Index of the recipe step the timer belongs to; null for free timers. */
  stepIndex: number | null;
  /** Identifies the timer marker in the recipe ("recipe:step:timer"), so it is not offered twice. */
  sourceKey: string | null;
  startedAt: number;
  /** For ranges the lower bound: the timer rings here and asks to check. */
  endsAt: number;
  /** Upper bound of a range ("2-2.5 Stunden"), else null. */
  rangeEndsAt: number | null;
  /** When the expiry was announced; prevents ringing again after a reload. */
  announcedAt: number | null;
  /** Set while paused: the remaining time is frozen at `endsAt - pausedAt`. Missing in timers stored before pausing existed. */
  pausedAt?: number | null;
}

export interface StartTimerInput {
  id: string;
  name: string;
  durationMs: number;
  now: number;
  /** Upper bound for ranges; must not be below durationMs. */
  maxDurationMs?: number;
  recipeId?: string | null;
  recipeTitle?: string | null;
  stepIndex?: number | null;
  sourceKey?: string | null;
}

export function startTimer(input: StartTimerInput): CookingTimer {
  if (!Number.isFinite(input.durationMs) || input.durationMs <= 0) {
    throw new RangeError(`Timer duration must be positive, got ${input.durationMs}`);
  }
  const maxDurationMs = input.maxDurationMs ?? input.durationMs;
  if (!Number.isFinite(maxDurationMs) || maxDurationMs < input.durationMs) {
    throw new RangeError(`Timer range must not end before it starts, got ${maxDurationMs}`);
  }
  return {
    id: input.id,
    name: input.name,
    recipeId: input.recipeId ?? null,
    recipeTitle: input.recipeTitle ?? null,
    stepIndex: input.stepIndex ?? null,
    sourceKey: input.sourceKey ?? null,
    startedAt: input.now,
    endsAt: input.now + input.durationMs,
    rangeEndsAt: maxDurationMs > input.durationMs ? input.now + maxDurationMs : null,
    announcedAt: null,
  };
}

export function isPaused(timer: CookingTimer): boolean {
  return timer.pausedAt != null;
}

export function remainingMs(timer: CookingTimer, now: number): number {
  return Math.max(0, timer.endsAt - (timer.pausedAt ?? now));
}

export function isExpired(timer: CookingTimer, now: number): boolean {
  return !isPaused(timer) && now >= timer.endsAt;
}

/** Freezes the remaining time. Expired or already paused timers stay unchanged. */
export function pauseTimer(timer: CookingTimer, now: number): CookingTimer {
  if (isPaused(timer) || isExpired(timer, now)) return timer;
  return { ...timer, pausedAt: now };
}

/** Continues a paused timer: end time (and range end) move by the time spent paused. */
export function resumeTimer(timer: CookingTimer, now: number): CookingTimer {
  if (timer.pausedAt == null) return timer;
  const paused = Math.max(0, now - timer.pausedAt);
  return {
    ...timer,
    endsAt: timer.endsAt + paused,
    rangeEndsAt: timer.rangeEndsAt === null ? null : timer.rangeEndsAt + paused,
    pausedAt: null,
  };
}

/** Expired timers whose expiry has not been announced yet, earliest first. */
export function timersToAnnounce(timers: readonly CookingTimer[], now: number): CookingTimer[] {
  return timers
    .filter((timer) => isExpired(timer, now) && timer.announcedAt === null)
    .sort((a, b) => a.endsAt - b.endsAt);
}

/** "Schalotten ist fertig, aus Schritt 2." – ranges ask to check instead. */
export function expiryAnnouncement(timer: CookingTimer): string {
  const origin = timer.stepIndex === null ? '' : ` Aus Schritt ${timer.stepIndex + 1}.`;
  if (timer.rangeEndsAt !== null) {
    return `${timer.name}: Die kürzeste Zeit ist um, bitte prüfen.${origin}`;
  }
  return `${timer.name} ist fertig.${origin}`;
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
