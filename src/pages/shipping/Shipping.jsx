import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, MoreHorizontal, PackageCheck, Search, Wallet, X } from 'lucide-react';
import PageHelp from '../../components/common/PageHelp';
import PageLoading from '../../components/common/PageLoading';
import BottomSheet from '../../components/common/BottomSheet';
import ChooseCourier from '../../components/logistics/ChooseCourier';
import StorePickupPopup from '../../components/logistics/StorePickupPopup';
import ParcelSheet, { useDoing, wordOf } from '../../components/logistics/ParcelSheet';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { usePermission } from '../../hooks/usePermission';
import { rs, useParcels, useShippingAccess, useTabs, when } from '../../hooks/useShippingDesk';

/**
 * Logistics (11 Dec 2026, PLAN-logistics.md 14.1; the owner: "will only send here, all the things will happen in logistics"):
 * a packed order lands under "To book" with every courier's price; after that each parcel sits under what has to be done next. "To fix"
 * opens first while there is something in it. A row shows one button, the next thing to do; the rest is in the parcel's own
 * sheet. Tabs that are usually empty show only when they hold something, so nobody reads seven words to find one parcel.
 */
const TABS = [
  ['to_book', 'To book', 'No parcels are waiting for a courier. Packed orders appear here.'],
  ['to_fix', 'Action needed', 'No parcels need your attention.'], ['being_booked', 'Booking', 'No parcels are being booked.'], ['to_hand_over', 'Ready for pickup', 'No parcels are ready for pickup. Packed orders appear here.'],
  ['on_the_way', 'In transit', 'No parcels are in transit.'], ['failed_attempts', 'Delivery failed', 'No failed deliveries.'], ['returning', 'Returning', 'No parcels are being returned.'], ['delivered', 'Delivered', 'No parcels delivered yet.']
];
const ALWAYS = ['to_book', 'to_hand_over', 'on_the_way', 'delivered'];

function Row({ parcel: p, onOpen }) {
  const { list, boxes, busy } = useDoing(p);
  const phone = useMediaQuery('(max-width: 700px)');
  const word = wordOf(p), main = list.find(a => !a.quiet);
  const at = p.statusAt ?? p.bookedAt ?? p.packedAt;
  return (
    <li className="shp-row" data-parcel={p.orderNumber}>
      <button type="button" className="shp-who" onClick={() => onOpen(p)} aria-label={`${p.orderNumber}: parcel details`}>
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

/**
 * To book: a plain list of packed orders; press one and its couriers' prices open (the owner, 11 Dec: "make list and click a
 * order then these"). On a computer beside the list, so the next order is one press away; on a phone or tablet, over it.
 */
function BookList({ rows, onOpen }) {
  const [picked, setPicked] = useState(null);
  const beside = useMediaQuery('(min-width: 1100px)');
  const at = rows.find(p => p.id === picked) ?? null;      // booked or cancelled: it has left the list, and the panel closes
  const who = (p) => [p.order?.customer, p.order?.place].filter(Boolean).join(', ');
  return (
    <div className={`shp-desk${at && beside ? ' open' : ''}`}>
      <ul className="shp-list">
        {rows.map(p => (
          <li key={p.id} data-parcel={p.orderNumber}>
            <button type="button" className={`shp-pick${p === at ? ' on' : ''}`} aria-expanded={p === at} disabled={!p.can?.can_book} onClick={() => setPicked(p.id)}>
              <span className="shp-pick-who"><b>{p.orderNumber}</b><small>{who(p)}</small></span>
              <span className={`shp-pick-note${p.message ? ' bad' : ''}`}>{p.message ?? (p.can?.can_book ? `Packed ${when(p.packedAt, true)}` : 'Being sent to Logistics…')}</span>
              <ChevronRight size={19} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {at && beside && (
        <section className="shp-panel" aria-label={`Select courier for ${at.orderNumber}`}>
          <div className="shp-book-head">
            <div className="shp-who"><b>{at.orderNumber}</b><span>{who(at)}</span></div>
            <button type="button" className="shp-more" aria-label="Close" onClick={() => setPicked(null)}><X size={20} /></button>
          </div>
          <ChooseCourier key={at.id} parcel={at} />
          <button type="button" className="shp-all" onClick={() => onOpen(at)}>Parcel details</button>
        </section>
      )}
      {at && !beside && (
        <BottomSheet title={at.orderNumber} onClose={() => setPicked(null)}>
          <p>{who(at)}</p>
          <ChooseCourier key={at.id} parcel={at} />
          <button type="button" className="shp-all" onClick={() => { setPicked(null); onOpen(at); }}>Parcel details</button>
        </BottomSheet>
      )}
    </div>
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
  const tab = params.get('tab') ?? (tabs.isSuccess ? (counts.to_book > 0 ? 'to_book' : counts.to_fix > 0 ? 'to_fix' : counts.to_hand_over > 0 ? 'to_hand_over' : 'to_book') : null);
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
  const empty = q ? `No parcels match "${q}".` : TABS.find(t => t[0] === tab)?.[2];
  return (
    <div className="shp">
      <header className="shp-head">
        <div className="page-title-row"><h1>Logistics</h1><PageHelp id="shipping" /></div>
        {access.wallet && access.balance.data && (
          <Link to="/logistics/wallet" className={`shp-chip${access.balance.data.low ? ' low' : ''}`}><Wallet size={17} aria-hidden="true" /> Wallet <b>{rs(access.balance.data.balance)}</b></Link>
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
          <input type="text" inputMode="search" aria-label="Search parcels" placeholder="Order or tracking number" value={typed} onChange={e => setTyped(e.target.value)} />
          {typed && <button type="button" aria-label="Clear" onClick={() => setTyped('')}><X size={16} /></button>}
        </label>
      </div>
      {list.isError || tabs.isError ? (
        <div className="shp-empty"><p>{(list.error ?? tabs.error)?.message ?? 'Parcels could not be loaded. Please try again.'}</p><button type="button" className="btn-secondary" onClick={() => { tabs.refetch(); list.refetch(); }}>Try again</button></div>
      ) : list.isLoading || !list.data ? <PageLoading /> : rows.length === 0 ? (
        <div className="shp-empty"><PackageCheck size={34} aria-hidden="true" /><p>{empty}</p>{tab === 'to_hand_over' && !q && can('shelf:putaway') && <button type="button" className="btn-secondary" onClick={() => navigate('/shelves/pick')}>Pick and pack orders</button>}</div>
      ) : (
        !q && tab === 'to_book' ? (
          <BookList rows={rows} onOpen={setOpen} />
        ) : <ul className="shp-list">{rows.map(p => <Row key={p.id} parcel={p} onOpen={setOpen} />)}</ul>
      )}
      {list.data?.total > rows.length && rows.length > 0 && <p className="shp-hint">Showing the latest {rows.length} of {list.data.total}. Use search to find older parcels.</p>}
      <StorePickupPopup />
      {open && <ParcelSheet id={open.id} first={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
