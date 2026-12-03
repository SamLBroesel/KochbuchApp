<script lang="ts">
  import DrivePanel from './DrivePanel.svelte';
  import TimerPanel from './TimerPanel.svelte';
  import VoicePanel from './VoicePanel.svelte';

  /* Phase 1 test panels; they are replaced step by step by the real cooking mode in phase 3. */
</script>

<h1>Prototyp</h1>
<p class="muted">Testbereiche aus Phase 1. Werden durch den Kochmodus ersetzt.</p>

<div class="panels">
  <TimerPanel />
  <VoicePanel />
  <DrivePanel />
</div>

<style>
  .panels {
    display: grid;
    gap: 1.5rem;
  }
</style>
