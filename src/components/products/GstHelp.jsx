import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { HelpCircle, X } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';

/**
 * "How GST works" (30 Nov 2026, owner: "a button there; it should explain in a pop-up, clearly, with pricing").
 * Plain words and worked examples, and a small calculator: type a price and see what is GST and what the shop keeps.
 * The numbers follow the app's own bill rule (pricing/tax.ts): prices include GST; a saree or fabric is 5%; a stitched
 * garment is 5% when one piece is Rs 2,500 or less before GST (a tag of Rs 2,625 or less), otherwise 18%.
 */
const rupee = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
const round2 = (n) => Math.round(n * 100) / 100;

/** The rate a stitched piece is charged at this tag price (GST included): the app's own rule. */
export const stitchedRate = (tag) => (tag / 1.05 <= 2500 ? 5 : 18);
/** What one piece's tag price splits into. */
export function splitOf(tag, rate) {
  const keep = round2(tag / (1 + rate / 100));
  return { keep, gst: round2(tag - keep) };
}
/**
 * The trap (for the price boxes): a stitched piece priced from Rs 2,626 to Rs 2,949 pays 18% and leaves the shop LESS
 * than Rs 2,500 -- less than a tag of Rs 2,625 would. Null when the price is fine.
 */
export function gstPriceTrap(price, stitched) {
  const p = Number(price);
  if (!stitched || !Number.isFinite(p) || p <= 2625 || p >= 2950) return null;
  const { keep } = splitOf(p, 18);
  return `At ${rupee(p)} this stitched piece pays 18% GST, so you keep only ${rupee(keep)}. At ₹2,625 it pays 5% and you keep ₹2,500 -- more for you, and cheaper for the customer. Price it at ₹2,625 or less, or at ₹2,950 or more.`;
}

export default function GstHelp({ label = 'How GST works' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-gst-help onClick={() => setOpen(true)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'transparent', border: '1px solid var(--border-light)', color: 'var(--text-primary)', padding: '5px 10px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', minHeight: '32px' }}>
        <HelpCircle size={14} aria-hidden="true" /> {label}
      </button>
      {open && <GstHelpDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function GstHelpDialog({ onClose }) {
  const titleId = useId();
  const ref = useDialog(true, { onClose });
  const [price, setPrice] = useState('2000');
  const p = Number(price);
  const ok = Number.isFinite(p) && p > 0;
  const saree = ok ? splitOf(p, 5) : null;
  const sRate = ok ? stitchedRate(p) : null;
  const stitched = ok ? splitOf(p, sRate) : null;
  const trap = ok ? gstPriceTrap(p, true) : null;
  const h = { margin: '18px 0 6px', fontSize: '14.5px', fontWeight: 700, color: 'var(--text-primary)' };
  const para = { margin: '0 0 6px', fontSize: '13.5px', lineHeight: 1.55, color: 'var(--text-secondary)' };
  const row = { display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '6px 0', borderBottom: '1px solid var(--border-light)', fontSize: '13.5px' };
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-gst-help-dialog
        style={{ background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border-light)', width: '100%', maxWidth: '560px', maxHeight: 'calc(100vh - 32px)', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-modal)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border-light)' }}>
          <h2 id={titleId} style={{ margin: 0, fontSize: '17px' }}>How GST works on your products</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: '6px', display: 'flex' }}><X size={18} /></button>
        </div>
        <div style={{ padding: '4px 20px 20px', overflowY: 'auto' }}>
          <p style={h}>1. The price you type is what the customer pays</p>
          <p style={para}>GST is already inside it. Nothing is added on top at the counter or online. The bill shows how much of the price is GST.</p>

          <p style={h}>2. Which GST</p>
          <div style={row}><span>Saree, fabric, dress material</span><b>5% at any price</b></div>
          <div style={row}><span>Stitched piece (kurti, blouse, lehenga, kids wear) priced ₹2,625 or less</span><b>5%</b></div>
          <div style={{ ...row, borderBottom: 'none' }}><span>Stitched piece priced above ₹2,625</span><b>18%</b></div>
          <p style={para}>The bill checks <b>each piece</b>, after any discount: three kurtis at ₹2,000 are 5% each. A set sold as one item (lehenga + choli + dupatta) counts as one piece.</p>

          <p style={h}>3. Try a price</p>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px' }}>
            Price on the tag ₹
            <input className="input-field" inputMode="decimal" aria-label="Price on the tag" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ''))} style={{ width: '120px' }} />
          </label>
          {ok ? (
            <div data-gst-help-calc style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginTop: '10px' }}>
              <div style={{ border: '1px solid var(--border-light)', borderRadius: '10px', padding: '10px 12px' }}>
                <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '4px' }}>As a saree or fabric (5%)</div>
                <div style={row}><span>Customer pays</span><b>{rupee(p)}</b></div>
                <div style={row}><span>GST</span><span>{rupee(saree.gst)}</span></div>
                <div style={{ ...row, borderBottom: 'none' }}><span>You keep</span><b>{rupee(saree.keep)}</b></div>
              </div>
              <div style={{ border: '1px solid var(--border-light)', borderRadius: '10px', padding: '10px 12px' }}>
                <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '4px' }}>As a stitched piece ({sRate}%)</div>
                <div style={row}><span>Customer pays</span><b>{rupee(p)}</b></div>
                <div style={row}><span>GST</span><span>{rupee(stitched.gst)}</span></div>
                <div style={{ ...row, borderBottom: 'none' }}><span>You keep</span><b>{rupee(stitched.keep)}</b></div>
              </div>
            </div>
          ) : <p style={{ ...para, marginTop: '8px' }}>Type a price to see the split.</p>}
          {trap && <p role="note" style={{ margin: '10px 0 0', padding: '9px 12px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.35)', fontSize: '13px', lineHeight: 1.5 }}>{trap}</p>}

          <p style={h}>4. Want to keep a certain amount?</p>
          <p style={para}>Multiply what you want to keep: × 1.05 for 5%, × 1.18 for 18%. To keep ₹2,000 on a saree, type ₹2,100. To keep ₹3,000 on a stitched lehenga, type ₹3,540.</p>

          <p style={h}>5. The ₹2,500 line for stitched pieces</p>
          <div style={row}><span>Tag ₹2,600 → 5%</span><b>you keep ₹2,476</b></div>
          <div style={row}><span>Tag ₹2,700 → 18%</span><b>you keep ₹2,288</b></div>
          <div style={{ ...row, borderBottom: 'none' }}><span>Tag ₹2,950 → 18%</span><b>you keep ₹2,500</b></div>
          <p style={para}>Between ₹2,626 and ₹2,949 you keep less than at ₹2,625. The app warns you when you type such a price.</p>

          <p style={h}>6. A discount can change it</p>
          <p style={para}>The bill looks at what one stitched piece sells for <b>after</b> its discounts. A lehenga at ₹2,700 is 18%; with ₹200 off it sells for ₹2,500 and is 5%. An offer on the whole bill is shared out over the items first. Sarees and fabric stay at 5%.</p>

          <p style={h}>7. When does GST show on bills?</p>
          <p style={para}>Only once your shop is set as <b>GST registered (Regular)</b> with its GSTIN, in Settings → Your shop → Name, logo and bill details. A shop that is not registered, or on the composition scheme, charges no GST on its bills.</p>
          <p style={{ ...para, marginTop: '12px', fontSize: '12.5px' }}>This is general guidance. For a product you are unsure about, ask your accountant which GST applies.</p>
          <p style={{ ...para, marginTop: '8px' }}><Link to="/help/settings/gst" onClick={onClose} data-gst-help-guide style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>Read the full guide: GST, simply</Link></p>
        </div>
      </div>
    </div>,
    document.body
  );
}
