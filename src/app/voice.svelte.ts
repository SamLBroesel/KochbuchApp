import { playReadyBeep } from '../lib/alarm';
import { WakeCommandSession, type WakeEvent } from '../lib/voice/wakeCommand';
import { loadVoskModel, VoskListener } from '../lib/voice/voskListener';
import { timers } from './timers.svelte';

/**
 * Hands-free control: Vosk listens locally for "Hey Koch" and the command after it, fully offline.
 * While the app speaks or an alarm rings, no audio reaches the recognizer (CLAUDE.md: the app must not
 * hear itself); after that a short grace period lets the room fall silent.
 * The view that is open decides what a command does (see `onCommand`).
 */

export type VoiceState = 'off' | 'loading' | 'ready' | 'awake' | 'error';

const POLL_MS = 150;
const GRACE_AFTER_SPEAKING_MS = 500;

class Voice {
  state = $state<VoiceState>('off');
  /** The last command as heard, shown so the user sees what the app understood. */
  heard = $state('');
  heardAt = $state(0);
  error = $state<string | null>(null);
  /** Receives the text after "Hey Koch". Set by the view that handles commands. */
  onCommand: ((text: string) => void) | null = null;

  private listener: VoskListener | null = null;
  private readonly session = new WakeCommandSession();
  private poll: ReturnType<typeof setInterval> | undefined;
  private quietSince: number | null = null;

  /** Loads the model in the background so starting is quick later. Errors show up on start. */
  prepare(): void {
    loadVoskModel().catch((error: unknown) => console.warn('Vosk model could not be preloaded', error));
  }

  async start(): Promise<void> {
    if (this.state !== 'off' && this.state !== 'error') return;
    this.error = null;
    this.state = 'loading';
    const listener = new VoskListener();
    listener.onPartial = (text) => this.handle(listener.muted ? [] : this.session.partial(text, Date.now()));
    listener.onFinal = (text) => this.handle(listener.muted ? [] : this.session.final(text, Date.now()));
    this.listener = listener;
    try {
      await listener.start();
    } catch (error) {
      this.listener = null;
      this.state = 'error';
      this.error = describeError(error);
      return;
    }
    if (this.listener !== listener) {
      // Stopped while loading.
      listener.stop();
      return;
    }
    this.state = 'ready';
    clearInterval(this.poll);
    this.poll = setInterval(() => this.update(), POLL_MS);
  }

  stop(): void {
    clearInterval(this.poll);
    this.listener?.stop();
    this.listener = null;
    this.session.reset();
    this.state = 'off';
  }

  /** Android starts audio suspended without a tap; call from a pointer event. */
  resumeAudio(): void {
    this.listener?.resumeAudio();
  }

  private update(): void {
    const listener = this.listener;
    if (!listener) return;
    const now = Date.now();
    if (speechSynthesis.speaking || timers.ringing) {
      this.quietSince = null;
      if (!listener.muted) {
        listener.muted = true;
        this.session.reset();
        if (this.state === 'awake') this.state = 'ready';
      }
    } else if (listener.muted) {
      this.quietSince ??= now;
      if (now - this.quietSince >= GRACE_AFTER_SPEAKING_MS) listener.muted = false;
    }
    this.handle(this.session.tick(now));
  }

  private handle(events: WakeEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case 'wake':
          this.state = 'awake';
          playReadyBeep();
          break;
        case 'timeout':
          this.state = 'ready';
          break;
        case 'command':
          this.state = 'ready';
          this.heard = event.text;
          this.heardAt = Date.now();
          this.onCommand?.(event.text);
          break;
      }
    }
  }
}

function describeError(error: unknown): string {
  if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
    return 'Kein Zugriff auf das Mikrofon. Bitte in den Browser-Einstellungen erlauben.';
  }
  if (error instanceof DOMException && error.name === 'NotFoundError') return 'Kein Mikrofon gefunden.';
  const message = error instanceof Error ? error.message : String(error);
  return navigator.onLine
    ? message
    : 'Das Sprachmodell ist noch nicht auf dem Gerät. Bitte einmal mit Internet starten.';
}

export const voice = new Voice();
