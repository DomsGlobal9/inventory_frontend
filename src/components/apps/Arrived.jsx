import { useEffect } from 'react';
import { hideSplash, hideSplashWhenReady } from '../../lib/splash';

/** Put on a page the person can use: it takes away the moving screen they came through. `settle`: once the page has filled in. */
export default function Arrived({ settle = false }) {
  useEffect(() => { if (settle) hideSplashWhenReady(); else hideSplash(); }, [settle]);
  return null;
}
