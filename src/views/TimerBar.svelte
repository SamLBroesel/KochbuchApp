<script lang="ts">
  import { cookingFocus } from '../app/cookingFocus.svelte';
  import { timers } from '../app/timers.svelte';
  import { formatRemaining, isExpired, remainingMs, type CookingTimer } from '../lib/timer/timer';

  /**
   * All timers with name and remaining time. Expired ones stay highlighted until removed;
   * tapping a timer jumps to its step in cooking mode.
   */
  let { large = false, currentRecipeId = null }: { large?: boolean; currentRecipeId?: string | null } =
    $props();

  function status(timer: CookingTimer): string {
    if (!isExpired(timer, timers.now)) return formatRemaining(remainingMs(timer, timers.now));
    return timer.rangeEndsAt !== null && timers.now < timer.rangeEndsAt ? 'prüfen' : 'fertig';
  }

  /** "Schritt 2", or "Rindergulasch, Schritt 2" for timers of another recipe. */
  function origin(timer: CookingTimer): string {
    if (timer.stepIndex === null) return '';
    const recipe = timer.recipeId !== currentRecipeId && timer.recipeTitle ? `${timer.recipeTitle}, ` : '';
    return `${recipe}Schritt ${timer.stepIndex + 1}`;
  }

  function open(timer: CookingTimer): void {
    if (timer.recipeId !== null && timer.stepIndex !== null)
      cookingFocus.open(timer.recipeId, timer.stepIndex);
  }
</script>

{#if timers.list.length > 0 || timers.ringing}
  <div class="timer-bar" class:large>
    {#if timers.ringing}
      <button class="alarm-off" onclick={() => timers.silence()}>Alarm aus</button>
    {/if}
    {#each timers.list as timer (timer.id)}
      <div class="timer-chip" class:expired={isExpired(timer, timers.now)}>
        <button class="open" onclick={() => open(timer)} disabled={timer.stepIndex === null}>
          <span class="name">{timer.name}</span>
          {#if origin(timer)}<span class="step">{origin(timer)}</span>{/if}
          <span class="time">{status(timer)}</span>
        </button>
        <button
          class="remove"
          onclick={() => timers.remove(timer.id)}
          aria-label={`Timer ${timer.name} entfernen`}
        >
          ✕
        </button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .timer-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding: 0.5rem 1rem;
    background: #181818;
    border-bottom: 1px solid #333;
  }

  .timer-chip {
    display: flex;
    align-items: stretch;
    border: 2px solid #444;
    border-radius: 12px;
    background: var(--surface);
    overflow: hidden;
  }

  .timer-chip.expired {
    border-color: var(--accent);
    background: #3a2a10;
  }

  .timer-chip button {
    border: none;
    border-radius: 0;
    background: transparent;
    min-height: 56px;
  }

  .open {
    display: flex;
    align-items: baseline;
    gap: 0.75rem;
    padding: 0 0.75rem;
  }

  .open:disabled {
    opacity: 1;
  }

  .name {
    font-weight: 600;
  }

  .step {
    font-weight: 400;
    color: var(--muted);
    font-size: 0.85em;
  }

  .time {
    font-variant-numeric: tabular-nums;
    font-size: 1.3em;
  }

  .expired .time {
    color: var(--accent);
    font-weight: 700;
  }

  .remove {
    padding: 0 0.75rem;
    border-left: 1px solid #444 !important;
    color: var(--muted);
  }

  .alarm-off {
    min-height: 56px;
    padding: 0 1.5rem;
    background: var(--danger);
    border-color: var(--danger);
    color: #111;
    font-weight: 700;
  }

  .large {
    font-size: 1.3rem;
  }

  .large .timer-chip button,
  .large .alarm-off {
    min-height: 72px;
  }
</style>
