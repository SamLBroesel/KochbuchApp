import {
  authorizeUrl,
  challengeFor,
  codeExchangeBody,
  createVerifier,
  parseRedirect,
  parseStoredTokens,
  SPOTIFY_TOKEN_URL,
  tokensFromResponse,
  type SpotifyTokens,
} from '../lib/spotify/auth';
import { MusicDucker } from '../lib/spotify/ducking';
import { SpotifyClient, SpotifySignInError } from '../lib/spotify/spotifyClient';
import { setBeforeSpeaking } from '../lib/voice/speech';
import { routeHref } from './routes';
import { timers } from './timers.svelte';
import { voice } from './voice.svelte';

/**
 * Turns Spotify down while the app listens after "Hey Koch", reads aloud or rings, and back up afterwards.
 * Spotify plays on another device (Echo, Connect speaker); the app only changes that device's volume through
 * the Spotify Web API. Optional: without a connection, or offline, nothing changes and cooking works as before.
 */

const TOKENS_KEY = 'kochbuch.spotify';
const CLIENT_ID_KEY = 'kochbuch.spotifyClientId';
const LEVEL_KEY = 'kochbuch.spotifyDuckLevel';
/** Sign-in in progress; localStorage, because on Android the redirect may come back in another tab. */
const PENDING_KEY = 'kochbuch.spotifyPending';

export const DEFAULT_DUCK_LEVEL = 25;
const POLL_MS = 250;
/** After asking to speak, the poll keeps the music low until speech has actually started. */
const SPEECH_START_BRIDGE_MS = 1500;
const TEST_DURATION_MS = 3000;

class Music {
  // Both read right away, not in init(): the settings page may be built before App's onMount runs.
  /** Volume while lowered, in percent of the normal volume. */
  level = $state(storedLevel());
  /** Entered in the settings, else the repository variable baked in at build time. */
  clientId = $state(localStorage.getItem(CLIENT_ID_KEY) || (import.meta.env.VITE_SPOTIFY_CLIENT_ID ?? ''));
  connected = $state(false);
  lowered = $state(false);
  error = $state('');

  private ducker: MusicDucker | null = null;
  private poll: ReturnType<typeof setInterval> | undefined;
  private speechRequestedAt = Number.NEGATIVE_INFINITY;
  private testUntil = 0;

  /** The address Spotify sends the user back to; must be registered in the Spotify app exactly like this. */
  get redirectUri(): string {
    return location.origin + location.pathname;
  }

  /** Loads settings and tokens, finishes a sign-in coming back from Spotify, starts watching. */
  async init(): Promise<void> {
    await this.completeSignIn();
    this.loadTokens();
    setBeforeSpeaking(() => this.prepareForSpeech());
    // Sign-in finished in another tab (Android may open the redirect in the browser instead of the app).
    window.addEventListener('storage', (event) => {
      if (event.key === TOKENS_KEY) this.loadTokens();
    });
  }

  setClientId(value: string): void {
    this.clientId = value.trim();
    if (this.clientId) localStorage.setItem(CLIENT_ID_KEY, this.clientId);
    else localStorage.removeItem(CLIENT_ID_KEY);
  }

  setLevel(value: number): void {
    this.level = Math.max(5, Math.min(90, Math.round(value)));
    localStorage.setItem(LEVEL_KEY, String(this.level));
  }

  /** Leaves the app for the Spotify sign-in page. */
  async connect(): Promise<void> {
    if (!this.clientId) throw new Error('Bitte zuerst die Client-ID der Spotify-App eintragen.');
    const verifier = createVerifier((bytes) => crypto.getRandomValues(bytes));
    const state = createVerifier((bytes) => crypto.getRandomValues(bytes), 16);
    localStorage.setItem(
      PENDING_KEY,
      JSON.stringify({ verifier, state, clientId: this.clientId, redirectUri: this.redirectUri }),
    );
    const challenge = await challengeFor(verifier, crypto.subtle);
    location.assign(
      authorizeUrl({ clientId: this.clientId, redirectUri: this.redirectUri, challenge, state }),
    );
  }

  disconnect(): void {
    localStorage.removeItem(TOKENS_KEY);
    this.stopWatching();
    this.connected = false;
    this.lowered = false;
    this.error = '';
  }

  /** Turns the music down for a few seconds, to try the level. */
  test(): void {
    this.testUntil = Date.now() + TEST_DURATION_MS;
    this.tick();
  }

  /** Hook before speaking: turn down first, so the first words are not drowned out. */
  private prepareForSpeech(): Promise<void> | undefined {
    if (!this.ducker || this.ducker.isLowered) return undefined;
    const now = Date.now();
    this.speechRequestedAt = now;
    return this.ducker.update(true, now);
  }

  private async completeSignIn(): Promise<void> {
    const redirect = parseRedirect(location.search);
    if (redirect.kind === 'none') return;
    const pending = readPending();
    localStorage.removeItem(PENDING_KEY);
    // Remove ?code=… from the address and continue on the settings page.
    history.replaceState(null, '', location.pathname + routeHref({ name: 'settings' }));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    if (!pending || pending.state !== redirect.state) {
      this.error = 'Die Spotify-Anmeldung passt nicht zu dieser Sitzung. Bitte noch einmal verbinden.';
      return;
    }
    if (redirect.kind === 'error') {
      this.error =
        redirect.error === 'access_denied'
          ? 'Die Spotify-Anmeldung wurde abgebrochen.'
          : `Spotify-Anmeldung fehlgeschlagen: ${redirect.error}`;
      return;
    }
    try {
      const response = await fetch(SPOTIFY_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: codeExchangeBody({ ...pending, code: redirect.code }),
      });
      const json: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(`Spotify-Anmeldung fehlgeschlagen (${response.status}).`);
      this.saveTokens(tokensFromResponse(json, pending.clientId, Date.now()));
      this.error = '';
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    }
  }

  private saveTokens(tokens: SpotifyTokens): void {
    localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
  }

  private loadTokens(): void {
    const tokens = parseStoredTokens(localStorage.getItem(TOKENS_KEY));
    this.stopWatching();
    this.connected = tokens !== null;
    if (!tokens) return;
    const client = new SpotifyClient(tokens, (fresh) => this.saveTokens(fresh));
    this.ducker = new MusicDucker(
      client,
      () => this.level,
      (error) => this.report(error),
    );
    this.poll = setInterval(() => this.tick(), POLL_MS);
  }

  private stopWatching(): void {
    clearInterval(this.poll);
    this.poll = undefined;
    this.ducker = null;
  }

  private tick(): void {
    const ducker = this.ducker;
    if (!ducker) return;
    const now = Date.now();
    const needed =
      voice.state === 'awake' ||
      speechSynthesis.speaking ||
      timers.ringing ||
      now - this.speechRequestedAt < SPEECH_START_BRIDGE_MS ||
      now < this.testUntil;
    void ducker.update(needed, now).then(() => {
      this.lowered = ducker.isLowered;
    });
  }

  private report(error: unknown): void {
    if (error instanceof SpotifySignInError) this.disconnect();
    this.error = error instanceof Error ? error.message : String(error);
    // Offline is expected now and then; the music simply stays as it is.
    if (navigator.onLine) console.warn('Spotify volume control failed', error);
  }
}

function storedLevel(): number {
  const level = Number(localStorage.getItem(LEVEL_KEY));
  return level > 0 && level < 100 ? level : DEFAULT_DUCK_LEVEL;
}

interface PendingSignIn {
  verifier: string;
  state: string;
  clientId: string;
  redirectUri: string;
}

function readPending(): PendingSignIn | null {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as Partial<PendingSignIn> | null;
    if (!value?.verifier || !value.state || !value.clientId || !value.redirectUri) return null;
    return value as PendingSignIn;
  } catch {
    return null;
  }
}

export const music = new Music();
