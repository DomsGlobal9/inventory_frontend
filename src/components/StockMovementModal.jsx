import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { firstMissingField, missingFieldMessage } from '../lib/formGuard';
import { X, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCreateTransaction } from '../hooks/useTransactions';
import { useVariants } from '../hooks/useVariants';
import toast from 'react-hot-toast';
import Select from './common/Select';


export default function StockMovementModal({ isOpen, onClose, productId }) {
  const { data: variantsData, isLoading: variantsLoading } = useVariants(productId);
  const variants = variantsData?.data || [];
  const createMutation = useCreateTransaction(productId);

  const [formData, setFormData] = useState({
    variantId: '',
    type: 'IN',
    reason: 'PURCHASE',
    quantity: 1,
    notes: ''
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    // The browser no longer draws this warning (the form carries noValidate) -- see
    // lib/formGuard. Same `required` fields, same rule, said in the app's own voice.
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    if (!formData.variantId) return toast.error('Please select a variant');
    if (!formData.reason) return toast.error('Choose why these pieces are going out: damaged, a sample, or returned to the supplier.');

    createMutation.mutate({
      ...formData,
      quantity: parseInt(formData.quantity)
    }, {
      onSuccess: () => {
        onClose();
        setFormData({ variantId: '', type: 'IN', reason: 'PURCHASE', quantity: 1, notes: '' });
      }
    });
  };

  if (!isOpen) return null;

  return (
    createPortal(<AnimatePresence>
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
      }}>
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="glass-panel" role="dialog" aria-modal="true" aria-label="Stock movement"
          style={{ width: '480px', maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', padding: '32px', position: 'relative' }}
        >
          <button type="button" aria-label="Close"
            onClick={onClose}
            style={{ position: 'absolute', top: '24px', right: '24px', background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
          
          <h2 style={{ margin: '0 0 24px', fontSize: '20px' }}>Record Stock Movement</h2>

          {variantsLoading ? (
            <div style={{ color: 'var(--text-muted)' }}>Loading variants...</div>
          ) : variants.length === 0 ? (
            <div style={{ color: 'var(--accent-danger)' }}>Please create variants first before recording stock.</div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }} noValidate>
              <div>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>Select SKU</label>
                <Select 
                  className="input-field" 
                  value={formData.variantId}
                  onChange={e => setFormData({ ...formData, variantId: e.target.value })}
                  required
                >
                  <option value="">-- Choose a Variant --</option>
                  {/* totalQuantity, which is what the variants endpoint actually returns.
                      v.quantity does not exist on it, so every line in this dropdown read
                      "Stock: " with no number after it -- on every product, not just some.
                      That number is the one thing that says whether taking five out is even
                      possible, and it had been blank for as long as this modal existed.
                      VariantTable already reads it correctly; this did not. */}
                  {variants.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.sku} ({[v.size, v.colorName].filter(Boolean).join(', ') || 'no size or colour'}) — Stock: {v.totalQuantity ?? v.quantity ?? 0}
                    </option>
                  ))}
                </Select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>Type</label>
                  <Select 
                    className="input-field"
                    value={formData.type}
                    onChange={e => setFormData({ ...formData, type: e.target.value, reason: e.target.value === 'IN' ? 'PURCHASE' : e.target.value === 'OUT' ? '' : 'MANUAL_CORRECTION' })}
                  >
                    <option value="IN">Stock IN</option>
                    <option value="OUT">Stock OUT</option>
                    <option value="ADJUSTMENT">Adjustment</option>
                  </Select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>Quantity</label>
                  <input 
                    type="number" 
                    className="input-field"
                    value={formData.quantity}
                    onChange={e => setFormData({ ...formData, quantity: e.target.value })}
                    required
                    // An adjustment may be 0 (nothing left on the shelf) but never less: a minus
                    // count used to be sent and come back as "Insufficient stock", about something
                    // else entirely.
                    min={formData.type === 'ADJUSTMENT' ? 0 : 1}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>Reason</label>
                <Select 
                  className="input-field"
                  value={formData.reason}
                  onChange={e => setFormData({ ...formData, reason: e.target.value })}
                >
                  {formData.type === 'IN' && (
                    <>
                      <option value="PURCHASE">Purchase</option>
                      <option value="SUPPLIER_DELIVERY">Supplier Delivery</option>
                      <option value="INITIAL_STOCK">Initial Stock</option>
                      <option value="RETURN">Return</option>
                    </>
                  )}
                  {formData.type === 'OUT' && (
                    <>
                      {/* No Sale, and nothing chosen for the person: a sale takes its pieces off by itself. */}
                      <option value="" hidden disabled>Choose a reason…</option>
                      <option value="DAMAGE">Damage</option>
                      <option value="SAMPLE">Sample</option>
                      <option value="RETURN_TO_VENDOR">Return to vendor</option>
                    </>
                  )}
                  {formData.type === 'ADJUSTMENT' && (
                    <option value="MANUAL_CORRECTION">Manual Correction</option>
                  )}
                </Select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>Notes (Optional)</label>
                <input 
                  type="text" 
                  className="input-field" 
                  placeholder="Order ID, Supplier Name, etc."
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                />
              </div>

              <button type="submit" className="btn-primary" disabled={createMutation.isPending} style={{ marginTop: '8px', padding: '12px' }}>
                {createMutation.isPending ? <Loader2 size={16} className="animate-spin" style={{ margin: '0 auto' }} /> : 'Confirm Transaction'}
              </button>
            </form>
          )}
        </motion.div>
      </div>
    </AnimatePresence>, document.body)
  );
}
