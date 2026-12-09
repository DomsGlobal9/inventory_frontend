import React from 'react';
import { SlidersHorizontal, ChevronDown, X } from 'lucide-react';

/**
 * The row of filter buttons (Products, Orders, Customers). On a computer: the row, as before. On a phone the row
 * scrolled sideways and people never found most of the filters (owner 9 Dec, "people don't know to scroll aside"),
 * so there it is one wide "Filters" button that opens every filter as a big tile in a sheet from the bottom. A tile
 * opens that filter's own list exactly as before (its sheet opens on top of this one).
 * It counts the filters and the ones switched on by itself, from the buttons inside it.
 */
const PHONE = '(max-width: 600px)';
function usePhone() {
  const [phone, setPhone] = React.useState(() => typeof window !== 'undefined' && window.matchMedia?.(PHONE).matches);
  React.useEffect(() => {
    const mq = window.matchMedia?.(PHONE);
    if (!mq) return undefined;
    const on = () => setPhone(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return phone;
}

export default function FilterBar({ label, children, style }) {
  const phone = usePhone();
  const [show, setShow] = React.useState(false);
  const [counts, setCounts] = React.useState({ total: 0, on: 0 });
  const box = React.useRef(null);

  // How many filters there are and how many are in use, read from the buttons (each screen marks a used one "on").
  React.useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const total = el.querySelectorAll('.pf-btn').length;
    const on = el.querySelectorAll('.pf-btn > button.on').length;
    if (total !== counts.total || on !== counts.on) setCounts({ total, on });
  });

  React.useEffect(() => {
    if (!show) return undefined;
    // Escape closes this sheet only when no filter list is open on top of it (that one closes first).
    const onKey = (e) => { if (e.key === 'Escape' && !box.current?.querySelector('.pf-pop')) setShow(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [show]);

  if (!phone) {
    return <div ref={box} className="pf-bar" role="group" aria-label={label} style={style}>{children}</div>;
  }
  return (
    <>
      <button type="button" className={`pf-phone-btn${counts.on ? ' on' : ''}`} aria-haspopup="dialog" aria-expanded={show} onClick={() => setShow(true)}>
        <SlidersHorizontal size={17} aria-hidden="true" />
        <span className="pf-phone-now">{counts.on ? `Filters · ${counts.on} in use` : 'Filters'}</span>
        <span className="pf-phone-all">All {counts.total} <ChevronDown size={16} aria-hidden="true" /></span>
      </button>
      <div className="pf-tiles-back" hidden={!show} onClick={() => setShow(false)}>
        <div className="pf-tiles-sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
          <div className="pf-tiles-grip" aria-hidden="true" />
          <h2>{label}<button type="button" className="pf-tiles-x" aria-label="Close" onClick={() => setShow(false)}><X size={18} /></button></h2>
          <div ref={box} className="pf-bar pf-tiles" role="group" aria-label={label}>{children}</div>
          <button type="button" className="btn-primary pf-tiles-done" onClick={() => setShow(false)}>Show results</button>
        </div>
      </div>
    </>
  );
}
