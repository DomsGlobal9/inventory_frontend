import { useEffect } from 'react';
import { showSplash, hideSplashWhenReady } from '../../lib/splash';

/** While another app opens: its moving screen (lib/splash) is up. Taken away once the page the person ends on is ready. */
export default function AppOpening({ app }) {
  useEffect(() => { showSplash(app); return hideSplashWhenReady; }, [app]);
  return null;
}
