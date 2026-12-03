<script lang="ts">
  import DrivePanel from './prototype/DrivePanel.svelte';
  import TimerPanel from './prototype/TimerPanel.svelte';
  import VoicePanel from './prototype/VoicePanel.svelte';

  let online = $state(navigator.onLine);
</script>

<svelte:window ononline={() => (online = true)} onoffline={() => (online = false)} />

<main>
  <header>
    <h1>Kochbuch – Prototyp</h1>
    <p class="muted">
      Phase 1: Risiken klären. {online ? 'Online' : 'Offline'} · Version {__APP_VERSION__}
    </p>
  </header>

  <TimerPanel />
  <VoicePanel />
  <DrivePanel />
</main>

<style>
  main {
    max-width: 960px;
    margin: 0 auto;
    padding: 1rem;
    display: grid;
    gap: 1.5rem;
  }

  h1 {
    margin: 0;
    font-size: 1.6rem;
  }

  header p {
    margin: 0.25rem 0 0;
  }
</style>
