import type { KaldiRecognizer, Model } from 'vosk-browser';

/**
 * Local speech recognition with Vosk (WebAssembly, runs fully offline on the device, no audio leaves it).
 * Vosk recognizes freely with its German vocabulary and reports partial results while someone speaks and
 * a final result after each pause. What the text means is decided elsewhere (wakeCommand.ts, commands.ts).
 *
 * vosk-browser (≈6 MB) and the German model (≈45 MB) are loaded on first use. The model is kept in the
 * Cache API so it is downloaded once and works offline afterwards. One model is shared by all listeners.
 */

const MODEL_PATH = 'models/vosk-model-small-de.tar.gz';
const MODEL_CACHE = 'stirwise-models-v1';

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

let sharedModel: Promise<Model> | null = null;

/** Loads vosk-browser and the German model once; later calls return the same model. */
export function loadVoskModel(): Promise<Model> {
  sharedModel ??= (async () => {
    const { createModel } = await import('vosk-browser');
    const objectUrl = await cachedModelObjectUrl();
    try {
      return await createModel(objectUrl);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  })();
  // A failed load (e.g. offline before the first download) may be retried later.
  sharedModel.catch(() => (sharedModel = null));
  return sharedModel;
}

export type ListenerState = 'idle' | 'loading' | 'listening';

export class VoskListener {
  private audioContext: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private recognizer: KaldiRecognizer | null = null;
  private _muted = false;
  state: ListenerState = 'idle';

  onPartial: ((text: string) => void) | null = null;
  onFinal: ((text: string) => void) | null = null;
  onStateChange: ((state: ListenerState) => void) | null = null;

  /** Loads the model if needed and opens the microphone. */
  async start(): Promise<void> {
    if (this.state !== 'idle') return;
    this.setState('loading');
    try {
      const model = await loadVoskModel();
      await this.openMicrophone(model);
      this.setState('listening');
    } catch (error) {
      this.closeMicrophone();
      this.setState('idle');
      throw error;
    }
  }

  /** Releases the microphone; the model stays loaded. */
  stop(): void {
    this.closeMicrophone();
    this.setState('idle');
  }

  get muted(): boolean {
    return this._muted;
  }

  /**
   * While muted (the app speaks or an alarm rings) no audio reaches the recognizer, so the app does not
   * hear itself. Muting ends the current utterance; its result is reported and should be ignored.
   */
  set muted(value: boolean) {
    if (value && !this._muted) this.recognizer?.retrieveFinalResult();
    this._muted = value;
  }

  /** The audio context may start suspended without a user gesture; call this from one. */
  resumeAudio(): void {
    if (this.audioContext?.state === 'suspended') void this.audioContext.resume();
  }

  private async openMicrophone(model: Model): Promise<void> {
    this.closeMicrophone();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      video: false,
    });
    this.audioContext = new AudioContext();
    const recognizer = new model.KaldiRecognizer(this.audioContext.sampleRate);
    this.recognizer = recognizer;
    recognizer.on('partialresult', (message) => {
      if (message.event === 'partialresult' && message.result.partial)
        this.onPartial?.(message.result.partial);
    });
    recognizer.on('result', (message) => {
      if (message.event === 'result' && message.result.text) this.onFinal?.(message.result.text);
    });

    // ScriptProcessorNode is deprecated but is what vosk-browser supports.
    this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);
    this.processor.onaudioprocess = (event) => {
      if (this._muted) return;
      try {
        recognizer.acceptWaveform(event.inputBuffer);
      } catch (error) {
        console.error('Vosk: acceptWaveform failed', error);
      }
    };
    this.audioContext.createMediaStreamSource(this.stream).connect(this.processor);
    this.processor.connect(this.audioContext.destination);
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

  private setState(state: ListenerState): void {
    this.state = state;
    this.onStateChange?.(state);
  }
}
