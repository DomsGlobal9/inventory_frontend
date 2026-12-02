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

export default function ClientTryOnKiosk({ clientId }) {
  const qc = useQueryClient();
  const key = ['admin', 'clients', clientId, 'tryon-kiosk'];
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get(`/admin/clients/${clientId}/tryon-kiosk`)).data, enabled: !!clientId, retry: false });
  const save = useMutation({
    mutationFn: async (on) => (await api.put(`/admin/clients/${clientId}/tryon-kiosk`, { on })).data,
    onSuccess: (d) => { qc.setQueryData(key, d); toast.success(d.on ? 'Try-on kiosk is on for this shop.' : 'Try-on kiosk is off for this shop.', { id: `kiosk-${clientId}` }); },
    onError: (e) => toast.error(e?.response?.data?.message ?? e?.message ?? 'That could not be changed just now. Please try again.', { id: `kiosk-${clientId}` })
  });
  if (q.isLoading || q.isError) return null;
  const on = !!q.data?.on;

  return (
    <div className="card" style={{ padding: '24px', marginTop: '24px' }} data-testid="client-tryon-kiosk">
      <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>Shop-floor try-on kiosk</h3>
      <p style={{ margin: '6px 0 16px', fontSize: '13px', color: 'var(--text-secondary)' }}>
        TryOn2Buy's standing screen in the shop. Each try-on on it uses the shop's monthly try-on allowance.
      </p>
      <div role="radiogroup" aria-label="Shop-floor try-on kiosk" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
        {OPTIONS.map(o => {
          const picked = on === o.value;
          return (
            <button key={String(o.value)} type="button" role="radio" aria-checked={picked} disabled={save.isPending} onClick={() => { if (!picked) save.mutate(o.value); }}
              style={{ textAlign: 'left', padding: '10px 12px', borderRadius: '10px', cursor: 'pointer', color: 'var(--text-primary)',
                background: picked ? 'var(--bg-hover)' : 'transparent', border: `1px solid ${picked ? 'var(--accent-gold)' : 'var(--border-light)'}` }}>
              <div style={{ fontWeight: 600, fontSize: '14px' }}>{o.label}</div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{o.hint}</div>
            </button>
          );
        })}
      </div>
      <p style={{ margin: '12px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
        {q.data?.linkedAt
          ? `A kiosk is linked (${new Date(q.data.linkedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}${q.data.linkedBy ? `, by ${q.data.linkedBy}` : ''}).`
          : 'No kiosk linked yet.'}
      </p>
    </div>
  );
}
