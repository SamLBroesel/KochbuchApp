/**
 * Step navigation in cooking mode. Position -1 is the intro screen with the general tips,
 * 0..stepCount-1 are the steps. Pure functions, unit-testable.
 */

export const INTRO = -1;

export function clampPosition(position: number, stepCount: number): number {
  return Math.min(Math.max(position, INTRO), stepCount - 1);
}

export function nextPosition(position: number, stepCount: number): number {
  return clampPosition(position + 1, stepCount);
}

export function previousPosition(position: number, stepCount: number): number {
  return clampPosition(position - 1, stepCount);
}

export function isLastStep(position: number, stepCount: number): boolean {
  return position === stepCount - 1;
}

export type SwipeDirection = 'next' | 'previous' | null;

const MIN_SWIPE_PX = 60;

/**
 * Classifies a pointer movement: a mainly horizontal movement of at least 60 px is a swipe.
 * Swiping left (negative dx) goes forward, like turning a page.
 */
export function classifySwipe(dx: number, dy: number): SwipeDirection {
  if (Math.abs(dx) < MIN_SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  return dx < 0 ? 'next' : 'previous';
}
