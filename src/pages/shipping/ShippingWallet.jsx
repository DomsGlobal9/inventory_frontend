import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Loader2, Plus } from 'lucide-react';
import { api } from '../../lib/api';
import OrdersTabs from '../../components/sales/OrdersTabs';
import BottomSheet from '../../components/common/BottomSheet';
import PageHelp from '../../components/common/PageHelp';
import PageLoading from '../../components/common/PageLoading';
import AddMoney from '../../components/logistics/AddMoney';
import { rs, useShippingAccess, WALLET, when, why } from '../../hooks/useShippingDesk';

/**
 * The shop's shipping wallet (PLAN-logistics.md 14.1): what is in it, money on its way in, and every line. Cash on delivery
 * and extra weight appear only when there is some. Who sees it holds shipping:wallet_view; "Add money" needs wallet_recharge.
 */
const WORDS = {
  recharge: 'Money added', charge: 'Parcel sent', cancel_refund: 'Cancelled, money back', lost_refund: 'Parcel lost, money back', refund: 'Money back', return_charge: 'Parcel came back',
  weight_charge: 'Courier found more weight', weight_refund: 'Weight put right, money back', correction: 'Put right by ScaleEzy', recharge_reversed: 'Payment taken back', cod_set_off: 'Paid from your cash on delivery', settlement: 'Final settlement'
};
const get = async (url, params) => (await api.get(url, { params })).data;

export default function ShippingWallet() {
  const access = useShippingAccess();
  const qc = useQueryClient();
  const on = access.wallet;
  const w = access.balance.data;
  const lines = useInfiniteQuery({ queryKey: [...WALLET, 'entries'], queryFn: ({ pageParam }) => get('/logistics/wallet/entries', pageParam ? { before: pageParam } : {}), initialPageParam: null, getNextPageParam: (l) => l.next ?? undefined, enabled: on });
  const pays = useQuery({ queryKey: [...WALLET, 'payments'], queryFn: () => get('/logistics/wallet/payments'), enabled: on, refetchInterval: (q) => (q.state.data?.bank?.some(b => b.state === 'PENDING') ? 30_000 : false) });
  const weights = useQuery({ queryKey: [...WALLET, 'weight'], queryFn: () => get('/logistics/wallet/weight-charges'), enabled: on });
  const cod = useQuery({ queryKey: [...WALLET, 'cod'], queryFn: () => get('/logistics/wallet/cod'), enabled: on });
  const [adding, setAdding] = useState(false);
  const [wrong, setWrong] = useState(null);     // the weight charge being questioned
  const [note, setNote] = useState('');
  const check = useMutation({
    mutationFn: async (id) => (await api.post(`/logistics/wallet/recharges/${id}/check`, {})).data,
    onSuccess: (r) => { toast(r.status === 'PAID' ? `${rs(r.credited ?? r.amount)} added.` : 'Not paid yet. If the money left your account, it comes by itself in a few minutes.'); qc.invalidateQueries({ queryKey: ['logistics'] }); },
    onError: (e) => toast.error(why(e))
  });
  const dispute = useMutation({
    mutationFn: ({ id }) => api.post(`/logistics/wallet/weight-charges/${id}/dispute`, { note }),
    onSuccess: () => { toast.success('Sent. ScaleEzy asks the courier and tells you here.'); setWrong(null); qc.invalidateQueries({ queryKey: ['logistics'] }); },
    onError: (e) => toast.error(why(e), { duration: 7000 })
  });

  if (!access.ready) return <PageLoading />;
  if (access.ready && !access.wallet) return <Navigate to={access.parcels ? '/shipping' : '/orders'} replace />;
  if (!w) return (
    <div className="shp"><OrdersTabs /><div className="shp-empty"><p>{access.balance.isError ? (access.balance.error?.message ?? 'The wallet could not be read just now.') : 'Reading your wallet…'}</p>{access.balance.isError && <button type="button" className="btn-secondary" onClick={() => access.balance.refetch()}>Try again</button>}</div></div>
  );
  // Money only set aside and freed again moves nothing: the card says how much is kept, the list shows what really moved.
  const moved = (lines.data?.pages ?? []).flatMap(p => p.entries).filter(e => e.amount !== 0);
  const recent = Date.now() - 2 * 86_400_000;
  const unpaid = (pays.data?.online ?? []).filter(o => o.status === 'CREATED' && new Date(/Z|[+-]\d\d:?\d\d$/.test(o.at) ? o.at : `${o.at}Z`).getTime() > recent).slice(0, 2);
  const bank = (pays.data?.bank ?? []).filter(b => b.state === 'PENDING' || (b.state === 'REJECTED' && new Date(b.at).getTime() > recent * 1 - 5 * 86_400_000));
  const openWeights = (weights.data ?? []).filter(x => x.canDispute || x.state === 'DISPUTED');
  const c = cod.data;
  return (
    <div className="shp">
      <OrdersTabs />
      <header className="shp-head">
        <div className="page-title-row">
          {access.parcels && <Link to="/shipping" className="shp-back" aria-label="Back to the parcels"><ArrowLeft size={20} /></Link>}
          <h1>Shipping wallet</h1><PageHelp id="shipping-wallet" />
        </div>
      </header>
      <div className="shp-wallet">
        <div className="shp-side">
          <section className={`shp-card${w.low ? ' low' : ''}`}>
            <span>In your wallet</span>
            <strong>{rs(w.balance)}</strong>
            {w.held > 0 && <p>{rs(w.held)} of it is kept for parcels being booked.</p>}
            {w.inUse && w.balance < 0 && w.extraLimit > 0 && <p>You may go down to {rs(-w.extraLimit)}. Add money so your parcels keep going.</p>}
            {!w.inUse && <p>Your parcels are not paid from this wallet yet. ScaleEzy switches it on with you.</p>}
            {access.pay ? <button type="button" className="btn-primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden="true" /> Add money</button> : <p>Ask the owner to add money.</p>}
          </section>
          {(bank.length > 0 || (access.pay && unpaid.length > 0)) && (
            <section className="shp-box"><h2>On its way in</h2><ul>
              {bank.map(b => <li key={`b${b.id}`}><div><b>{rs(b.amount)}</b><small>{b.utr}</small></div><span className={`shp-tag ${b.state === 'PENDING' ? 'busy' : 'bad'}`}>{b.state === 'PENDING' ? 'ScaleEzy is checking' : 'Not found in the bank'}</span></li>)}
              {access.pay && unpaid.map(o => <li key={`o${o.id}`}><div><b>{rs(o.amount)}</b><small>{o.message ?? `Not finished, ${when(o.at, true)}`}</small></div><button type="button" className="btn-secondary" disabled={check.isPending} onClick={() => check.mutate(o.id)}>I paid it</button></li>)}
            </ul></section>
          )}
          {openWeights.length > 0 && (
            <section className="shp-box"><h2>Extra weight</h2><ul>
              {openWeights.map(x => <li key={x.id}><div><b>{rs(x.amount)}</b><small>{x.order?.number ?? 'A parcel'}: you packed {x.packedKg ?? '?'} kg, the courier says {x.chargedKg ?? '?'} kg. {x.proofUrl && <a href={x.proofUrl} target="_blank" rel="noopener noreferrer">See their photo</a>}</small></div>
                {x.state === 'DISPUTED' ? <span className="shp-tag busy">Being checked</span> : access.pay ? <button type="button" className="btn-secondary" onClick={() => { setWrong(x); setNote(''); }}>This is wrong</button> : null}</li>)}
            </ul></section>
          )}
          {c && (c.expected > 0 || c.toPay > 0 || c.waiting.length > 0) && (
            <section className="shp-box"><h2>Cash on delivery</h2>
              <dl><div><dt>Couriers still collect</dt><dd>{rs(c.expected)}</dd></div><div><dt>ScaleEzy pays you next</dt><dd>{rs(c.toPay)}</dd></div><div><dt>Paid to you so far</dt><dd>{rs(c.paidOut)}</dd></div></dl>
              {c.waiting.some(x => x.late) && <ul>{c.waiting.filter(x => x.late).map(x => <li key={x.parcelId}><div><b>{rs(x.amount)}</b><small>{x.order?.number}, delivered {when(x.deliveredAt, true)}</small></div><span className="shp-tag bad">Late</span></li>)}</ul>}
            </section>
          )}
        </div>
        <section className="shp-box shp-book"><h2>Money in and out</h2>
          {lines.isLoading ? <p className="shp-wait"><Loader2 size={17} className="animate-spin" /> Reading…</p> : lines.isError ? <div className="shp-empty"><p>{lines.error?.message}</p><button type="button" className="btn-secondary" onClick={() => lines.refetch()}>Try again</button></div>
            : moved.length === 0 ? <p className="shp-hint">Nothing yet. Money you add and every parcel you send show here.</p> : (
              <ul>{moved.map(e => (
                <li key={e.id}><div><b>{WORDS[e.kind] ?? e.text}</b>
                  <small>{e.order?.number ? <Link to={`/orders/${e.order.id}`}>{e.order.number}</Link> : e.kind === 'correction' ? e.reason : e.utr ?? ''}{(e.order?.number || e.utr || (e.kind === 'correction' && e.reason)) ? <>, {when(e.at, true)}</> : when(e.at)}</small></div>
                  <span className={e.amount > 0 ? 'in' : ''}>{rs(e.amount, { sign: true })}</span></li>
              ))}</ul>
            )}
          {lines.hasNextPage && <button type="button" className="btn-secondary shp-next" disabled={lines.isFetchingNextPage} onClick={() => lines.fetchNextPage()}>{lines.isFetchingNextPage ? 'Reading…' : 'Show older'}</button>}
        </section>
      </div>
      {adding && <AddMoney wallet={w} onClose={() => setAdding(false)} />}
      {wrong && (
        <BottomSheet title="This weight is wrong" onClose={() => setWrong(null)} foot={<button type="button" className="btn-primary" disabled={note.trim().length < 3 || dispute.isPending} onClick={() => dispute.mutate(wrong)}>Send to ScaleEzy</button>}>
          <p>You packed {wrong.packedKg ?? '?'} kg and were charged {rs(wrong.amount)} for {wrong.chargedKg ?? '?'} kg. If you are right, the money comes back.</p>
          <label className="shp-field"><span>What was in the box?</span><input className="input-field" autoFocus maxLength={300} placeholder="One silk saree, 0.7 kg on our scale" value={note} onChange={e => setNote(e.target.value)} /></label>
        </BottomSheet>
      )}
    </div>
  );
}
