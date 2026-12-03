/** Short three-beep alarm via Web Audio, so no audio file is needed. */
export function playAlarm(): void {
  const context = new AudioContext();
  const beepSeconds = 0.25;
  for (let i = 0; i < 3; i++) {
    const start = context.currentTime + i * 0.4;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.4, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + beepSeconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + beepSeconds);
  }
  setTimeout(() => void context.close(), 2000);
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
