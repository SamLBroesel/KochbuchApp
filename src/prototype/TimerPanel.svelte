<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { openDatabase } from '../lib/storage/db';
  import { formatRemaining, isExpired, remainingMs, startTimer, type CookingTimer } from '../lib/timer/timer';
  import { TimerStore } from '../lib/timer/timerStore';
  import { ScreenWakeLock } from '../lib/wakeLock';
  import { SpeechController } from '../lib/voice/speech';
  import { playAlarm } from './alarm';

  /*
   * Prototype check: does a timer survive a switched-off screen / background tab?
   * The display ticks every second, but the remaining time always comes from endsAt - now.
   * The largest gap between two ticks shows how hard Android throttled the page.
   */

  let store: TimerStore | null = null;
  const speech = new SpeechController();
  const wakeLock = new ScreenWakeLock();

  let timers = $state<CookingTimer[]>([]);
  let now = $state(Date.now());
  let name = $state('Test');
  let minutes = $state(30);
  let error = $state('');
  let wakeLockActive = $state(false);
  let largestTickGapMs = $state(0);
  let events = $state<string[]>([]);
  const announced = new SvelteSet<string>();
  let lastTick = Date.now();
  let interval: ReturnType<typeof setInterval> | undefined;

  function log(message: string): void {
    events = [`${new Date().toLocaleTimeString('de-DE')} ${message}`, ...events].slice(0, 20);
  }

  function tick(): void {
    now = Date.now();
    largestTickGapMs = Math.max(largestTickGapMs, now - lastTick);
    lastTick = now;
    for (const timer of timers) {
      if (isExpired(timer, now) && !announced.has(timer.id)) {
        announced.add(timer.id);
        const lateBy = Math.round((now - timer.endsAt) / 1000);
        log(`„${timer.name}“ abgelaufen (Meldung ${lateBy} s nach Ablauf)`);
        playAlarm();
        navigator.vibrate?.([400, 200, 400]);
        void speech.speak(`${timer.name} ist fertig.`);
      }
    }
  }

  async function start(): Promise<void> {
    error = '';
    try {
      const timer = startTimer({
        id: crypto.randomUUID(),
        name: name.trim() || 'Timer',
        stepIndex: null,
        durationMs: minutes * 60_000,
        now: Date.now(),
      });
      timers = [...timers, timer];
      await store?.save(timer);
      log(`„${timer.name}“ gestartet, ${minutes} Minuten`);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  async function remove(timer: CookingTimer): Promise<void> {
    timers = timers.filter((t) => t.id !== timer.id);
    announced.delete(timer.id);
    await store?.remove(timer.id);
  }

  async function toggleWakeLock(): Promise<void> {
    try {
      if (wakeLock.active) await wakeLock.release();
      else await wakeLock.acquire();
    } catch (e) {
      error = `Bildschirmsperre: ${e instanceof Error ? e.message : String(e)}`;
    }
    wakeLockActive = wakeLock.active;
  }

  function onVisibilityChange(): void {
    log(`Seite ${document.visibilityState === 'visible' ? 'sichtbar' : 'verborgen'}`);
    tick();
    wakeLockActive = wakeLock.active;
  }

  onMount(async () => {
    try {
      store = new TimerStore(await openDatabase());
      timers = await store.loadAll();
      if (timers.length > 0) log(`${timers.length} Timer aus IndexedDB wiederhergestellt`);
    } catch (e) {
      error = `IndexedDB nicht verfügbar: ${e instanceof Error ? e.message : String(e)}`;
    }
    interval = setInterval(tick, 1000);
    tick();
  });

  onDestroy(() => {
    clearInterval(interval);
    void wakeLock.release();
  });
</script>

<svelte:document onvisibilitychange={onVisibilityChange} />

<section>
  <h2>Timer bei ausgeschaltetem Bildschirm</h2>
  <div class="row">
    <input bind:value={name} aria-label="Name" />
    <input type="number" min="0.1" step="0.1" bind:value={minutes} aria-label="Minuten" />
    <span>Minuten</span>
    <button class="primary" onclick={start}>Starten</button>
  </div>

  <ul>
    {#each timers as timer (timer.id)}
      <li class:expired={isExpired(timer, now)}>
        <strong>{timer.name}</strong>
        <span class="time">
          {isExpired(timer, now) ? 'fertig' : formatRemaining(remainingMs(timer, now))}
        </span>
        <button onclick={() => remove(timer)}>Entfernen</button>
      </li>
    {/each}
  </ul>

  <div class="row">
    <button onclick={toggleWakeLock} disabled={!ScreenWakeLock.isSupported()}>
      Bildschirm anlassen: {wakeLockActive ? 'an' : 'aus'}
    </button>
    <span class="muted">Größte Lücke zwischen zwei Ticks: {Math.round(largestTickGapMs / 1000)} s</span>
  </div>

  {#if error}<p class="error">{error}</p>{/if}
  {#if events.length > 0}<pre>{events.join('\n')}</pre>{/if}
</section>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: center;
  }

  input[type='number'] {
    width: 7rem;
  }

  ul {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }

  li {
    display: flex;
    gap: 1rem;
    align-items: center;
    background: var(--surface);
    padding: 0.5rem 1rem;
    border-radius: 12px;
  }

  li.expired {
    outline: 3px solid var(--accent);
  }

  .time {
    font-size: 2rem;
    font-variant-numeric: tabular-nums;
    margin-left: auto;
  }
</style>
