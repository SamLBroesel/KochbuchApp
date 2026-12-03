import { describe, expect, it } from 'vitest';
import { classifySwipe, INTRO, isLastStep, nextPosition, previousPosition } from './navigation';

describe('step navigation', () => {
  it('moves from the intro through the steps and stops at the ends', () => {
    expect(nextPosition(INTRO, 3)).toBe(0);
    expect(nextPosition(1, 3)).toBe(2);
    expect(nextPosition(2, 3)).toBe(2);
    expect(previousPosition(0, 3)).toBe(INTRO);
    expect(previousPosition(INTRO, 3)).toBe(INTRO);
  });

  it('recognizes the last step', () => {
    expect(isLastStep(2, 3)).toBe(true);
    expect(isLastStep(1, 3)).toBe(false);
  });
});

describe('classifySwipe', () => {
  it.each([
    [-120, 10, 'next'],
    [120, -10, 'previous'],
    [-40, 0, null],
    [-100, 90, null],
    [0, 200, null],
  ] as const)('dx %i, dy %i → %s', (dx, dy, expected) => {
    expect(classifySwipe(dx, dy)).toBe(expected);
  });
});
