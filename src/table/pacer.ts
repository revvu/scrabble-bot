/** Decides when the next word of a watched game may be played. */
export class Pacer {
  #paused = false;
  #steps = 0;
  #wake: (() => void) | undefined;

  setPaused(paused: boolean): void {
    this.#paused = paused;
    if (!paused) this.#wake?.();
  }

  /** Allows one word, now if a word is not being played. */
  step(): void {
    this.#steps = 1;
    this.#wake?.();
  }

  /** Ends the current wait, so that a stopped game can finish. */
  stop(): void {
    this.#steps = 1;
    this.#paused = false;
    this.#wake?.();
  }

  /** Waits the given time, for as long as the game is paused, or until the next step. */
  async next(ms: number): Promise<void> {
    if (this.#steps === 0) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const time = new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)));
      await Promise.race([time, this.#woken()]);
      clearTimeout(timer);
    }
    while (this.#paused && this.#steps === 0) await this.#woken();
    this.#steps = 0;
  }

  #woken(): Promise<void> {
    return new Promise((resolve) => (this.#wake = resolve));
  }
}
