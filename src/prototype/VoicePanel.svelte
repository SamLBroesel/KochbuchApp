<script lang="ts">
  import { onDestroy } from 'svelte';
  import { recognizeCommand } from '../lib/voice/commands';
  import { isRecognitionSupported, isSynthesisSupported, SpeechController } from '../lib/voice/speech';

  /*
   * Prototype check: "Weiter" by voice, with the app pausing recognition while it speaks.
   * The wake word library is not chosen yet (see docs/konzept.md); until then the button
   * stands in for the wake word. "Dauerbetrieb" re-arms listening after each answer to
   * test recognition next to a running extractor hood.
   */

  const DEMO_STEPS = [
    'Schritt eins. Das Fleisch trocken tupfen und portionsweise anbraten.',
    'Schritt zwei. Die Schalotten fein würfeln und goldbraun braten.',
    'Schritt drei. Mit Rotwein ablöschen und einkochen lassen.',
  ];

  const speech = new SpeechController();
  let step = $state(0);
  let listening = $state(false);
  let continuous = $state(false);
  let heard = $state('');
  let error = $state('');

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

  onDestroy(() => {
    continuous = false;
    speech.stopListening();
    speech.stopSpeaking();
  });
</script>

<section>
  <h2>Sprache: „Weiter“</h2>
  {#if !isRecognitionSupported() || !isSynthesisSupported()}
    <p class="error">Dieser Browser unterstützt Spracherkennung oder Sprachausgabe nicht.</p>
  {/if}

  <p class="step">{DEMO_STEPS[step]}</p>
  <div class="row">
    <button class="primary" onclick={listen} disabled={listening}>
      {listening ? 'Ich höre zu …' : 'Zuhören (statt Aktivierungswort)'}
    </button>
    <button onclick={speakStep}>Vorlesen</button>
    <label><input type="checkbox" bind:checked={continuous} /> Dauerbetrieb</label>
  </div>
  <p class="muted">Erkannt: {heard || '–'}</p>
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
  }

  input[type='checkbox'] {
    min-height: auto;
    width: 1.5rem;
    height: 1.5rem;
  }
</style>
