<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { library } from '../app/library.svelte';
  import { routeHref } from '../app/routes';
  import { settings } from '../app/settings.svelte';
  import {
    classifySwipe,
    INTRO,
    isLastStep,
    nextPosition,
    previousPosition,
  } from '../lib/cooking/navigation';
  import { stepAnnouncement } from '../lib/cooking/spoken';
  import { formatIngredientQuantity, formatServings } from '../lib/recipe/format';
  import { SpeechController } from '../lib/voice/speech';
  import { ScreenWakeLock } from '../lib/wakeLock';
  import StepText from './StepText.svelte';

  /*
   * Cooking mode: one step per screen, readable from about 1.5 m, large tap targets.
   * Swipe or the buttons switch steps; each new step is read aloud unless switched off.
   * The screen stays on while this view is open.
   */

  let { id }: { id: string } = $props();

  const entry = $derived(library.find(id));
  const recipe = $derived(entry?.recipe);
  const stepCount = $derived(recipe?.steps.length ?? 0);

  let position = $state(INTRO);
  const step = $derived(position >= 0 ? recipe?.steps[position] : undefined);

  const speech = new SpeechController();
  const wakeLock = new ScreenWakeLock();
  let wakeLockFailed = $state(false);
  let pointerStart: { x: number; y: number } | null = null;

  function goTo(target: number): void {
    if (target === position) return;
    position = target;
    if (settings.autoRead) readCurrent();
    else speech.stopSpeaking();
  }

  function next(): void {
    goTo(nextPosition(position, stepCount));
  }

  function previous(): void {
    goTo(previousPosition(position, stepCount));
  }

  function readCurrent(): void {
    if (!recipe) return;
    const text =
      position === INTRO
        ? recipe.tips.join(' ')
        : step
          ? stepAnnouncement(step, position + 1, stepCount)
          : '';
    if (text) void speech.speak(text);
  }

  function toggleAutoRead(): void {
    void settings.setAutoRead(!settings.autoRead);
    if (!settings.autoRead) speech.stopSpeaking();
  }

  function onPointerDown(event: PointerEvent): void {
    pointerStart = { x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event: PointerEvent): void {
    if (!pointerStart) return;
    const direction = classifySwipe(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
    pointerStart = null;
    if (direction === 'next') next();
    else if (direction === 'previous') previous();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight' || event.key === 'PageDown') next();
    else if (event.key === 'ArrowLeft' || event.key === 'PageUp') previous();
  }

  onMount(() => {
    wakeLock.acquire().catch((error: unknown) => {
      wakeLockFailed = true;
      console.warn('Wake lock not available', error);
    });
  });

  onDestroy(() => {
    speech.stopSpeaking();
    void wakeLock.release();
  });
</script>

<svelte:window onkeydown={onKeyDown} />

{#if !library.loaded}
  <p class="muted loading">Lade Rezept …</p>
{:else if !entry || !recipe}
  <p class="error loading">
    Dieses Rezept gibt es auf diesem Gerät nicht (mehr). <a href={routeHref({ name: 'list' })}>Zur Liste</a>
  </p>
{:else}
  <div class="cooking">
    <header class="top">
      <a class="icon-button" href={routeHref({ name: 'recipe', id })} aria-label="Kochmodus verlassen">✕</a>
      <div class="progress">
        <span>{position === INTRO ? entry.title : `Schritt ${position + 1} von ${stepCount}`}</span>
        <div class="bar"><div style:width={`${((position + 1) / stepCount) * 100}%`}></div></div>
      </div>
      <button class="icon-button" onclick={readCurrent} aria-label="Vorlesen">🔊</button>
      <button class="toggle" class:on={settings.autoRead} onclick={toggleAutoRead}>
        Auto-Vorlesen {settings.autoRead ? 'an' : 'aus'}
      </button>
    </header>

    <main class="content" onpointerdown={onPointerDown} onpointerup={onPointerUp}>
      {#if position === INTRO}
        <h1>{entry.title}</h1>
        {#if recipe.metadata.servings}
          <p class="muted">{formatServings(recipe.metadata.servings)} · {stepCount} Schritte</p>
        {/if}
        {#each recipe.tips as tip, index (index)}
          <aside class="tip">{tip}</aside>
        {/each}
        {#if wakeLockFailed}
          <p class="muted">Hinweis: Der Bildschirm kann sich bei diesem Gerät von selbst ausschalten.</p>
        {/if}
      {:else if step}
        {#if step.title}<h1>{step.title}</h1>{/if}
        <div class="step-layout" class:with-ingredients={step.ingredients.length > 0}>
          <div>
            <div class="step-text"><StepText {step} /></div>
            {#each step.tips as tip, index (index)}
              <aside class="tip">{tip}</aside>
            {/each}
          </div>

          {#if step.ingredients.length > 0}
            <ul class="step-ingredients">
              {#each step.ingredients as ingredient, index (index)}
                <li class:optional={ingredient.optional}>
                  <span class="quantity">{formatIngredientQuantity(ingredient)}</span>
                  <span>
                    {ingredient.name}
                    {#if ingredient.note}<span class="muted">({ingredient.note})</span>{/if}
                    {#if ingredient.optional}<span class="muted">· optional</span>{/if}
                  </span>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}
    </main>

    <nav class="bottom">
      <button class="nav-button" onclick={previous} disabled={position === INTRO}>← Zurück</button>
      {#if position === INTRO}
        <button class="nav-button primary" onclick={next}>Los geht's →</button>
      {:else if isLastStep(position, stepCount)}
        <a class="nav-button primary" href={routeHref({ name: 'recipe', id })}>Fertig ✓</a>
      {:else}
        <button class="nav-button primary" onclick={next}>Weiter →</button>
      {/if}
    </nav>
  </div>
{/if}

<style>
  .loading {
    padding: 2rem;
  }

  .cooking {
    position: fixed;
    inset: 0;
    display: grid;
    grid-template-rows: auto 1fr auto;
    background: var(--bg);
  }

  .top {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.75rem 1rem;
    background: var(--surface);
  }

  .icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 64px;
    min-height: 64px;
    font-size: 1.6rem;
    color: var(--text);
    text-decoration: none;
    border: 2px solid #444;
    border-radius: 12px;
    background: transparent;
    padding: 0;
  }

  .progress {
    flex: 1;
    font-size: 1.4rem;
    font-weight: 600;
  }

  .bar {
    height: 8px;
    margin-top: 0.4rem;
    border-radius: 4px;
    background: #333;
    overflow: hidden;
  }

  .bar div {
    height: 100%;
    background: var(--accent);
    transition: width 0.2s;
  }

  .toggle {
    min-height: 64px;
    border-color: #444;
  }

  .toggle.on {
    border-color: var(--accent);
  }

  .content {
    overflow-y: auto;
    padding: 1.5rem clamp(1rem, 5vw, 4rem);
    touch-action: pan-y;
    font-size: clamp(1.5rem, 3.2vw, 2.4rem);
    line-height: 1.45;
  }

  h1 {
    margin: 0 0 0.75rem;
    font-size: clamp(2rem, 4.5vw, 3.2rem);
    color: var(--accent);
  }

  /* Landscape tablet: step text left, ingredients right, so both fit without scrolling. */
  @media (orientation: landscape) and (min-width: 900px) {
    .step-layout.with-ingredients {
      display: grid;
      grid-template-columns: 3fr 2fr;
      gap: 2rem;
      align-items: start;
    }

    .step-layout.with-ingredients .step-ingredients {
      margin-top: 0;
    }
  }

  .step-ingredients {
    list-style: none;
    margin: 1.5rem 0 0;
    padding: 1rem 1.25rem;
    border-radius: 16px;
    background: var(--surface);
    font-size: 0.75em;
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.4rem 1rem;
    align-content: start;
  }

  /* One grid for all rows keeps the quantity column aligned. */
  .step-ingredients li {
    display: contents;
  }

  .step-ingredients .quantity {
    text-align: right;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .step-ingredients li.optional {
    color: var(--muted);
  }

  .tip {
    margin: 1.5rem 0 0;
    padding: 1rem 1.25rem;
    border-left: 6px solid var(--accent);
    border-radius: 0 16px 16px 0;
    background: var(--surface);
    font-size: 0.75em;
  }

  .bottom {
    display: grid;
    grid-template-columns: 1fr 2fr;
    gap: 1rem;
    padding: 1rem;
    background: var(--surface);
  }

  .nav-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 88px;
    font-size: 1.6rem;
    text-decoration: none;
    border-radius: 16px;
  }

  a.nav-button.primary {
    background: var(--accent);
    color: #111;
    font-weight: 600;
  }
</style>
