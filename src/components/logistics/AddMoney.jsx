import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { api } from '../../lib/api';
import { openCheckout } from '../../lib/razorpay';
import { useAuth } from '../../context/AuthContext';
import { rs, why } from '../../hooks/useShippingDesk';
import BottomSheet from '../common/BottomSheet';

/**
 * Add money to the shipping wallet: online in Razorpay's window, or "I paid by bank", which waits until ScaleEzy has seen
 * the money. Nothing is said to be in the wallet before the server says so. `need`: what a waiting parcel is short by.
 */
export default function AddMoney({ wallet, need = 0, onClose }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const least = Math.max(1, Math.ceil(wallet.minRecharge / 100));
  const enough = Math.max(least, Math.ceil(need / 100));
  const picks = [...new Set([least, 1000, 2000, 5000].filter(n => n >= least))].sort((a, b) => a - b).slice(0, 4);
  const [way, setWay] = useState(wallet.online ? 'online' : 'bank');
  const [amount, setAmount] = useState(String(picks.find(p => p >= enough) ?? enough));
  const [utr, setUtr] = useState('');
  const [busy, setBusy] = useState(null);       // 'opening' | 'checking' | 'saving'
  const [done, setDone] = useState(null);       // { title, text }
  const n = Number(amount), good = Number.isFinite(n) && n >= least && n <= 500000;
  const refresh = () => { qc.invalidateQueries({ queryKey: ['logistics'] }); };

  const payOnline = async () => {
    setBusy('opening');
    let start;
    try {
      start = (await api.post('/logistics/wallet/recharges', { amount: n })).data;
      const back = await openCheckout({ ...start.checkout, prefill: { name: user?.name ?? '', email: user?.email ?? '' }, theme: { color: '#164B1E' } });
      setBusy('checking');
      const r = (await api.post(`/logistics/wallet/recharges/${start.id}/verify`, back)).data;
      refresh();
      setDone(r.status === 'PAID'
        ? { title: `${rs(r.credited ?? r.amount)} added`, text: 'Parcels that were waiting for money are being sent now.' }
        : { title: 'We are checking your payment', text: 'If the money left your account, it is added by itself in a few minutes. You do not have to pay again.' });
    } catch (e) {
      // Closed, or the answer was lost on the way: the money may still have gone, so it is asked about before anything is said.
      if (start?.id && !e?.unavailable) {
        setBusy('checking');
        const r = await api.post(`/logistics/wallet/recharges/${start.id}/check`, {}).then(x => x.data, () => null);
        refresh();
        if (r?.status === 'PAID') { setDone({ title: `${rs(r.credited ?? r.amount)} added`, text: 'Parcels that were waiting for money are being sent now.' }); return; }
        if (!e?.dismissed) { setDone({ title: 'We are checking your payment', text: 'If the money left your account, it is added by itself in a few minutes. You do not have to pay again.' }); return; }
        toast('Payment not finished. Nothing was added.');
      } else toast.error(e?.unavailable ? 'The payment window could not open on this connection. Try again, or pay by bank.' : why(e), { duration: 7000 });
    } finally { setBusy(null); }
  };
  const paidByBank = async () => {
    setBusy('saving');
    try {
      await api.post('/logistics/wallet/bank-payments', { amount: n, utr: utr.trim() });
      refresh();
      setDone({ title: 'Thank you, we will check', text: `${rs(n * 100)} is added as soon as ScaleEzy sees it in the bank. Parcels that are waiting then go by themselves.` });
    } catch (e) { toast.error(why(e), { duration: 7000 }); } finally { setBusy(null); }
  };

  if (done) return (
    <BottomSheet title="Add money" onClose={onClose} foot={<button type="button" className="btn-primary" onClick={onClose}>Done</button>}>
      <div className="shp-done"><CheckCircle2 size={40} aria-hidden="true" /><h4>{done.title}</h4><p>{done.text}</p></div>
    </BottomSheet>
  );
  const ready = good && (way === 'online' || utr.trim().length >= 6) && !busy;
  return (
    <BottomSheet title="Add money" onClose={() => !busy && onClose()} foot={<>
      <button type="button" className="btn-primary" disabled={!ready} onClick={way === 'online' ? payOnline : paidByBank}>
        {busy ? <><Loader2 size={17} className="animate-spin" aria-hidden="true" /> {busy === 'opening' ? 'Opening the payment…' : busy === 'checking' ? 'Checking the payment…' : 'Saving…'}</>
          : way === 'online' ? `Pay ${good ? rs(n * 100) : ''}` : 'I have paid this'}
      </button>
      {wallet.online && !busy && <button type="button" className="btn-secondary" onClick={() => setWay(way === 'online' ? 'bank' : 'online')}>{way === 'online' ? 'I paid by bank instead' : 'Pay online instead'}</button>}
    </>}>
      {need > 0 && <p><b>{rs(need)}</b> or more is needed to send the parcel that waits.</p>}
      {way === 'bank' && <p>{wallet.payTo ? <>Pay ScaleEzy first: <b className="shp-payto">{wallet.payTo}</b></> : 'Pay ScaleEzy by UPI or bank transfer first. If you do not have our account, ask ScaleEzy.'} Then tell us here.</p>}
      <div>
        <div className="shp-picks" role="group" aria-label="Amount">
          {picks.map(p => <button key={p} type="button" aria-pressed={n === p} className={n === p ? 'on' : ''} disabled={!!busy} onClick={() => setAmount(String(p))}>₹{p.toLocaleString('en-IN')}</button>)}
        </div>
        <label className="shp-amount"><span aria-hidden="true">₹</span>
          <input className="input-field" type="text" inputMode="decimal" aria-label="Amount in rupees" value={amount} disabled={!!busy}
            onChange={e => { if (/^[0-9]{0,6}(\.[0-9]{0,2})?$/.test(e.target.value)) setAmount(e.target.value); }} /></label>
        {amount !== '' && !good && <p className="shp-bad" role="alert">{n > 500000 ? 'At most ₹5,00,000 at a time.' : `At least ₹${least.toLocaleString('en-IN')}.`}</p>}
      </div>
      {way === 'bank' && (
        <label className="shp-field"><span>Payment number (UTR)</span>
          <input className="input-field" type="text" autoCapitalize="characters" autoComplete="off" maxLength={60} placeholder="412345678901" value={utr} disabled={!!busy} onChange={e => setUtr(e.target.value)} />
          <small>Your bank or UPI app shows it on the payment.</small></label>
      )}
      {wallet.testMode && way === 'online' && <p className="shp-test">Test mode. No real money moves.</p>}
    </BottomSheet>
  );
}
