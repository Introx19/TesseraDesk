export const STORAGE_EVENT = 'tesseradesk-storage';

/**
 * Safely read and parse a JSON value from localStorage.
 * Returns `fallback` when the key is missing/empty, JSON is invalid,
 * storage is inaccessible, or the optional `validate` type guard fails.
 */
export function loadJSON<T>(
  key: string,
  fallback: T,
  validate?: (val: unknown) => val is T
): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null || raw === '') {
      return fallback;
    }
    const parsed: unknown = JSON.parse(raw);
    if (validate && !validate(parsed)) {
      return fallback;
    }
    return parsed as T;
  } catch {
    // Ignore storage access errors or malformed JSON and return fallback
    return fallback;
  }
}

/**
 * Serialize `value` to JSON in localStorage and notify same-window subscribers.
 * Returns `false` if serialization or storage write fails (e.g. QuotaExceededError).
 */
export function saveJSON<T>(key: string, value: T): boolean {
  try {
    const serialized = JSON.stringify(value);
    if (typeof serialized !== 'string') {
      return false;
    }
    localStorage.setItem(key, serialized);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: { key } }));
    }
    return true;
  } catch {
    // Ignore QuotaExceededError / serialization / storage errors and report failure via false
    return false;
  }
}

/**
 * Subscribe to changes for `key` across both cross-window `storage` events
 * and same-window `tesseradesk-storage` custom events. Returns an unsubscribe function.
 */
export function subscribeKey(key: string, onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === key || e.key === null) {
      onChange();
    }
  };
  const onCustomStorage = (e: Event) => {
    const customEvent = e as CustomEvent<{ key?: string }>;
    if (customEvent.detail?.key === key) {
      onChange();
    }
  };

  window.addEventListener('storage', onStorage);
  window.addEventListener(STORAGE_EVENT, onCustomStorage);

  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(STORAGE_EVENT, onCustomStorage);
  };
}
