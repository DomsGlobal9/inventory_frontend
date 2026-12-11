import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Package, Printer, Truck, CheckCircle2 } from 'lucide-react';
import { api } from '../../lib/api';
import { invalidateDerivedViews } from '../../lib/invalidate';
import { openPdf, rs, useLogistics, useParcel, useShippingAccess } from '../../hooks/useShippingDesk';
import BottomSheet from '../common/BottomSheet';
import AddMoney from './AddMoney';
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
  READY: 'Waiting for Logistics to book the courier…',
  BOOKED: 'Booked', PICKED_UP: 'Picked up', IN_TRANSIT: 'On the way', OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered', FAILED_ATTEMPT: 'Delivery attempt failed', RTO_INITIATED: 'Coming back to you',
  RTO_DELIVERED: 'Returned to you', CANCELLED: 'Cancelled by Logistics', LOST: 'Lost in transit'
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
  const word = p ? wordOf(p) : { text: 'Booking the courier', tone: 'busy' };
  return (
    <div className="shp-packed">
      <div><span className={`shp-tag ${word.tone}`}>{word.text}</span>{p?.courier && <small>{p.courier} {p.awb}</small>}{p?.message && <small>{p.message}</small>}</div>
      {p?.can?.has_label ? <button type="button" className="btn-primary" onClick={() => openPdf(p.id)}><Printer size={16} aria-hidden="true" /> Print label</button>
        : p && ['NEEDS_ATTENTION', 'WAITING_FOR_MONEY'].includes(p.state) ? <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>What to do</button> : null}
      {open && <ParcelSheet id={parcel.id} first={p} onClose={() => setOpen(false)} />}
    </div>
  );
}

/**
 * What sending this box costs, asked a moment after the box and the weight are known. Also everything a courier would refuse
 * (no PIN code, no HSN code), said here, before the box is closed. `key` changes with the box, so an old answer never shows.
 */
function usePrice(on, order, lines, box, weight) {
  const [state, setState] = useState(null);     // { key, loading } | { key, price } | { key, problem, fix }
  const kg = Number(String(weight).replace(',', '.'));
  const key = on && box && Number.isFinite(kg) && kg > 0 && kg <= 100 ? `${box}|${kg}` : null;
  const ids = lines.map(l => l.salesOrderItemId).join(',');
  const [again, setAgain] = useState(0);
  const latest = useRef(null);
  useEffect(() => {
    latest.current = key;
    if (!key) { setState(null); return undefined; }
    setState({ key, loading: true });
    const t = setTimeout(async () => {
      try {
        const r = await api.post('/logistics/shipping/price', { salesOrderId: order.id, box, weightKg: kg, itemIds: ids.split(',') });
        if (latest.current === key) setState({ key, price: r.data });
      } catch (e) { if (latest.current === key) setState({ key, problem: e?.message || 'The price could not be read just now.', fix: e?.details?.fix?.[0] ?? null }); }
    }, 450);
    return () => clearTimeout(t);
  }, [key, box, kg, order.id, ids, again]);
  return [state?.key === key ? state : null, () => setAgain(n => n + 1)];
}

function PackCard({ order, lines, boxes, onPacked, onPacking, desk }) {
  const [box, setBox] = useState(boxes.find(b => b.name === 'Medium')?.name ?? boxes[0]?.name ?? '');
  const [weight, setWeight] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState(null);
  const pieces = lines.reduce((n, l) => n + l.quantity, 0);
  const [ask, readAgain] = usePrice(desk, order, lines, box, weight);
  const access = useShippingAccess();
  const [short, setShort] = useState(false);    // the wallet is short: asked before packing
  const [adding, setAdding] = useState(false);
  const price = ask?.price ?? null, fix = ask?.fix ?? null;
  const [stuck, setStuck] = useState(false);    // a courier would refuse it: what to put right, in a popup
  const fixKey = fix ? `${ask.key}|${fix.say}` : null;
  useEffect(() => { setStuck(!!fixKey); }, [fixKey]);
  // Put right in another tab, so the pieces already picked here stay picked. Back in this one: asked again.
  useEffect(() => {
    if (!fixKey) return undefined;
    window.addEventListener('focus', readAgain);
    return () => window.removeEventListener('focus', readAgain);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixKey]);

  const pack = async (anyway = false) => {
    const kg = Number(String(weight).replace(',', '.'));
    if (!Number.isFinite(kg) || kg <= 0) { setSaid('Weigh the parcel and enter its weight in kg.'); return; }
    if (fix) { setStuck(true); return; }
    if (price && !price.enough && anyway !== true) { setShort(true); return; }
    setShort(false);
    setBusy(true); setSaid(null); onPacking(true);
    try {
      await api.post('/logistics/parcels', { salesOrderId: order.id, items: lines, box, weightKg: kg, ...(price?.priceId ? { shippingPriceId: price.priceId } : {}) });
      toast.success(desk ? `${order.orderNumber} packed.` : `${order.orderNumber} packed and sent to Logistics.`);
      onPacked(order.id);
    } catch (err) {
      setSaid(err?.message || 'That could not be packed. Try again.'); onPacking(false);
    } finally { setBusy(false); }
  };

  return (
    <div style={{ border: '1px solid var(--border-light)', borderRadius: 12, padding: 12, display: 'grid', gap: 10 }}>
      <div className="sh-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
        <strong>{order.orderNumber}</strong>
        <span className="sh-muted" style={{ fontSize: 13 }}>{order.customer ?? ''}{order.customer ? ' · ' : ''}{pieces} {pieces === 1 ? 'piece' : 'pieces'} picked</span>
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
        <span className="sh-muted" style={{ fontSize: 12 }}>Weight on the scale</span>
        <span className="sh-row" style={{ gap: 8 }}>
          <input className="input-field" inputMode="decimal" placeholder="0.72" value={weight} onChange={e => { setWeight(e.target.value); setSaid(null); }}
            aria-label={`Weight in kg for ${order.orderNumber}`} style={{ flex: 1, minWidth: 0 }} />
          <span>kg</span>
        </span>
      </label>
      {desk && ask && (
        <div className="shp-price" aria-live="polite">
          {ask.loading ? <span className="shp-wait"><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Finding the cheapest courier…</span>
            : fix ? <button type="button" className="btn-secondary" onClick={() => setStuck(true)}>Cannot go yet. See why</button>
            : ask.problem ? <><p>{ask.problem}</p><button type="button" className="btn-secondary" onClick={readAgain}>Try again</button></> : price.walletInUse ? <>
              <div><span>To send it</span><b>{rs(price.price)}</b></div>
              <small>{price.courier}{price.days ? `, about ${price.days} days` : ''}. GST included. If it comes back, {rs(price.returnPrice)} more.</small>
            </> : <small>{price.courier} takes it{price.days ? `, about ${price.days} days` : ''}.</small>}
        </div>
      )}
      {said && <span role="alert" style={{ color: 'var(--accent-danger)', fontSize: 13 }}>{said}</span>}
      <button type="button" className="btn-primary" disabled={busy || pieces === 0 || !!ask?.loading} onClick={() => pack()}
        style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 44 }}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Package size={17} />} {desk ? 'Packed, book the courier' : 'Packed — send to Logistics'}
      </button>
      {stuck && fix && (
        <BottomSheet title="This parcel cannot go yet" onClose={() => setStuck(false)} foot={<>
          <a className="btn-primary" target="_blank" rel="noreferrer" href={fix.fix === 'product' ? `/products/${fix.productId}` : `/orders/${order.id}`}>{fix.fix === 'product' ? 'Open the product' : 'Open the order'}</a>
          <button type="button" className="btn-secondary" onClick={() => setStuck(false)}>Close</button>
        </>}><p>{ask.problem}</p><p>It opens in a new tab. Come back here after, and the price shows.</p></BottomSheet>
      )}
      {short && (
        <BottomSheet title={`Your wallet is short by ${rs(price?.shortBy)}`} onClose={() => setShort(false)} foot={<>
          {access.pay && access.balance.data && <button type="button" className="btn-primary" onClick={() => { setShort(false); setAdding(true); }}>Add money</button>}
          <button type="button" className={access.pay ? 'btn-secondary' : 'btn-primary'} onClick={() => pack(true)}>Pack it, let it wait</button>
        </>}><p>If you pack it now it waits. The courier is booked by itself once the money is added.{access.pay ? '' : ' Ask the owner to add money.'}</p></BottomSheet>
      )}
      {adding && access.balance.data && <AddMoney wallet={access.balance.data} need={price?.shortBy ?? 0} onClose={() => { setAdding(false); readAgain(); }} />}
    </div>
  );
}

/**
 * `orders`: the walk's orders; `linesOf(orderId)`: what was picked for it, as a dispatch takes it.
 * `onPacking(true)`: a parcel is being packed, so the walk must not be asked for again (false: it failed, nothing is packed).
 * `onAllDone`: leave the walk once every order with picked pieces is packed.
 */
export default function PackOrders({ orders, linesOf, boxes, onAllDone, onPacking }) {
  const desk = useLogistics().data?.screens === true;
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
    queryClient.invalidateQueries({ queryKey: ['shelves'] });
  };

  return (
    <section className="sh-card" style={{ display: 'grid', gap: 12 }} aria-label="Pack for Logistics">
      <h3 className="sh-section-title" style={{ margin: 0 }}>Pack each order</h3>
      <span className="sh-muted" style={{ fontSize: 13, marginTop: -6 }}>{desk ? 'Choose the box and weigh it. You see the price, then press Packed, and the label appears here.' : 'Choose the box, weigh it, press Packed. Logistics books the courier and the label appears here.'}</span>
      {toPack.map(o => packed.includes(o.id) ? (
        <div key={o.id} style={{ border: '1px solid var(--border-light)', borderRadius: 12, padding: 12, display: 'grid', gap: 8 }}>
          <span className="sh-row" style={{ gap: 8 }}><CheckCircle2 size={16} color="var(--accent-success)" /><strong>{o.orderNumber}</strong> <span className="sh-muted">packed</span></span>
          {(parcels.data ?? []).filter(p => p.salesOrderId === o.id).map(p => (desk ? <DeskLine key={p.id} parcel={p} /> : <ParcelLine key={p.id} parcel={p} />))}
        </div>
      ) : (
        <PackCard key={o.id} order={o} lines={linesOf(o.id)} boxes={boxes} onPacked={onPacked} desk={desk} onPacking={(on) => { if (on || packed.length === 0) onPacking(on); }} />
      ))}
      {packed.length > 0 && left.length === 0 && (
        <button type="button" className="btn-secondary" onClick={finish} style={{ minHeight: 44 }}>All packed — back to orders</button>
      )}
    </section>
  );
}
