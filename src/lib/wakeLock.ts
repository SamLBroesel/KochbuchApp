/**
 * Keeps the screen on while cooking. The browser drops the lock when the page becomes hidden,
 * so it is re-acquired when the page is visible again.
 */
export class ScreenWakeLock {
  private sentinel: WakeLockSentinel | null = null;
  private wanted = false;

  static isSupported(): boolean {
    return 'wakeLock' in navigator;
  }

  async acquire(): Promise<void> {
    this.wanted = true;
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    await this.request();
  }

  async release(): Promise<void> {
    this.wanted = false;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    await this.sentinel?.release();
    this.sentinel = null;
  }

  get active(): boolean {
    return this.sentinel !== null && !this.sentinel.released;
  }

  private async request(): Promise<void> {
    if (!ScreenWakeLock.isSupported()) return;
    this.sentinel = await navigator.wakeLock.request('screen');
  }

  private readonly onVisibilityChange = (): void => {
    if (this.wanted && document.visibilityState === 'visible' && !this.active) {
      this.request().catch((error: unknown) => console.warn('Wake lock re-acquire failed', error));
    }
  };
}
