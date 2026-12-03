import type { Step, TimerSpec } from '../recipe/types';
import { startTimer, type CookingTimer } from '../timer/timer';
import { spokenTimerDuration } from './spoken';

/** Connects timer markers in recipe steps to running cooking timers. Pure functions, unit-testable. */

export function timerSourceKey(recipeId: string, stepIndex: number, timerIndex: number): string {
  return `${recipeId}:${stepIndex}:${timerIndex}`;
}

/** Name shown and spoken for a step timer: its own name, else the step title, else "Timer". */
export function stepTimerName(spec: TimerSpec, step: Step): string {
  return spec.name ?? step.title ?? 'Timer';
}

/** "Timer für Schalotten, 10 bis 15 Minuten, starten?" */
export function timerOfferQuestion(spec: TimerSpec, step: Step): string {
  return `Timer für ${stepTimerName(spec, step)}, ${spokenTimerDuration(spec)}, starten?`;
}

export interface StepTimerContext {
  id: string;
  now: number;
  recipeId: string;
  recipeTitle: string;
  stepIndex: number;
  timerIndex: number;
}

export function startStepTimer(spec: TimerSpec, step: Step, context: StepTimerContext): CookingTimer {
  return startTimer({
    id: context.id,
    name: stepTimerName(spec, step),
    durationMs: spec.minMs,
    maxDurationMs: spec.maxMs,
    now: context.now,
    recipeId: context.recipeId,
    recipeTitle: context.recipeTitle,
    stepIndex: context.stepIndex,
    sourceKey: timerSourceKey(context.recipeId, context.stepIndex, context.timerIndex),
  });
}

/**
 * Indices of the step's timers that can still be offered: not started yet (no timer with the same source key
 * exists, running or expired) and not declined in this cooking session.
 */
export function offerableTimerIndices(
  step: Step,
  recipeId: string,
  stepIndex: number,
  timers: readonly CookingTimer[],
  declinedKeys: ReadonlySet<string>,
): number[] {
  const startedKeys = new Set(timers.map((timer) => timer.sourceKey));
  return step.timers
    .map((_, timerIndex) => timerIndex)
    .filter((timerIndex) => {
      const key = timerSourceKey(recipeId, stepIndex, timerIndex);
      return !startedKeys.has(key) && !declinedKeys.has(key);
    });
}
