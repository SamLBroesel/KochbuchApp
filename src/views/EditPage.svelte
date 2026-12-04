<script lang="ts">
  import { untrack } from 'svelte';
  import { library } from '../app/library.svelte';
  import { routeHref } from '../app/routes';
  import { isDriveConfigured, updateRecipeFile } from '../lib/drive/driveSession';
  import RecipeEditor from './RecipeEditor.svelte';

  /**
   * Edits an existing recipe: the .cook text next to the live preview, saved back into the same Drive file.
   * Refuses to overwrite if the file changed in Drive since the last sync.
   */

  let { id, online }: { id: string; online: boolean } = $props();

  const entry = $derived(library.find(id));
  let text = $state('');
  let loadedFor = $state<string | null>(null);
  let saving = $state(false);
  let error = $state('');

  // Take the text once per recipe; later syncs must not overwrite what is being edited.
  $effect(() => {
    const current = entry;
    if (current && untrack(() => loadedFor) !== current.id) {
      text = current.text;
      loadedFor = current.id;
    }
  });

  const changed = $derived(entry !== undefined && text !== entry.text);

  async function save(): Promise<void> {
    if (!entry || saving) return;
    saving = true;
    error = '';
    try {
      const file = await updateRecipeFile(entry.id, text, entry.modifiedTime);
      await library.addSaved({ id: file.id, fileName: file.name, modifiedTime: file.modifiedTime, text });
      location.hash = routeHref({ name: 'recipe', id: entry.id });
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    } finally {
      saving = false;
    }
  }

  function cancel(): void {
    if (!changed || confirm('Änderungen verwerfen?')) location.hash = routeHref({ name: 'recipe', id });
  }
</script>

<a class="back" href={routeHref({ name: 'recipe', id })}>← Zum Rezept</a>

{#if !library.loaded}
  <p class="muted">Lade Rezept …</p>
{:else if !entry}
  <p class="error">Dieses Rezept gibt es auf diesem Gerät nicht (mehr).</p>
{:else}
  <h1>Bearbeiten: {entry.title}</h1>
  <p class="muted">Datei in Drive: Kochbuch/rezepte/{entry.fileName}</p>

  <RecipeEditor bind:text fileName={entry.fileName} />

  {#if error}<p class="error">{error}</p>{/if}
  <div class="actions">
    <button class="primary" onclick={save} disabled={!changed || saving || !online || !isDriveConfigured()}>
      {saving ? 'Speichere …' : 'In Drive speichern'}
    </button>
    <button onclick={cancel} disabled={saving}>Abbrechen</button>
    {#if !online}<span class="muted">Ohne Internet kann nicht gespeichert werden.</span>{/if}
  </div>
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
    margin: 0.5rem 0 0.25rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-top: 1.5rem;
  }
</style>
