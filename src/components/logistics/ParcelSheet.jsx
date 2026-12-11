import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Copy, Loader2 } from 'lucide-react';
import BottomSheet from '../common/BottomSheet';
import ConfirmModal from '../ConfirmModal';
import AddMoney from './AddMoney';
import ChooseCourier from './ChooseCourier';
import { openPdf, rs, useParcel, useParcelAction, useShippingAccess, when } from '../../hooks/useShippingDesk';

/** What a parcel is doing now, in a word or two, and how it should look. */
export function wordOf(p) {
  if (p.state === 'CANCELLED' || p.status === 'CANCELLED') return { text: 'Cancelled', tone: 'quiet' };
  if (p.state === 'WAITING_FOR_COURIER') return { text: 'Select courier', tone: 'busy' };
  if (p.state === 'NEEDS_ATTENTION') return { text: 'Action needed', tone: 'bad' };
  if (p.state === 'WAITING_FOR_MONEY') return { text: p.can.must_accept_price ? 'Price changed' : 'On hold: low balance', tone: 'bad' };
  if (p.state !== 'BOOKED') return { text: p.state === 'WAITING_FOR_SCALEEZY' ? 'With ScaleEzy' : p.state === 'UNKNOWN' ? 'Confirming with courier' : 'Booking courier', tone: 'busy' };
  return {
    BOOKED: { text: 'Ready for pickup', tone: 'good' }, PICKED_UP: { text: 'Picked up', tone: 'good' }, IN_TRANSIT: { text: 'In transit', tone: 'good' }, OUT_FOR_DELIVERY: { text: 'Out for delivery', tone: 'good' },
    DELIVERED: { text: 'Delivered', tone: 'good' }, FAILED_ATTEMPT: { text: 'Delivery failed', tone: 'bad' }, RTO_INITIATED: { text: 'Returning', tone: 'busy' }, RTO_DELIVERED: { text: 'Returned to store', tone: 'bad' }, LOST: { text: 'Lost', tone: 'bad' }
  }[p.status] ?? { text: 'Booked', tone: 'good' };
}
const LINE = { READY: 'Packed', BOOKED: 'Courier booked', PICKED_UP: 'Picked up from your store', IN_TRANSIT: 'In transit', OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', FAILED_ATTEMPT: 'Delivery failed', RTO_INITIATED: 'Return started', RTO_DELIVERED: 'Returned to store', CANCELLED: 'Cancelled', LOST: 'Lost in transit' };

/** The one thing most worth doing to this parcel now, and everything else that can be. The list and the sheet share it. */
export function useDoing(parcel) {
  const act = useParcelAction();
  const navigate = useNavigate();
  const access = useShippingAccess();
  const [ask, setAsk] = useState(null);         // 'cancel' | 'price' | 'again' | 'money' | 'paid'
  const p = parcel, c = p?.can ?? {}, doIt = (what, said, body) => act.mutateAsync({ id: p.id, what, said, body });
  const list = !p ? [] : [
    c.can_book && { key: 'book', label: 'Compare and book', run: () => setAsk('book') },
    c.must_accept_price && { key: 'price', label: 'Review new price', run: () => setAsk('price') },
    p.state === 'WAITING_FOR_MONEY' && !c.must_accept_price && access.pay && { key: 'money', label: 'Add money', run: () => setAsk('money') },
    p.state === 'NEEDS_ATTENTION' && c.can_book_again && { key: 'again', label: 'Try again', run: () => doIt('book-again', 'Booking requested again.').catch(() => {}) },
    p.state === 'WAITING_FOR_SCALEEZY' && c.can_book_again && { key: 'other', label: 'Select another courier', run: async () => { try { await doIt('book-again'); navigate('/logistics?tab=to_book'); } catch { /* said by the toast */ } } },
    c.can_retry_delivery && { key: 'failed', label: 'Resolve', run: () => setAsk('failed') },
    p.status === 'RTO_DELIVERED' && p.order && { key: 'back', label: 'Receive return', run: () => navigate(`/returns/new?order=${p.order.id}`) },
    c.has_label && { key: 'label', label: 'Print label', quiet: p.status !== 'BOOKED', run: () => openPdf(p.id) },
    c.can_request_pickup && { key: 'pickup', label: 'Request pickup again', quiet: true, run: () => doIt('pickup', (r) => `Pickup requested${r?.day ? ` for ${new Date(r.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}.`).catch(() => {}) },
    c.has_manifest && { key: 'manifest', label: 'Print manifest', quiet: true, run: () => openPdf(p.id, 'manifest') },
    c.can_mark_paid && { key: 'paid', label: 'Mark as already paid', quiet: true, run: () => setAsk('paid') },
    c.can_cancel && { key: 'cancel', label: 'Cancel parcel', quiet: true, danger: true, run: () => setAsk('cancel') }
  ].filter(Boolean);
  const booked = p?.state === 'BOOKED';
  const boxes = !p ? null : <>
    <ConfirmModal isOpen={ask === 'cancel'} onClose={() => setAsk(null)} title="Cancel this parcel?" cancelText="Keep parcel" confirmText="Cancel parcel" confirmStyle="danger"
      message={`${booked ? `The courier booking will be cancelled${p.paid && p.price ? ` and ${rs(p.price)} refunded to your wallet` : ''}. ` : ''}The items return to your stock, and ${p.orderNumber ?? 'the order'} can be packed again.`}
      onConfirm={async () => { await doIt('cancel', `Parcel cancelled. ${p.orderNumber ?? 'The order'} can be packed again.`).catch(() => {}); setAsk(null); }} />
    <ConfirmModal isOpen={ask === 'price'} onClose={() => setAsk(null)} title="Accept the new price?" confirmText={`Accept ${rs(p.price)}`}
      message="The courier rate changed while this parcel was on hold. The new price will be charged to your wallet."
      onConfirm={async () => { await doIt('accept-price', 'New price accepted. The parcel is being booked.').catch(() => {}); setAsk(null); }} />
    <ConfirmModal isOpen={ask === 'paid'} onClose={() => setAsk(null)} title="Mark as already paid?" confirmText="Mark as paid"
      message={`The courier will not collect ${rs(p.cod)} on delivery. This cannot be undone.`}
      onConfirm={async () => { await doIt('paid', 'Cash collection removed.').catch(() => {}); setAsk(null); }} />
    {ask === 'book' && <BottomSheet title={`Select courier for ${p.orderNumber ?? 'this parcel'}`} onClose={() => setAsk(null)}><ChooseCourier parcel={p} onBooked={() => setAsk(null)} /></BottomSheet>}
    {ask === 'money' && access.balance.data && <AddMoney wallet={access.balance.data} need={Math.max(0, (p.price ?? 0) - access.balance.data.canSpend)} onClose={() => setAsk(null)} />}
    {ask === 'failed' && <FailedDelivery parcel={p} busy={act.isPending} onClose={() => setAsk(null)} onSend={async (body) => { try { await doIt('failed-delivery', body.action === 'return' ? 'Return requested.' : 'Redelivery requested.', body); setAsk(null); } catch { /* said by the toast */ } }} />}
  </>;
  return { list, boxes, busy: act.isPending };
}

/** Try again on a day, or bring it back. The next five days as buttons, Sunday left out. */
function FailedDelivery({ parcel, busy, onClose, onSend }) {
  const days = [];
  for (let i = 1; days.length < 5; i++) { const d = new Date(Date.now() + i * 86_400_000); if (d.getDay() !== 0) days.push(d); }
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const [day, setDay] = useState(iso(days[0]));
  const [back, setBack] = useState(false);
  const [reason, setReason] = useState('');
  return (
    <BottomSheet title={back ? 'Return to store' : 'Delivery failed'} onClose={onClose} foot={back ? <>
      <button type="button" className="btn-primary" disabled={busy || reason.trim().length < 3} onClick={() => onSend({ action: 'return', why: reason.trim() })}>Confirm return</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => setBack(false)}>Back</button>
    </> : <>
      <button type="button" className="btn-primary" disabled={busy} onClick={() => onSend({ action: 'reattempt', day })}>Schedule redelivery</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => setBack(true)}>Return to store instead</button>
    </>}>
      {back ? <>
        <p>{parcel.returnPrice ? <>A return charge of <b>{rs(parcel.returnPrice)}</b> will be deducted from your wallet. </> : null}Once it arrives, record the return from this page.</p>
        <label className="shp-field"><span>Reason for return</span><input className="input-field" autoFocus maxLength={200} placeholder="Customer refused the delivery" value={reason} onChange={e => setReason(e.target.value)} /></label>
      </> : <>
        <p>Please contact {parcel.order?.customer ?? 'the customer'} to confirm a suitable day, then schedule the redelivery.</p>
        <div className="shp-picks days" role="group" aria-label="Redelivery day">
          {days.map(d => <button key={iso(d)} type="button" aria-pressed={day === iso(d)} className={day === iso(d) ? 'on' : ''} onClick={() => setDay(iso(d))}>{d.toLocaleDateString('en-IN', { weekday: 'short' })}<small>{d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small></button>)}
        </div>
      </>}
    </BottomSheet>
  );
}

/** One parcel, whole: what happened to it, and everything that can be done. From the Shipping page and from the order. */
export default function ParcelSheet({ id, first, onClose }) {
  const q = useParcel(id);
  const p = q.data ?? first;
  const { list, boxes, busy } = useDoing(p);
  const navigate = useNavigate();
  const word = p && wordOf(p);
  return (
    <>
      <BottomSheet title={p?.orderNumber ?? 'Parcel'} onClose={onClose} foot={list.length ? list.map((a, i) => (
        <button key={a.key} type="button" disabled={busy} className={i === 0 && !a.quiet ? 'btn-primary' : `btn-secondary${a.danger ? ' shp-danger' : ''}`} onClick={a.run}>{a.label}</button>
      )) : null}>
        {!p ? (q.isError ? <p>{q.error?.message ?? 'This parcel could not be loaded. Please try again.'}</p> : <p className="shp-wait"><Loader2 size={18} className="animate-spin" /> Loading…</p>) : <>
          <div className="shp-now"><span className={`shp-tag ${word.tone}`}>{word.text}</span>{p.message && <p>{p.message}</p>}</div>
          <dl>
            {p.order?.customer && <div><dt>To</dt><dd>{p.order.customer}{p.order.place ? `, ${p.order.place}` : ''}</dd></div>}
            {p.courier && <div><dt>Courier</dt><dd>{p.courier}</dd></div>}
            {p.awb && <div><dt>Tracking number</dt><dd className="shp-awb">{p.awb}<button type="button" aria-label="Copy the tracking number" onClick={async () => { try { await navigator.clipboard.writeText(p.awb); toast.success('Copied'); } catch { toast.error('Could not copy.'); } }}><Copy size={15} /></button></dd></div>}
            {p.price != null && <div><dt>{p.paid ? 'Paid from your wallet' : 'Price'}</dt><dd>{rs(p.price)}{p.refunded ? `, ${rs(p.refunded)} refunded` : ''}</dd></div>}
            {p.cod > 0 && <div><dt>Cash on delivery</dt><dd>{rs(p.cod)}</dd></div>}
          </dl>
          {p.timeline?.length > 0 && <ol className="shp-line">{[...p.timeline].reverse().map((t, i) => <li key={i}><b>{LINE[t.status] ?? t.status}</b><span>{when(t.at)}</span>{t.note && <small>{t.note}</small>}</li>)}</ol>}
          {p.order && <button type="button" className="ms-link shp-open" onClick={() => { onClose(); navigate(`/orders/${p.order.id}`); }}>View order</button>}
        </>}
      </BottomSheet>
      {boxes}
    </>
  );
}
