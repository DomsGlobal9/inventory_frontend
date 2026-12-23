import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../../lib/api';
import LoadFailed from '../../components/LoadFailed';
import BottomSheet from '../../components/common/BottomSheet';
import usePhone from '../../hooks/usePhone';
import { ConsolePage, Waiting, useShowMore } from '../../components/admin/ConsoleKit';

/**
 * Every shop's photo limit on one page (10 Dec 2026, from the owner's mockup): used, limit, left, changed right here, and
 * what a NEW shop starts with. A shop that exists is never touched by the starting number.
 *
 * Counted: catalog photo sets that finished, the same ones the Gateway bills. Shown but not counted: failed tries, and
 * runs that made only a saree's product photos.
 */
const KEY = ['admin', 'photo-limits'];
/** This many failures in one day means something is wrong at that shop, not bad luck. */
const MANY_FAILED = 5;
const GUIDE = <><p>How many sets of model photos each shop has used this month, and how many it may use. Press a shop to change its limit.</p><p>Failed tries, and runs that made only product photos, are not counted.</p></>;
const monthName = (m) => { const [y, n] = String(m).split('-').map(Number); return new Date(y, n - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); };

function Bar({ used, limit }) {
  const part = limit > 0 ? Math.min(used / limit, 1) : 1;
  return <span className="lim-bar" aria-hidden="true"><i className={part >= 1 ? 'full' : part >= 0.8 ? 'near' : ''} style={{ width: `${part * 100}%` }} /></span>;
}

export default function PhotoLimitsPage() {
  const phone = usePhone();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: KEY, queryFn: async () => (await api.get('/admin/photo-limits')).data });
  const [find, setFind] = useState('');
  const [open, setOpen] = useState(null);     // a shop, or 'new'
  const [value, setValue] = useState('');
  const isNew = open === 'new';

  const save = useMutation({
    mutationFn: (monthlyLimit) => (isNew
      ? api.patch('/admin/photo-limits/new-shops', { monthlyLimit })
      : api.patch(`/admin/clients/${encodeURIComponent(open.clientId)}/tryon-limit`, { monthlyLimit, service: 'CATALOG_TRYON' })),
    onSuccess: (_, limit) => {
      const says = limit === null ? 'no limit' : `${limit} a month`;
      toast.success(isNew ? `New shops start with ${says}.` : `${open.name}: ${says}.`);
      queryClient.invalidateQueries({ queryKey: KEY });
      if (!isNew) queryClient.invalidateQueries({ queryKey: ['admin', 'clients', open.clientId] });
      setOpen(null);
    },
    onError: (e) => toast.error(e?.message || 'That could not be saved just now. Please try again.')
  });

  // Every shop, a few at a time, so the page is never thousands of pixels long.
  const typed = find.trim().toLowerCase();
  const [shops, more] = useShowMore((data?.shops ?? []).filter(s => !typed || `${s.name} ${s.clientId}`.toLowerCase().includes(typed)), 20, typed);

  if (isLoading) return <ConsolePage title="Photo limits" guide={GUIDE}><Waiting /></ConsolePage>;
  if (isError) return <ConsolePage title="Photo limits" guide={GUIDE}><LoadFailed what="photo limits" error={error} onRetry={refetch} /></ConsolePage>;

  const start = (what, now) => { setValue(now === null ? '' : String(now)); setOpen(what); };
  const current = isNew ? data.newShops : open?.limit ?? null;
  const number = value === '' ? null : Number(value);
  const canSave = number !== null && number !== current && !save.isPending;
  const usedWords = (s) => (s.limit === null ? `${s.used} used, no limit` : `${s.used} of ${s.limit}`);
  const trouble = (s) => (s.failedToday >= MANY_FAILED ? <small className="lim-bad">{s.failedToday} failed tries today</small> : null);

  return (
    <ConsolePage title="Photo limits" guide={GUIDE} action={
        <button type="button" className="lim-new" onClick={() => start('new', data.newShops)}>
          <span>New shops start with {data.newShops === null ? 'no limit' : <><b>{data.newShops}</b> a month</>}</span>
          {phone ? <ChevronRight size={18} aria-hidden="true" /> : <em>Change</em>}
        </button>}>
      <div className="lim cx-box">
      <p>{monthName(data.month)}, up to now</p>

      {data.shops.length > 8 && (
        <label className="lim-find"><Search size={17} aria-hidden="true" />
          <input className="input-field" type="search" placeholder="Find a shop" aria-label="Find a shop" value={find} onChange={e => setFind(e.target.value)} />
        </label>
      )}
      {shops.length === 0 && <p className="lim-none">No shop matches that.</p>}

      {shops.length > 0 && (phone ? (
        <ul className="lim-list">
          {shops.map(s => (
            <li key={s.clientId}>
              <button type="button" onClick={() => start(s, s.limit)} aria-label={`${s.name}: ${usedWords(s)}. Change`}>
                <span><b>{s.name}</b><small>{usedWords(s)}{s.limit === null ? '' : `, ${s.left} left`}</small>{trouble(s)}{s.limit !== null && <Bar used={s.used} limit={s.limit} />}</span>
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <table className="lim-table">
          <thead><tr><th>Shop</th><th>Photo sets used</th><th>Left</th><th>Product photos only</th><th><span className="sr-only">Change</span></th></tr></thead>
          <tbody>
            {shops.map(s => (
              <tr key={s.clientId} data-shop={s.clientId}>
                <td><b>{s.name}</b>{trouble(s) || (s.failed > 0 && <small>{s.failed} failed {s.failed === 1 ? 'try' : 'tries'}, not counted</small>)}</td>
                <td>{usedWords(s)}{s.limit !== null && <Bar used={s.used} limit={s.limit} />}</td>
                <td>{s.limit === null ? <small>No limit</small> : s.left}</td>
                <td>{s.productPhotos}</td>
                <td><button type="button" className="btn-secondary" onClick={() => start(s, s.limit)} aria-label={`${s.limit === null ? 'Set' : 'Change'} the limit of ${s.name}`}>{s.limit === null ? 'Set' : 'Change'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}

      {more}

      {open && (
        <BottomSheet title={isNew ? 'New shops start with' : open.name} onClose={() => setOpen(null)} foot={<>
          <button type="button" className="btn-primary" disabled={!canSave} onClick={() => save.mutate(number)}>{save.isPending ? 'Saving...' : 'Save'}</button>
          {current !== null && <button type="button" className="btn-secondary" disabled={save.isPending} onClick={() => save.mutate(null)}>No limit</button>}
        </>}>
          <label className="lim-edit"><span>Photo sets a month</span>
            <input className="input-field" type="text" inputMode="numeric" autoFocus placeholder="No limit" value={value}
              onChange={e => { if (/^[0-9]{0,6}$/.test(e.target.value)) setValue(e.target.value); }}
              onKeyDown={e => { if (e.key === 'Enter' && canSave) save.mutate(number); }} />
          </label>
          {isNew ? <p>Only for shops made from now on. The shops you have keep what they have.</p> : (
            <dl>
              <div><dt>Used this month</dt><dd>{open.used}</dd></div>
              <div><dt>Product photos only, not counted</dt><dd>{open.productPhotos}</dd></div>
              <div><dt>Failed tries, not counted</dt><dd>{open.failed}</dd></div>
            </dl>
          )}
          {!isNew && canSave && number <= open.used && <p><b>{open.used} are used already.</b> New photos wait until next month, or until you raise it.</p>}
        </BottomSheet>
      )}
      </div>
    </ConsolePage>
  );
}
