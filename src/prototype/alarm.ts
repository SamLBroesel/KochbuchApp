const ALARM_REPEAT_MS = 4000;
const ALARM_MAX_MS = 2 * 60_000;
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

/**
 * Rings a loud alarm pattern every few seconds until the returned stop function is called,
 * at most two minutes. Uses Web Audio, so no audio file is needed.
 */
export function startAlarm(): () => void {
  const context = new AudioContext();
  playPattern(context);
  const repeat = setInterval(() => playPattern(context), ALARM_REPEAT_MS);
  let stopped = false;
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    clearInterval(repeat);
    clearTimeout(limit);
    navigator.vibrate?.(0);
    void context.close();
  };
  const limit = setTimeout(stop, ALARM_MAX_MS);
  return stop;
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
