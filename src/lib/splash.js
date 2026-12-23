/**
 * The one still screen between the ScaleEzy apps: the app's colour, its drawing and its name. It is plain HTML in
 * index.html, there before any code has loaded, so going from app to app shows one picture and never a line of loaders.
 * Whatever page the person ends on takes it away.
 */
const ARRIVING = 'scaleezy:arriving';
export const showSplash = (app) => window.scaleezySplash?.show(app, !document.documentElement.hasAttribute('data-opening'));
export const hideSplash = () => window.scaleezySplash?.hide();
/** The next page of this tab is still the same journey: it starts with the screen up (index.html reads this once). */
export const keepSplash = (app) => { try { sessionStorage.setItem(ARRIVING, app); } catch { /* private window: a plain load */ } };
