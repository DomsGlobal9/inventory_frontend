import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { api } from '../../lib/api';

/**
 * Platform Console → a client → What they sell (27 Nov 2026).
 *
 * Ready-made garments, fabrics, or both: ScaleEzy's to set (the owner sees it in Settings and cannot change it; they
 * contact ScaleEzy). Both and Fabrics switch everything sold by the metre on; Ready-made switches it off -- refused in
 * words while a boutique is linked or anything is still sold by the metre or packet. Only for a client with Inventory.
 */
const OPTIONS = [
  { value: 'READY_MADE', label: 'Ready-made only', hint: 'Sarees, blouses, kurtis by the piece' },
  { value: 'FABRICS', label: 'Fabrics only', hint: 'Cloth by the metre, buttons by the packet' },
  { value: 'BOTH', label: 'Both', hint: 'Garments and fabric side by side' }
];

export default function ClientSells({ clientId }) {
  const qc = useQueryClient();
  const key = ['admin', 'clients', clientId, 'sells'];
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get(`/admin/clients/${clientId}/sells`)).data, enabled: !!clientId, retry: false });
  const [pick, setPick] = useState(null);
  useEffect(() => { if (q.data) setPick(q.data.sells ?? null); }, [q.data]);
  const save = useMutation({
    mutationFn: async (sells) => (await api.put(`/admin/clients/${clientId}/sells`, { sells })).data,
    onSuccess: (d) => {
      qc.setQueryData(key, d);
      qc.invalidateQueries({ queryKey: ['admin', 'clients', clientId] });
      toast.success(`Saved: ${OPTIONS.find(o => o.value === d.sells)?.label ?? 'updated'}`, { id: `sells-${clientId}` });
    },
    onError: (e) => toast.error(e?.response?.data?.message ?? e?.message ?? 'That could not be changed just now. Please try again.', { id: `sells-${clientId}` })
  });

  if (q.isLoading) return null;
  if (q.isError || q.data?.inventoryOn === false) return null;   // not ours, or a client without Inventory: nothing to set
  const now = q.data?.sells ?? null;
  const changed = pick && pick !== now;

  return (
    <section className="cx-box" data-testid="client-sells">
      <h2>What they sell</h2>
      <p>Only ScaleEzy can change this. Fabrics or Both switches on selling by the metre.{!now && ` Not set yet.${q.data?.suggested ? ` From their products: ${OPTIONS.find(o => o.value === q.data.suggested)?.label}.` : ''}`}</p>
      <div className="cx-pick" role="radiogroup" aria-label="What they sell" style={{ marginTop: 14 }}>
        {OPTIONS.map(o => {
          const blocked = q.data?.boutiqueLinked && o.value === 'READY_MADE';
          return (
            <button key={o.value} type="button" role="radio" aria-checked={pick === o.value} disabled={blocked || save.isPending} onClick={() => setPick(o.value)}>
              <b>{o.label}{now === o.value ? ' (now)' : ''}</b><span>{blocked ? 'Not while the Boutique app is on' : o.hint}</span>
            </button>
          );
        })}
      </div>
      {changed && <div className="cx-btns">
        <button type="button" className="btn-primary" disabled={save.isPending} onClick={() => save.mutate(pick)}>{save.isPending && <Loader2 size={16} className="animate-spin" />} Save</button>
        {!save.isPending && <button type="button" className="btn-secondary" onClick={() => setPick(now)}>Cancel</button>}
      </div>}
    </section>
  );
}
