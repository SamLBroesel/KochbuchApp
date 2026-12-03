<script lang="ts">
  import { onDestroy } from 'svelte';
  import { recognizeCommand } from '../lib/voice/commands';
  import { isRecognitionSupported, isSynthesisSupported, SpeechController } from '../lib/voice/speech';
  import { VoskWakeWordDetector, type WakeWordState } from '../lib/voice/voskWakeWord';
  import { WAKE_PHRASE } from '../lib/voice/wakeWord';
  import { playReadyBeep } from './alarm';

  /*
   * Prototype checks:
   * - "Weiter" by voice via the Web Speech API, recognition paused while the app speaks.
   * - Wake word "Hey Koch" detected locally with Vosk. On a hit Vosk releases the microphone,
   *   a short beep sounds, Web Speech listens for one command, then Vosk takes over again.
   * The button and "Dauerbetrieb" remain as a fallback and for the extractor hood test.
   */

  const DEMO_STEPS = [
    'Schritt eins. Das Fleisch trocken tupfen und portionsweise anbraten.',
    'Schritt zwei. Die Schalotten fein würfeln und goldbraun braten.',
    'Schritt drei. Mit Rotwein ablöschen und einkochen lassen.',
  ];

  const WAKE_STATE_LABELS: Record<WakeWordState, string> = {
    idle: 'aus',
    loading: 'Sprachmodell wird geladen …',
    listening: `wartet auf „${WAKE_PHRASE}“`,
    paused: 'Befehl wird gehört …',
  };

  const speech = new SpeechController();
  let step = $state(0);
  let listening = $state(false);
  let continuous = $state(false);
  let heard = $state('');
  let error = $state('');

  let wakeState = $state<WakeWordState>('idle');
  let wakeRaw = $state('');
  let wakeHits = $state(0);
  let detector: VoskWakeWordDetector | null = null;

  async function handle(text: string | null): Promise<void> {
    heard = text ?? '(nichts erkannt)';
    if (!text) return;
    const command = recognizeCommand(text);
    switch (command?.kind) {
      case 'next':
        step = Math.min(step + 1, DEMO_STEPS.length - 1);
        await speakStep();
        break;
      case 'previous':
        step = Math.max(step - 1, 0);
        await speakStep();
        break;
      case 'repeat':
        await speakStep();
        break;
      case 'stop':
        speech.stopSpeaking();
        continuous = false;
        break;
      default:
        await speech.speak('Das habe ich nicht verstanden.');
    }
  }

  async function speakStep(): Promise<void> {
    await speech.speak(DEMO_STEPS[step] ?? '');
  }

  async function listen(): Promise<void> {
    error = '';
    do {
      listening = true;
      try {
        const text = await speech.listenOnce();
        listening = false;
        await handle(text);
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
        continuous = false;
      } finally {
        listening = false;
      }
    } while (continuous);
  }

  async function onWake(): Promise<void> {
    // The app must not wake itself while reading a step aloud.
    if (!detector || listening || speechSynthesis.speaking) return;
    wakeHits++;
    detector.pause();
    playReadyBeep();
    await listenOnceSafely();
    try {
      await detector.resume();
    } catch (e) {
      error = `Aktivierungswort: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  async function listenOnceSafely(): Promise<void> {
    listening = true;
    try {
      await handle(await speech.listenOnce());
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      listening = false;
    }
  }

  async function toggleWakeWord(): Promise<void> {
    error = '';
    if (detector && wakeState !== 'idle') {
      detector.stop();
      return;
    }
    detector ??= createDetector();
    try {
      await detector.start(() => void onWake());
    } catch (e) {
      error = `Aktivierungswort: ${e instanceof Error ? e.message : String(e)}`;
      detector.stop();
    }
  }

  function createDetector(): VoskWakeWordDetector {
    const created = new VoskWakeWordDetector();
    created.onStateChange = (state) => (wakeState = state);
    created.onText = (text) => (wakeRaw = text);
    return created;
  }

  onDestroy(() => {
    continuous = false;
    detector?.stop();
    speech.stopListening();
    speech.stopSpeaking();
  });
</script>

<section>
  <h2>Sprache: „Hey Koch“ und „Weiter“</h2>
  {#if !isRecognitionSupported() || !isSynthesisSupported()}
    <p class="error">Dieser Browser unterstützt Spracherkennung oder Sprachausgabe nicht.</p>
  {/if}

  <p class="step">{DEMO_STEPS[step]}</p>

  <div class="row">
    <button class="primary" onclick={toggleWakeWord} disabled={wakeState === 'loading'}>
      Aktivierungswort {wakeState === 'idle' ? 'einschalten' : 'ausschalten'}
    </button>
    <span>Status: {WAKE_STATE_LABELS[wakeState]}</span>
  </div>
  <p class="muted">Vosk hört: {wakeRaw || '–'} · Treffer: {wakeHits}</p>

  <div class="row">
    <button onclick={listen} disabled={listening}>
      {listening ? 'Ich höre zu …' : 'Zuhören (ohne Aktivierungswort)'}
    </button>
    <button onclick={speakStep}>Vorlesen</button>
    <label><input type="checkbox" bind:checked={continuous} /> Dauerbetrieb</label>
  </div>
  <p class="muted">Befehl erkannt: {heard || '–'}</p>
  {#if error}<p class="error">{error}</p>{/if}
</section>

<style>
  .step {
    font-size: 1.6rem;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: center;
    margin-block: 0.5rem;
  }

  input[type='checkbox'] {
    min-height: auto;
    width: 1.5rem;
    height: 1.5rem;
  }
</style>
