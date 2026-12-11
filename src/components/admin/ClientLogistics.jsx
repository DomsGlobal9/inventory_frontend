import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../../lib/api';
import ConfirmModal from '../ConfirmModal';

/**
 * Platform Console → client → Logistics (11 Dec 2026, PLAN-logistics.md 14.3), shown while Logistics is on: is this client
 * ready to ship, and does it pay from its wallet. Everything else staff do daily (confirming payments, linking pickups,
 * waiting parcels) is on the Logistics admin page, built once there.
 */
const rs = (p) => `${p < 0 ? '−' : ''}₹${(Math.abs(p) / 100).toLocaleString('en-IN')}`;
export default function ClientLogistics({ clientId, box }) {
  const qc = useQueryClient();
  const key = ['admin', 'logistics', clientId];
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get(`/admin/clients/${clientId}/logistics`)).data });
  const [ask, setAsk] = useState(false);
  const pay = useMutation({
    mutationFn: async (on) => (await api.put(`/admin/clients/${clientId}/logistics/wallet`, { on })).data,
    onSuccess: (d) => { qc.setQueryData(key, d); toast.success(d.wallet?.payFromWallet ? 'This client pays from its wallet now.' : 'This client does not pay from its wallet now.'); setAsk(false); },
    onError: (e) => toast.error(e?.message ?? 'That could not be changed just now. Try again.')
  });
  const d = q.data, w = d?.wallet;
  if (d && !d.configured) return null;
  return (
    <section style={box} data-testid="client-logistics" aria-labelledby="client-logistics-title">
      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-light)' }}>
        <h2 id="client-logistics-title" style={{ margin: 0, fontSize: 15 }}>Is this client ready to ship?</h2>
      </div>
      <div className="clog">
        {q.isLoading ? <p>Checking…</p> : q.isError || !d.reached ? (
          <p>{q.error?.message ?? d?.problem ?? 'Logistics did not answer just now.'} <button type="button" className="btn-secondary" onClick={() => q.refetch()}>Try again</button></p>
        ) : <>
          <ul>{d.checks.map(c => (
            <li key={c.key} data-check={c.key} data-ok={c.ok}>
              {c.ok ? <CheckCircle2 size={19} aria-label="Ready" /> : <AlertTriangle size={19} aria-label="To do" />}
              <div><b>{c.label}</b><span>{c.says}</span></div>
            </li>
          ))}</ul>
          {w && (
            <div className="clog-pay">
              <div><b>{w.payFromWallet ? 'Pays from its wallet' : 'Does not pay from a wallet'}</b>
                <span>{w.payFromWallet ? `${rs(w.balance)} in it.${w.extraLimit > 0 ? ` It may go ${rs(w.extraLimit)} below zero.` : ''}` : 'Parcels go without taking money from this client.'}</span></div>
              {d.mayChangeWallet && <button type="button" className="btn-secondary" disabled={pay.isPending} onClick={() => setAsk(true)}>{w.payFromWallet ? 'Stop paying from it' : 'Start paying from it'}</button>}
            </div>
          )}
        </>}
      </div>
      <ConfirmModal isOpen={ask} onClose={() => setAsk(false)} confirmText={w?.payFromWallet ? 'Stop' : 'Start'}
        title={w?.payFromWallet ? 'Stop taking parcels from the wallet?' : 'Take every parcel from the wallet?'}
        message={w?.payFromWallet ? 'New parcels go without taking money, so ScaleEzy pays the courier. Money already in the wallet stays there.' : `Each parcel is paid from the wallet when it is booked. With ${w ? rs(w.balance) : '₹0'} in it, parcels wait until the shop adds money.`}
        onConfirm={async () => { await pay.mutateAsync(!w.payFromWallet).catch(() => {}); }} />
    </section>
  );
}
