import { DIRECT_API_URL, apiBase, mayNeedOwnAddress, takeOwnAddress } from './config';

/**
 * Will this browser keep the sign-in cookie? (28 Dec 2026: private windows and Brave signed people out at once, like
 * Safari.) Asked just before a sign-in, so nobody is sent the long way without need: the server sets a cookie, and is
 * asked again whether it came back. If not, and the app's own address does reach the server, that address is used from
 * then on. A server that cannot be reached changes nothing: the sign-in itself then says so.
 */
const kept = async (base: string): Promise<boolean | null> => {
  const ask = async () => {
    const res = await fetch(`${base}/auth/cookie-check`, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(6000) });
    return res.ok ? ((await res.json()) as { kept?: boolean }).kept === true : null;
  };
  try { return (await ask()) || (await ask()); } catch { return null; }
};

let asking: Promise<void> | null = null;
export function settleRoad(): Promise<void> {
  if (!mayNeedOwnAddress || apiBase() !== DIRECT_API_URL) return Promise.resolve();
  asking ??= (async () => {
    if ((await kept(DIRECT_API_URL)) === false && (await kept('/api/v1')) === true) takeOwnAddress();
  })().finally(() => { asking = null; });
  return asking;
}
