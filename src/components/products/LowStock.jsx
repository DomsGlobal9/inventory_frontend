import React, { useEffect, useState } from 'react';
import PageHelp from '../common/PageHelp';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../../lib/api';
import { usePermission } from '../../hooks/usePermission';
import { fromBase, isMeasured, toBase, unitOf } from '../../lib/units';
import BottomSheet from '../common/BottomSheet';

/**
 * Low stock warnings (10 Dec 2026, from the owner's mockup): one number for the shop, and a product's own only where it
 * needs one. The rule is the server's (lib/lowStock): warned about when stock COMES DOWN to the number -- a saree that only
 * ever had one piece never is.
 */
const KEY = ['low-stock'];
const PICKS = [3, 5, 10];
const MOST = 9999;

const useShopNumber = () => useQuery({ queryKey: KEY, queryFn: async () => (await api.get('/low-stock')).data, staleTime: 60_000 });
/** Everything that shows a low stock badge, list or count. */
const readAgain = (queryClient) => queryClient.invalidateQueries();

/** The numbers to pick from, "Other" for any number, "Never". `value`: a number, 0 = never. */
function Picks({ value, onPick, busy }) {
  const own = value > 0 && !PICKS.includes(value);
  const [other, setOther] = useState(false);
  const [typed, setTyped] = useState('');
  useEffect(() => { setOther(false); }, [value]);
  const n = typed === '' ? null : Number(typed);
  return (
    <div className="lows-picks" role="group" aria-label="Warn at">
      {PICKS.map(p => <button key={p} type="button" aria-pressed={value === p && !other} className={value === p && !other ? 'on' : ''} disabled={busy} onClick={() => onPick(p)}>{p}</button>)}
      {other ? (
        <form onSubmit={(e) => { e.preventDefault(); if (n >= 1 && n <= MOST && !busy) onPick(n); }}>
          <input className="input-field" type="text" inputMode="numeric" autoFocus aria-label="Your own number" placeholder="20" value={typed} onChange={e => { if (/^[0-9]{0,4}$/.test(e.target.value)) setTyped(e.target.value); }} />
          <button type="submit" className="on" disabled={busy || !(n >= 1)}>Save</button>
        </form>
      ) : <button type="button" aria-pressed={own} className={own ? 'on' : ''} disabled={busy} onClick={() => { setTyped(own ? String(value) : ''); setOther(true); }}>{own ? value : 'Other'}</button>}
      <button type="button" aria-pressed={value === 0 && !other} className={value === 0 && !other ? 'on' : ''} disabled={busy} onClick={() => onPick(0)}>Never</button>
    </div>
  );
}

/** Settings → Low stock warning. */
export function LowStockPanel() {
  const queryClient = useQueryClient();
  const { data, isError, refetch } = useShopNumber();
  const save = useMutation({
    mutationFn: (at) => api.patch('/low-stock', { at }),
    onSuccess: (r, at) => { toast.success(at === 0 ? 'No more low stock warnings.' : `You are warned at ${at} now.`); queryClient.setQueryData(KEY, { at }); readAgain(queryClient); },
    onError: (e) => toast.error(e?.message || 'That could not be saved. Try again.')
  });
  if (isError) return <p className="lows-hint">This could not be read just now. <button type="button" className="ms-link" onClick={() => refetch()}>Try again</button></p>;
  return (
    <div className="lows">
      <div className="page-title-row">
        <h3>Low stock warning</h3>
        <PageHelp id="settings-low-stock" />
      </div>
      <p>Warn me when a product comes down to</p>
      {data ? <Picks value={data.at} busy={save.isPending} onPick={(at) => at !== data.at && save.mutate(at)} /> : <div className="lows-picks wait" />}
      <p className="lows-hint">{data?.at === 0
        ? 'You are not warned about any product, except one you gave its own number.'
        : 'A product that never had more than this is not warned about. When it sells, it just shows Sold out.'}</p>
    </div>
  );
}

/** On a product: what it is warned at, and its own number if it needs one. `variants`: its sizes and colours. */
export function ProductLowStock({ productId, soldBy = 'PIECE', variants }) {
  const queryClient = useQueryClient();
  const canEdit = usePermission().can('product:update');
  const { data } = useShopNumber();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const measured = isMeasured(soldBy), unit = unitOf(soldBy);
  const save = useMutation({
    mutationFn: (at) => api.patch(`/low-stock/products/${productId}`, { at }),
    onSuccess: () => { toast.success('Saved.'); setOpen(false); readAgain(queryClient); },
    onError: (e) => toast.error(e?.message || 'That could not be saved. Try again.')
  });
  const levels = [...new Set((variants ?? []).map(v => Number(v.reorderLevel ?? 0)))];
  if (!data || !levels.length) return null;

  const usual = measured ? (data.at === 0 ? 0 : 1000) : data.at;
  const at = levels.length === 1 ? levels[0] : null;
  const shown = (n) => (measured ? `${fromBase(n, soldBy)} ${unit.many}` : n);
  const base = typed === '' ? null : measured ? toBase(typed, soldBy) : Number(typed);
  const ok = base !== null && base >= 1 && base !== at && !save.isPending;
  return (
    <div className="lows-product">
      <div>
        <b>{at === null ? 'Low stock warning: not the same for every size and colour' : at === 0 ? 'No low stock warning' : `Low stock warning at ${shown(at)}`}</b>
        <small>{at === usual ? 'The same as your shop' : 'Its own number'}</small>
      </div>
      {canEdit && <button type="button" className="btn-secondary" onClick={() => { setTyped(''); setOpen(true); }}>Change</button>}
      {open && (
        <BottomSheet title="Low stock warning" onClose={() => setOpen(false)} foot={<>
          <button type="button" className="btn-primary" disabled={!ok} onClick={() => save.mutate(base)}>Save</button>
          {at !== 0 && <button type="button" className="btn-secondary" disabled={save.isPending} onClick={() => save.mutate(0)}>Never warn about this one</button>}
          {at !== usual && <button type="button" className="btn-secondary" disabled={save.isPending} onClick={() => save.mutate(null)}>Same as my shop{usual > 0 ? ` (${shown(usual)})` : ''}</button>}
        </>}>
          <label className="ms-fill"><span>Warn me when this product comes down to{measured ? ` (${unit.many})` : ''}</span>
            <input className="input-field" type="text" inputMode={measured ? 'decimal' : 'numeric'} autoFocus placeholder={at ? String(measured ? fromBase(at, soldBy) : at) : '5'} value={typed}
              onChange={e => { if ((measured ? /^[0-9]{0,5}([.,][0-9]{0,2})?$/ : /^[0-9]{0,4}$/).test(e.target.value)) setTyped(e.target.value); }}
              onKeyDown={e => { if (e.key === 'Enter' && ok) save.mutate(base); }} />
          </label>
          <p>For every size and colour of this product.</p>
        </BottomSheet>
      )}
    </div>
  );
}
