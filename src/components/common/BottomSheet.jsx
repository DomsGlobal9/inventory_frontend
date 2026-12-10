import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * Choices that open over the page (10 Dec 2026). On a phone it slides up from the bottom, scrolls inside, and its buttons
 * (foot) stay at the thumb; on a computer it is a box in the middle. A press outside, the cross or Escape closes it.
 */
export default function BottomSheet({ title, foot, onClose, children }) {
  const panel = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus();
    // Not while a question is open on top of it: that one closes first.
    const onKey = (e) => { if (e.key === 'Escape' && document.querySelectorAll('[role=dialog]').length < 2) close.current(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []);
  return createPortal(
    <div className="cp-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} className="cp-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="cp-sheet-head"><h3>{title}</h3><button type="button" onClick={onClose} aria-label="Close"><X size={22} /></button></div>
        <div className="cp-sheet-body">{children}</div>
        {foot && <div className="cp-sheet-foot">{foot}</div>}
      </div>
    </div>, document.body);
}
