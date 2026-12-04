<script lang="ts">
  import { importDraft as draft } from '../app/importDraft.svelte';
  import { routeHref } from '../app/routes';
  import { settings } from '../app/settings.svelte';
  import { isDriveConfigured } from '../lib/drive/driveSession';
  import RecipeView from './RecipeView.svelte';

  /*
   * New recipe from free text: paste, let Claude convert it into the .cook format, check the preview,
   * fix the text if needed and save it to Drive. Our parser checks every change live.
   */

  let { online }: { online: boolean } = $props();

  const title = $derived(draft.parsed.recipe.metadata.title ?? draft.fileName.replace(/\.cook$/i, ''));
  const canConvert = $derived(
    online && settings.apiKey !== '' && draft.source.trim() !== '' && !draft.converting,
  );

  function discard(): void {
    if (confirm('Umgewandeltes Rezept verwerfen? Der eingefügte Text bleibt erhalten.')) {
      draft.cookText = '';
      draft.fileNameInput = '';
    }
  }
</script>

<a class="back" href={routeHref({ name: 'list' })}>← Alle Rezepte</a>
<h1>Rezept importieren</h1>

{#if settings.loaded && !settings.apiKey}
  <p class="notice">
    Für die Umwandlung braucht die App einen Claude-API-Schlüssel.
    <a href={routeHref({ name: 'settings' })}>Zu den Einstellungen</a>
  </p>
{/if}

<section class="source">
  <label for="source">Rezept als Text einfügen, z. B. aus Word, einer Notiz oder einer Website:</label>
  <textarea
    id="source"
    rows="10"
    bind:value={draft.source}
    placeholder="Titel, Zutaten, Zubereitung – so wie das Rezept vorliegt"></textarea>
  <div class="actions">
    <button class="primary" onclick={() => draft.convert()} disabled={!canConvert}>
      {draft.converting ? 'Wandle um …' : draft.cookText ? 'Erneut umwandeln' : 'Mit Claude umwandeln'}
    </button>
    {#if draft.status}<span class="muted">{draft.status}</span>{/if}
    {#if !online}<span class="muted">Ohne Internet ist keine Umwandlung möglich.</span>{/if}
  </div>
</section>

{#if draft.error}<p class="error">{draft.error}</p>{/if}

{#if draft.cookText}
  <section class="result">
    <h2>Ergebnis prüfen</h2>
    {#if draft.rounds === 2}
      <p class="muted">Claude hat die Datei nach einer Prüfung durch die App einmal korrigiert.</p>
    {/if}
    {#if draft.notes.length > 0}
      <div class="notes">
        <strong>Hinweise von Claude</strong>
        <ul>
          {#each draft.notes as note, index (index)}<li>{note}</li>{/each}
        </ul>
      </div>
    {/if}

    <div class="columns">
      <div class="editor">
        <label for="cook">Rezeptdatei (Änderungen erscheinen sofort in der Vorschau)</label>
        <textarea id="cook" class="code" rows="24" bind:value={draft.cookText} spellcheck="false"></textarea>
      </div>
      <div class="preview">
        <RecipeView
          recipe={draft.parsed.recipe}
          {title}
          warnings={draft.parsed.warnings}
          fileName={draft.fileName}
        />
      </div>
    </div>

    <div class="save">
      <label for="file-name">Dateiname in Drive (Kochbuch/rezepte/)</label>
      <input id="file-name" bind:value={draft.fileNameInput} placeholder={draft.fileName} />
      <div class="actions">
        <button
          class="primary"
          onclick={() => draft.save()}
          disabled={draft.saving || !online || !isDriveConfigured()}
        >
          {draft.saving ? 'Speichere …' : 'In Drive speichern'}
        </button>
        <button onclick={discard} disabled={draft.saving}>Verwerfen</button>
      </div>
      {#if draft.parsed.warnings.length > 0}
        <p class="muted">
          Die Datei enthält noch {draft.parsed.warnings.length === 1
            ? 'einen Formatfehler'
            : `${draft.parsed.warnings.length} Formatfehler`}. Speichern geht trotzdem; die App zeigt sie dann
          beim Rezept an.
        </p>
      {/if}
    </div>
  </section>
{/if}

<style>
  .back {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    color: var(--accent);
    text-decoration: none;
  }

  h1 {
    margin: 0.5rem 0 1rem;
  }

  label {
    display: block;
    margin-bottom: 0.4rem;
    color: var(--muted);
  }

  textarea {
    width: 100%;
    font: inherit;
    font-size: 0.9rem;
    padding: 0.75rem;
    border-radius: 12px;
    border: 2px solid #444;
    background: var(--surface);
    color: var(--text);
    resize: vertical;
  }

  textarea.code {
    font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
    font-size: 0.8rem;
    line-height: 1.5;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-top: 0.75rem;
  }

  .notice {
    padding: 0.75rem 1rem;
    border: 2px solid var(--accent);
    border-radius: 12px;
  }

  .notice a {
    color: var(--accent);
  }

  .result {
    margin-top: 2rem;
  }

  .notes {
    margin: 1rem 0;
    padding: 0.75rem 1rem;
    border-left: 4px solid var(--accent);
    background: var(--surface);
    border-radius: 0 12px 12px 0;
  }

  .notes ul {
    margin: 0.4rem 0 0;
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

  .save {
    margin-top: 1.5rem;
  }

  .save input {
    width: 100%;
  }
</style>
