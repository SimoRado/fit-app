/** One native purchase or restore at a time, including across paywall remounts. */
export class PurchaseFlight {
  private releaseCurrent: (() => void) | null = null;
  private idle: Promise<void> = Promise.resolve();

  acquire(): (() => void) | null {
    if (this.releaseCurrent) return null;
    let finish!: () => void;
    this.idle = new Promise<void>(resolve => { finish = resolve; });
    const release = () => {
      if (this.releaseCurrent !== release) return;
      this.releaseCurrent = null;
      finish();
    };
    this.releaseCurrent = release;
    return release;
  }

  waitForIdle(): Promise<void> { return this.idle; }
  get busy(): boolean { return this.releaseCurrent !== null; }
}

export const purchaseFlight = new PurchaseFlight();
