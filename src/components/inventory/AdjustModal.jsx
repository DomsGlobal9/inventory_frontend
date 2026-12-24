import React, { useState, useId } from 'react';
import { useDialog } from '../../hooks/useDialog';
import { createPortal } from 'react-dom';
import { firstMissingField, missingFieldMessage } from '../../lib/formGuard';
import toast from 'react-hot-toast';
import { X, Settings2, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAdjustment, useInventoryMetadata } from '../../hooks/useInventory';
import Select from '../common/Select';
import { isMeasured, toBase, fromBase, formatQty } from '../../lib/units';
import { reasonWords } from '../../lib/stockReasons';


export default function AdjustModal({ variant, onClose }) {
  const { data: metadata } = useInventoryMetadata();
  const adjustMutation = useAdjustment();

  const [formData, setFormData] = useState({
    countedStock: variant?.quantity != null ? (isMeasured(variant?.soldBy) ? String(fromBase(variant.quantity, variant.soldBy)) : variant.quantity) : '',
    reason: 'AUDIT',
    referenceType: 'MANUAL',
    reference: '',
    notes: ''
  });

  // A real pop-up (17 Dec 2026, found by the whole-app walk): Escape closes it, focus stays inside and comes back after,
  // and a screen reader is told what it is. It had none of that: Escape did nothing and left the page blocked.
  const ids = useId();
  const ref = useDialog(!!variant, { onClose, canClose: !adjustMutation.isPending });
  if (!variant) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    // The browser no longer draws this warning (the form carries noValidate) -- see
    // lib/formGuard. Same `required` fields, same rule, said in the app's own voice.
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    // Cloth by the metre is counted in metres (11.73) and kept in centimetres.
    const counted = isMeasured(variant.soldBy) ? toBase(formData.countedStock, 'METRE') : Number(formData.countedStock);
    if (!Number.isInteger(counted) || counted < 0) { toast.error(isMeasured(variant.soldBy) ? 'Enter the length counted in metres, like 11.73.' : 'Enter a whole number, 0 or more.'); return; }
    const quantityDelta = counted - variant.quantity;
    
    adjustMutation.mutate({
      variantId: variant.variantId,
      quantity: quantityDelta,
      reason: formData.reason,
      referenceType: formData.referenceType,
      reference: formData.reference,
      notes: formData.notes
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
            <h3 id={`${ids}-t`} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}><Settings2 size={20} aria-hidden="true" /> Stock Adjustment</h3>
            <p style={{ margin: '4px 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>Adjust stock for {variant.productTitle} ({variant.sku})</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto', maxHeight: '60vh' }} noValidate>
          
          <div className="form-group">
            <label className="form-label" htmlFor={`${ids}-f1`}>{isMeasured(variant.soldBy) ? 'Counted length (metres)' : 'Counted Physical Stock'}</label>
            <input id={`${ids}-f1`} type={isMeasured(variant.soldBy) ? 'text' : 'number'} inputMode={isMeasured(variant.soldBy) ? 'decimal' : undefined} required className="input-field" value={formData.countedStock} onChange={e => setFormData({...formData, countedStock: e.target.value})} placeholder={`Current stock: ${variant.quantity}`} />
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              {isMeasured(variant.soldBy)
                ? <>System says: {formatQty(variant.quantity, variant.soldBy)}. Adjustment will be: {formData.countedStock !== '' && toBase(formData.countedStock, 'METRE') !== null ? formatQty(toBase(formData.countedStock, 'METRE') - variant.quantity, variant.soldBy) : '0.00 m'}</>
                : <>System says: {variant.quantity}. Adjustment will be: {formData.countedStock !== '' ? Number(formData.countedStock) - variant.quantity : 0}</>}
            </p>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor={`${ids}-f2`}>Reason</label>
            <Select id={`${ids}-f2`} className="input-field" value={formData.reason} onChange={e => setFormData({...formData, reason: e.target.value})} required>
              {metadata?.inventoryReasons?.filter(r => ['AUDIT', 'MANUAL_ADJUSTMENT', 'MANUAL_CORRECTION', 'AUDIT_CORRECTION'].includes(r)).map(r => (
                <option key={r} value={r}>{reasonWords(r)}</option>
              ))}
            </Select>
          </div>

          <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label" htmlFor={`${ids}-f3`}>Reference Type</label>
              <input id={`${ids}-f3`} type="text" className="input-field" value={formData.referenceType} onChange={e => setFormData({...formData, referenceType: e.target.value})} placeholder="e.g. MANUAL" />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor={`${ids}-f4`}>Reference No</label>
              <input id={`${ids}-f4`} type="text" className="input-field" value={formData.reference} onChange={e => setFormData({...formData, reference: e.target.value})} placeholder="e.g. ADJ-001" />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor={`${ids}-f5`}>Notes</label>
            <textarea id={`${ids}-f5`} className="input-field" rows="2" value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} placeholder="Optional notes..."></textarea>
          </div>

          <div className="mobile-sticky-footer" style={{ borderTop: '1px solid var(--border-light)', paddingTop: '16px', display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={adjustMutation.isPending} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {adjustMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Settings2 size={16} />}
              Apply Adjustment
            </button>
          </div>
        </form>
      </motion.div>
    </AnimatePresence>, document.body)
  );
}
