import React, { useState, useId } from 'react';
import { useDialog } from '../../hooks/useDialog';
import { createPortal } from 'react-dom';
import { firstMissingField, missingFieldMessage } from '../../lib/formGuard';
import toast from 'react-hot-toast';
import { X, Minus, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStockOut, useInventoryMetadata } from '../../hooks/useInventory';
import Select from '../common/Select';
import { isMeasured, toBase, fromBase, formatQty, storedPrice, pricePerUnit, priceProblem } from '../../lib/units';
import TakeFromShelf, { fromSpotsFor } from '../shelves/TakeFromShelf';
import { useLocationContext } from '../../contexts/LocationContext';
import { reasonWords } from '../../lib/stockReasons';


// Why stock may be taken off by hand -- the server accepts these three and nothing else.
const MANUAL_REASONS = [
  { value: 'DAMAGE', label: reasonWords('DAMAGE') },
  { value: 'SAMPLE', label: reasonWords('SAMPLE') },
  { value: 'RETURN_TO_VENDOR', label: reasonWords('RETURN_TO_VENDOR') }
];

export default function StockOutModal({ variant, onClose }) {
  const { data: metadata } = useInventoryMetadata();
  const stockOutMutation = useStockOut();
  // Cloth by the metre: typed in metres, kept in centimetres.
  const measured = isMeasured(variant?.soldBy);
  const { currentLocation } = useLocationContext();
  const [fromSpot, setFromSpot] = useState(null);

  const [formData, setFormData] = useState({
    quantity: '',
    // No reason chosen for the person. It started on SALE, so a damaged saree written off
    // without changing it went into the ledger -- and the day book -- as a sale.
    reason: '',
    referenceType: '',
    reference: '',
    notes: ''
  });

  // A real pop-up (17 Dec 2026, found by the whole-app walk): Escape closes it, focus stays inside and comes back after,
  // and a screen reader is told what it is. It had none of that: Escape did nothing and left the page blocked.
  const ids = useId();
  const ref = useDialog(!!variant, { onClose, canClose: !stockOutMutation.isPending });
  if (!variant) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    // The browser no longer draws this warning (the form carries noValidate) -- see
    // lib/formGuard. Same `required` fields, same rule, said in the app's own voice.
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    if (!formData.reason) { toast.error('Choose why these pieces are going out: damaged, a sample, or returned to the supplier.'); return; }
    const outQty = measured ? toBase(formData.quantity, 'METRE') : Number(formData.quantity);
    if (!Number.isInteger(outQty) || outQty <= 0) {
      toast.error(measured ? 'Enter the length in metres, like 2.5 (at most two decimals).' : 'Enter a whole number above 0.');
      return;
    }
    if (outQty > variant.quantity) {
      toast.error(`Only ${measured ? formatQty(variant.quantity, variant.soldBy) : variant.quantity} in stock here.`);
      return;
    }
    stockOutMutation.mutate({
      variantId: variant.variantId,
      quantity: measured ? toBase(formData.quantity, 'METRE') : Number(formData.quantity),
      reason: formData.reason,
      referenceType: formData.referenceType,
      reference: formData.reference,
      notes: formData.notes,
      fromSpots: fromSpotsFor(fromSpot, measured ? toBase(formData.quantity, 'METRE') : formData.quantity)
    }, {
      onSuccess: () => {
        onClose();
      }
    });
  };

  return (
    createPortal(<AnimatePresence>
      {/* Keyed: AnimatePresence tells its children apart by key, and two unkeyed ones made React warn of a repeated key every time this opened. */}
      <motion.div key="backdrop"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 1000, backdropFilter: 'blur(4px)' }}
        onClick={onClose}
      />
      <motion.div key="panel" ref={ref} data-sheet-fixed role="dialog" aria-modal="true" aria-labelledby={`${ids}-t`} tabIndex={-1}
        initial={{ opacity: 0, scale: 0.95, x: '-50%', y: '-50%' }}
        animate={{ opacity: 1, y: '-50%', scale: 1, x: '-50%' }}
        exit={{ opacity: 0, scale: 0.95, y: '-40%', x: '-50%' }}
        style={{
          position: 'fixed', top: '50%', left: '50%', width: '90%', maxWidth: '500px',
          backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '12px',
          zIndex: 1000, overflow: 'hidden', display: 'flex', flexDirection: 'column'
        }}
      >
        <div style={{ padding: '24px', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 id={`${ids}-t`} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}><Minus size={20} aria-hidden="true" /> Issue Stock</h3>
            <p style={{ margin: '4px 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>Issue stock for {variant.productTitle} ({variant.sku})</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto', maxHeight: '60vh' }} noValidate>
          
          <div className="form-group">
            <label className="form-label" htmlFor={`${ids}-f1`}>{measured ? `Metres to take out (there are ${formatQty(variant.quantity, variant.soldBy)})` : `Quantity to Deduct (Max: ${variant.quantity})`}</label>
            <input id={`${ids}-f1`} type={measured ? 'text' : 'number'} inputMode={measured ? 'decimal' : undefined} required min="1" max={measured ? undefined : variant.quantity} className="input-field" value={formData.quantity} onChange={e => setFormData({...formData, quantity: e.target.value})} placeholder={measured ? 'e.g. 2.5' : `e.g. ${Math.min(5, variant.quantity)}`} />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor={`${ids}-f2`}>Reason</label>
            <Select id={`${ids}-f2`} className="input-field" value={formData.reason} onChange={e => setFormData({...formData, reason: e.target.value})} aria-required="true">
              <option value="" hidden>Choose a reason…</option>
              {/* Not SALE: a sale takes its pieces off by itself. */}
              {MANUAL_REASONS.filter(r => !metadata?.inventoryReasons || metadata.inventoryReasons.includes(r.value)).map(r => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </Select>
          </div>

          <TakeFromShelf variantId={variant.variantId} locationId={currentLocation?.id} quantity={formData.quantity} value={fromSpot} onChange={setFromSpot} />

          <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label" htmlFor={`${ids}-f3`}>Reference Type</label>
              <input id={`${ids}-f3`} type="text" className="input-field" value={formData.referenceType} onChange={e => setFormData({...formData, referenceType: e.target.value})} placeholder="e.g. SUPPLIER_RETURN" />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor={`${ids}-f4`}>Reference No</label>
              <input id={`${ids}-f4`} type="text" className="input-field" value={formData.reference} onChange={e => setFormData({...formData, reference: e.target.value})} placeholder="e.g. SO-9923" />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor={`${ids}-f5`}>Notes</label>
            <textarea id={`${ids}-f5`} className="input-field" rows="2" value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} placeholder="Optional notes..."></textarea>
          </div>

          <div className="mobile-sticky-footer" style={{ borderTop: '1px solid var(--border-light)', paddingTop: '16px', display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={stockOutMutation.isPending} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {stockOutMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Minus size={16} />}
              Issue Stock
            </button>
          </div>
        </form>
      </motion.div>
    </AnimatePresence>, document.body)
  );
}
