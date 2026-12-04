<script lang="ts">
  import { routeHref } from '../app/routes';
  import { settings } from '../app/settings.svelte';
  import { DEFAULT_MODEL, SUGGESTED_MODELS } from '../lib/import/models';

  /** Settings: Claude API key and model for the recipe import. The key stays on this device. */

  let keyInput = $state('');
  let showKey = $state(false);
  let modelInput = $state('');
  let saved = $state('');

  $effect(() => {
    if (settings.loaded) {
      keyInput = settings.apiKey;
      modelInput = settings.model;
    }
  });

  async function save(): Promise<void> {
    await settings.setApiKey(keyInput);
    await settings.setModel(modelInput);
    keyInput = settings.apiKey;
    modelInput = settings.model;
    saved = 'Gespeichert.';
  }

  async function removeKey(): Promise<void> {
    if (!confirm('API-Schlüssel von diesem Gerät löschen?')) return;
    await settings.setApiKey('');
    keyInput = '';
    saved = 'Schlüssel gelöscht.';
  }
</script>

<a class="back" href={routeHref({ name: 'list' })}>← Alle Rezepte</a>
<h1>Einstellungen</h1>

<section>
  <h2>Claude für den Rezept-Import</h2>
  <p class="muted">
    Den API-Schlüssel erzeugst du in der Claude Console (console.anthropic.com) unter „API Keys“. Er bleibt
    nur auf diesem Gerät gespeichert und wird nur an Claude geschickt, wenn du ein Rezept umwandelst.
  </p>

  <label for="api-key">API-Schlüssel</label>
  <div class="row">
    <input
      id="api-key"
      type={showKey ? 'text' : 'password'}
      bind:value={keyInput}
      oninput={() => (saved = '')}
      autocomplete="off"
      spellcheck="false"
      placeholder="sk-ant-…"
    />
    <button onclick={() => (showKey = !showKey)}>{showKey ? 'Verbergen' : 'Anzeigen'}</button>
  </div>

  <label for="model">Modell</label>
  <input
    id="model"
    list="models"
    bind:value={modelInput}
    oninput={() => (saved = '')}
    placeholder={DEFAULT_MODEL}
    spellcheck="false"
  />
  <datalist id="models">
    {#each SUGGESTED_MODELS as model (model)}<option value={model}></option>{/each}
  </datalist>
  <p class="muted small">
    Voreingestellt ist {DEFAULT_MODEL}, das genaueste Modell. claude-sonnet-5-5 und claude-haiku-5-5 sind
    günstiger.
  </p>

  <div class="row">
    <button class="primary" onclick={save} disabled={!settings.loaded}>Speichern</button>
    {#if settings.apiKey}<button onclick={removeKey}>Schlüssel löschen</button>{/if}
    {#if saved}<span class="muted">{saved}</span>{/if}
  </div>
</section>

<section>
  <h2>Sonstiges</h2>
  <p><a href={routeHref({ name: 'prototype' })}>Prototyp-Testseiten (Phase 1)</a></p>
</section>

<style>
  .back {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    color: var(--accent);
    text-decoration: none;
  }

  section {
    margin-bottom: 2rem;
  }

  label {
    display: block;
    margin: 1rem 0 0.4rem;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-top: 0.75rem;
  }

  .row input {
    flex: 1 1 18rem;
  }

  #model {
    width: 100%;
  }

  .small {
    font-size: 0.85rem;
  }

  a {
    color: var(--accent);
  }
</style>
