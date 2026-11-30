import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';

/**
 * One "How it works" button and its pop-up, the same everywhere (30 Nov 2026, owner: "we added how it works
 * wherever it is needed -- add that to give clarity"). The look of GstHelp and ServiceHelp, so the owner learns it once.
 *
 *   <HowItWorks title="Turning a photo" id="photo-turn">
 *     <HowItWorks.H>1. ...</HowItWorks.H><HowItWorks.P>...</HowItWorks.P><HowItWorks.Row k="Shop" v="Turned" />
 *   </HowItWorks>
 *
 * `id` names the button and the pop-up (data-how-it-works / data-how-it-works-dialog) for the robots.
 */
export default function HowItWorks({ title, id, label = 'How it works', children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-how-it-works={id} onClick={() => setOpen(true)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'transparent', border: '1px solid var(--border-light)', color: 'var(--text-primary)', padding: '4px 10px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', minHeight: '30px', whiteSpace: 'nowrap' }}>
        <HelpCircle size={14} aria-hidden="true" /> {label}
      </button>
      {open && <Dialog title={title} id={id} onClose={() => setOpen(false)}>{children}</Dialog>}
    </>
  );
}

function Dialog({ title, id, onClose, children }) {
  const titleId = useId();
  const ref = useDialog(true, { onClose });
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-how-it-works-dialog={id}
        style={{ background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border-light)', width: '100%', maxWidth: '540px', maxHeight: 'calc(100vh - 32px)', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-modal)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border-light)' }}>
          <h2 id={titleId} style={{ margin: 0, fontSize: '17px' }}>{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: '6px', display: 'flex' }}><X size={18} /></button>
        </div>
        <div style={{ padding: '4px 20px 20px', overflowY: 'auto' }}>{children}</div>
      </div>
    </div>,
    document.body
  );
}

HowItWorks.H = ({ children }) => <p style={{ margin: '18px 0 6px', fontSize: '14.5px', fontWeight: 700, color: 'var(--text-primary)' }}>{children}</p>;
HowItWorks.P = ({ children }) => <p style={{ margin: '0 0 6px', fontSize: '13.5px', lineHeight: 1.55, color: 'var(--text-secondary)' }}>{children}</p>;
HowItWorks.Row = ({ k, v, last }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '6px 0', borderBottom: last ? 'none' : '1px solid var(--border-light)', fontSize: '13.5px' }}>
    <span>{k}</span><b style={{ textAlign: 'right' }}>{v}</b>
  </div>
);
