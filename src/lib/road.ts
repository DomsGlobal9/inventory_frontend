import { DIRECT_API_URL, apiBase, mayNeedOwnAddress, takeDirectAddress, takeOwnAddress } from './config';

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

/**
 * Signed in on the website, and nobody is known at the address asked first: the sign-in may be kept at the other one. The
 * website finds the way for itself each time, and a private window takes our own address there while this page still asks
 * the direct one (or the other way round, when this browser was told long ago to use our own). True: found, and used from now on.
 */
export async function foundAtOtherAddress(): Promise<boolean> {
  if (!mayNeedOwnAddress) return false;
  const isDirect = apiBase() === DIRECT_API_URL;
  try {
    const res = await fetch(`${isDirect ? '/api/v1' : DIRECT_API_URL}/auth/session`, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok || ((await res.json()) as { authenticated?: boolean }).authenticated !== true) return false;
  } catch { return false; }
  if (isDirect) takeOwnAddress(); else takeDirectAddress();
  return true;
}
