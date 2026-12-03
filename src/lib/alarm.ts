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

/** Duration of one pattern: six pulses with short gaps. */
const PATTERN_MS = PULSE_FREQUENCIES.length * (PULSE_SECONDS + 0.06) * 1000;

/**
 * Alarm sequence: pattern, spoken announcement, pattern again, then it ends by itself.
 * Returns a function that cuts the sequence short. Uses Web Audio, so no audio file is needed.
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
    playPattern(context);
    await wait(PATTERN_MS + 200);
    if (stopped) return;
    await announce();
    if (stopped) return;
    playPattern(context);
    await wait(PATTERN_MS + 200);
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
