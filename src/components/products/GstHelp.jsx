import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { HelpCircle, X } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';
import { useHelpLang, chrome } from '../../help/popupLang';
import { usePopupWords, PopupBlocks, fill } from '../../help/popups';
import { PopupLangs, useInk, usePop, centreOf } from '../common/HowItWorks';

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
  const [from, setFrom] = useState(null);   // where it was opened from; null = closed
  return (
    <>
      <button type="button" data-gst-help onClick={(e) => setFrom(centreOf(e.currentTarget))}
        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'transparent', border: '1px solid var(--border-light)', color: 'var(--text-primary)', padding: '5px 10px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', minHeight: '32px' }}>
        <HelpCircle size={14} aria-hidden="true" /> {label}
      </button>
      {from && <GstHelpDialog from={from} onClose={() => setFrom(null)} />}
    </>
  );
}

const h = { margin: '18px 0 6px', fontSize: '14.5px', fontWeight: 700, color: 'var(--text-primary)' };
const para = { margin: '0 0 6px', fontSize: '13.5px', lineHeight: 1.55, color: 'var(--text-secondary)' };
const row = { display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '6px 0', borderBottom: '1px solid var(--border-light)', fontSize: '13.5px' };
/** How the GST and service pop-ups draw their words (help/popups). */
export const BOX_KIT = {
  H: ({ children }) => <p style={h}>{children}</p>,
  P: ({ children }) => <p style={para}>{children}</p>,
  Note: ({ children }) => <p style={{ ...para, marginTop: '12px', fontSize: '12.5px' }}>{children}</p>,
  Row: ({ k, v, last }) => <div style={last ? { ...row, borderBottom: 'none' } : row}><span>{k}</span><b>{v}</b></div>
};

function GstHelpDialog({ from, onClose }) {
  const titleId = useId();
  const ref = useDialog(true, { onClose: () => pop.close() });   // Escape plays the way out too
  const pop = usePop(ref, from, onClose);
  const [lang, setLang] = useHelpLang();
  const T = usePopupWords('gst', lang);
  const W = T.words;
  const ink = useInk(lang);
  const [price, setPrice] = useState('2000');
  const p = Number(price);
  const ok = Number.isFinite(p) && p > 0;
  const saree = ok ? splitOf(p, 5) : null;
  const sRate = ok ? stitchedRate(p) : null;
  const stitched = ok ? splitOf(p, sRate) : null;
  const trap = ok && gstPriceTrap(p, true) ? fill(W.trap, { price: rupee(p), keep: rupee(splitOf(p, 18).keep) }) : null;
  const calc = (
    <>
      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px' }}>
        {W.price}
        <input className="input-field" inputMode="decimal" aria-label={W.priceLabel} value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ''))} style={{ width: '120px' }} />
      </label>
      {ok ? (
        <div data-gst-help-calc style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginTop: '10px' }}>
          {[[W.asSaree, saree], [fill(W.asStitched, { rate: sRate }), stitched]].map(([name, s]) => (
            <div key={name} style={{ border: '1px solid var(--border-light)', borderRadius: '10px', padding: '10px 12px' }}>
              <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '4px' }}>{name}</div>
              <div style={row}><span>{W.pays}</span><b>{rupee(p)}</b></div>
              <div style={row}><span>{W.gst}</span><span>{rupee(s.gst)}</span></div>
              <div style={{ ...row, borderBottom: 'none' }}><span>{W.keep}</span><b>{rupee(s.keep)}</b></div>
            </div>
          ))}
        </div>
      ) : <p style={{ ...para, marginTop: '8px' }}>{W.typeOne}</p>}
      {trap && <p role="note" style={{ margin: '10px 0 0', padding: '9px 12px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.35)', fontSize: '13px', lineHeight: 1.5 }}>{trap}</p>}
    </>
  );
  return createPortal(
    <div className={pop.scrimClass} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
      onClick={(e) => { if (e.target === e.currentTarget) pop.close(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-gst-help-dialog lang={lang} className={pop.boxClass}
        style={{ background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border-light)', width: '100%', maxWidth: '560px', maxHeight: 'calc(100vh - 32px)', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-modal)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border-light)' }}>
          <h2 key={ink.key} className={ink.className} id={titleId} style={{ margin: 0, fontSize: '17px' }}><span style={{ display: 'block' }}>{T.title}</span></h2>
          <button type="button" aria-label={chrome(lang, 'close')} onClick={pop.close} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: '6px', display: 'flex' }}><X size={18} /></button>
        </div>
        <PopupLangs lang={lang} setLang={setLang} />
        <div style={{ padding: '4px 20px 20px', overflowY: 'auto' }}>
          <div key={ink.key} className={ink.className}>
            <PopupBlocks blocks={T.blocks} slots={{ calc }} kit={BOX_KIT} />
            <p style={{ ...para, marginTop: '8px' }}><Link to={lang === 'en' ? '/help/settings/gst' : `/help/settings/gst?lang=${lang}`} onClick={onClose} data-gst-help-guide style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>{W.guide}</Link></p>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
