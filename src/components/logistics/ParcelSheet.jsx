import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Copy, Loader2 } from 'lucide-react';
import BottomSheet from '../common/BottomSheet';
import ConfirmModal from '../ConfirmModal';
import AddMoney from './AddMoney';
import { openPdf, rs, useParcel, useParcelAction, useShippingAccess, when } from '../../hooks/useShippingDesk';

/** What a parcel is doing now, in a word or two, and how it should look. */
export function wordOf(p) {
  if (p.state === 'CANCELLED' || p.status === 'CANCELLED') return { text: 'Cancelled', tone: 'quiet' };
  if (p.state === 'NEEDS_ATTENTION') return { text: 'Needs you', tone: 'bad' };
  if (p.state === 'WAITING_FOR_MONEY') return { text: p.can.must_accept_price ? 'Price went up' : 'Waiting for money', tone: 'bad' };
  if (p.state !== 'BOOKED') return { text: p.state === 'WAITING_FOR_SCALEEZY' ? 'ScaleEzy is on it' : p.state === 'UNKNOWN' ? 'Checking with the courier' : 'Booking the courier', tone: 'busy' };
  return {
    BOOKED: { text: 'Ready to hand over', tone: 'good' }, PICKED_UP: { text: 'Picked up', tone: 'good' }, IN_TRANSIT: { text: 'On the way', tone: 'good' }, OUT_FOR_DELIVERY: { text: 'Out for delivery', tone: 'good' },
    DELIVERED: { text: 'Delivered', tone: 'good' }, FAILED_ATTEMPT: { text: 'Could not deliver', tone: 'bad' }, RTO_INITIATED: { text: 'Coming back', tone: 'busy' }, RTO_DELIVERED: { text: 'Back at your shop', tone: 'bad' }, LOST: { text: 'Lost', tone: 'bad' }
  }[p.status] ?? { text: 'Booked', tone: 'good' };
}
const LINE = { READY: 'Packed', BOOKED: 'Courier booked', PICKED_UP: 'Picked up from your shop', IN_TRANSIT: 'On the way', OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', FAILED_ATTEMPT: 'Could not deliver', RTO_INITIATED: 'Coming back to you', RTO_DELIVERED: 'Back at your shop', CANCELLED: 'Cancelled', LOST: 'Lost by the courier' };

/** The one thing most worth doing to this parcel now, and everything else that can be. The list and the sheet share it. */
export function useDoing(parcel) {
  const act = useParcelAction();
  const navigate = useNavigate();
  const access = useShippingAccess();
  const [ask, setAsk] = useState(null);         // 'cancel' | 'price' | 'again' | 'money' | 'paid'
  const p = parcel, c = p?.can ?? {}, doIt = (what, said, body) => act.mutateAsync({ id: p.id, what, said, body });
  const list = !p ? [] : [
    c.must_accept_price && { key: 'price', label: `Send at ${rs(p.price)}`, run: () => setAsk('price') },
    p.state === 'WAITING_FOR_MONEY' && !c.must_accept_price && access.pay && { key: 'money', label: 'Add money', run: () => setAsk('money') },
    p.state === 'NEEDS_ATTENTION' && c.can_book_again && { key: 'again', label: 'Try again', run: () => doIt('book-again', 'Asked the couriers again.').catch(() => {}) },
    c.can_retry_delivery && { key: 'failed', label: 'What to do', run: () => setAsk('failed') },
    p.status === 'RTO_DELIVERED' && p.order && { key: 'back', label: 'Take it back in', run: () => navigate(`/returns/new?order=${p.order.id}`) },
    c.has_label && { key: 'label', label: 'Print label', quiet: p.status !== 'BOOKED', run: () => openPdf(p.id) },
    c.can_request_pickup && { key: 'pickup', label: 'Courier did not come', quiet: true, run: () => doIt('pickup', (r) => `The courier was asked to come${r?.day ? ` on ${new Date(r.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ' again'}.`).catch(() => {}) },
    c.has_manifest && { key: 'manifest', label: 'Print handover sheet', quiet: true, run: () => openPdf(p.id, 'manifest') },
    c.can_mark_paid && { key: 'paid', label: 'Customer paid me already', quiet: true, run: () => setAsk('paid') },
    c.can_cancel && { key: 'cancel', label: 'Cancel parcel', quiet: true, danger: true, run: () => setAsk('cancel') }
  ].filter(Boolean);
  const booked = p?.state === 'BOOKED';
  const boxes = !p ? null : <>
    <ConfirmModal isOpen={ask === 'cancel'} onClose={() => setAsk(null)} title="Cancel this parcel?" cancelText="Keep it" confirmText="Cancel parcel" confirmStyle="danger"
      message={`${booked ? `The courier is told not to come${p.paid && p.price ? `, and ${rs(p.price)} goes back into your wallet` : ''}. ` : ''}Open the box: the pieces go back into your stock, and ${p.orderNumber ?? 'the order'} waits to be packed again.`}
      onConfirm={async () => { await doIt('cancel', `Cancelled. ${p.orderNumber ?? 'The order'} can be packed again.`).catch(() => {}); setAsk(null); }} />
    <ConfirmModal isOpen={ask === 'price'} onClose={() => setAsk(null)} title={`Send it for ${rs(p.price)}?`} confirmText={`Send at ${rs(p.price)}`}
      message="The courier's price went up while this parcel waited. The new price comes out of your wallet."
      onConfirm={async () => { await doIt('accept-price', 'Sending it now.').catch(() => {}); setAsk(null); }} />
    <ConfirmModal isOpen={ask === 'paid'} onClose={() => setAsk(null)} title="The customer paid you already?" confirmText="Yes, collect nothing"
      message={`The courier will not ask for ${rs(p.cod)} at the door. This cannot be changed back.`}
      onConfirm={async () => { await doIt('paid', 'The courier collects nothing now.').catch(() => {}); setAsk(null); }} />
    {ask === 'money' && access.balance.data && <AddMoney wallet={access.balance.data} need={Math.max(0, (p.price ?? 0) - access.balance.data.canSpend)} onClose={() => setAsk(null)} />}
    {ask === 'failed' && <FailedDelivery parcel={p} busy={act.isPending} onClose={() => setAsk(null)} onSend={async (body) => { try { await doIt('failed-delivery', body.action === 'return' ? 'The courier is bringing it back.' : 'The courier will try again.', body); setAsk(null); } catch { /* said by the toast */ } }} />}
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
    <BottomSheet title={back ? 'Bring it back' : 'Could not deliver'} onClose={onClose} foot={back ? <>
      <button type="button" className="btn-primary" disabled={busy || reason.trim().length < 3} onClick={() => onSend({ action: 'return', why: reason.trim() })}>Bring it back</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => setBack(false)}>Go back</button>
    </> : <>
      <button type="button" className="btn-primary" disabled={busy} onClick={() => onSend({ action: 'reattempt', day })}>Try again that day</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => setBack(true)}>Bring it back instead</button>
    </>}>
      {back ? <>
        <p>{parcel.returnPrice ? <>The way back costs <b>{rs(parcel.returnPrice)}</b> from your wallet. </> : null}When it reaches you, take it back in from this page.</p>
        <label className="shp-field"><span>Why?</span><input className="input-field" autoFocus maxLength={200} placeholder="The customer does not want it" value={reason} onChange={e => setReason(e.target.value)} /></label>
      </> : <>
        <p>Ring {parcel.order?.customer ?? 'the customer'} first, then choose the day they are at home.</p>
        <div className="shp-picks days" role="group" aria-label="Day to try again">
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
        {!p ? (q.isError ? <p>{q.error?.message ?? 'This parcel could not be read just now.'}</p> : <p className="shp-wait"><Loader2 size={18} className="animate-spin" /> Reading…</p>) : <>
          <div className="shp-now"><span className={`shp-tag ${word.tone}`}>{word.text}</span>{p.message && <p>{p.message}</p>}</div>
          <dl>
            {p.order?.customer && <div><dt>To</dt><dd>{p.order.customer}{p.order.place ? `, ${p.order.place}` : ''}</dd></div>}
            {p.courier && <div><dt>Courier</dt><dd>{p.courier}</dd></div>}
            {p.awb && <div><dt>Tracking number</dt><dd className="shp-awb">{p.awb}<button type="button" aria-label="Copy the tracking number" onClick={async () => { try { await navigator.clipboard.writeText(p.awb); toast.success('Copied'); } catch { toast.error('Could not copy.'); } }}><Copy size={15} /></button></dd></div>}
            {p.price != null && <div><dt>{p.paid ? 'Paid from your wallet' : 'Price'}</dt><dd>{rs(p.price)}{p.refunded ? `, ${rs(p.refunded)} back` : ''}</dd></div>}
            {p.cod > 0 && <div><dt>Cash to collect</dt><dd>{rs(p.cod)}</dd></div>}
          </dl>
          {p.timeline?.length > 0 && <ol className="shp-line">{[...p.timeline].reverse().map((t, i) => <li key={i}><b>{LINE[t.status] ?? t.status}</b><span>{when(t.at)}</span>{t.note && <small>{t.note}</small>}</li>)}</ol>}
          {p.order && <button type="button" className="ms-link shp-open" onClick={() => { onClose(); navigate(`/orders/${p.order.id}`); }}>Open the order</button>}
        </>}
      </BottomSheet>
      {boxes}
    </>
  );
}
