/**
 * The one still screen between the ScaleEzy apps: the app's colour, its drawing and its name. It is plain HTML in
 * index.html, there before any code has loaded, so going from app to app shows one picture and never a line of loaders.
 * Whatever page the person ends on takes it away.
 */
const ARRIVING = 'scaleezy:arriving';
export const showSplash = (app) => window.scaleezySplash?.show(app, !document.documentElement.hasAttribute('data-opening'));
export const hideSplash = () => window.scaleezySplash?.hide();

/*
 * Lifted only from a finished page (23 Dec, the owner: "flickering too many times"): it used to lift as soon as the frame
 * of the page was there, and the store, the figures and the cards then came in one by one. Quiet for a moment means no
 * answer on its way (lib/api.ts counts them) and nothing on the page still loading. Never longer than MOST.
 */
let waiting = 0;
export const callBegan = () => { waiting += 1; };
export const callEnded = () => { waiting = Math.max(0, waiting - 1); };
const MOST = 3500, LOADING = '.ov-skel, .page-loading-bar, [aria-busy="true"], .animate-spin';
export function hideSplashWhenReady() {
  const html = document.documentElement, from = performance.now();
  let quiet = 0;
  const look = () => {
    if (!html.hasAttribute('data-opening') || html.classList.contains('opening-done')) return;
    quiet = waiting || document.querySelector('#root')?.querySelector(LOADING) ? 0 : quiet + 1;
    if (quiet > 3 || performance.now() - from > MOST) hideSplash();
    else setTimeout(look, 40);
  };
  look();
}
/** The next page of this tab is still the same journey: it starts with the screen up (index.html reads this once). */
export const keepSplash = (app) => { try { sessionStorage.setItem(ARRIVING, app); } catch { /* private window: a plain load */ } };
