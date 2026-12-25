import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Package, Printer, Truck, CheckCircle2 } from 'lucide-react';
import { api } from '../../lib/api';
import { invalidateDerivedViews } from '../../lib/invalidate';
import { openPdf, useLogistics, useParcel } from '../../hooks/useShippingDesk';
import BottomSheet from '../common/BottomSheet';
import ParcelSheet, { wordOf } from './ParcelSheet';

/**
 * Packing for ScaleEzy Logistics, at the end of a pick walk (28 Oct). Shown instead of "Who is
 * carrying them" when the shop has switched Logistics on.
 *
 * One card per order: choose a box from the shop's sizes, type the weight off the scale, press Packed.
 * That sends the order out (stock leaves from the shelves picked, as "Send out" does) and hands the
 * parcel to Logistics, which books the courier. The label comes back here to print.
 */

const STATUS_WORDS = {
  READY: 'Sent to Logistics. Courier booking in progress…',
  BOOKED: 'Booked', PICKED_UP: 'Picked up', IN_TRANSIT: 'In transit', OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered', FAILED_ATTEMPT: 'Delivery failed', RTO_INITIATED: 'Returning to store',
  RTO_DELIVERED: 'Returned to store', CANCELLED: 'Cancelled', LOST: 'Lost in transit'
};

function ParcelLine({ parcel }) {
  const waiting = parcel.status === 'READY';
  return (
    <div className="sh-row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
      {waiting ? <Loader2 size={15} className="animate-spin" /> : <Truck size={15} />}
      <span style={{ flex: 1, minWidth: 180, fontSize: 13 }}>
        {STATUS_WORDS[parcel.status] ?? parcel.status}
        {parcel.courierName ? ` with ${parcel.courierName}` : ''}
        {parcel.awb ? <span className="sh-muted"> · AWB {parcel.awb}</span> : null}
        <span className="sh-muted"> · {parcel.box ?? `${parcel.lengthCm}×${parcel.breadthCm}×${parcel.heightCm} cm`}, {parcel.weightKg} kg</span>
      </span>
      {parcel.labelUrl && (
        <a className="btn-primary" href={parcel.labelUrl} target="_blank" rel="noopener noreferrer"
          style={{ display: 'inline-flex', gap: 6, alignItems: 'center', minHeight: 40 }}>
          <Printer size={15} /> Print label
        </a>
      )}
    </div>
  );
}

/** A packed parcel where the shipping screens are on: its own words, and the label through us. */
function DeskLine({ parcel }) {
  const { data: p } = useParcel(parcel.id);
  const [open, setOpen] = useState(false);
  const word = p ? wordOf(p) : { text: 'Booking courier', tone: 'busy' };
  return (
    <div className="shp-packed">
      <div><span className={`shp-tag ${word.tone}`}>{word.text}</span>{p?.courier && <small>{p.courier} {p.awb}</small>}{p?.message && <small>{p.message}</small>}</div>
      {p?.can?.has_label ? <button type="button" className="btn-primary" onClick={() => openPdf(p.id)}><Printer size={16} aria-hidden="true" /> Print label</button>
        : p && ['NEEDS_ATTENTION', 'WAITING_FOR_MONEY'].includes(p.state) ? <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>Resolve</button> : null}
      {open && <ParcelSheet id={parcel.id} first={p} onClose={() => setOpen(false)} />}
    </div>
  );
}

function PackCard({ order, lines, words, boxes, onPacked, onPacking }) {
  const [box, setBox] = useState(boxes.find(b => b.name === 'Medium')?.name ?? boxes[0]?.name ?? '');
  const [weight, setWeight] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState(null);
  const pieces = lines.reduce((n, l) => n + l.quantity, 0);
  // What a courier would refuse (no PIN code, no HSN code): said in a popup when Packed is pressed, nothing packed yet.
  const [stuck, setStuck] = useState(null);

  const pack = async () => {
    const kg = Number(String(weight).replace(',', '.'));
    if (!Number.isFinite(kg) || kg <= 0) { setSaid('Please enter the parcel weight in kg.'); return; }
    setBusy(true); setSaid(null); onPacking(true);
    try {
      await api.post('/logistics/parcels', { salesOrderId: order.id, items: lines, box, weightKg: kg });
      toast.success(`${order.orderNumber} sent to Logistics.`);
      onPacked(order.id);
    } catch (err) {
      const fix = err?.details?.fix?.[0];
      if (fix) setStuck(fix); else setSaid(err?.message || 'The parcel could not be packed. Please try again.');
      onPacking(false);
    } finally { setBusy(false); }
  };

  return (
    <div style={{ border: '1px solid var(--border-light)', borderRadius: 12, padding: 12, display: 'grid', gap: 10 }}>
      <div className="sh-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
        <strong>{order.orderNumber}</strong>
        <span className="sh-muted" style={{ fontSize: 13 }}>{order.customer ?? ''}{order.customer ? ' · ' : ''}{words} picked</span>
      </div>
      <div role="radiogroup" aria-label={`Box for ${order.orderNumber}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 6 }}>
        {boxes.map(b => (
          <button key={b.id} type="button" role="radio" aria-checked={box === b.name} onClick={() => { setBox(b.name); setSaid(null); }}
            className={box === b.name ? 'btn-primary' : 'btn-secondary'} style={{ minHeight: 48, display: 'grid', lineHeight: 1.2, padding: '6px 4px' }}>
            <span>{b.name}</span>
            <span style={{ fontSize: 11, opacity: 0.8 }}>{b.lengthCm}×{b.breadthCm}×{b.heightCm}</span>
          </button>
        ))}
      </div>
      <label style={{ display: 'grid', gap: 4 }}>
        <span className="sh-muted" style={{ fontSize: 12 }}>Parcel weight</span>
        <span className="sh-row" style={{ gap: 8 }}>
          <input className="input-field" inputMode="decimal" placeholder="0.72" value={weight} onChange={e => { setWeight(e.target.value); setSaid(null); }}
            aria-label={`Weight in kg for ${order.orderNumber}`} style={{ flex: 1, minWidth: 0 }} />
          <span>kg</span>
        </span>
      </label>
      {said && <span role="alert" style={{ color: 'var(--accent-danger)', fontSize: 13 }}>{said}</span>}
      <button type="button" className="btn-primary" disabled={busy || pieces === 0} onClick={() => pack()}
        style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 44 }}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Package size={17} />} Packed, send to Logistics
      </button>
      {stuck && (
        <BottomSheet title="Details needed before shipping" onClose={() => setStuck(null)} foot={<>
          <a className="btn-primary" target="_blank" rel="noreferrer" href={stuck.fix === 'product' ? `/products/${stuck.productId}` : `/orders/${order.id}`}>{stuck.fix === 'product' ? 'Update product' : 'Update order'}</a>
          <button type="button" className="btn-secondary" onClick={() => setStuck(null)}>Close</button>
        </>}><p>{stuck.say}</p><p>This opens in a new tab. Return here and send the parcel again once it is updated.</p></BottomSheet>
      )}
    </div>
  );
}

/**
 * `orders`: the walk's orders; `linesOf(orderId)`: what was picked for it, as a dispatch takes it.
 * `pickedWords(orderId)`: the same in words, cloth in metres.
 * `onPacking(true)`: a parcel is being packed, so the walk must not be asked for again (false: it failed, nothing is packed).
 * `onAllDone`: leave the walk once every order with picked pieces is packed.
 */
export default function PackOrders({ orders, linesOf, pickedWords, boxes, onAllDone, onPacking }) {
  const desk = useLogistics().data?.screens === true;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [packed, setPacked] = useState([]);
  const parcels = useQuery({
    queryKey: ['logistics', 'parcels', packed],
    enabled: packed.length > 0,
    queryFn: async () => (await api.get('/logistics/parcels', { params: { orderIds: packed.join(',') } })).data,
    // Waiting for Logistics to book and send the label back.
    refetchInterval: (q) => ((q.state.data ?? []).some(p => !(desk ? p.awb : p.labelUrl) && ['READY', 'BOOKED'].includes(p.status)) ? 5000 : false),
    meta: { quiet: true }
  });
  const toPack = orders.filter(o => linesOf(o.id).length > 0);
  const left = toPack.filter(o => !packed.includes(o.id));

  const onPacked = (id) => {
    setPacked(p => [...p, id]);
    invalidateDerivedViews(queryClient);
    queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    // NOT the pick list: asked again now, it answers "SO-… is dispatched, nothing to pick" and that
    // replaces the walk -- and the label this card is waiting for. Refreshed once the walk is left.
  };
  const finish = () => {
    onAllDone();
    // The finished walk's own list is dropped, never asked for again (20 Dec 2026): leaving goes back to the order a
    // moment later, and in that moment a refresh got "SO-… is dispatched, so there is nothing to pick for it" in red.
    queryClient.removeQueries({ queryKey: ['shelves', 'pick-list'] });
    queryClient.invalidateQueries({ queryKey: ['shelves'], predicate: (q) => q.queryKey[1] !== 'pick-list' });
  };

  // The last one is packed: on to the Logistics page, where the couriers' prices wait.
  const leave = () => { finish(); if (desk) navigate('/logistics?tab=to_book'); };
  // By itself only when the whole walk is packed: an order still to be picked keeps the packer here, with the button.
  const all = orders.length > 0 && orders.every(o => packed.includes(o.id));
  useEffect(() => {
    if (!all || !desk) return undefined;
    const t = setTimeout(leave, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, desk]);

  return (
    <section className="sh-card" style={{ display: 'grid', gap: 12 }} aria-label="Pack for Logistics">
      <h3 className="sh-section-title" style={{ margin: 0 }}>Pack orders</h3>
      <span className="sh-muted" style={{ fontSize: 13, marginTop: -6 }}>{desk ? 'Select the smallest box that fits and enter the weight: couriers also charge by box size. Prices and booking are on the Logistics page.' : 'Select the box and enter the weight. The parcel goes to Logistics and the label appears here.'}</span>
      {toPack.map(o => packed.includes(o.id) ? (
        <div key={o.id} style={{ border: '1px solid var(--border-light)', borderRadius: 12, padding: 12, display: 'grid', gap: 8 }}>
          <span className="sh-row" style={{ gap: 8 }}><CheckCircle2 size={16} color="var(--accent-success)" /><strong>{o.orderNumber}</strong> <span className="sh-muted">packed</span></span>
          {(parcels.data ?? []).filter(p => p.salesOrderId === o.id).map(p => (desk ? <DeskLine key={p.id} parcel={p} /> : <ParcelLine key={p.id} parcel={p} />))}
        </div>
      ) : (
        <PackCard key={o.id} order={o} lines={linesOf(o.id)} words={pickedWords(o.id)} boxes={boxes} onPacked={onPacked} onPacking={(on) => { if (on || packed.length === 0) onPacking(on); }} />
      ))}
      {packed.length > 0 && left.length === 0 && (
        <button type="button" className={desk ? 'btn-primary' : 'btn-secondary'} style={{ minHeight: 48 }} onClick={leave}>{desk ? 'Open Logistics' : 'Back to orders'}</button>
      )}
    </section>
  );
}
