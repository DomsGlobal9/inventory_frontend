/**
 * Signing in and asking to join happen on ScaleEzy's own website, once for every module (owner, 31 Dec 2026).
 * The landing page only points there. Our own /login and /signup pages stay for old links and for the apps.
 */
const WEBSITE = 'https://www.scaleezy.com';

export const LOG_IN_URL = `${WEBSITE}/login`;
// The form opens with Inventory already ticked.
export const REQUEST_ACCESS_URL = `${WEBSITE}/request-access?module=inventory`;
