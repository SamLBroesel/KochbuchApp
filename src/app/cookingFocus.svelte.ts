import { routeHref } from './routes';

/**
 * Request to show a specific step in cooking mode, e.g. after tapping an expired timer.
 * A sequence number makes repeated requests for the same step distinguishable.
 */
interface FocusRequest {
  recipeId: string;
  stepIndex: number;
  sequence: number;
}

class CookingFocus {
  request = $state<FocusRequest | null>(null);
  private sequence = 0;

  open(recipeId: string, stepIndex: number): void {
    this.request = { recipeId, stepIndex, sequence: ++this.sequence };
    location.hash = routeHref({ name: 'cooking', id: recipeId });
  }

  consume(): void {
    this.request = null;
  }
}

export const cookingFocus = new CookingFocus();
