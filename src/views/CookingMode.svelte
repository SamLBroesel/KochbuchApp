<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { cookingFocus } from '../app/cookingFocus.svelte';
  import { library } from '../app/library.svelte';
  import { routeHref } from '../app/routes';
  import { settings } from '../app/settings.svelte';
  import { timers } from '../app/timers.svelte';
  import {
    clampPosition,
    classifySwipe,
    INTRO,
    isLastStep,
    nextPosition,
    previousPosition,
  } from '../lib/cooking/navigation';
  import { spokenIngredient, stepAnnouncement, stepIngredientsAnnouncement } from '../lib/cooking/spoken';
  import {
    offerableTimerIndices,
    startStepTimer,
    stepTimerName,
    timerOfferQuestion,
    timerSourceKey,
  } from '../lib/cooking/stepTimers';
  import {
    findTimers,
    freeTimerConfirmation,
    ingredientAmountAnswer,
    timersStatusAnswer,
  } from '../lib/cooking/voiceAnswers';
  import { formatIngredientQuantity, formatServings, formatTimerDuration } from '../lib/recipe/format';
  import { isExpired, isPaused, startTimer, type CookingTimer } from '../lib/timer/timer';
  import { recognizeCommand, type VoiceCommand } from '../lib/voice/commands';
  import { SpeechController } from '../lib/voice/speech';
  import { voice, type VoiceState } from '../app/voice.svelte';
  import { ScreenWakeLock } from '../lib/wakeLock';
  import Icon from './Icon.svelte';
  import StepText from './StepText.svelte';
  import TimerBar from './TimerBar.svelte';

  /*
   * Cooking mode: one step per screen, readable from about 1.5 m, large tap targets.
   * Swipe or the buttons switch steps; each new step is read aloud unless switched off.
   * The screen stays on while this view is open. Timers of a step are offered after reading it;
   * they run in the background and never block switching steps.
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

  /** Timers declined with "Nein" in this cooking session, by source key. */
  const declined = new SvelteSet<string>();
  const offers = $derived(
    step && position >= 0 ? offerableTimerIndices(step, id, position, timers.list, declined) : [],
  );
  /** Ingredients and timer offers go into their own column, left and always visible. */
  const hasSide = $derived(!!step && (step.ingredients.length > 0 || offers.length > 0));

  // Jump to a step when requested from the timer bar ("tap an expired timer").
  $effect(() => {
    const request = cookingFocus.request;
    const count = stepCount;
    if (!request || request.recipeId !== id || count === 0) return;
    untrack(() => {
      cookingFocus.consume();
      goTo(clampPosition(request.stepIndex, count));
    });
  });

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
          ? withTimerOffer(stepAnnouncement(step, position + 1, stepCount))
          : '';
    if (text) void speech.speak(text);
  }

  /** Appends the question for the first timer that can still be started. */
  function withTimerOffer(announcement: string): string {
    const first = offers[0];
    const spec = first === undefined ? undefined : step?.timers[first];
    return spec && step ? `${announcement} ${timerOfferQuestion(spec, step)}` : announcement;
  }

  function startOffered(timerIndex: number, confirm = settings.autoRead): void {
    const spec = step?.timers[timerIndex];
    if (!step || !spec || !entry) return;
    void timers.start(
      startStepTimer(spec, step, {
        id: crypto.randomUUID(),
        now: Date.now(),
        recipeId: id,
        recipeTitle: entry.title,
        stepIndex: position,
        timerIndex,
      }),
    );
    if (confirm) void speech.speak(`Timer ${stepTimerName(spec, step)} läuft.`);
  }

  function declineOffered(timerIndex: number): void {
    declined.add(timerSourceKey(id, position, timerIndex));
    speech.stopSpeaking();
  }

  function toggleAutoRead(): void {
    void settings.setAutoRead(!settings.autoRead);
    if (!settings.autoRead) speech.stopSpeaking();
  }

  // ---- Voice control ("Hey Koch, …"): every command answers aloud, independent of Auto-Vorlesen. ----

  const VOICE_LABELS: Record<VoiceState, string> = {
    off: 'Sprache aus',
    loading: 'Sprache lädt …',
    ready: '„Hey Koch“',
    awake: 'Ich höre …',
    error: 'Sprache: Fehler',
  };

  const NOT_UNDERSTOOD =
    'Das habe ich nicht verstanden. Sag zum Beispiel: weiter, zurück oder was brauche ich.';

  // Start listening in cooking mode when voice control is switched on (settings load asynchronously).
  $effect(() => {
    if (settings.loaded && settings.voiceControl && voice.state === 'off') untrack(() => void voice.start());
  });

  function toggleVoice(): void {
    const on = !settings.voiceControl;
    void settings.setVoiceControl(on);
    if (on) void voice.start();
    else voice.stop();
  }

  function say(text: string): void {
    void speech.speak(text);
  }

  function voiceGoTo(target: number, atBoundary: string): void {
    if (target === position) say(atBoundary);
    else {
      position = target;
      readCurrent();
    }
  }

  function onVoiceCommand(text: string): void {
    const command = recognizeCommand(text);
    if (!command) say(NOT_UNDERSTOOD);
    else runVoiceCommand(command);
  }

  function runVoiceCommand(command: VoiceCommand): void {
    if (!recipe) return;
    switch (command.kind) {
      case 'next':
        voiceGoTo(nextPosition(position, stepCount), 'Das war schon der letzte Schritt.');
        break;
      case 'previous':
        voiceGoTo(previousPosition(position, stepCount), 'Wir sind schon am Anfang.');
        break;
      case 'goToStep':
        if (command.step > stepCount) say(`Das Rezept hat nur ${stepCount} Schritte.`);
        else voiceGoTo(command.step - 1, `Wir sind schon bei Schritt ${command.step}.`);
        break;
      case 'repeat':
        readCurrent();
        break;
      case 'stop':
        speech.stopSpeaking();
        if (timers.ringing) timers.silence();
        break;
      case 'yes': {
        const first = offers[0];
        if (first === undefined) say('Hier gibt es keinen Timer zum Starten.');
        else startOffered(first, true);
        break;
      }
      case 'no': {
        const first = offers[0];
        if (first !== undefined) declineOffered(first);
        say('Okay.');
        break;
      }
      case 'ingredients':
        say(
          step
            ? stepIngredientsAnnouncement(step)
            : `Für das ganze Rezept brauchst du: ${recipe.ingredients.map(spokenIngredient).join('; ')}.`,
        );
        break;
      case 'ingredientAmount':
        say(ingredientAmountAnswer(recipe, command.query, position >= 0 ? position : null));
        break;
      case 'freeTimer': {
        const name = command.name ?? 'Timer';
        void timers.start(
          startTimer({ id: crypto.randomUUID(), name, durationMs: command.durationMs, now: Date.now() }),
        );
        say(freeTimerConfirmation(name, command.durationMs));
        break;
      }
      case 'timeRemaining':
        say(timersStatusAnswer(timers.list, Date.now()));
        break;
      case 'stopTimer':
        stopTimerByVoice(command.name);
        break;
      case 'pauseTimer':
        pauseOrResumeByVoice(command.name, true);
        break;
      case 'resumeTimer':
        pauseOrResumeByVoice(command.name, false);
        break;
    }
  }

  /** "Alarm aus" silences; "Timer Nudeln stoppen" removes that timer; ambiguous requests ask back. */
  function stopTimerByVoice(name: string | null): void {
    if (name === null && timers.ringing) {
      timers.silence();
      return;
    }
    const candidates: CookingTimer[] = name === null ? timers.list : findTimers(timers.list, name);
    const [only] = candidates;
    if (candidates.length === 1 && only) {
      void timers.remove(only.id);
      say(`Timer ${only.name} ist gestoppt.`);
    } else if (candidates.length === 0) {
      say(name === null ? 'Es läuft gerade kein Timer.' : `Einen Timer ${name} gibt es nicht.`);
    } else {
      say(`Welchen Timer? Es gibt: ${candidates.map((timer) => timer.name).join(', ')}.`);
    }
  }

  /** "Timer anhalten" acts on the only running timer; with several it asks which one. */
  function pauseOrResumeByVoice(name: string | null, pause: boolean): void {
    const now = Date.now();
    const fitting = timers.list.filter((timer) =>
      pause ? !isPaused(timer) && !isExpired(timer, now) : isPaused(timer),
    );
    const candidates = name === null ? fitting : findTimers(fitting, name);
    const [only] = candidates;
    if (candidates.length === 1 && only) {
      void (pause ? timers.pause(only.id) : timers.resume(only.id));
      say(pause ? `Timer ${only.name} ist angehalten.` : `Timer ${only.name} läuft weiter.`);
    } else if (candidates.length === 0) {
      const what = pause ? 'läuft' : 'ist angehalten';
      say(name === null ? `Gerade ${what} kein Timer.` : `Kein Timer ${name} ${what}.`);
    } else {
      say(`Welchen Timer? Es gibt: ${candidates.map((timer) => timer.name).join(', ')}.`);
    }
  }

  voice.onCommand = onVoiceCommand;

  function onPointerDown(event: PointerEvent): void {
    voice.resumeAudio();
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
    if (voice.onCommand === onVoiceCommand) voice.onCommand = null;
    voice.stop();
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
      <button
        class="toggle voice-toggle"
        class:on={settings.voiceControl}
        class:awake={voice.state === 'awake'}
        onclick={toggleVoice}
        aria-pressed={settings.voiceControl}
      >
        🎤 {VOICE_LABELS[voice.state]}
      </button>
    </header>

    {#if voice.error || (voice.heard && timers.now - voice.heardAt < 5000)}
      <p class="voice-line" class:error={!!voice.error}>
        {voice.error ?? `Gehört: „${voice.heard}“`}
      </p>
    {/if}

    <div><TimerBar large currentRecipeId={id} /></div>

    <main class="content" class:split={hasSide} onpointerdown={onPointerDown} onpointerup={onPointerUp}>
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
        <div class="step-layout" class:with-side={hasSide}>
          {#if hasSide}
            <div class="side">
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
              {#each offers as timerIndex (timerIndex)}
                {@const spec = step.timers[timerIndex]}
                {#if spec}
                  <div class="timer-offer">
                    <span>⏱ {stepTimerName(spec, step)} · {formatTimerDuration(spec, true)}</span>
                    <button
                      class="primary"
                      onclick={() => startOffered(timerIndex)}
                      aria-label="Timer starten"
                      title="Starten"
                    >
                      <Icon name="play" />
                    </button>
                    <button
                      onclick={() => declineOffered(timerIndex)}
                      aria-label="Timer nicht starten"
                      title="Nein"
                    >
                      <Icon name="cancel" />
                    </button>
                  </div>
                {/if}
              {/each}
            </div>
          {/if}

          <div class="main">
            {#if step.title}<h1>{step.title}</h1>{/if}
            <div class="step-text"><StepText {step} /></div>
            {#each step.tips as tip, index (index)}
              <aside class="tip">{tip}</aside>
            {/each}
          </div>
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
    display: flex;
    flex-direction: column;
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

  .voice-toggle.awake {
    background: var(--accent);
    color: #111;
    font-weight: 700;
  }

  .voice-line {
    margin: 0;
    padding: 0.4rem 1rem;
    background: var(--surface);
    border-top: 1px solid #333;
    font-size: 1.2rem;
    color: var(--muted);
  }

  .voice-line.error {
    color: var(--danger);
  }

  .content {
    flex: 1;
    min-height: 0;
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

  /*
   * Ingredients of the step top left, step text and tips right. Only the right column scrolls,
   * so the ingredients stay visible while reading a long step.
   */
  @media (orientation: landscape) and (min-width: 900px) {
    .content.split {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      padding-bottom: 0;
    }

    .step-layout.with-side {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 2fr 3fr;
      gap: 2rem;
    }

    .step-layout.with-side > div {
      min-height: 0;
      overflow-y: auto;
      touch-action: pan-y;
      padding-bottom: 1.5rem;
    }
  }

  /* Portrait / narrow: ingredients above the text and pinned to the top while scrolling. */
  @media not ((orientation: landscape) and (min-width: 900px)) {
    .side {
      position: sticky;
      top: -1.5rem;
      z-index: 1;
      max-height: 40vh;
      overflow-y: auto;
      margin: -1.5rem 0 1.5rem;
      padding: 1.5rem 0 0.75rem;
      background: var(--bg);
    }
  }

  .step-ingredients {
    list-style: none;
    margin: 0;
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

  /* One line: name and duration, then start and decline. */
  .timer-offer {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-top: 0.75rem;
    padding: 0.35rem 0.4rem 0.35rem 0.8rem;
    border: 2px solid var(--accent);
    border-radius: 14px;
    font-size: 0.55em;
  }

  .timer-offer span {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .timer-offer button {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 56px;
    min-height: 52px;
    padding: 0;
    font-size: 1.1rem;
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
