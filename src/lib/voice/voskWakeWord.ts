import { VoskListener } from './voskListener';
import { containsWakePhrase } from './wakeWord';

/**
 * Prototype wake word detector (phase 1): on "Hey Koch" it releases the microphone so the Web Speech API
 * can take over. Cooking mode uses VoskListener with WakeCommandSession instead, where Vosk also
 * recognizes the command.
 */

export type WakeWordState = 'idle' | 'loading' | 'listening' | 'paused';

export class VoskWakeWordDetector {
  private readonly listener = new VoskListener();
  private onWake: (() => void) | null = null;
  state: WakeWordState = 'idle';
  /** Text Vosk currently hears, shown in the prototype. */
  onText: ((text: string) => void) | null = null;
  onStateChange: ((state: WakeWordState) => void) | null = null;

  constructor() {
    const check = (text: string): void => {
      this.onText?.(text);
      if (this.state === 'listening' && containsWakePhrase(text)) this.onWake?.();
    };
    this.listener.onPartial = check;
    this.listener.onFinal = check;
    this.listener.onStateChange = (state) => {
      if (state !== 'idle' || this.state !== 'paused') this.setState(state);
    };
  }

  /** Must be called from a user gesture (microphone, audio). */
  start(onWake: () => void): Promise<void> {
    this.onWake = onWake;
    return this.listener.start();
  }

  /** Releases the microphone but keeps the model loaded, e.g. while Web Speech listens. */
  pause(): void {
    this.setState('paused');
    this.listener.stop();
  }

  resume(): Promise<void> {
    return this.listener.start();
  }

  stop(): void {
    this.onWake = null;
    this.state = 'idle';
    this.listener.stop();
    this.setState('idle');
  }

  private setState(state: WakeWordState): void {
    this.state = state;
    this.onStateChange?.(state);
  }
}
