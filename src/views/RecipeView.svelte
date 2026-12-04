<script lang="ts">
  import type { Snippet } from 'svelte';
  import { formatIngredientQuantity, formatServings } from '../lib/recipe/format';
  import type { ParseWarning, Recipe } from '../lib/recipe/types';
  import StepText from './StepText.svelte';

  /** A recipe as overview: header, format problems, tips, ingredients and steps. Used by the detail view and the import preview. */
  let {
    recipe,
    title,
    warnings,
    fileName,
    children,
  }: {
    recipe: Recipe;
    title: string;
    warnings: readonly ParseWarning[];
    fileName: string;
    children?: Snippet;
  } = $props();

  const cookware = $derived([
    ...new Set(recipe.steps.flatMap((step) => step.cookware.map((item) => item.name))),
  ]);
</script>

<article>
  <header>
    <h1>{title}</h1>
    <p class="muted">
      {#if recipe.metadata.servings}{formatServings(recipe.metadata.servings)}{/if}
      {#if recipe.metadata.servings && recipe.metadata.tags.length > 0}·{/if}
      {recipe.metadata.tags.join(' · ')}
    </p>
    {#if recipe.metadata.source}<p class="muted">Quelle: {recipe.metadata.source}</p>{/if}
    {@render children?.()}
  </header>

  {#if warnings.length > 0}
    <details class="warnings">
      <summary>{warnings.length} Formatfehler in {fileName}</summary>
      <ul>
        {#each warnings as warning, index (index)}
          <li>Zeile {warning.line}: {warning.message}</li>
        {/each}
      </ul>
    </details>
  {/if}

  {#each recipe.tips as tip, index (index)}
    <aside class="tip">{tip}</aside>
  {/each}

  <section>
    <h2>Zutaten</h2>
    <table class="ingredients">
      <tbody>
        {#each recipe.ingredients as ingredient, index (index)}
          <tr class:optional={ingredient.optional}>
            <td class="quantity">{formatIngredientQuantity(ingredient)}</td>
            <td>
              {ingredient.name}
              {#if ingredient.note}<span class="muted">({ingredient.note})</span>{/if}
              {#if ingredient.optional}<span class="optional-label">optional</span>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if cookware.length > 0}
      <p class="muted">Geräte: {cookware.join(', ')}</p>
    {/if}
  </section>

  <section>
    <h2>Zubereitung</h2>
    <ol class="steps">
      {#each recipe.steps as step, index (index)}
        <li>
          {#if step.title}<h3>{step.title}</h3>{/if}
          <StepText {step} />
          {#each step.tips as tip, tipIndex (tipIndex)}
            <aside class="tip">{tip}</aside>
          {/each}
        </li>
      {/each}
    </ol>
  </section>
</article>

<style>
  h1 {
    margin: 0.5rem 0 0.25rem;
    font-size: 2rem;
  }

  header p {
    margin: 0;
  }

  .tip {
    margin: 1rem 0;
    padding: 0.75rem 1rem;
    border-left: 4px solid var(--accent);
    background: var(--surface);
    border-radius: 0 12px 12px 0;
  }

  .ingredients {
    border-collapse: collapse;
  }

  .ingredients td {
    padding: 0.35rem 0.75rem 0.35rem 0;
    vertical-align: top;
  }

  .quantity {
    text-align: right;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  tr.optional {
    color: var(--muted);
    font-style: italic;
  }

  .optional-label {
    font-size: 0.75rem;
    border: 1px solid var(--muted);
    border-radius: 6px;
    padding: 0 0.3rem;
    margin-left: 0.3rem;
  }

  .steps {
    padding-left: 1.5rem;
    display: grid;
    gap: 1.25rem;
  }

  .steps h3 {
    margin: 0;
    font-size: 1.15rem;
  }

  .warnings {
    margin: 1rem 0;
    padding: 0.5rem 1rem;
    border: 2px solid var(--danger);
    border-radius: 12px;
  }

  .warnings summary {
    cursor: pointer;
    color: var(--danger);
  }
</style>
