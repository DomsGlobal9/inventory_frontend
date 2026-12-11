import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2 } from 'lucide-react';
import AddMoney from './AddMoney';
import { rs, useParcelAction, usePrices, useShippingAccess, why } from '../../hooks/useShippingDesk';

/**
 * Every courier that can take this parcel, the lowest price selected, and one button to book (11 Dec 2026, the owner: the
 * person picks, then books). Nothing is charged before that press, and only the courier shown here is booked. Three at once;
 * the rest on request. The couriers are asked when this opens, for the one parcel it is about.
 */
export default function ChooseCourier({ parcel, onBooked }) {
  const q = usePrices(parcel.id, true);
  const act = useParcelAction();
  const access = useShippingAccess();
  // The courier, not its price's number: that changes each time the prices are read (after money is added, or a price has
  // run out), and the choice would quietly fall back to the cheapest.
  const [picked, setPicked] = useState(null);
  const told = useRef(null);
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const list = q.data?.options ?? [];
  const chosen = list.find(o => o.courier === picked) ?? list[0];
  const short = q.data?.walletInUse && chosen && !chosen.enough;
  // The one chosen stays in sight when the list is closed again.
  const shown = all ? list : list.filter((o, i) => i < 3 || o === chosen);

  // Read again and it costs something else, or no longer goes there: said, never just swapped.
  useEffect(() => {
    if (!chosen) return;
    const was = told.current;
    if (picked && chosen.courier !== picked) { toast(`${picked} is no longer available for this parcel. Please select a courier.`, { duration: 7000 }); setPicked(null); told.current = null; return; }
    if (was && was.courier === chosen.courier && was.price !== chosen.price) toast(`The price of ${chosen.courier} has changed from ${rs(was.price)} to ${rs(chosen.price)}.`, { duration: 7000 });
    told.current = { courier: chosen.courier, price: chosen.price };
  }, [chosen, picked]);

  const book = async () => {
    try {
      const { data: after } = await act.mutateAsync({ id: parcel.id, what: 'book', body: { priceId: chosen.priceId } });
      if (after?.state === 'WAITING_FOR_COURIER') {   // the courier said no: nothing charged, and it is chosen again
        toast.error(after.message ?? `${chosen.courier} could not accept this parcel. Nothing was charged. Please select another courier.`, { duration: 8000 });
        setPicked(null); told.current = null; q.refetch();
        return;
      }
      toast.success(after?.state === 'BOOKED' ? `${chosen.courier} booked for ${parcel.orderNumber ?? 'this parcel'}.` : `${parcel.orderNumber ?? 'The parcel'} is being booked with ${chosen.courier}.`);
      onBooked?.();
    } catch { q.refetch(); /* said by the toast; a price may have run out, so they are read again */ }
  };

  if (q.isPending || (q.isFetching && !q.data)) return <div className="shp-choose"><span className="shp-wait"><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Comparing courier prices…</span></div>;
  if (q.isError) return <div className="shp-choose"><p>{why(q.error)}</p><button type="button" className="btn-secondary" disabled={q.isFetching} onClick={() => q.refetch()}>Try again</button></div>;
  return (
    <div className="shp-choose">
      <div className="shp-rates" role="radiogroup" aria-label={`Courier for ${parcel.orderNumber ?? 'this parcel'}`}>
        {shown.map(o => (
          <button key={o.priceId} type="button" role="radio" aria-checked={o === chosen} className={`shp-rate${o === chosen ? ' on' : ''}`} disabled={act.isPending} onClick={() => { setPicked(o.courier); told.current = null; }}>
            <span><b>{o.courier}</b><small>{o.days != null ? `${o.days} ${o.days === 1 ? 'day' : 'days'}` : 'Delivery time not given'}{o.cheapest && <>, <em>lowest price</em></>}{o.fastest && <>, <em>fastest</em></>}</small></span>
            <strong>{rs(o.price)}</strong>
          </button>
        ))}
      </div>
      {list.length > 3 && <button type="button" className="shp-all" aria-expanded={all} onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `Show all ${list.length} couriers`}</button>}
      <p>GST included.{chosen.returnPrice != null ? ` Return charge if undelivered: ${rs(chosen.returnPrice)}.` : ''}{q.data.partial ? ' Some couriers did not respond.' : ''}</p>
      {short ? (
        access.pay && access.balance.data
          ? <button type="button" className="btn-primary" onClick={() => setAdding(true)}>Add {rs(chosen.shortBy)} to book</button>
          : <button type="button" className="btn-primary" onClick={() => toast.error(`The wallet is short by ${rs(chosen.shortBy)}. Please ask the store owner to add money.`, { duration: 7000 })}>Book for {rs(chosen.price)}</button>
      ) : (
        <button type="button" className="btn-primary" disabled={act.isPending || q.isFetching} onClick={book}>
          {act.isPending ? <><Loader2 size={17} className="animate-spin" aria-hidden="true" /> Booking…</> : `Book ${chosen.courier} for ${rs(chosen.price)}`}
        </button>
      )}
      {adding && <AddMoney wallet={access.balance.data} need={chosen.shortBy} onClose={() => { setAdding(false); q.refetch(); }} />}
    </div>
  );
}
