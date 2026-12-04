<script lang="ts">
  import { onDestroy } from 'svelte';
  import { library } from '../app/library.svelte';
  import { isDriveConfigured, saveRecipeImage, trashRecipeImages } from '../lib/drive/driveSession';
  import { downloadImage, imageFromClipboard, pastedImage, toRecipeJpeg } from '../lib/images/imageInput';
  import { searchOpenverse, type ImageHit } from '../lib/images/openverse';
  import { googleImageSearchUrl, imageAddressFrom, imageFileNameFor } from '../lib/images/recipeImage';
  import RecipeImage from './RecipeImage.svelte';

  /**
   * The picture of a recipe: paste it (button or Ctrl+V), upload a file or take a photo, load it from a web
   * address, or search openly licensed pictures. A new picture is shown first and only saved to
   * Stirwise/bilder in Drive on "Bild speichern".
   */

  let { fileName, title, online }: { fileName: string; title: string; online: boolean } = $props();

  interface Candidate {
    jpeg: Blob;
    url: string;
    credit: string;
  }

  let candidate = $state<Candidate | null>(null);
  let busy = $state<'' | 'load' | 'save' | 'remove' | 'search'>('');
  let error = $state('');
  let info = $state('');
  let link = $state('');
  let linkInput = $state<HTMLInputElement>();
  let fileInput = $state<HTMLInputElement>();
  let query = $state('');
  let hits = $state<ImageHit[] | null>(null);

  $effect(() => {
    if (!query) query = title;
  });

  const currentUrl = $derived(library.imageUrl(fileName));
  const canSave = $derived(online && isDriveConfigured() && !busy);

  onDestroy(() => {
    if (candidate) URL.revokeObjectURL(candidate.url);
  });

  async function run(kind: typeof busy, action: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = kind;
    error = '';
    info = '';
    try {
      await action();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    } finally {
      busy = '';
    }
  }

  function take(source: () => Promise<Blob>, credit = ''): Promise<void> {
    return run('load', async () => {
      const jpeg = await toRecipeJpeg(await source());
      if (candidate) URL.revokeObjectURL(candidate.url);
      candidate = { jpeg, url: URL.createObjectURL(jpeg), credit };
    });
  }

  function fromClipboard(): Promise<void> {
    return take(imageFromClipboard);
  }

  function fromFile(): void {
    const file = fileInput?.files?.[0];
    if (file) void take(() => Promise.resolve(file));
    if (fileInput) fileInput.value = '';
  }

  function fromLink(): void {
    const address = imageAddressFrom(link);
    if (!address) {
      error = 'Das ist keine Bildadresse. Sie beginnt mit https:// (bei Google: „Bildadresse kopieren“).';
      return;
    }
    void take(() => downloadImage(address)).then(() => {
      if (!error) link = '';
    });
  }

  /** Ctrl+V anywhere on the page: pictures always, picture addresses unless pasted into a text field. */
  function onPaste(event: ClipboardEvent): void {
    const found = pastedImage(event);
    if (!found) return;
    const target = event.target as HTMLElement | null;
    const inTextField = target?.closest('input, textarea, [contenteditable]') !== null;
    if ('address' in found && inTextField && target !== linkInput) return;
    event.preventDefault();
    if ('file' in found) void take(() => Promise.resolve(found.file));
    else void take(() => downloadImage(found.address));
  }

  function search(): Promise<void> {
    return run('search', async () => {
      hits = await searchOpenverse(query.trim() || title);
      if (hits.length === 0)
        info = 'Nichts gefunden. Vielleicht mit einem einfacheren Begriff, z. B. nur „Gulasch“?';
    });
  }

  function pick(hit: ImageHit): Promise<void> {
    const credit = [hit.creator && `Foto: ${hit.creator}`, hit.license].filter(Boolean).join(', ');
    // Some sources refuse the original; the preview from Openverse always works.
    return take(() => downloadImage(hit.url).catch(() => downloadImage(hit.thumbnail)), credit);
  }

  function save(): Promise<void> {
    const chosen = candidate;
    if (!chosen) return Promise.resolve();
    return run('save', async () => {
      const saved = await saveRecipeImage(fileName, chosen.jpeg);
      await library.pictureSaved(saved, chosen.jpeg);
      URL.revokeObjectURL(chosen.url);
      candidate = null;
      hits = null;
      info = `Gespeichert als Stirwise/bilder/${saved.file.name}.`;
    });
  }

  function discard(): void {
    if (candidate) URL.revokeObjectURL(candidate.url);
    candidate = null;
  }

  function remove(): Promise<void> {
    if (!confirm('Bild dieses Rezepts löschen? Es kommt in den Papierkorb von Google Drive.')) {
      return Promise.resolve();
    }
    return run('remove', async () => {
      await library.picturesRemoved(await trashRecipeImages(fileName));
      info = 'Bild gelöscht.';
    });
  }
</script>

<svelte:window onpaste={onPaste} />

<section class="picture-section">
  <h2>Bild</h2>
  <div class="layout">
    <div class="preview" class:new={candidate}>
      <RecipeImage url={candidate?.url ?? currentUrl} alt={title} />
    </div>

    <div class="controls">
      {#if candidate}
        <p class="notice">
          Neues Bild, noch nicht gespeichert.{#if candidate.credit}<br /><span class="muted small">
              {candidate.credit}
            </span>{/if}
        </p>
        <div class="row">
          <button class="primary" onclick={save} disabled={!canSave}>
            {busy === 'save' ? 'Speichere …' : 'Bild speichern'}
          </button>
          <button onclick={discard} disabled={!!busy}>Verwerfen</button>
        </div>
      {:else if !currentUrl}
        <p class="muted">
          Noch kein Bild. Wird gespeichert als Stirwise/bilder/{imageFileNameFor(fileName)}.
        </p>
      {/if}

      <div class="row">
        <button onclick={fromClipboard} disabled={!!busy}>Aus Zwischenablage einfügen</button>
        <button onclick={() => fileInput?.click()} disabled={!!busy}>Foto hochladen</button>
        <input bind:this={fileInput} type="file" accept="image/*" hidden onchange={fromFile} />
        <a class="button" href={googleImageSearchUrl(title)} target="_blank" rel="noopener noreferrer">
          Bild bei Google suchen
        </a>
      </div>
      <p class="muted small">
        Bei Google lange auf ein Bild drücken: „Bild kopieren“ und dann hier einfügen, oder „Bildadresse
        kopieren“ und unten einfügen. Am PC geht auch Strg+V.
      </p>

      <label for="image-link">Bildadresse</label>
      <div class="row">
        <input
          id="image-link"
          bind:this={linkInput}
          bind:value={link}
          placeholder="https://…"
          spellcheck="false"
          onkeydown={(event) => {
            if (event.key === 'Enter' && link.trim()) fromLink();
          }}
        />
        <button onclick={fromLink} disabled={!!busy || !link.trim() || !online}>Laden</button>
      </div>

      <label for="image-search">Freie Bilder suchen (Openverse: Wikimedia, Flickr u. a.)</label>
      <div class="row">
        <input
          id="image-search"
          bind:value={query}
          onkeydown={(event) => {
            if (event.key === 'Enter') void search();
          }}
        />
        <button onclick={search} disabled={!!busy || !online}>
          {busy === 'search' ? 'Suche …' : 'Suchen'}
        </button>
      </div>

      {#if busy === 'load'}<p class="muted">Lade Bild …</p>{/if}
      {#if error}<p class="error">{error}</p>{/if}
      {#if info}<p class="muted">{info}</p>{/if}
      {#if currentUrl && !candidate}
        <div class="row">
          <button class="danger" onclick={remove} disabled={!!busy || !online}>Bild löschen</button>
        </div>
      {/if}
    </div>
  </div>

  {#if hits && hits.length > 0}
    <ul class="hits">
      {#each hits as hit (hit.id)}
        <li>
          <button onclick={() => pick(hit)} disabled={!!busy} title={hit.title}>
            <img src={hit.thumbnail} alt={hit.title} loading="lazy" referrerpolicy="no-referrer" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .picture-section {
    margin: 1.5rem 0;
  }

  .layout {
    display: flex;
    flex-wrap: wrap;
    gap: 1.5rem;
  }

  .preview {
    flex: 0 0 320px;
    max-width: 100%;
    height: 240px;
    border-radius: 12px;
    overflow: hidden;
    border: 3px solid transparent;
  }

  .preview.new {
    border-color: var(--accent);
  }

  .controls {
    flex: 1 1 22rem;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-top: 0.75rem;
  }

  .row input {
    flex: 1 1 16rem;
  }

  label {
    display: block;
    margin: 1rem 0 0;
    color: var(--muted);
  }

  .notice {
    margin: 0;
    padding: 0.5rem 1rem;
    border: 2px solid var(--accent);
    border-radius: 12px;
  }

  .small {
    font-size: 0.85rem;
  }

  .button {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    padding: 0 1rem;
    border: 2px solid var(--accent);
    border-radius: 12px;
    color: var(--text);
    text-decoration: none;
  }

  .danger {
    border-color: var(--danger);
    color: var(--danger);
  }

  .hits {
    list-style: none;
    padding: 0;
    margin: 1rem 0 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 0.5rem;
  }

  .hits button {
    display: block;
    width: 100%;
    height: 120px;
    padding: 0;
    overflow: hidden;
    border-radius: 8px;
  }

  .hits img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
</style>
