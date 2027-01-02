// What the tab remembers, so a visitor back from a Case study carries on where they were.
// The privacy page names the key and what is in it.
const KEY = 'film';

export interface Progress {
  /** Slugs of the opened projects. */
  opened: string[];
  /** When the visit began, in milliseconds since 1970. */
  started: number;
}

// A browser set to block storage throws on any use of it; the film then keeps its progress only while the page lives.
export function loadProgress(): Progress | null {
  try {
    const { opened, started } = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') ?? {};
    return Array.isArray(opened) && Number.isFinite(started) ? { opened, started } : null;
  } catch {
    return null;
  }
}

export function storageReadable(): boolean {
  try {
    sessionStorage.getItem(KEY);
    return true;
  } catch {
    return false;
  }
}

export function saveProgress(progress: Progress) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(progress));
  } catch {}
}

export function forgetProgress() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}
