import React, { useState, useEffect, useId } from 'react';
import { useDialog } from '../../hooks/useDialog';
import { createPortal } from 'react-dom';
import { firstMissingField, missingFieldMessage } from '../../lib/formGuard';
import toast from 'react-hot-toast';
import { X, Plus, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStockIn, useInventoryMetadata } from '../../hooks/useInventory';
import Select from '../common/Select';
import { isMeasured, toBase, fromBase, formatQty, storedPrice, pricePerUnit, priceProblem } from '../../lib/units';
import { reasonWords } from '../../lib/stockReasons';


export default function StockInModal({ variant, onClose, locationId = null, locationName = null }) {
  const { data: metadata } = useInventoryMetadata();
  const stockInMutation = useStockIn();
  // Cloth by the metre: typed in metres and rupees per metre, kept in centimetres and per centimetre.
  const measured = isMeasured(variant?.soldBy);

  const [formData, setFormData] = useState({
    quantity: '',
    unitCost: variant?.averageCost ? pricePerUnit(variant.averageCost, variant?.soldBy) : '',
    reason: 'PURCHASE',
    referenceType: 'PURCHASE_ORDER',
    reference: '',
    notes: ''
  });

  useEffect(() => {
    if (variant) {
      setFormData(prev => ({ ...prev, unitCost: variant.averageCost ? pricePerUnit(variant.averageCost, variant.soldBy) : '' }));
    }
  }, [variant]);

  // A real pop-up (17 Dec 2026, found by the whole-app walk): Escape closes it, focus stays inside and comes back after,
  // and a screen reader is told what it is. It had none of that: Escape did nothing and left the page blocked.
  const ids = useId();
  const ref = useDialog(!!variant, { onClose, canClose: !stockInMutation.isPending });
  if (!variant) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    // The browser no longer draws this warning (the form carries noValidate) -- see
    // lib/formGuard. Same `required` fields, same rule, said in the app's own voice.
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    const qty = measured ? toBase(formData.quantity, 'METRE') : Number(formData.quantity);
    if (!Number.isInteger(qty) || qty <= 0) { toast.error(measured ? 'Enter the length in metres, like 12.5 (at most two decimals).' : 'Enter a whole number above 0.'); return; }
    const costBad = measured && formData.unitCost !== '' && priceProblem(formData.unitCost, variant.soldBy);
    if (costBad) { toast.error(costBad); return; }
    stockInMutation.mutate({
      variantId: variant.variantId,
      // A chosen store (Running low), else the store picked at the top of the app.
      ...(locationId ? { locationId } : {}),
      quantity: qty,
      unitCost: formData.unitCost ? (measured ? storedPrice(formData.unitCost, variant.soldBy) : Number(formData.unitCost)) : undefined,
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
            <h3 id={`${ids}-t`} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}><Plus size={20} aria-hidden="true" /> Receive Stock</h3>
            <p style={{ margin: '4px 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>Receive stock for {variant.productTitle} ({variant.sku}){locationName ? ` into ${locationName}` : ''}</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto', maxHeight: '60vh' }} noValidate>
          
          <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label" htmlFor={`${ids}-q`}>{measured ? 'Metres received' : 'Quantity'}</label>
              <input id={`${ids}-q`} type={measured ? 'text' : 'number'} inputMode={measured ? 'decimal' : undefined} required min="1" className="input-field" value={formData.quantity} onChange={e => setFormData({...formData, quantity: e.target.value})} placeholder={measured ? 'e.g. 25 (one roll)' : 'e.g. 10'} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor={`${ids}-c`}>{measured ? 'Cost per metre (₹)' : 'Unit Cost (₹)'}</label>
              <input id={`${ids}-c`} type="number" step="0.01" min="0" className="input-field" value={formData.unitCost} onChange={e => setFormData({...formData, unitCost: e.target.value})} placeholder="e.g. 150.00" />
              {/* Blank is not free: with no unit cost the server values the pieces at the item's
                  average cost, and an item that has never had one has an average of ₹0 -- which
                  is what makes INVENTORY VALUE read ₹0 for stock that is physically there. It
                  used to say blank always meant ₹0, which was false for any item already costed,
                  and the box is empty for anyone who may not see cost, who meet it every time. */}
              <p style={{ margin: '6px 0 0', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                What you paid per unit. Leave it blank to value these at the item's usual cost —
                or at ₹0 if it has never had one.
              </p>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor={`${ids}-r`}>Reason</label>
            <Select id={`${ids}-r`} className="input-field" value={formData.reason} onChange={e => setFormData({...formData, reason: e.target.value})} required>
              {metadata?.inventoryReasons?.filter(r => ['PURCHASE', 'RETURN', 'INITIAL_STOCK', 'SUPPLIER_DELIVERY', 'PURCHASE_RECEIPT'].includes(r)).map(r => (
                <option key={r} value={r}>{reasonWords(r)}</option>
              ))}
            </Select>
          </div>

          <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label" htmlFor={`${ids}-rt`}>Reference Type</label>
              <input id={`${ids}-rt`} type="text" className="input-field" value={formData.referenceType} onChange={e => setFormData({...formData, referenceType: e.target.value})} placeholder="e.g. PURCHASE_ORDER" />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor={`${ids}-rn`}>Reference No</label>
              <input id={`${ids}-rn`} type="text" className="input-field" value={formData.reference} onChange={e => setFormData({...formData, reference: e.target.value})} placeholder="e.g. PO-12345" />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor={`${ids}-n`}>Notes</label>
            <textarea id={`${ids}-n`} className="input-field" rows="2" value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} placeholder="Optional notes..."></textarea>
          </div>

          <div className="mobile-sticky-footer" style={{ borderTop: '1px solid var(--border-light)', paddingTop: '16px', display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={stockInMutation.isPending} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {stockInMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
              Receive Stock
            </button>
          </div>
        </form>
      </motion.div>
    </AnimatePresence>, document.body)
  );
}
