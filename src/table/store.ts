import { useSyncExternalStore } from "react";

/** State that outlives a render, for games whose steps wait for tiles to land. */
export class Store<State extends object> {
  #state: State;
  readonly #listeners = new Set<() => void>();

  constructor(state: State) {
    this.#state = state;
  }

  get state(): State {
    return this.#state;
  }

  protected update(change: Partial<State>): void {
    this.#state = { ...this.#state, ...change };
    this.#listeners.forEach((listener) => listener());
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
}

export function useStore<State extends object>(store: Store<State>): State {
  const read = () => store.state;
  return useSyncExternalStore(store.subscribe, read, read);
}
