<script lang="ts">
  import { parseRecipe } from '../lib/recipe/parser';
  import RecipeView from './RecipeView.svelte';

  /**
   * The .cook text next to a live preview: every change is parsed right away, format problems show up in the
   * preview. Used for importing and for editing recipes.
   */
  let { text = $bindable(), fileName }: { text: string; fileName: string } = $props();

  const parsed = $derived(parseRecipe(text));
  const title = $derived(parsed.recipe.metadata.title ?? fileName.replace(/\.cook$/i, ''));
</script>

<div class="columns">
  <div class="editor">
    <label for="cook">Rezeptdatei (Änderungen erscheinen sofort in der Vorschau)</label>
    <textarea id="cook" rows="24" bind:value={text} spellcheck="false"></textarea>
  </div>
  <div class="preview">
    <RecipeView recipe={parsed.recipe} {title} warnings={parsed.warnings} {fileName} />
  </div>
</div>

<style>
  label {
    display: block;
    margin-bottom: 0.4rem;
    color: var(--muted);
  }

  textarea {
    width: 100%;
    padding: 0.75rem;
    border-radius: 12px;
    border: 2px solid #444;
    background: var(--surface);
    color: var(--text);
    resize: vertical;
    font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
    font-size: 0.8rem;
    line-height: 1.5;
  }

  .columns {
    display: grid;
    gap: 1.5rem;
  }

  @media (min-width: 1100px) {
    .columns {
      grid-template-columns: 1fr 1fr;
      align-items: start;
    }
  }

  .preview {
    padding: 0 1rem 1rem;
    border-radius: 12px;
    border: 2px dashed #444;
  }
</style>
