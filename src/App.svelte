<script lang="ts">
  import { onMount } from 'svelte';
  import { library } from './app/library.svelte';
  import { music } from './app/music.svelte';
  import { router } from './app/router.svelte';
  import { routeHref } from './app/routes';
  import { settings } from './app/settings.svelte';
  import { timers } from './app/timers.svelte';
  import { voice } from './app/voice.svelte';
  import { loadGoogleIdentity } from './lib/drive/driveClient';
  import { isDriveConfigured } from './lib/drive/driveSession';
  import PrototypePage from './prototype/PrototypePage.svelte';
  import CookingMode from './views/CookingMode.svelte';
  import EditPage from './views/EditPage.svelte';
  import Logo from './views/Logo.svelte';
  import ImportPage from './views/ImportPage.svelte';
  import RecipeDetail from './views/RecipeDetail.svelte';
  import RecipeList from './views/RecipeList.svelte';
  import SettingsPage from './views/SettingsPage.svelte';
  import TimerBar from './views/TimerBar.svelte';

  let online = $state(navigator.onLine);

  // With voice control on, load the speech model while the recipe is open, so cooking mode starts quickly.
  $effect(() => {
    const name = router.current.name;
    if (settings.voiceControl && (name === 'recipe' || name === 'cooking')) voice.prepare();
  });

  onMount(() => {
    // Cached recipes first, then a quiet sync with Drive if that works without signing in again.
    void library.load().then(() => library.syncInBackground());
    void settings.load();
    void timers.init();
    void music.init();
    // Load the Google sign-in script early, so the popup opens directly within the click on "abgleichen".
    if (online && isDriveConfigured()) {
      loadGoogleIdentity().catch((error: unknown) => console.warn('Google sign-in script not loaded', error));
    }
  });
</script>

<svelte:window
  ononline={() => {
    online = true;
    void library.syncInBackground();
  }}
  onoffline={() => (online = false)}
/>
<svelte:document
  onvisibilitychange={() => {
    if (document.visibilityState === 'visible') void library.syncInBackground();
  }}
/>

{#if router.current.name === 'cooking'}
  <CookingMode id={router.current.id} />
{:else}
  <header class="app-bar">
    <a class="brand" href={routeHref({ name: 'list' })}>
      <Logo />
      <span>Stirwise</span>
      <span class="claim">Cook smart. Eat happy.</span>
    </a>
    {#if !online}<span class="offline">offline</span>{/if}
    <nav>
      <a href={routeHref({ name: 'import' })}>+ Rezept</a>
      <a href={routeHref({ name: 'settings' })} aria-label="Einstellungen" title="Einstellungen">⚙</a>
    </nav>
  </header>
  <TimerBar />

  <main class:wide={router.current.name === 'import' || router.current.name === 'edit'}>
    {#if router.current.name === 'recipe'}
      <RecipeDetail id={router.current.id} />
    {:else if router.current.name === 'edit'}
      <EditPage id={router.current.id} {online} />
    {:else if router.current.name === 'import'}
      <ImportPage {online} />
    {:else if router.current.name === 'settings'}
      <SettingsPage />
    {:else if router.current.name === 'prototype'}
      <PrototypePage />
    {:else}
      <RecipeList />
    {/if}
  </main>

  <footer class="muted">Stirwise · Your kitchen buddy · Version {__APP_VERSION__}</footer>
{/if}

<style>
  .app-bar {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.5rem 1rem;
    background: var(--surface);
  }

  .brand {
    font-size: 1.4rem;
    font-weight: 700;
    color: var(--text);
    text-decoration: none;
    min-height: 48px;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .brand :global(.logo) {
    height: 1.6em;
  }

  .claim {
    margin-left: 0.5rem;
    font-size: 0.9rem;
    font-weight: 400;
    color: var(--muted);
  }

  /* On narrow screens the claim would crowd the buttons. */
  @media (max-width: 640px) {
    .claim {
      display: none;
    }
  }

  nav {
    margin-left: auto;
    display: flex;
    gap: 0.5rem;
  }

  nav a {
    min-height: 48px;
    min-width: 48px;
    padding: 0 0.75rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 2px solid #444;
    border-radius: 12px;
    color: var(--text);
    text-decoration: none;
  }

  .offline {
    padding: 0.1rem 0.6rem;
    border-radius: 999px;
    background: var(--danger);
    color: #111;
    font-size: 0.8rem;
  }

  main {
    max-width: 960px;
    margin: 0 auto;
    padding: 1rem;
  }

  main.wide {
    max-width: 1500px;
  }

  footer {
    text-align: center;
    font-size: 0.75rem;
    padding: 2rem 0 1rem;
  }
</style>
