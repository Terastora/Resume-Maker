import { useLayoutEffect, useRef, useState } from 'preact/hooks';

export interface Store<T> {
  get(): T;
  set(patch: Partial<T>): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...patch };
      for (const l of [...listeners]) l();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Re-renders only when the selected value changes. */
export function useStore<T extends object, S>(store: Store<T>, select: (s: T) => S): S {
  const [, refresh] = useState(0);
  const latest = useRef(select);
  latest.current = select;
  const value = select(store.get());
  const seen = useRef(value);
  seen.current = value;
  useLayoutEffect(() => {
    const check = () => {
      if (!Object.is(latest.current(store.get()), seen.current)) refresh((n) => n + 1);
    };
    check();
    return store.subscribe(check);
  }, [store]);
  return value;
}
