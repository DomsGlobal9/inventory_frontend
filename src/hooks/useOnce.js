import { useRef } from 'react';

/**
 * Runs `fn` once at a time: presses that come while it is still working are dropped. A `disabled` button alone is not
 * enough, because it only greys out after React redraws, and quick presses arrive before that (28 Dec 2026: five
 * presses on Sign in sent the password five times). A dropped form press still never reloads the page.
 */
export function useOnce(fn) {
  const running = useRef(false);
  return async (...args) => {
    args[0]?.preventDefault?.();
    if (running.current) return undefined;
    running.current = true;
    try { return await fn(...args); } finally { running.current = false; }
  };
}
