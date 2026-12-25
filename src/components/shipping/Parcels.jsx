import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { Truck, ExternalLink, Copy, MessageCircle, Printer, Loader2, CheckCircle2, Undo2, RotateCcw } from 'lucide-react';
import { buildWhatsAppUrl } from '../../utils/whatsappUtils';
import { useParcelChange } from '../../hooks/useShipping';
import { usePermission } from '../../hooks/usePermission';
import { openPdf, useShippingAccess } from '../../hooks/useShippingDesk';
import ParcelSheet from '../logistics/ParcelSheet';

/**
 * An order's parcels, read-only (28 Oct 2026).
 *
 * Shipping is done by ScaleEzy Logistics: it books the courier through Shiprocket, makes the label and
 * reports pickup and delivery, all of which lands here. Inventory no longer chooses couriers, types
 * tracking numbers, marks parcels delivered or prints its own labels. Parcels sent before, and
 * Shopify's own fulfilments, still show who carried them.
 */
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const copy = async (text) => {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
};

const LOGISTICS_WORDS = {
  READY: 'Packed — waiting for Logistics to book the courier',
  BOOKED: 'Booked', PICKED_UP: 'Picked up', IN_TRANSIT: 'On the way', OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered', FAILED_ATTEMPT: 'Delivery attempt failed', RTO_INITIATED: 'Coming back to you',
  RTO_DELIVERED: 'Returned to you — check it in from Returns', CANCELLED: 'Cancelled', LOST: 'Lost in transit'
};

export default function Parcels({ order }) {
  const parcels = order.parcels ?? [];
  const navigate = useNavigate();
  const { can } = usePermission();
  const change = useParcelChange(order.id);
  const [numberFor, setNumberFor] = useState(null);   // the parcel whose tracking number is being typed
  const [number, setNumber] = useState('');
  const [link, setLink] = useState('');          // ...and its courier's tracking page, when the courier has none saved
  const desk = useShippingAccess().parcels;             // ScaleEzy Logistics' own screens (11 Dec 2026)
  const [open, setOpen] = useState(null);
  if (!parcels.length) return null;
  // A parcel the shop sent itself (no ScaleEzy Logistics): marked delivered, numbered and reported back by the shop (9 Dec).
  const mayMark = can('dispatch:create');
  const phone = order.customerPhone || order.customer?.phone;
  const name = order.customerName || order.customer?.name;

  const track = async (p) => {
    if (p.copyNumber && p.trackingNumber) {
      const ok = await copy(p.trackingNumber);
      if (ok) toast.success(`Tracking number copied. Paste it on ${p.courierName}'s page.`);
    }
    window.open(p.trackingUrl, '_blank', 'noopener');
  };
  const message = (p) => p.status === 'DELIVERED'
    ? `Hello${name ? ` ${name}` : ''}, your order ${order.orderNumber} has been delivered. Thank you for shopping with us!`
    : `Hello${name ? ` ${name}` : ''}, your order ${order.orderNumber} is on its way with ${p.courierName}.`
    + (p.trackingNumber ? ` Tracking number: ${p.trackingNumber}.` : '')
    // Our page for the customer (18 Dec 2026), never a courier partner's.
    + (p.trackLink ? ` See where it is: ${p.trackLink}` : '');
  const small = { padding: '6px 10px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' };

  return (
    <div className="card" style={{ padding: 24 }} aria-label="Parcels">
      <h3 style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Truck size={18} /> {parcels.length === 1 ? 'Parcel' : `Parcels (${parcels.length})`}
      </h3>
      {parcels.map((p, i) => {
        const delivered = p.status === 'DELIVERED';
        const l = p.logistics;
        // Sent by itself when the parcel went out (p.notifiedAt): no second copy from the shop's own phone.
        const wa = p.courierName && !p.pickup && !p.notifiedAt && buildWhatsAppUrl(phone, message(p));
        const own = !l && !!p.courierName;   // sent by the shop itself
        // Packed and then cancelled before a courier took it: the pieces are back, so nothing is left to do here.
        if (p.status === 'CANCELLED') return (
          <div key={p.id} data-parcel={p.dispatchNumber} style={{ padding: '10px 0', borderTop: i ? '1px solid var(--border-light)' : 'none', fontSize: 13, color: 'var(--text-secondary)' }}>
            {p.dispatchNumber}: cancelled before dispatch. The items are back in your stock.
          </div>
        );
        return (
          <div key={p.id} data-parcel={p.dispatchNumber} style={{ padding: '12px 0', borderTop: i ? '1px solid var(--border-light)' : 'none', display: 'grid', gap: 8, fontSize: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                {p.dispatchNumber} · {p.contents ?? `${p.pieces} ${p.pieces === 1 ? 'piece' : 'pieces'}`} · sent {day(p.sentAt)}
                {l ? ` · ${l.box ?? 'own box'}, ${l.weightKg} kg` : ''}
              </span>
              {(p.courierName || l) && (
                <span data-state={delivered ? 'delivered' : 'on-the-way'} style={{ fontSize: 12, fontWeight: 600, color: delivered ? 'var(--accent-success)' : 'var(--accent-warning)' }}>
                  {delivered ? `Delivered ${p.deliveredAt ? day(p.deliveredAt) : ''}` : l ? (LOGISTICS_WORDS[l.status] ?? l.status) : 'On the way'}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {p.courierName ? <b>{p.courierName}</b> : l ? (
                  <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', gap: 6, alignItems: 'center' }}><Loader2 size={14} className="animate-spin" /> ScaleEzy Logistics is booking the courier</span>
                ) : <span style={{ color: 'var(--text-secondary)' }}>Handed over (no courier)</span>}
                {p.trackingNumber && <span style={{ fontFamily: 'var(--font-mono)' }} data-tracking>{p.trackingNumber}</span>}
                {p.trackingNumber && (
                  <button type="button" aria-label="Copy tracking number" title="Copy" className="btn-ghost-icon"
                    onClick={async () => { if (await copy(p.trackingNumber)) toast.success('Copied'); }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: 2, display: 'inline-flex' }}>
                    <Copy size={14} />
                  </button>
                )}
              </div>
              <div data-parcel-actions className="parcel-acts" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {own && !p.pickup && (
                  <a className="btn-secondary" href={`/dispatches/${p.id}/label`} target="_blank" rel="noopener noreferrer" style={small}><Printer size={14} /> Address slip</a>
                )}
                {desk && l && !delivered && ['BOOKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'FAILED_ATTEMPT'].includes(l.status) && (
                  <button type="button" className={l.status === 'BOOKED' ? 'btn-primary' : 'btn-secondary'} onClick={() => openPdf(l.id)} style={small}><Printer size={14} /> Print label</button>
                )}
                {desk && l && <button type="button" className="btn-secondary" onClick={() => setOpen(l.id)} style={small}>Tracking details</button>}
                {!desk && l?.labelUrl && (
                  <a className="btn-secondary" href={l.labelUrl} target="_blank" rel="noopener noreferrer" style={small}><Printer size={14} /> Print label</a>
                )}
                {p.trackingUrl && !(desk && l) && (
                  <button type="button" className="btn-secondary" onClick={() => track(p)} style={small}><ExternalLink size={14} /> Track</button>
                )}
                {p.notifiedAt && !l && (
                  <span data-told style={{ ...small, color: 'var(--accent-success)', fontWeight: 600 }}><MessageCircle size={14} /> Sent on WhatsApp</span>
                )}
                {wa && (
                  <a className="btn-secondary" href={wa} target="_blank" rel="noopener noreferrer" style={small}><MessageCircle size={14} /> {delivered ? 'WhatsApp: delivered' : 'WhatsApp: on its way'}</a>
                )}
                {mayMark && own && !delivered && p.needsNumber && !p.trackingNumber && numberFor !== p.id && (
                  <button type="button" className="btn-secondary" style={small} onClick={() => { setNumberFor(p.id); setNumber(''); setLink(''); }}>Add tracking number</button>
                )}
                {mayMark && own && !p.pickup && (
                  delivered
                    ? <button type="button" className="btn-secondary" style={small} disabled={change.isPending} onClick={() => change.mutate({ id: p.id, delivered: false })}><Undo2 size={14} /> Not delivered yet</button>
                    : <button type="button" className="btn-primary" style={small} disabled={change.isPending} onClick={() => change.mutate({ id: p.id, delivered: true }, { onSuccess: () => toast.success('Marked delivered') })}><CheckCircle2 size={14} /> Mark delivered</button>
                )}
                {mayMark && own && !p.pickup && !delivered && (
                  <button type="button" className="btn-secondary" style={small} onClick={() => navigate(`/returns/new?order=${order.id}`)} title="The courier brought it back: take the pieces back in as a return"><RotateCcw size={14} /> Came back</button>
                )}
              </div>
            </div>
            {numberFor === p.id && (
              <form className="pc-number" onSubmit={(e) => { e.preventDefault(); change.mutate({ id: p.id, trackingNumber: number, ...(link.trim() ? { trackingUrl: link.trim() } : {}) }, { onSuccess: () => { setNumberFor(null); toast.success('Tracking number saved'); } }); }}>
                <input className="input-field" autoFocus maxLength={40} aria-label="Tracking number" placeholder={`${p.courierName} tracking number`} value={number} onChange={(e) => setNumber(e.target.value)} />
                {!p.trackingUrl && <input className="input-field" maxLength={300} inputMode="url" aria-label="Tracking link" placeholder="Tracking link (optional)" value={link} onChange={(e) => setLink(e.target.value)} />}
                <button type="button" className="btn-secondary" onClick={() => setNumberFor(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={!number.trim() || change.isPending}>Save</button>
              </form>
            )}
          </div>
        );
      })}
      {open && <ParcelSheet id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
