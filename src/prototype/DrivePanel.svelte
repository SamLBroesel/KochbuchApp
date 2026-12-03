<script lang="ts">
  import { DriveClient, SCOPE_APP_FILES, SCOPE_READ_ALL, type DriveFile } from '../lib/drive/driveClient';
  import { getValue, openDatabase, putValue, STORES } from '../lib/storage/db';

  /*
   * Prototype checks: Google sign-in in testing mode, and whether the narrow drive.file scope
   * can see recipes created on the PC. The last file read is cached in IndexedDB to check offline reading.
   */

  interface CachedFile {
    id: string;
    name: string;
    text: string;
    cachedAt: number;
  }

  const LAST_FILE_KEY = 'last-read';
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';

  let client: DriveClient | null = null;
  // Tablet test showed drive.file cannot see recipes created on the PC, so read-all is the default.
  let scope = $state(SCOPE_READ_ALL);
  let signedIn = $state(false);
  let busy = $state(false);
  let files = $state<DriveFile[]>([]);
  let content = $state('');
  let status = $state('');
  let error = $state('');

  function onScopeChange(): void {
    client = null;
    signedIn = false;
    files = [];
    status = 'Berechtigung geändert, bitte neu anmelden.';
  }

  async function run(action: () => Promise<void>): Promise<void> {
    busy = true;
    error = '';
    try {
      await action();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }

  function signIn(): Promise<void> {
    return run(async () => {
      client = new DriveClient(clientId);
      await client.signIn(scope);
      signedIn = client.isSignedIn;
      status = `Angemeldet (${new Date().toLocaleString('de-DE')}).`;
    });
  }

  function listRecipes(): Promise<void> {
    return run(async () => {
      if (!client) return;
      const root = await client.findFolder('Kochbuch');
      if (!root) {
        status = 'Ordner „Kochbuch“ nicht gefunden (oder mit dieser Berechtigung nicht sichtbar).';
        files = [];
        return;
      }
      const recipes = await client.findFolder('rezepte', root.id);
      files = recipes ? await client.listFiles(recipes.id) : [];
      status = `${files.length} Datei(en) in Kochbuch/rezepte gefunden.`;
    });
  }

  function read(file: DriveFile): Promise<void> {
    return run(async () => {
      if (!client) return;
      content = await client.readText(file.id);
      const cached: CachedFile = { id: LAST_FILE_KEY, name: file.name, text: content, cachedAt: Date.now() };
      await putValue(await openDatabase(), STORES.files, cached);
      status = `„${file.name}“ gelesen und lokal gespeichert.`;
    });
  }

  function readFromCache(): Promise<void> {
    return run(async () => {
      const cached = await getValue<CachedFile>(await openDatabase(), STORES.files, LAST_FILE_KEY);
      if (!cached) {
        status = 'Noch keine Datei im lokalen Speicher.';
        return;
      }
      content = cached.text;
      status = `„${cached.name}“ aus dem lokalen Speicher (${new Date(cached.cachedAt).toLocaleString('de-DE')}).`;
    });
  }
</script>

<section>
  <h2>Google Drive</h2>
  {#if !clientId}
    <p class="error">Keine Client-ID konfiguriert. Siehe README, Abschnitt „Google Drive einrichten“.</p>
  {/if}

  <div class="row">
    <select bind:value={scope} onchange={onScopeChange} aria-label="Berechtigung">
      <option value={SCOPE_APP_FILES}>drive.file (nur eigene Dateien)</option>
      <option value={SCOPE_READ_ALL}>drive.readonly (alles lesen)</option>
    </select>
    <button class="primary" onclick={signIn} disabled={busy || !clientId}>Anmelden</button>
    <button onclick={listRecipes} disabled={busy || !signedIn}>Rezepte auflisten</button>
    <button onclick={readFromCache} disabled={busy}>Aus Cache lesen</button>
  </div>

  {#if status}<p class="muted">{status}</p>{/if}
  {#if error}<p class="error">{error}</p>{/if}

  {#if files.length > 0}
    <ul>
      {#each files as file (file.id)}
        <li><button onclick={() => read(file)} disabled={busy}>{file.name}</button></li>
      {/each}
    </ul>
  {/if}

  {#if content}<pre>{content}</pre>{/if}
</section>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: center;
  }

  ul {
    list-style: none;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
