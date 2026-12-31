/// <reference types="vite/client" />
import axios from 'axios';
import { apiBase } from './config';
import { settleRoad } from './road';
import { callBegan, callEnded } from './splash';
import { askAhead, cameFromWebsite, goToLoginPage } from './loginPage';

const api = axios.create({
  baseURL: apiBase(),
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // Required to send HttpOnly cookies
  // No timeout was set, so axios defaulted to none and every request in the app could hang
  // for ever. That is not theoretical: publishing a product created the product, then awaited
  // an image upload that never settled, leaving the button spinning "SAVING..." on a page the
  // user could not leave -- with the success toast already shown and the only apparent escape
  // being to press publish again and create a duplicate.
  //
  // Deliberately generous rather than tight. This backend averages well over a second per
  // round trip and some endpoints do real work per item (bulk variant creation, drafting a
  // purchase order per supplier), so a short timeout would turn slow-but-working into
  // broken. 90s is far longer than any healthy request here and still turns "hangs for ever"
  // into an error the user can act on.
  timeout: 90000
});

// Must match AuthContext.jsx's STORAGE_KEY — this used to be a different string
// ('scaleezy_auth'), so the 401 handler below was clearing a localStorage key nobody
// ever wrote to, leaving the real stored user behind until the next session check.
/**
 * Pages a signed-out visitor is entitled to see.
 *
 * An explicit list rather than something inferred, because being wrong in the other direction
 * is worse: a page that DOES need a session but is listed here would leave someone staring at
 * a broken screen instead of being asked to sign in. Add a path only when the page genuinely
 * works with nobody logged in.
 */
// /whats-new was removed (25 Nov 2026) and now forwards to the home page; kept here so an old link is not sent to Log in.
// /support-visit: ScaleEzy support on the way in from Super Admin, with nobody signed in yet. It was missing (found 31 Dec 2026),
// so the session check could send them to Log in before the shop had opened.
const PUBLIC_PATHS = ['/', '/login', '/signup', '/whats-new', '/open', '/connect', '/support-visit'];

const STORAGE_KEY = 'scaleezy_auth_user';
export const LOCATION_STORAGE_KEY = 'scaleezy_location_id';

{
  // On its way to the login page already, most likely: a page of the app, opened where nobody is known.
  const at = window.location.pathname;
  if (at === '/login' || !(PUBLIC_PATHS.includes(at) || /^\/(help|platformconsole)(\/|$)/.test(at))) askAhead(!localStorage.getItem(STORAGE_KEY));
}

export function getStoredLocationId(): string | null {
  return localStorage.getItem(LOCATION_STORAGE_KEY);
}

/** The calls that sign somebody in: the way to the server is settled before them (lib/road.ts). */
const SIGNS_IN = ['/auth/login', '/auth/open', '/auth/admin/login'];

api.interceptors.request.use(
  async (config) => {
    callBegan();
    if (config.url && SIGNS_IN.includes(config.url)) await settleRoad();
    config.baseURL = apiBase();
    const locationId = getStoredLocationId();
    if (locationId) {
      config.headers['x-location-id'] = locationId;
    }
    // Token and ClientID are now securely managed by cookies and the Auth Layer!
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => {
    callEnded();
    // Our backend wraps responses in { success, data, meta }
    // We can unwrap it here for convenience if desired, but
    // to preserve meta, we'll return the whole response.data
    return response.data;
  },
  (error) => {
    callEnded();
    if (error.response?.status === 401) {
      // The Platform Admin console is a completely separate auth realm (its own cookie,
      // its own login page) -- a 401 there (e.g. an unauthenticated session check on
      // mount) must never bounce the visitor into the client-facing /login page, and
      // must never clear the unrelated client auth storage key.
      if (window.location.pathname.startsWith('/platformconsole')) {
        return Promise.reject(error.response?.data || error);
      }

      // Nor from a page that never required a session in the first place.
      //
      // The landing page runs a session check on mount, as every page does. For a visitor who
      // has never signed in, that check correctly returns 401 -- and this handler was reading
      // it as "your session expired" and sending them to /login. So every prospective customer
      // who opened the marketing site was thrown to a login screen before reading a word of
      // it, and the only people who could see the sales pitch were the ones who had already
      // bought.
      //
      // A 401 on a public page is the expected answer, not a failure: it means nobody is
      // signed in, which those pages are built to handle themselves.
      // The Help Center is a whole public tree, /help and everything under it.
      const path = window.location.pathname;
      // So is arriving from the website's login page: pages/AppDoor says what happens when nobody is signed in after all.
      if (PUBLIC_PATHS.some(p => path === p) || path === '/help' || path.startsWith('/help/') || cameFromWebsite()) {
        // With its status: without it the session check took this plain "nobody is signed in" for a server it could not
        // reach, and went on showing the person from last time (23 Dec 2026).
        const said = error.response.data;
        return Promise.reject(said && typeof said === 'object' ? Object.assign(said, { statusCode: 401 }) : error);
      }

      // Session was rejected/expired — send the user back to login, and afterwards to this very page. The page stays as it
      // is until then: no loader in between.
      const page = path + window.location.search;
      localStorage.removeItem(STORAGE_KEY);
      if (!path.startsWith('/login')) {
        goToLoginPage(page).then(gone => { if (!gone) window.location.href = '/login'; });
      }
    }
    // A timeout has no error.response, so it would otherwise reject with a raw axios error
    // whose message is "timeout of 90000ms exceeded" -- accurate, and meaningless to a shop
    // owner. Give it the same { message } shape every caller already reads.
    if (error.code === 'ECONNABORTED') {
      return Promise.reject({
        message: 'The server took too long to respond. Check your connection and try again.'
      });
    }

    // Likewise for a request that never reached the server at all.
    if (!error.response && error.code === 'ERR_NETWORK') {
      return Promise.reject({
        message: 'Could not reach the server. Check your connection and try again.'
      });
    }

    // Handle global API errors (e.g., 401 Unauthorized)
    // The body is what every screen reads (its message), but it says nothing about WHICH refusal
    // this was. Without the status on it, the global handler could not tell a 404 from a real
    // fault, so deleting a shelf showed "That shelf was not found." in red right after the green
    // "removed" -- the list simply asking again for the thing that had just gone.
    const body = error.response?.data;
    // Refused for a permission this screen thought the person had: their role was changed while
    // they worked. Ask AuthContext to read the permissions again so the button goes away.
    if (error.response?.status === 403 && body && typeof body === 'object' && (body as any).requiredPermission) {
      window.dispatchEvent(new Event('scaleezy:permissions-stale'));
    }
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      return Promise.reject(Object.assign(body, { statusCode: (body as any).statusCode ?? error.response?.status }));
    }
    // Last resort: there was a response, but nothing usable in it -- a gateway's HTML page,
    // an empty 502, a body that is not JSON. Rejecting the axios error itself put ITS wording
    // on the screen, because every caller reads `err.message` and axios writes that message
    // for developers: "Request failed with status code 500". Our own backend never gets here
    // (its error middleware always answers with a gated { message }), so what remains is
    // exactly the traffic whose text we do not control and must not repeat.
    if (typeof body === 'string' && body.trim() && !/[<{]/.test(body.slice(0, 40))) {
      return Promise.reject({ message: body.trim(), statusCode: error.response?.status });
    }
    return Promise.reject({
      message: 'Something went wrong at our end. Please try again.',
      statusCode: error.response?.status
    });
  }
);

export { api };
