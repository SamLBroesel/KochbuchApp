import type { KaldiRecognizer, Model } from 'vosk-browser';
import { containsWakePhrase } from './wakeWord';

/**
 * Local wake word detection with Vosk (WebAssembly, runs fully offline on the device, no audio leaves it).
 * Vosk recognizes freely (see wakeWord.ts for why not with a grammar); partial results are checked so the
 * wake phrase triggers without waiting for a pause. On a hit, the microphone is released so the
 * Web Speech API can take over: Android does not reliably share the microphone between both.
 *
 * vosk-browser (≈6 MB) and the German model (≈45 MB) are loaded only when the detector starts.
 * The model is kept in the Cache API so it is downloaded once and works offline afterwards.
 */

const MODEL_PATH = 'models/vosk-model-small-de.tar.gz';
const MODEL_CACHE = 'kochbuch-models-v1';

async function cachedModelObjectUrl(): Promise<string> {
  const modelUrl = new URL(MODEL_PATH, document.baseURI).href;
  const cache = await caches.open(MODEL_CACHE);
  let response = await cache.match(modelUrl);
  if (!response) {
    const downloaded = await fetch(modelUrl);
    if (!downloaded.ok) {
      throw new Error(`Sprachmodell konnte nicht geladen werden (HTTP ${downloaded.status}).`);
    }
    await cache.put(modelUrl, downloaded.clone());
    response = downloaded;
  }
  return URL.createObjectURL(await response.blob());
}

export type WakeWordState = 'idle' | 'loading' | 'listening' | 'paused';

export class VoskWakeWordDetector {
  private model: Model | null = null;
  private audioContext: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private recognizer: KaldiRecognizer | null = null;
  private onWake: (() => void) | null = null;
  state: WakeWordState = 'idle';
  /** Text Vosk currently hears, shown in the prototype. */
  onText: ((text: string) => void) | null = null;
  onStateChange: ((state: WakeWordState) => void) | null = null;

  /** Loads the model if needed and starts listening. Must be called from a user gesture (microphone, audio). */
  async start(onWake: () => void): Promise<void> {
    this.onWake = onWake;
    if (!this.model) {
      this.setState('loading');
      const { createModel } = await import('vosk-browser');
      const objectUrl = await cachedModelObjectUrl();
      try {
        this.model = await createModel(objectUrl);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }
    await this.openMicrophone();
  }

  /** Releases the microphone but keeps the model loaded, e.g. while Web Speech listens. */
  pause(): void {
    this.closeMicrophone();
    this.setState('paused');
  }

  resume(): Promise<void> {
    return this.openMicrophone();
  }

  stop(): void {
    this.closeMicrophone();
    this.onWake = null;
    this.model?.terminate();
    this.model = null;
    this.setState('idle');
  }

  private async openMicrophone(): Promise<void> {
    if (!this.model) throw new Error('Wake word model not loaded');
    this.closeMicrophone();

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      video: false,
    });
    this.audioContext = new AudioContext();
    const recognizer = new this.model.KaldiRecognizer(this.audioContext.sampleRate);
    this.recognizer = recognizer;
    const check = (text: string): void => {
      if (!text) return;
      this.onText?.(text);
      if (this.state === 'listening' && containsWakePhrase(text)) this.onWake?.();
    };
    recognizer.on('partialresult', (message) => {
      if (message.event === 'partialresult') check(message.result.partial);
    });
    recognizer.on('result', (message) => {
      if (message.event === 'result') check(message.result.text);
    });

    // ScriptProcessorNode is deprecated but is what vosk-browser supports; fine for a prototype.
    this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);
    this.processor.onaudioprocess = (event) => {
      try {
        recognizer.acceptWaveform(event.inputBuffer);
      } catch (error) {
        console.error('Wake word: acceptWaveform failed', error);
      }
    };
    this.audioContext.createMediaStreamSource(this.stream).connect(this.processor);
    this.processor.connect(this.audioContext.destination);
    this.setState('listening');
  }

  private closeMicrophone(): void {
    this.processor?.disconnect();
    this.processor = null;
    this.recognizer?.remove();
    this.recognizer = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    void this.audioContext?.close();
    this.audioContext = null;
  }

  private setState(state: WakeWordState): void {
    this.state = state;
    this.onStateChange?.(state);
  }
}
