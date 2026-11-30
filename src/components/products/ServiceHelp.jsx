import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';

/**
 * "How it works" beside "This is a service (no stock)" (30 Nov 2026, owner: "this is a service, not stock -- also add
 * how it works"). What the tick changes, in plain words, matching what the app does: no stock is counted
 * (inventoryMutationService skips it, stock-in/out refuse it, Inventory does not list it); it sells at the till and in
 * the online shop and is never "sold out"; it is not sent to Shopify; photos and the product stay if it is unticked.
 */
export default function ServiceHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-service-help onClick={() => setOpen(true)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'transparent', border: '1px solid var(--border-light)', color: 'var(--text-primary)', padding: '4px 10px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', minHeight: '30px' }}>
        <HelpCircle size={14} aria-hidden="true" /> How it works
      </button>
      {open && <ServiceHelpDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function ServiceHelpDialog({ onClose }) {
  const titleId = useId();
  const ref = useDialog(true, { onClose });
  const h = { margin: '18px 0 6px', fontSize: '14.5px', fontWeight: 700, color: 'var(--text-primary)' };
  const para = { margin: '0 0 6px', fontSize: '13.5px', lineHeight: 1.55, color: 'var(--text-secondary)' };
  const row = { display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '6px 0', borderBottom: '1px solid var(--border-light)', fontSize: '13.5px' };
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-service-help-dialog
        style={{ background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border-light)', width: '100%', maxWidth: '540px', maxHeight: 'calc(100vh - 32px)', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-modal)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border-light)' }}>
          <h2 id={titleId} style={{ margin: 0, fontSize: '17px' }}>A service or a product?</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: '6px', display: 'flex' }}><X size={18} /></button>
        </div>
        <div style={{ padding: '4px 20px 20px', overflowY: 'auto' }}>
          <p style={h}>1. A service is work you charge for, not a piece on a shelf</p>
          <p style={para}>Fall and pico, blouse stitching, alterations, embroidery work, saree pre-pleating. Tick <b>"This is a service"</b> only for these.</p>
          <p style={para}>A saree, a kurti, a dupatta, cloth -- anything you keep and count -- is a <b>product</b>. Leave the box unticked.</p>

          <p style={h}>2. What changes when it is ticked</p>
          <div style={row}><span>Stock</span><b>Not counted at all</b></div>
          <div style={row}><span>Inventory list</span><b>Not shown (nothing to count)</b></div>
          <div style={row}><span>Adding or removing stock</span><b>Not allowed (it says so)</b></div>
          <div style={row}><span>The till (POS)</span><b>Sold like any item, never "out of stock"</b></div>
          <div style={row}><span>Your online shop</span><b>Can be ordered, never "sold out"</b></div>
          <div style={{ ...row, borderBottom: 'none' }}><span>Shopify</span><b>Not sent</b></div>

          <p style={h}>3. Example</p>
          <p style={para}>"Fall and pico" at ₹150 as a service: the till bills ₹150 each time, every day, with no stock to add. A saree sold with it is two lines on the bill: the saree (from stock) and fall and pico (the service).</p>

          <p style={h}>4. Ticked it by mistake?</p>
          <p style={para}>Open the product, Edit details, untick <b>"This is a service"</b> and save. It becomes a product with stock again, showing 0 in stock until you add some. Its photos, price and details all stay.</p>

          <p style={h}>5. GST on a service</p>
          <p style={para}>Choose "Other" under GST and pick the rate. Stitching and tailoring work is usually 5%; ask your accountant for the exact rate and code (it starts with 99 for a service).</p>
        </div>
      </div>
    </div>,
    document.body
  );
}
