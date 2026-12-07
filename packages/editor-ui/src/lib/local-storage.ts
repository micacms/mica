/** The browser's storage for an editor's own choices, such as the preview's width or a list's columns. */

/** The stored value, or null: also when the browser keeps no storage, as some private windows. */
export function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Stores the value; without storage, the choice lasts until the page loads again. */
export function store(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // No storage.
  }
}
