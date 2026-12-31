/**
 * Single source of truth for runtime configuration.
 *
 * `http://localhost:4006/api/v1` used to be duplicated as a fallback in three separate
 * files (api.ts, errorReporter.js, GarmentPhotoshootUploader.jsx). If VITE_API_URL were
 * ever missing from a production build, the deployed app would quietly call localhost --
 * every request failing in the browser with a network error that says nothing about the
 * real cause, on a site that looks like it loaded fine.
 *
 * VITE_* values are inlined at BUILD time, so a missing one cannot be corrected at
 * runtime: the bundle is simply wrong and must be rebuilt. Failing loudly is therefore the
 * only honest option -- the app is completely non-functional without an API either way,
 * and this at least names the reason in the console instead of leaving 40 failed requests
 * to be reverse-engineered.
 *
 * The localhost default is kept for local development only, where it is genuinely correct.
 */
const configuredApiUrl = import.meta.env.VITE_API_URL as string | undefined;

if (!configuredApiUrl && import.meta.env.PROD) {
  const message =
    'VITE_API_URL is not set. This build cannot reach any backend. ' +
    'Set it on the hosting provider (including the /api/v1 path, no trailing slash) and rebuild.';
  console.error(`[config] ${message}`);
  throw new Error(message);
}

/**
 * Safari, and every browser on an iPhone or iPad, refuses cookies set by another site (28 Dec 2026: "in Safari, after
 * logging in it gets logged out"). The app is on scaleezy.com and the API on domsglobal.co, so the sign-in was accepted,
 * its cookie dropped, and the next call sent the person back to Log in.
 *
 * Those browsers call the API through the app's own address instead: vercel.json passes /api/v1 on to the API, and the
 * cookie then belongs to scaleezy.com. Everyone else keeps the direct, shorter way. Brave is known by name too; a private
 * window is found out just before signing in (lib/road.ts) and remembered. Once the API has a scaleezy.com name of its
 * own, the two are one site, this is false for everybody, and it can go.
 */
const siteOf = (host: string) => host.split('.').slice(-2).join('.');
const anotherSite = (apiUrl: string, pageHost: string) => /^https?:/i.test(apiUrl) && siteOf(new URL(apiUrl).hostname) !== siteOf(pageHost);
export function throughOwnAddress(apiUrl: string, pageHost: string, vendor: string, brave = false): boolean {
  return (brave || /^Apple/i.test(vendor)) && anotherSite(apiUrl, pageHost);
}

/** The server's own address. For calls that need no login and are limited per visitor's address (signing up): through the
 *  app's address, everybody on Safari would share one allowance. */
export const DIRECT_API_URL = configuredApiUrl || 'http://localhost:4006/api/v1';
const OWN = '/api/v1', KEPT = 'scaleezy:own-address';
const built = import.meta.env.PROD && typeof window !== 'undefined';
const wasFoundOut = () => { try { return localStorage.getItem(KEPT) === '1'; } catch { return false; } };
/** Whether the way can still be in doubt: a built app whose API is another site. */
export const mayNeedOwnAddress = built && anotherSite(DIRECT_API_URL, window.location.hostname);
let base = mayNeedOwnAddress && (wasFoundOut() || throughOwnAddress(DIRECT_API_URL, window.location.hostname, navigator.vendor || '', 'brave' in navigator)) ? OWN : DIRECT_API_URL;

/** Where the API is called now. Ask each time: signing in can change it. */
export const apiBase = () => base;
export function takeOwnAddress() {
  base = OWN;
  try { localStorage.setItem(KEPT, '1'); } catch { /* found out again next time */ }
}
/** Back to the direct way: this browser took the sign-in cookie there after all. */
export function takeDirectAddress() {
  base = DIRECT_API_URL;
  try { localStorage.removeItem(KEPT); } catch { /* nothing was kept */ }
}
