// Per-device UI preferences. Storage can be unavailable (private mode), so never throw.
export function readPref(key: string): string | null {
  try {
    return localStorage.getItem(`lijstr.${key}`);
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string): void {
  try {
    localStorage.setItem(`lijstr.${key}`, value);
  } catch {
    // not persisted, the in-memory value still applies
  }
}
