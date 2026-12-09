import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Printer, CheckCircle2 } from 'lucide-react';
import MoreActions from '../common/MoreActions';
import { api } from '../../lib/api';
import { usePermission } from '../../hooks/usePermission';
import { useDialog } from '../../hooks/useDialog';
import ConfirmModal from '../ConfirmModal';

/**
 * What can be done to the orders ticked on the Orders page: print their parcel labels (one per
 * parcel sent, on a label printer or four to an A4 sheet) and mark their parcels delivered.
 * Server: POST /shipping/labels (via pages/sales/ParcelLabels) and POST /shipping/delivered.
 */
export default function OrdersBulkBar({ ticked, onClear }) {
  const { can } = usePermission();
  const queryClient = useQueryClient();
  const [printing, setPrinting] = useState(false);
  const [paper, setPaper] = useState('label');
  const [confirming, setConfirming] = useState(false);
  const closePrint = () => setPrinting(false);
  const printRef = useDialog(printing, { onClose: closePrint });
  const n = ticked.length;

  const deliver = useMutation({
    mutationFn: async () => (await api.post('/shipping/delivered', { orderIds: ticked })).data,
    onSuccess: (r) => {
      const said = r.parcels ? `${r.parcels} ${r.parcels === 1 ? 'parcel' : 'parcels'} marked delivered.` : 'Nothing new to mark delivered.';
      // Counted by reason, a few order numbers each: ticking a whole page listed forty orders one by one.
      const by = {};
      for (const s of r.skipped ?? []) (by[s.why] ??= []).push(s.orderNumber);
      const WHY = { 'not sent yet': 'not sent yet', 'no courier on its parcel': 'handed over without a courier', 'ScaleEzy Logistics updates it': 'updated by ScaleEzy Logistics' };
      const parts = Object.entries(by).map(([why, nums]) =>
        `${nums.length} ${WHY[why] ?? why} (${nums.slice(0, 3).join(', ')}${nums.length > 3 ? ` and ${nums.length - 3} more` : ''})`);
      const skippedN = r.skipped?.length ?? 0;
      const left = skippedN ? ` ${skippedN} ${skippedN === 1 ? 'order' : 'orders'} not marked: ${parts.join('; ')}.` : '';
      (skippedN ? toast : toast.success)(said + left, { duration: skippedN ? 8000 : 4000 });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      onClear();
    },
    onError: (e) => toast.error(e?.message || 'They could not be marked delivered. Try again.')
  });

  if (!n) return null;
  const print = () => {
    window.open(`/labels/print?orders=${ticked.join(',')}&paper=${paper}&print=1`, '_blank', 'noopener');
    setPrinting(false);
  };

  return (
    <>
      {/* The tick bar like Products' (9 Dec): what is ticked and Clear, then the actions -- on a phone one "Actions"
          button opening them as tiles, the bar pinned to the bottom of the screen. */}
      <div className="bulk-bar" role="region" aria-label="Ticked orders">
        <div className="bulk-head">
          <strong>{n} {n === 1 ? 'order' : 'orders'} ticked</strong>
          <button type="button" className="bulk-clear" onClick={onClear}>Clear</button>
        </div>
        <div className="bulk-actions">
          <MoreActions title={`${n} ${n === 1 ? 'order' : 'orders'} ticked`} label="Actions" items={[
            { key: 'labels', label: 'Print address slips', icon: Printer, onClick: () => setPrinting(true), hint: 'To and From, to stick on each parcel' },
            can('dispatch:create') && { key: 'delivered', label: 'Mark delivered', icon: CheckCircle2, onClick: () => setConfirming(true), disabled: deliver.isPending, hint: 'Their parcels arrived' }
          ]} />
        </div>
      </div>

      {printing && createPortal(
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
          onClick={(e) => { if (e.target === e.currentTarget) closePrint(); }}>
          <div ref={printRef} role="dialog" aria-modal="true" aria-labelledby="bulk-print-title" tabIndex={-1} className="card" style={{ width: 400, maxWidth: '100%', padding: 24 }}>
            <h3 id="bulk-print-title" style={{ margin: '0 0 6px', fontSize: 18 }}>Print address slips for {n} {n === 1 ? 'order' : 'orders'}</h3>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-secondary)' }}>One slip for each parcel sent, to stick beside the courier's own label. Orders not sent yet are named on the next page and get no slip.</p>
            <div role="radiogroup" aria-label="Paper" style={{ display: 'grid', gap: 10, marginBottom: 20 }}>
              {[
                { v: 'label', t: 'Label printer, 4 × 6 in', d: 'One slip per sticker' },
                { v: 'a4', t: 'A4 sheet, 4 slips per page', d: 'Ordinary printer: cut along the lines' }
              ].map(o => (
                <label key={o.v} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer', fontSize: 14 }}>
                  <input type="radio" name="bulk-paper" value={o.v} checked={paper === o.v} onChange={() => setPaper(o.v)} style={{ marginTop: 3 }} />
                  <span><span style={{ fontWeight: 500 }}>{o.t}</span><br /><span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{o.d}</span></span>
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={closePrint}>Cancel</button>
              <button type="button" className="btn-primary" onClick={print} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Printer size={15} /> Print</button>
            </div>
          </div>
        </div>, document.body)}

      <ConfirmModal
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); deliver.mutate(); }}
        title={`Mark ${n} ${n === 1 ? 'order' : 'orders'} delivered?`}
        message="Every parcel of these orders that went with a courier is marked delivered today. Orders not sent yet, or handed over without a courier, are left as they are. Each can be undone on its order."
        confirmText="Mark delivered"
      />
    </>
  );
}
