import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { MoreHorizontal, PackageCheck, Search, Wallet, X } from 'lucide-react';
import OrdersTabs from '../../components/sales/OrdersTabs';
import PageHelp from '../../components/common/PageHelp';
import PageLoading from '../../components/common/PageLoading';
import ParcelSheet, { useDoing, wordOf } from '../../components/logistics/ParcelSheet';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { usePermission } from '../../hooks/usePermission';
import { rs, useParcels, useShippingAccess, useTabs, when } from '../../hooks/useShippingDesk';

/**
 * Shipping (11 Dec 2026, PLAN-logistics.md 14.1): every parcel with a courier, sorted by what has to be done next. "To fix"
 * opens first while there is something in it. A row shows one button, the next thing to do; the rest is in the parcel's own
 * sheet. Tabs that are usually empty show only when they hold something, so nobody reads seven words to find one parcel.
 */
const TABS = [
  ['to_fix', 'To fix', 'Nothing to fix.'], ['being_booked', 'Being booked', 'Nothing is being booked.'], ['to_hand_over', 'To hand over', 'Nothing waits for the courier. Pack an order and it comes here.'],
  ['on_the_way', 'On the way', 'Nothing is on the way.'], ['failed_attempts', 'Could not deliver', 'Every delivery went through.'], ['returning', 'Coming back', 'Nothing is coming back.'], ['delivered', 'Delivered', 'No parcel was delivered yet.']
];
const ALWAYS = ['to_hand_over', 'on_the_way', 'delivered'];

function Row({ parcel: p, onOpen }) {
  const { list, boxes, busy } = useDoing(p);
  const phone = useMediaQuery('(max-width: 700px)');
  const word = wordOf(p), main = list.find(a => !a.quiet);
  const at = p.statusAt ?? p.bookedAt ?? p.packedAt;
  return (
    <li className="shp-row" data-parcel={p.orderNumber}>
      <button type="button" className="shp-who" onClick={() => onOpen(p)} aria-label={`${p.orderNumber}: everything about this parcel`}>
        <b>{p.orderNumber}</b><span>{[p.order?.customer, p.order?.place].filter(Boolean).join(', ')}</span>
      </button>
      <div className="shp-what">
        <span className={`shp-tag ${word.tone}`}>{word.text}</span>
        <small>{p.message ?? [p.courier, p.awb].filter(Boolean).join(' ')}</small>
      </div>
      {!phone && <span className="shp-at">{when(at)}</span>}
      <div className="shp-do">
        {main && <button type="button" className="btn-primary" disabled={busy} onClick={main.run}>{main.label}</button>}
        <button type="button" className="shp-more" aria-label={`${p.orderNumber}: more`} onClick={() => onOpen(p)}><MoreHorizontal size={20} /></button>
      </div>
      {boxes}
    </li>
  );
}

export default function Shipping() {
  const access = useShippingAccess();
  const navigate = useNavigate();
  const { can } = usePermission();
  const [params, setParams] = useSearchParams();
  const tabs = useTabs(access.on);
  const counts = tabs.data ?? {};
  const [typed, setTyped] = useState(params.get('q') ?? '');
  const q = params.get('q') ?? '';
  const shown = TABS.filter(([key]) => ALWAYS.includes(key) || counts[key] > 0 || params.get('tab') === key);
  const tab = params.get('tab') ?? (tabs.isSuccess ? (counts.to_fix > 0 ? 'to_fix' : 'to_hand_over') : null);
  const list = useParcels(q || !access.on ? null : tab, access.on ? q : '');
  const [open, setOpen] = useState(null);
  // Typed, then a short pause: one question, not one for each letter.
  useEffect(() => {
    if (typed.trim() === q) return undefined;
    const t = setTimeout(() => setParams(typed.trim() ? { q: typed.trim() } : {}, { replace: true }), 350);
    return () => clearTimeout(t);
  }, [typed, q, setParams]);

  if (!access.ready) return <PageLoading />;
  if (!access.on) return <Navigate to="/orders" replace />;
  const rows = list.data?.parcels ?? [];
  const empty = q ? `No parcel found for "${q}".` : TABS.find(t => t[0] === tab)?.[2];
  return (
    <div className="shp">
      <OrdersTabs />
      <header className="shp-head">
        <div className="page-title-row"><h1>Shipping</h1><PageHelp id="shipping" /></div>
        {access.wallet && access.balance.data && (
          <Link to="/shipping/wallet" className={`shp-chip${access.balance.data.low ? ' low' : ''}`}><Wallet size={17} aria-hidden="true" /> Wallet <b>{rs(access.balance.data.balance)}</b></Link>
        )}
      </header>
      <div className="shp-bar">
        <nav className="shp-tabs" aria-label="Parcels">
          {shown.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={!q && tab === key} className={`${!q && tab === key ? 'on' : ''}${['to_fix', 'failed_attempts'].includes(key) && counts[key] ? ' hot' : ''}`} onClick={() => { setTyped(''); setParams({ tab: key }); }}>
              {label}{counts[key] > 0 && <i>{counts[key]}</i>}
            </button>
          ))}
        </nav>
        <label className="shp-search"><Search size={17} aria-hidden="true" />
          <input type="text" inputMode="search" aria-label="Find a parcel" placeholder="Order or tracking number" value={typed} onChange={e => setTyped(e.target.value)} />
          {typed && <button type="button" aria-label="Clear" onClick={() => setTyped('')}><X size={16} /></button>}
        </label>
      </div>
      {list.isError || tabs.isError ? (
        <div className="shp-empty"><p>{(list.error ?? tabs.error)?.message ?? 'The parcels could not be read just now.'}</p><button type="button" className="btn-secondary" onClick={() => { tabs.refetch(); list.refetch(); }}>Try again</button></div>
      ) : list.isLoading || !list.data ? <PageLoading /> : rows.length === 0 ? (
        <div className="shp-empty"><PackageCheck size={34} aria-hidden="true" /><p>{empty}</p>{tab === 'to_hand_over' && !q && can('shelf:putaway') && <button type="button" className="btn-secondary" onClick={() => navigate('/shelves/pick')}>Pick and pack orders</button>}</div>
      ) : (
        <ul className="shp-list">{rows.map(p => <Row key={p.id} parcel={p} onOpen={setOpen} />)}</ul>
      )}
      {list.data?.total > rows.length && rows.length > 0 && <p className="shp-hint">The newest {rows.length} of {list.data.total}. Search to find an older one.</p>}
      {open && <ParcelSheet id={open.id} first={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
