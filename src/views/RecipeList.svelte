<script lang="ts">
  import { library } from '../app/library.svelte';
  import { routeHref } from '../app/routes';
  import { isDriveConfigured } from '../lib/drive/driveSession';
  import { timers } from '../app/timers.svelte';
  import Icon from './Icon.svelte';
  import Logo from './Logo.svelte';
  import RecipeImage from './RecipeImage.svelte';
  import { allTags, filterCatalog } from '../lib/recipes/catalog';
  import { formatSyncAge, isSyncStale } from '../lib/recipes/syncAge';

  let query = $state('');
  let selectedTags = $state<string[]>([]);

  const tags = $derived(allTags(library.entries));
  const visible = $derived(filterCatalog(library.entries, query, selectedTags));
  // timers.now ticks every second, so the age stays current.
  const stale = $derived(isDriveConfigured() && isSyncStale(library.lastSync, timers.now));

  function toggleTag(tag: string): void {
    selectedTags = selectedTags.includes(tag)
      ? selectedTags.filter((t) => t !== tag)
      : [...selectedTags, tag];
  }

  function syncSummary(): string {
    const report = library.lastReport;
    if (!report) return '';
    const changes = report.added + report.updated + report.removed;
    if (changes === 0) return 'Keine Änderungen.';
    return [
      report.added ? `${report.added} neu` : '',
      report.updated ? `${report.updated} geändert` : '',
      report.removed ? `${report.removed} entfernt` : '',
    ]
      .filter(Boolean)
      .join(', ');
  }
</script>

<section class="toolbar">
  <input type="search" placeholder="Suchen: Titel oder Zutat" bind:value={query} aria-label="Suchen" />
  <button
    class:primary={stale}
    onclick={() => library.sync()}
    disabled={library.syncing || !isDriveConfigured()}
  >
    {library.syncing ? 'Gleiche ab …' : 'Mit Drive abgleichen'}
  </button>
</section>

<p class="status" class:muted={!stale} class:stale>
  {#if library.lastSync}Zuletzt abgeglichen {formatSyncAge(library.lastSync, timers.now)}. {syncSummary()}{:else}Noch
    nicht mit Google Drive abgeglichen.{/if}
  {#if stale && library.lastSync}Bitte abgleichen, damit neue Rezepte auf dem Tablet sind.{/if}
</p>
{#if library.error}<p class="error">{library.error}</p>{/if}

{#if tags.length > 0}
  <div class="tags" role="group" aria-label="Nach Tags filtern">
    {#each tags as tag (tag)}
      <button class="tag" class:selected={selectedTags.includes(tag)} onclick={() => toggleTag(tag)}>
        {tag}
      </button>
    {/each}
  </div>
{/if}

{#if !library.loaded}
  <p class="muted">Lade Rezepte …</p>
{:else if library.entries.length === 0}
  <div class="welcome">
    <Logo label="Stirwise" />
    <p class="hello">Meet Stirwise. Your kitchen buddy.</p>
    <p class="empty">
      Noch keine Rezepte auf diesem Gerät. „Mit Drive abgleichen“ lädt die Rezepte aus
      <code>Kochbuch/rezepte/</code>, „+ Rezept“ legt ein neues an.
    </p>
  </div>
{:else if visible.length === 0}
  <p class="empty">Kein Rezept passt zu Suche und Filter.</p>
{:else}
  <ul class="recipes">
    {#each visible as entry (entry.id)}
      <li>
        <a href={routeHref({ name: 'recipe', id: entry.id })}>
          <span class="thumb"><RecipeImage url={library.imageUrl(entry.fileName)} /></span>
          <span class="text">
            <span class="title">{entry.title}</span>
            {#if entry.recipe.metadata.tags.length > 0}
              <span class="muted">{entry.recipe.metadata.tags.join(' · ')}</span>
            {/if}
          </span>
          {#if entry.warnings.length > 0}
            <span class="warning-badge" title="Das Rezept enthält Formatfehler">!</span>
          {/if}
        </a>
        <a
          class="edit"
          href={routeHref({ name: 'edit', id: entry.id })}
          aria-label={`${entry.title} bearbeiten`}
          title="Bearbeiten"
        >
          <Icon name="edit" />
        </a>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  .toolbar input {
    flex: 1 1 16rem;
  }

  .status {
    margin: 0.5rem 0;
    font-size: 0.85rem;
  }

  .status.stale {
    color: var(--accent);
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 1rem 0;
  }

  .tag {
    min-height: 48px;
    border-color: #555;
    border-radius: 999px;
  }

  .tag.selected {
    background: var(--accent);
    border-color: var(--accent);
    color: #111;
  }

  .recipes {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }

  .recipes li {
    display: flex;
    gap: 0.5rem;
  }

  .recipes a:first-child {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 1rem;
    min-height: 64px;
    padding: 0.5rem 1rem 0.5rem 0.5rem;
    border-radius: 12px;
    background: var(--surface);
    color: var(--text);
    text-decoration: none;
  }

  .thumb {
    flex: none;
    width: 112px;
    height: 84px;
    border-radius: 8px;
    overflow: hidden;
  }

  .text {
    flex: 1;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 1rem;
  }

  .edit {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    border-radius: 12px;
    background: var(--surface);
    color: var(--muted);
    font-size: 1.1rem;
  }

  .title {
    font-size: 1.2rem;
    font-weight: 600;
  }

  .warning-badge {
    margin-left: auto;
    color: #111;
    background: var(--accent);
    border-radius: 999px;
    width: 1.6rem;
    text-align: center;
    font-weight: 700;
  }

  .empty {
    margin-top: 2rem;
    color: var(--muted);
  }

  .welcome {
    margin-top: 3rem;
    text-align: center;
    font-size: 6rem;
  }

  .welcome :global(.logo) {
    margin: 0 auto;
  }

  .welcome .hello {
    margin: 1.5rem 0 0;
    font-size: 1.5rem;
    font-weight: 600;
  }

  .welcome .empty {
    margin-top: 0.75rem;
    font-size: 1rem;
  }
</style>
