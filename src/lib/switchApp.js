/**
 * Going from one ScaleEzy app to another without typing the password again (PLAN-one-login.md).
 *
 * The app being opened starts it: its /open page makes a secret, keeps it in this tab, and asks the other app's /connect
 * page for a ticket that only works with that secret. The addresses are settings of this build, never read from a link.
 */
const clean = (v) => String(v ?? '').trim().replace(/\/+$/, '');
export const CRM_APP = clean(import.meta.env.VITE_CRM_APP_URL || 'https://scaleezy-crm-frontend.vercel.app');
export const POS_APP = clean(import.meta.env.VITE_POS_APP_URL || 'https://pos.scaleezy.com');

export const APP_INFO = {
  inventory: { name: 'Inventory', line: 'Products, stock and orders', short: 'Your stock' },
  crm: { name: 'CRM', line: 'Customers, follow-ups and offers', short: 'Your customers' },
  pos: { name: 'POS', line: 'Billing, with its own login', short: 'Billing counter' }
};

/** The apps this person may open, as the server says. None listed (an older saved sign-in): no choosing, no switching. */
export const appsOf = (user) => (Array.isArray(user?.apps) ? user.apps.filter(a => APP_INFO[a]) : []);

/** A page inside this app, or null: never another site's address, however it is written, and never a door again. */
export const ownPath = (p) => (typeof p === 'string' && /^\/(?![/\\])/.test(p) && !/[\\\s]/.test(p) && p.length < 500 && !/^\/(open|connect|login)([/?#]|$)/.test(p) ? p : null);

/** The app this person opened last on this device: shown first and biggest next time. */
const lastKey = (userId) => `scaleezy:last-app:${userId}`;
export const lastApp = (userId) => { try { return localStorage.getItem(lastKey(userId)); } catch { return null; } };
export const noteApp = (userId, app) => { try { if (userId) localStorage.setItem(lastKey(userId), app); } catch { /* private window */ } };

/*
 * The POS does not run on phones: a phone opening it gets only a notice. The same test as the till's own isPhone()
 * (pos frontend PhoneGate.jsx): a touch screen whose short side is under 600 px, measured on the screen, not the window.
 */
export function isPhone() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen?.width ?? Infinity, window.screen?.height ?? Infinity) < 600;
}

/** Who is asking, as CRM works it out too (its lib/switchApp.js whoIs). Not a secret, and proves nothing by itself. */
export async function whoIs(user) {
  if (!user?.clientId || !user?.id) return null;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${user.clientId}:${user.id}`)));
  return [...hash].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

/*
 * The quick way: CRM was already opened in this browser BY THIS SIGN-IN, so CRM opens straight away without coming back
 * here for a ticket. Forgotten at every sign-in and sign-out: a CRM left open from an earlier sign-in is not ended by
 * this one's "Sign out", so it must be replaced, not reused.
 */
const JOINED = 'scaleezy:crm-joined';
export const joinedCrm = (userId) => { try { if (userId) localStorage.setItem(JOINED, userId); } catch { /* private window: always the long way */ } };
export const forgetCrm = () => { try { localStorage.removeItem(JOINED); } catch { /* the same */ } };
/** Opened with CRM's ticket: the same sign-in on both sides too. Whose it is, is known at the next session check. */
const NEXT = 'next';
export const joinedByTicket = () => joinedCrm(NEXT);
export const settleJoined = (userId) => { try { if (localStorage.getItem(JOINED) === NEXT) joinedCrm(userId); } catch { /* the same */ } };
const isJoined = (userId) => { try { return !!userId && localStorage.getItem(JOINED) === userId; } catch { return false; } };

const KEEP = 'scaleezy:opening';
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Inventory's /open: make the secret and go to ask CRM, where the person is signed in. */
export async function askForInventory(next) {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  sessionStorage.setItem(KEEP, JSON.stringify({ verifier, next: ownPath(next) }));
  window.location.replace(`${CRM_APP}/connect?app=inventory&c=${challenge}`);
}
/** The secret kept for the ticket that just came back, once. */
export function keptSecret() {
  try { const k = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null'); sessionStorage.removeItem(KEEP); return k; } catch { return null; }
}

/** Open CRM. `replace`: straight after signing in, so Back does not land on a page that sends you forward again. */
export async function openCrm(user, { replace = false } = {}) {
  noteApp(user?.id, 'crm');
  const who = isJoined(user?.id) ? await whoIs(user).catch(() => null) : null;
  window.location[replace ? 'replace' : 'assign'](`${CRM_APP}/open${who ? `?soft=1&who=${who}` : ''}`);
}
