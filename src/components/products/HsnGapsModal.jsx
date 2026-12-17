import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../../lib/api';
import { useDialog } from '../../hooks/useDialog';
import Select from '../common/Select';

/**
 * "N products have no HSN code" (owner, 17 Dec 2026). Opened by Settings right after the shop registers for GST, and
 * from the line under the GST choice while any are left. Products added before registering had no code, and a line
 * without one shows no tax on its bill. The usual code is filled in from what the product is (silk 5007, cotton 5208,
 * a lehenga 6204: the server's suggestHsn); the owner can change any box, and nothing is saved until Save is pressed.
 */
const RATE_CHOICES = [
  { value: '500', label: '5%', slabbed: false },
  { value: '500s', label: '5% or 18% (stitched)', slabbed: true },
  { value: '1800', label: '18%', slabbed: false },
];
const HSN = /^\d{4}$|^\d{6}$|^\d{8}$/;
const rateKey = (bps, slabbed) => (bps == null ? '' : slabbed ? `${bps}s` : String(bps));
const rateWords = (bps, slabbed) => (bps == null ? 'Not set' : slabbed ? '5% or 18%' : `${bps / 100}%`);

export default function HsnGapsModal({ isOpen, onClose, onSaved }) {
  const titleId = useId();
  const [data, setData] = useState(null);
  const [rows, setRows] = useState({});
  const [busy, setBusy] = useState(false);
  const dialogRef = useDialog(isOpen, { onClose: () => !busy && onClose(), canClose: !busy, initialFocus: '[data-dialog-cancel]' });

  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    setData(null);
    api.get('/products/hsn-gaps').then((res) => {
      if (!alive) return;
      const d = res?.data ?? { count: 0, items: [] };
      setData(d);
      setRows(Object.fromEntries(d.items.map((p) => [p.id, {
        hsnCode: p.hsnCode ?? p.suggested?.hsnCode ?? '',
        rate: p.taxRateBps != null ? null : rateKey(p.suggested?.taxRateBps ?? null, p.suggested?.taxSlabbed),
      }])));
    }).catch(() => { if (alive) { toast.error('The list could not be loaded. Try again.'); onClose(); } });
    return () => { alive = false; };
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null;
  const items = data?.items ?? [];
  const setRow = (id, patch) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));
  const bad = items.filter((p) => rows[p.id]?.hsnCode && !HSN.test(rows[p.id].hsnCode.trim()));
  const ready = items.filter((p) => HSN.test((rows[p.id]?.hsnCode ?? '').trim()) && (p.taxRateBps != null || rows[p.id]?.rate));

  const save = async () => {
    if (bad.length) { toast.error(`An HSN code is 4, 6 or 8 digits. Check ${bad[0].title}.`); return; }
    if (!ready.length) { toast.error('Type at least one HSN code, with its GST, to save.'); return; }
    setBusy(true);
    try {
      const res = await api.post('/products/hsn-gaps', {
        items: ready.map((p) => {
          const r = rows[p.id];
          const choice = RATE_CHOICES.find((c) => c.value === r.rate);
          return { id: p.id, hsnCode: r.hsnCode.trim(), ...(p.taxRateBps == null && choice ? { taxRateBps: Number(choice.value.replace('s', '')), taxSlabbed: choice.slabbed } : {}) };
        }),
      });
      const out = res?.data ?? {};
      if (out.failed?.length) toast.error(`${out.failed[0].title}: ${out.failed[0].reason}`);
      if (out.saved) toast.success(`HSN codes saved for ${out.saved} product${out.saved === 1 ? '' : 's'}.`);
      onSaved?.(out.left ?? 0);
      setBusy(false);
      onClose();
    } catch (err) {
      setBusy(false); // the boxes stay to correct
      toast.error(err?.message || 'The codes could not be saved. Try again.');
    }
  };

  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="hsn-gaps-overlay"
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        initial={{ scale: 0.97, opacity: 0, y: 12 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
        style={{ background: 'var(--bg-card)', borderRadius: 14, width: '100%', maxWidth: 680, border: '1px solid var(--border-light)', boxShadow: 'var(--shadow-modal)', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100vh - 32px)', overflow: 'hidden' }}>
        <div style={{ padding: '20px 24px 12px', position: 'relative' }}>
          <h2 id={titleId} style={{ fontSize: 18, fontWeight: 600, margin: 0, paddingRight: 36 }}>
            {data == null ? 'Products without an HSN code' : `${data.count} product${data.count === 1 ? ' has' : 's have'} no HSN code`}
          </h2>
          <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Your bills now carry GST. A product without an HSN code shows no tax on its bill. The usual code is filled in; change any you know better, or ask your accountant.
          </p>
          <button type="button" className="btn-icon" aria-label="Close" onClick={() => !busy && onClose()} style={{ position: 'absolute', top: 16, right: 16 }}><X size={20} /></button>
        </div>
        <div style={{ padding: '0 24px', overflowY: 'auto' }}>
          {data == null ? <p style={{ color: 'var(--text-muted)', fontSize: 13.5 }}>Loading…</p> : (
            <div className="hsn-gaps-list" role="list">
              {items.map((p) => {
                const r = rows[p.id] ?? {};
                const wrong = r.hsnCode && !HSN.test(r.hsnCode.trim());
                return (
                  <div key={p.id} role="listitem" className="hsn-gaps-row">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.productCode}{p.suggested && !p.hsnCode ? ` · ${p.suggested.because.split('.')[0].replace(/^Read as /, 'suggested: ')}` : ''}</div>
                    </div>
                    <div>
                      {p.taxRateBps != null ? <span style={{ fontSize: 13.5 }}>{rateWords(p.taxRateBps, p.taxSlabbed)}</span> : (
                        <Select className="input-field" aria-label={`GST for ${p.title}`} value={r.rate ?? ''} onChange={(e) => setRow(p.id, { rate: e.target.value })}>
                          <option value="" disabled hidden>Choose GST</option>
                          {RATE_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                        </Select>
                      )}
                    </div>
                    <input className="input-field" inputMode="numeric" maxLength={8} placeholder="HSN" aria-label={`HSN code for ${p.title}`}
                      aria-invalid={wrong || undefined} value={r.hsnCode ?? ''} onChange={(e) => setRow(p.id, { hsnCode: e.target.value.replace(/\D/g, '') })}
                      style={wrong ? { borderColor: 'var(--accent-danger)' } : undefined} />
                  </div>
                );
              })}
              {data.count > items.length && <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Showing the first {items.length}. Save these, and the rest come next.</p>}
            </div>
          )}
        </div>
        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: 'flex-end', gap: 12, background: 'var(--bg-dark)', marginTop: 12 }}>
          <button type="button" data-dialog-cancel className="btn-secondary" onClick={onClose} disabled={busy}>Later</button>
          <button type="button" className="btn-primary" onClick={save} disabled={busy || data == null}>
            {busy ? 'Saving…' : `Save ${ready.length} code${ready.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}
