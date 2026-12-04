/**
 * Thin wrapper around the Web Speech API (recognition + synthesis), German only.
 * Rule from CLAUDE.md: while the app speaks, recognition is paused so it does not hear itself.
 */

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const LANGUAGE = 'de-DE';
/** Speech never waits longer than this for the hook below, so a slow network can't hold up cooking. */
const MAX_WAIT_BEFORE_SPEAKING_MS = 800;

/**
 * Runs before each utterance; may return a promise to wait for (e.g. music being turned down).
 * Returning undefined speaks immediately.
 */
let beforeSpeaking: (() => Promise<void> | undefined) | null = null;

export function setBeforeSpeaking(hook: (() => Promise<void> | undefined) | null): void {
  beforeSpeaking = hook;
}

function recognitionConstructor(): SpeechRecognitionConstructor | undefined {
  const scope = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

export function isRecognitionSupported(): boolean {
  return recognitionConstructor() !== undefined;
}

export function isSynthesisSupported(): boolean {
  return 'speechSynthesis' in window;
}

export function germanVoice(): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices();
  return (
    voices.find((voice) => voice.lang === LANGUAGE) ?? voices.find((voice) => voice.lang.startsWith('de'))
  );
}

export class SpeechController {
  private recognition: SpeechRecognitionLike | null = null;
  /** Counts speak/stop calls, so a text still waiting for the hook is dropped if something newer came. */
  private generation = 0;
  rate = 1;

  /** Speaks the text. Aborts any running recognition first. */
  speak(text: string): Promise<void> {
    this.stopListening();
    speechSynthesis.cancel();
    const generation = ++this.generation;
    let waiting: Promise<void> | undefined;
    try {
      waiting = beforeSpeaking?.();
    } catch (error) {
      console.warn('Before-speaking hook failed', error);
    }
    if (!waiting) return this.utter(text);
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, MAX_WAIT_BEFORE_SPEAKING_MS));
    return Promise.race([waiting.catch(() => undefined), timeout]).then(() =>
      generation === this.generation ? this.utter(text) : undefined,
    );
  }

  private utter(text: string): Promise<void> {
    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = LANGUAGE;
      utterance.rate = this.rate;
      const voice = germanVoice();
      if (voice) utterance.voice = voice;
      utterance.onend = () => resolve();
      utterance.onerror = (event) => {
        console.warn('Speech synthesis failed', event.error);
        resolve();
      };
      speechSynthesis.speak(utterance);
    });
  }

  stopSpeaking(): void {
    this.generation++;
    speechSynthesis.cancel();
  }

  /**
   * Listens for a single utterance. Resolves with the recognized text, or null on silence/no match.
   * Never starts while the app is speaking.
   */
  listenOnce(): Promise<string | null> {
    const Recognition = recognitionConstructor();
    if (!Recognition)
      return Promise.reject(new Error('Spracherkennung wird von diesem Browser nicht unterstützt.'));
    if (speechSynthesis.speaking) speechSynthesis.cancel();
    this.stopListening();

    return new Promise((resolve, reject) => {
      const recognition = new Recognition();
      this.recognition = recognition;
      recognition.lang = LANGUAGE;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      let transcript: string | null = null;
      recognition.onresult = (event) => {
        transcript = event.results[0]?.[0]?.transcript ?? null;
      };
      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        reject(new Error(`Spracherkennung fehlgeschlagen: ${event.error}`));
      };
      recognition.onend = () => {
        if (this.recognition === recognition) this.recognition = null;
        resolve(transcript);
      };
      recognition.start();
    });
  }

  stopListening(): void {
    this.recognition?.abort();
    this.recognition = null;
  }
}
