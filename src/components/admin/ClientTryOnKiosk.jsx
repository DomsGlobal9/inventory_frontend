import React from 'react';
import toast from 'react-hot-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';

/**
 * Platform Console → a client → Shop-floor try-on kiosk (2 Dec 2026).
 *
 * TryOn2Buy's big standing screen in the shop. Off for every shop until switched on here. On: the owner sees
 * "Shop-floor kiosk" in Settings → APIs & Services and links a kiosk with a one-time link; the kiosk then reads
 * the shop's try-on catalogue and spends its monthly try-on allowance. Off again: the kiosk stops at once.
 */
const OPTIONS = [
  { value: false, label: 'Off', hint: 'The owner does not see it. A linked kiosk stops at once.' },
  { value: true, label: 'On', hint: 'The owner can link a kiosk from Settings → APIs & Services.' }
];
// "Try your own garment" (3 Dec 2026): the shopper holds up their own saree and the kiosk dresses them in it.
const OWN = [
  { value: false, label: 'Off', hint: "Shoppers try on the shop's pieces only." },
  { value: true, label: 'On', hint: 'Shoppers can also try their own garment. Each one uses the same allowance.' }
];

export default function ClientTryOnKiosk({ clientId }) {
  const qc = useQueryClient();
  const key = ['admin', 'clients', clientId, 'tryon-kiosk'];
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get(`/admin/clients/${clientId}/tryon-kiosk`)).data, enabled: !!clientId, retry: false });
  const save = useMutation({
    mutationFn: async (body) => (await api.put(`/admin/clients/${clientId}/tryon-kiosk`, body)).data,
    onSuccess: (d, body) => {
      qc.setQueryData(key, d);
      const words = 'ownGarment' in body
        ? (d.ownGarment ? 'Shoppers can now try their own garments.' : 'Shoppers can no longer try their own garments.')
        : (d.on ? 'Try-on kiosk is on for this shop.' : 'Try-on kiosk is off for this shop.');
      toast.success(words, { id: `kiosk-${clientId}` });
    },
    onError: (e) => toast.error(e?.response?.data?.message ?? e?.message ?? 'That could not be changed just now. Please try again.', { id: `kiosk-${clientId}` })
  });
  if (q.isLoading || q.isError) return null;
  const on = !!q.data?.on;
  const ownOn = !!q.data?.ownGarment;
  const rows = (options, current, label, send) => (
    <div role="radiogroup" aria-label={label} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
      {options.map(o => {
        const picked = current === o.value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={picked} disabled={save.isPending} onClick={() => { if (!picked) save.mutate(send(o.value)); }}
            style={{ textAlign: 'left', padding: '10px 12px', borderRadius: '10px', cursor: 'pointer', color: 'var(--text-primary)',
              background: picked ? 'var(--bg-hover)' : 'transparent', border: `1px solid ${picked ? 'var(--accent-gold)' : 'var(--border-light)'}` }}>
            <div style={{ fontWeight: 600, fontSize: '14px' }}>{o.label}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{o.hint}</div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="card" style={{ padding: '24px', marginTop: '24px' }} data-testid="client-tryon-kiosk">
      <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>Shop-floor try-on kiosk</h3>
      <p style={{ margin: '6px 0 16px', fontSize: '13px', color: 'var(--text-secondary)' }}>
        TryOn2Buy's standing screen in the shop. Each try-on on it uses the shop's monthly try-on allowance.
      </p>
      {rows(OPTIONS, on, 'Shop-floor try-on kiosk', v => ({ on: v }))}
      {on && (
        <div style={{ marginTop: '20px' }} data-testid="client-tryon-kiosk-own">
          <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Let shoppers try their own garments</h4>
          <p style={{ margin: '4px 0 12px', fontSize: '13px', color: 'var(--text-secondary)' }}>
            The shopper holds up a saree they brought, the kiosk photographs it and dresses them in it.
          </p>
          {rows(OWN, ownOn, 'Let shoppers try their own garments', v => ({ ownGarment: v }))}
        </div>
      )}
      <p style={{ margin: '12px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
        {q.data?.linkedAt
          ? `A kiosk is linked (${new Date(q.data.linkedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}${q.data.linkedBy ? `, by ${q.data.linkedBy}` : ''}).`
          : 'No kiosk linked yet.'}
      </p>
    </div>
  );
}
