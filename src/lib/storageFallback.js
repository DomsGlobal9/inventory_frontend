/*
 * A browser told to block ALL cookies also refuses localStorage and sessionStorage: only touching them throws, which
 * stopped every page, the sign-in page included, on "Something went wrong" (28 Dec 2026). Such a browser gets a
 * stand-in that lasts as long as the page is open. Imported first in main.jsx, before anything reads storage.
 */
class MemoryStorage {
  #kept = new Map();
  get length() { return this.#kept.size; }
  key(i) { return [...this.#kept.keys()][i] ?? null; }
  getItem(k) { return this.#kept.get(String(k)) ?? null; }
  setItem(k, v) { this.#kept.set(String(k), String(v)); }
  removeItem(k) { this.#kept.delete(String(k)); }
  clear() { this.#kept.clear(); }
}

for (const name of ['localStorage', 'sessionStorage']) {
  try { void window[name].length; } catch {
    try { Object.defineProperty(window, name, { value: new MemoryStorage(), configurable: true }); } catch { /* as it was */ }
  }
}

/** True when this browser keeps no cookie even for our own address, so nobody could stay signed in here. */
export function cookiesBlocked() {
  try {
    document.cookie = 'scaleezy_can_keep=1; path=/; max-age=30; SameSite=Lax';
    return !document.cookie.includes('scaleezy_can_keep=1');
  } catch { return true; }
}
