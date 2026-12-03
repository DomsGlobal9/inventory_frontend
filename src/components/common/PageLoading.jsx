import React from 'react';

/**
 * Shown for a moment while a screen's code arrives (screens load when first opened, 3 Dec 2026). Quiet on purpose:
 * a thin bar at the top of the page area, not a spinner in the middle, so a fast load does not flash anything.
 */
export default function PageLoading() {
  return (
    <div role="status" aria-label="Loading" style={{ position: 'relative', height: 3, width: '100%', overflow: 'hidden' }}>
      <div className="page-loading-bar" />
      <style>{`
        .page-loading-bar { position: absolute; inset: 0; width: 30%; background: var(--accent-gold, #b8860b); opacity: .6;
          animation: page-loading 1.1s ease-in-out infinite; }
        @keyframes page-loading { from { transform: translateX(-100%); } to { transform: translateX(400%); } }
        @media (prefers-reduced-motion: reduce) { .page-loading-bar { animation: none; width: 100%; opacity: .3; } }
      `}</style>
    </div>
  );
}
