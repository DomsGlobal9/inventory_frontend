import { useEffect } from 'react';
import { showSplash, hideSplash } from '../../lib/splash';

/** While another app opens: its still screen (lib/splash) is up. Taken away again if the person stays on this page. */
export default function AppOpening({ app }) {
  useEffect(() => { showSplash(app); return hideSplash; }, [app]);
  return null;
}
