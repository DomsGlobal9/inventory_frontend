import { useEffect } from 'react';
import { hideSplash } from '../../lib/splash';

/** Put on a page the person can use: it takes away the still screen they came through, if there is one. */
export default function Arrived() {
  useEffect(() => { hideSplash(); }, []);
  return null;
}
