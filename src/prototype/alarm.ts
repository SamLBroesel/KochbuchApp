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
