/** The alarm sound (relative, like the speech model, so the build works under any base path). */
const ALARM_SOUND_PATH = 'sounds/Wecker.mp3';

let soundBytes: Promise<ArrayBuffer | null> | null = null;

/**
 * Loads the alarm sound once and keeps it in memory, so it plays even if the network is gone later.
 * The service worker precaches it as well. Resolves to null if it cannot be loaded.
 */
export function preloadAlarmSound(): Promise<ArrayBuffer | null> {
  soundBytes ??= fetch(ALARM_SOUND_PATH)
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .catch((error: unknown) => {
      console.warn('Alarm sound could not be loaded, using the built-in tones', error);
      return null;
    });
  return soundBytes;
}

async function decodeAlarmSound(context: AudioContext): Promise<AudioBuffer | null> {
  const bytes = await preloadAlarmSound();
  if (!bytes) return null;
  try {
    // decodeAudioData detaches its input, so decode a copy.
    return await context.decodeAudioData(bytes.slice(0));
  } catch (error) {
    console.warn('Alarm sound could not be decoded, using the built-in tones', error);
    return null;
  }
}

/** Plays the alarm sound and returns how long it lasts in ms. */
function playSound(context: AudioContext, sound: AudioBuffer): number {
  const source = context.createBufferSource();
  source.buffer = sound;
  source.connect(context.destination);
  source.start();
  navigator.vibrate?.([500, 200, 500, 200, 500]);
  return sound.duration * 1000;
}

const PULSE_SECONDS = 0.18;
/** Alternating high tones cut through kitchen noise better than a single soft sine beep. */
const PULSE_FREQUENCIES = [988, 1319, 988, 1319, 988, 1319];

function playPattern(context: AudioContext): void {
  PULSE_FREQUENCIES.forEach((frequency, index) => {
    const start = context.currentTime + index * (PULSE_SECONDS + 0.06);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'square';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.9, start + 0.01);
    gain.gain.setValueAtTime(0.9, start + PULSE_SECONDS - 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + PULSE_SECONDS);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + PULSE_SECONDS);
  });
  navigator.vibrate?.([500, 200, 500, 200, 500]);
}

/** Fallback if the sound file is missing: six alternating pulses with short gaps. */
const PATTERN_MS = PULSE_FREQUENCIES.length * (PULSE_SECONDS + 0.06) * 1000;

/**
 * Alarm sequence: alarm sound, spoken announcement, alarm sound again, then it ends by itself.
 * Returns a function that cuts the sequence short. Plays public/sounds/Wecker.mp3 via Web Audio;
 * if that cannot be loaded, generated tones stand in.
 */
export function ringAlarm(announce: () => Promise<void>): { stop: () => void; finished: Promise<void> } {
  const context = new AudioContext();
  let stopped = false;
  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    navigator.vibrate?.(0);
    void context.close();
  };

  const finished = (async () => {
    const sound = await decodeAlarmSound(context);
    const play = (): number => {
      if (sound) return playSound(context, sound);
      playPattern(context);
      return PATTERN_MS;
    };
    if (stopped) return;
    await wait(play() + 200);
    if (stopped) return;
    await announce();
    if (stopped) return;
    await wait(play() + 200);
    stop();
  })();

  return { stop, finished };
}

/** Short single beep signalling "I am listening" after the wake word. */
export function playReadyBeep(): void {
  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = 660;
  gain.gain.setValueAtTime(0.3, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.15);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.15);
  setTimeout(() => void context.close(), 500);
}
