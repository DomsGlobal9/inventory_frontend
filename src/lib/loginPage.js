import { ownPath } from './switchApp';

/**
 * One login page for all of ScaleEzy, on the website (owner, 31 Dec 2026: "its unified login na"). Whoever has to sign in
 * goes there and comes back to /apps?from=website, signed in, and on to the page they wanted.
 *
 * Our own page (pages/Login) stays as the way in on every other address (this computer, previews), wherever the website does
 * not answer, and for a browser that kept nothing. from=website is the rule against going round: with it in the address
 * nobody is ever sent back to the website.
 */
const onHomeScreen = () => window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
// Kept on a phone's home screen the app has a window of its own, and another address would open outside it: our own page there.
export const LOGIN_PAGE = onHomeScreen() ? '' : import.meta.env.VITE_LOGIN_PAGE_URL ?? (window.location.hostname === 'inventory.scaleezy.com' ? 'https://www.scaleezy.com/login' : '');

/** A link by email to choose a new password: only the website has this page. */
export const FORGOT_PAGE = `${LOGIN_PAGE ? new URL(LOGIN_PAGE).origin : 'https://www.scaleezy.com'}/forgot-password?app=inventory`;

const ANSWER_MS = 3000, UP_MS = 30_000, DOWN_MS = 60_000, DOWN = 'scaleezy:website-down';

/** This page was opened by the website, after a log in there or because this browser keeps nothing for it. */
export const cameFromWebsite = () => new URLSearchParams(window.location.search).get('from') === 'website' && ['/apps', '/login'].includes(window.location.pathname);

const wasDown = () => { try { const ago = Date.now() - Number(sessionStorage.getItem(DOWN)); return ago >= 0 && ago < DOWN_MS; } catch { return false; } };
const noteDown = () => { try { sessionStorage.setItem(DOWN, String(Date.now())); } catch { /* asked again next time */ } };

/** Does the website answer? Its own picture is asked for: an error page is not a picture, and says no at once. */
let asked = null;
const answers = () => (asked ??= new Promise(done => {
  const img = new Image();
  // A yes is good for half a minute: a tab left open for hours must ask again.
  const end = (ok) => { clearTimeout(timer); img.onload = img.onerror = null; if (ok) setTimeout(() => { asked = null; }, UP_MS); else { noteDown(); asked = null; } done(ok); };
  const timer = setTimeout(() => end(false), ANSWER_MS);
  img.onload = () => end(true);
  img.onerror = () => end(false);
  img.src = `${new URL(LOGIN_PAGE).origin}/favicon.png?up=${Date.now()}`;
}));

/** Asked ahead when nobody is known in this browser, so that being sent on costs no extra wait. */
export function askAhead(nobodyKnown) {
  if (LOGIN_PAGE && nobodyKnown && !cameFromWebsite() && !wasDown()) answers();
}

/*
 * Signed out on purpose, here or in another tab: the next person starts at their own first page, never on the page the last
 * one had open.
 */
let afresh = false;
export const startAfresh = () => { afresh = true; };
export const signedInAgain = () => { afresh = false; };
export const startsAfresh = () => afresh;

/** The page to come back to. Nothing for the plain start: signing in then chooses the app and the first page itself. */
const comeBackTo = (page) => {
  if (afresh || !ownPath(page)) return null;
  const { pathname, searchParams } = new URL(page, window.location.origin);
  searchParams.delete('q'); // what was typed in a search box can be a customer's name or number: it stays in here
  const p = `${pathname}${searchParams.size ? `?${searchParams}` : ''}`;
  return p !== '/' && p !== '/dashboard' ? p : null;
};

/**
 * Go to the login page. False: it cannot be used now, and our own page is to be shown. It goes once, however many calls were
 * refused at the same time: a second go would start the trip again from the beginning.
 */
let going = null;
export const goToLoginPage = (page) => (going ??= go(page).then(gone => { setTimeout(() => { going = null; }, gone ? 10_000 : 0); return gone; }));
async function go(page) {
  if (!LOGIN_PAGE || cameFromWebsite() || wasDown()) return false;
  const next = comeBackTo(page);
  if (!await answers()) return false;
  // In place of this page: Back must not lead to a page that only sends people forward again.
  window.location.replace(`${LOGIN_PAGE}?${new URLSearchParams({ app: 'inventory', ...(next && { next }) })}`);
  return true;
}
