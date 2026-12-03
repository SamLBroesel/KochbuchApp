<script lang="ts">
  import { formatIngredientQuantity, formatTimerDuration } from '../lib/recipe/format';
  import type { Step } from '../lib/recipe/types';

  /** Renders a step's text with ingredients, cookware and timers highlighted in place. */
  let { step }: { step: Step } = $props();

  interface Part {
    kind: 'text' | 'ingredient' | 'cookware' | 'timer';
    text: string;
    title?: string;
  }

  const parts = $derived(
    step.segments.map((segment): Part => {
      switch (segment.type) {
        case 'text':
          return { kind: 'text', text: segment.text };
        case 'ingredient': {
          const ingredient = step.ingredients[segment.index];
          return ingredient
            ? { kind: 'ingredient', text: ingredient.name, title: formatIngredientQuantity(ingredient) }
            : { kind: 'text', text: '' };
        }
        case 'cookware':
          return { kind: 'cookware', text: step.cookware[segment.index]?.name ?? '' };
        case 'timer': {
          const timer = step.timers[segment.index];
          return { kind: 'timer', text: timer ? `⏱ ${formatTimerDuration(timer)}` : '' };
        }
      }
    }),
  );
</script>

<!-- Kept on one line: any whitespace inside the spans would show up in the text. -->
<!-- prettier-ignore -->
<p class="step-text">{#each parts as part, index (index)}{#if part.kind === 'text'}{part.text}{:else}<span class={part.kind} title={part.title}>{part.text}</span>{/if}{/each}</p>

<style>
  .step-text {
    margin: 0.25rem 0;
  }

  .ingredient {
    color: var(--accent);
    font-weight: 600;
  }

  .cookware {
    text-decoration: underline dotted;
  }

  .timer {
    white-space: nowrap;
    padding: 0 0.4rem;
    border-radius: 6px;
    background: #333;
  }
</style>
