<script lang="ts">
  import { cookingFocus } from '../app/cookingFocus.svelte';
  import { timers } from '../app/timers.svelte';
  import { formatRemaining, isExpired, isPaused, remainingMs, type CookingTimer } from '../lib/timer/timer';
  import Icon from './Icon.svelte';

  /**
   * All timers in one row with name and remaining time. Expired ones stay highlighted until removed;
   * tapping a timer jumps to its step in cooking mode. Pause/continue and stop use player symbols.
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
      {@const expired = isExpired(timer, timers.now)}
      {@const paused = isPaused(timer)}
      <div class="timer-chip" class:expired class:paused>
        <button class="open" onclick={() => open(timer)} disabled={timer.stepIndex === null}>
          <span class="name">{timer.name}</span>
          {#if origin(timer)}<span class="step">{origin(timer)}</span>{/if}
          <span class="time">{status(timer)}</span>
        </button>
        {#if !expired}
          <button
            class="icon-action"
            onclick={() => timers.togglePause(timer.id)}
            aria-label={paused ? `Timer ${timer.name} fortsetzen` : `Timer ${timer.name} anhalten`}
            title={paused ? 'Fortsetzen' : 'Anhalten'}
          >
            <Icon name={paused ? 'play' : 'pause'} />
          </button>
        {/if}
        <button
          class="icon-action"
          onclick={() => timers.remove(timer.id)}
          aria-label={`Timer ${timer.name} stoppen`}
          title="Stoppen"
        >
          <Icon name="stop" />
        </button>
      </div>
    {/each}
  </div>
{/if}

<style>
  /* One row; more timers than fit scroll sideways. */
  .timer-bar {
    display: flex;
    gap: 0.5rem;
    overflow-x: auto;
    padding: 0.5rem 1rem;
    background: #181818;
    border-bottom: 1px solid #333;
  }

  .timer-chip {
    flex: none;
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
    min-height: 48px;
  }

  .open {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    padding: 0.35rem 0.75rem;
    white-space: nowrap;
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
    font-size: 1.2em;
  }

  .paused .time {
    color: var(--muted);
  }

  .expired .time {
    color: var(--accent);
    font-weight: 700;
  }

  .icon-action {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 52px;
    padding: 0 0.6rem;
    border-left: 1px solid #444 !important;
    color: var(--text);
    font-size: 0.85em;
  }

  .alarm-off {
    flex: none;
    min-height: 48px;
    padding: 0 1.5rem;
    background: var(--danger);
    border-color: var(--danger);
    color: #111;
    font-weight: 700;
  }

  .large {
    font-size: 1.15rem;
  }

  .large .timer-chip button,
  .large .alarm-off {
    min-height: 56px;
  }

  .large .icon-action {
    min-width: 60px;
  }
</style>
