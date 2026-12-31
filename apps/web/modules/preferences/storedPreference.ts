/**
 * A reading preference the browser remembers under one localStorage key: the
 * site is a static export, so nothing server-side holds it per reader. A page
 * shows the fallback until the stored value is read, so every reader gets the
 * same HTML.
 */

export type StoredPreference<Value> = {
  /** The stored value, or the fallback when nothing is stored. */
  read: () => Value;
  /** Store the value (or clear the key, when its encoder returns undefined). */
  write: (value: Value) => void;
  /** Listen for changes: made here, or in another tab of the site. */
  subscribe: (listener: () => void) => () => void;
};

/**
 * One preference, stored as a string in localStorage: its key, what the page
 * shows when nothing is stored, and how the stored string maps to and from the
 * value. Readers subscribed while mounted re-render on every change.
 */
export function createStoredPreference<Value>({
  key,
  fallback,
  encode,
  decode,
}: {
  /** The localStorage key, shared with every page reading the preference. */
  key: string;
  /** What the page shows when nothing is stored. */
  fallback: Value;
  /** The value as stored; undefined removes the key. */
  encode: (value: Value) => string | undefined;
  /** The stored string as the value, falling back when it is not one. */
  decode: (raw: string) => Value;
}): StoredPreference<Value> {
  const listeners = new Set<() => void>();

  // A browser can refuse storage (a private window, site data blocked): the
  // choice then lives in memory for the tab, so the page still follows it.
  let inMemory: Value | undefined;

  const read = (): Value => {
    if (typeof window === 'undefined') return fallback;

    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? fallback : decode(raw);
    } catch {
      return inMemory ?? fallback;
    }
  };

  const write = (value: Value): void => {
    inMemory = value;
    try {
      const raw = encode(value);
      if (raw === undefined) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, raw);
      }
    } catch {
      // Storage refused the write: the in-memory choice stands for this tab.
    }

    for (const listener of listeners) listener();
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === key) listener();
    };
    window.addEventListener('storage', onStorage);

    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  };

  return { read, write, subscribe };
}
