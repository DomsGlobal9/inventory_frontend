import React, { useState } from 'react';
import { MapPin, Plus, X, AlertTriangle, Lock } from 'lucide-react';
import { useOrderAddress, useSetOrderAddress } from '../../hooks/useShipping';
import { usePermission } from '../../hooks/usePermission';
import { backdropClose } from '../../lib/sheet';

/**
 * WHERE THIS ORDER GOES (owner 9 Dec: a customer with many addresses -- one order to one, another to another -- with
 * Logistics on or off). The order keeps its own copy, so changing it never touches the customer's other addresses or
 * other orders. Changeable until the order leaves the shop; then locked. A gift: another name and phone.
 */
export function AddressPicker({ orderId, onClose }) {
  const { data } = useOrderAddress(orderId);
  const set = useSetOrderAddress(orderId);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: '', phone: '', line: '', pincode: '', label: '', save: true });
  const saved = data?.saved ?? [];
  const pick = (body) => set.mutate(body, { onSuccess: onClose });

  return (
    <div className="oa-back" onClick={(e) => backdropClose(e, onClose, { busy: set.isPending })}>
      <div className="oa-sheet" role="dialog" aria-modal="true" aria-label="Deliver this order to">
        <div className="oa-head"><h3>Deliver this order to</h3>
          <button type="button" className="sp-x" aria-label="Close" onClick={onClose}><X size={18} /></button></div>
        {saved.map(a => {
          const missing = !/^[1-9][0-9]{5}$/.test(a.pincode || '');
          return (
            <button key={a.id} type="button" className="oa-opt" disabled={set.isPending || missing} onClick={() => pick({ addressId: a.id })}>
              <b>{a.label || 'Saved address'}{a.isDefault ? ' · usual' : ''}</b>
              <span>{a.name} · {a.phone}</span>
              <span className="oa-line">{a.line}, {a.pincode}</span>
              {missing && <em><AlertTriangle size={13} /> No PIN code: add it as a new address.</em>}
            </button>
          );
        })}
        {!saved.length && !adding && <p className="oa-none">No saved addresses for this customer yet.</p>}
        {!adding ? (
          <button type="button" className="oa-opt oa-new" onClick={() => setAdding(true)}><Plus size={16} /> New address <small>A gift: another name and phone</small></button>
        ) : (
          <form className="oa-form" onSubmit={(e) => { e.preventDefault(); pick({ ...f, save: f.save }); }}>
            <label>Who receives it<input className="input-field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Lakshmi" /></label>
            <label>Their phone<input className="input-field" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="98480 22338" /></label>
            <label>Address<textarea className="input-field" rows={2} value={f.line} onChange={(e) => setF({ ...f, line: e.target.value })} placeholder="House, street, area, city" /></label>
            <div className="oa-two">
              <label>PIN code<input className="input-field" inputMode="numeric" maxLength={6} value={f.pincode} onChange={(e) => setF({ ...f, pincode: e.target.value })} placeholder="522002" /></label>
              <label>Name it (optional)<input className="input-field" maxLength={24} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="Amma's" /></label>
            </div>
            <label className="oa-check"><input type="checkbox" checked={f.save} onChange={(e) => setF({ ...f, save: e.target.checked })} /> Save it to the customer's addresses</label>
            <div className="oa-foot">
              <button type="button" className="btn-secondary" onClick={() => setAdding(false)}>Back</button>
              <button type="submit" className="btn-primary" disabled={set.isPending}>{set.isPending ? 'Saving…' : 'Deliver here'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/** The order page's "Deliver to" card. */
export default function OrderAddressCard({ order }) {
  const { can } = usePermission();
  const { data } = useOrderAddress(order.id);
  const [open, setOpen] = useState(false);
  const text = data?.shippingAddress ?? order.shippingAddress;
  const locked = data?.locked ?? false;
  const mayChange = can('sales_order:update') && !locked && order.status !== 'CANCELLED';
  return (
    <div className="card oa-card" aria-label="Deliver to">
      <div className="oa-card-h">
        <span><MapPin size={16} /> Deliver to</span>
        {mayChange && <button type="button" className="oa-change" onClick={() => setOpen(true)}>{text ? 'Change' : 'Add address'}</button>}
        {locked && <span className="oa-locked"><Lock size={13} /> Sent: the address is locked</span>}
      </div>
      {text ? <p className="oa-text">{text}</p> : <p className="oa-text oa-muted">No delivery address on this order.</p>}
      {data?.incomplete && !locked && <p className="oa-warn"><AlertTriangle size={14} /> No PIN code in this address. Add one before sending.</p>}
      {open && <AddressPicker orderId={order.id} onClose={() => setOpen(false)} />}
    </div>
  );
}

