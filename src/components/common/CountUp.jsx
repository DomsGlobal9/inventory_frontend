import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

/**
 * A number that counts up to its value (moved here from the Dashboard, 30 Nov 2026, owner: "on the main dashboard the
 * numbers move, but inside pages they don't -- do that also"). Used by every page's number cards.
 *
 * Counts from 0 the first time; when the value changes later (a refresh, a filter) it counts from the old value to the
 * new one rather than from 0 again. 1.1 s, easing out; shown at once for people who ask for less motion.
 * `value` that is not a number (null while loading, '—') is shown as given.
 */
export default function CountUp({ value, format = (v) => Math.round(v).toLocaleString('en-IN'), duration = 1100 }) {
  const still = useReducedMotion();
  const isNum = typeof value === 'number' && Number.isFinite(value);
  const [shown, setShown] = useState(still || !isNum ? value : 0);
  const from = useRef(0);
  useEffect(() => {
    if (!isNum) { setShown(value); return undefined; }
    if (still) { setShown(value); from.current = value; return undefined; }
    let raf; const t0 = performance.now(); const start = from.current;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / duration);
      const v = start + (value - start) * (1 - Math.pow(1 - k, 3));
      setShown(v); from.current = v;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, still, isNum, duration]);
  return <>{isNum ? format(shown) : value}</>;
}

/** ₹ with Indian grouping, whole rupees -- the Dashboard's money format. */
export const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
