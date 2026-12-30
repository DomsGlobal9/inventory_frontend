/**
 * ScaleEzy support in a client's shop, opened from Super Admin (pages/SupportVisit.jsx). The secret stays in this tab and
 * only its hash is sent, so the ticket that comes back in the address is worth nothing to anybody else.
 */
export const SUPER_ADMIN_APP = String(import.meta.env.VITE_SUPERADMIN_APP_URL || 'https://superadmin.domsglobal.co').trim().replace(/\/+$/, '');
/** What the orange bar at the top of the shop reads (components/ImpersonationBanner.jsx). */
export const VISIT_KEY = 'scaleezy_platform_admin_impersonation';
const SECRET = 'scaleezy:visit-secret';
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function askForVisit(shop) {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  sessionStorage.setItem(SECRET, verifier);
  window.location.replace(`${SUPER_ADMIN_APP}/open-shop?shop=${encodeURIComponent(shop)}&c=${challenge}`);
}
/** Once: a second try starts again with a new secret. */
export function keptVisit() {
  try { const v = sessionStorage.getItem(SECRET); sessionStorage.removeItem(SECRET); return v; } catch { return null; }
}
export const noteVisit = ({ sessionId, clientId }) => {
  try { localStorage.setItem(VISIT_KEY, JSON.stringify({ sessionId, clientId, from: 'superadmin' })); } catch { /* private window: no bar, the visit still ends by itself */ }
};
