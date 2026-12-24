import React from 'react';
import Select from '../common/Select';

/**
 * What paper a hand-made stock change belongs to, and its number. A list, not a box to type in: it used to ask for a
 * code (PURCHASE_ORDER), and anything else typed there never showed in the stock history (25 Dec 2026).
 * Stock history reads the same kinds: backend transaction.repository readableRefs.
 */
const KINDS = {
  in: [['PURCHASE_ORDER', 'Purchase order'], ['SUPPLIER_BILL', 'Supplier bill'], ['DELIVERY_NOTE', 'Delivery note'], ['MANUAL', 'Other']],
  out: [['', 'None'], ['SUPPLIER_RETURN', 'Supplier return'], ['DELIVERY_NOTE', 'Delivery note'], ['MANUAL', 'Other']],
  adjust: [['MANUAL', 'None'], ['COUNT_SHEET', 'Count sheet'], ['OTHER', 'Other']]
};
const EXAMPLE = { in: 'e.g. bill number 1024', out: 'e.g. return note 18', adjust: 'e.g. sheet 3' };

export default function ReferenceFields({ way, ids, formData, setFormData }) {
  return (
    <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
      <div className="form-group">
        <label className="form-label" htmlFor={`${ids}-rt`}>Reference Type</label>
        <Select id={`${ids}-rt`} className="input-field" value={formData.referenceType} onChange={e => setFormData({ ...formData, referenceType: e.target.value })}>
          {KINDS[way].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor={`${ids}-rn`}>Reference No</label>
        <input id={`${ids}-rn`} type="text" className="input-field" value={formData.reference} onChange={e => setFormData({ ...formData, reference: e.target.value })} placeholder={EXAMPLE[way]} />
      </div>
    </div>
  );
}
