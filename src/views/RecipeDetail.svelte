<script lang="ts">
  import { library } from '../app/library.svelte';
  import { routeHref } from '../app/routes';
  import RecipeView from './RecipeView.svelte';

  let { id }: { id: string } = $props();

  const entry = $derived(library.find(id));
</script>

<a class="back" href={routeHref({ name: 'list' })}>← Alle Rezepte</a>

{#if !library.loaded}
  <p class="muted">Lade Rezept …</p>
{:else if !entry}
  <p class="error">Dieses Rezept gibt es auf diesem Gerät nicht (mehr).</p>
{:else}
  <RecipeView recipe={entry.recipe} title={entry.title} warnings={entry.warnings} fileName={entry.fileName}>
    {#if entry.recipe.steps.length > 0}
      <a class="start-cooking" href={routeHref({ name: 'cooking', id })}>Kochen starten</a>
    {/if}
  </RecipeView>
{/if}

<style>
  .back {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    color: var(--accent);
    text-decoration: none;
  }

  .start-cooking {
    display: inline-flex;
    align-items: center;
    min-height: 64px;
    margin-top: 1rem;
    padding: 0 1.5rem;
    border-radius: 12px;
    background: var(--accent);
    color: #111;
    font-size: 1.2rem;
    font-weight: 600;
    text-decoration: none;
  }
</style>
