import React, { useEffect, useState } from 'react';
import { Truck, Bike, Store, Plus } from 'lucide-react';
import { useCouriers, useAddCourier } from '../../hooks/useShipping';

/**
 * How this order leaves the shop, for a shop WITHOUT ScaleEzy Logistics (owner 9 Dec, the mockup's "Ship" popup):
 *   Courier       one of the shop's couriers (tap), or a common one / a new name, and the number on its slip
 *   Our delivery  the shop's own delivery person: no tracking number
 *   Collect       the customer picks it up at the shop: handed over, so it counts as delivered at once
 * value: { method: 'COURIER' | 'OWN' | 'PICKUP', courierId, trackingNumber }. Nothing is booked anywhere: that, the label
 * and automatic updates are ScaleEzy Logistics'.
 */
const OWN = 'Own delivery';
const METHODS = [
  { id: 'COURIER', label: 'Courier', icon: Truck },
  { id: 'OWN', label: 'Our delivery', icon: Bike },
  { id: 'PICKUP', label: 'Collect', icon: Store },
];

export default function ShipHow({ value, onChange, customer = null }) {
  const { data } = useCouriers();
  const add = useAddCourier(true);
  const [typing, setTyping] = useState(false);
  /*
   * Every change touches only its own field of the form AS IT IS NOW (an updater, never a copy taken earlier). Two bugs
   * came from copies: a number typed while a new courier was being added was wiped when it came back (17 Dec), and the
   * new courier itself was put back to the old one by the next box typed in, so the parcel went with the wrong courier
   * (18 Dec, on a phone). `onChange` is the page's state setter, which takes an updater.
   */
  const set = (patch) => onChange(prev => ({ ...prev, ...patch }));
  const [name, setName] = useState('');
  const mine = (data?.couriers ?? []).filter(c => c.name !== OWN);
  const ideas = (data?.suggestions ?? []).filter(s => s.name !== OWN);
  const own = (data?.couriers ?? []).find(c => c.name === OWN);

  // The shop's default courier is chosen already when the list arrives.
  useEffect(() => {
    if (!data || value.method !== 'COURIER' || value.courierId) return;
    const def = mine.find(c => c.isDefault) ?? (mine.length === 1 ? mine[0] : null);
    if (def) onChange(prev => (prev.courierId ? prev : { ...prev, courierId: def.id }));
  }, [data, value.method]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (method) => {
    if (method === 'OWN') {
      // "Own delivery" is a courier with no tracking number; made once, the first time it is used.
      if (own) onChange({ method, courierId: own.id, trackingNumber: '' });
      else add.mutate({ name: OWN, needsNumber: false }, { onSuccess: (c) => set({ method, courierId: c.id, trackingNumber: '' }) });
      return;
    }
    onChange({ method, courierId: method === 'COURIER' ? (mine.find(c => c.isDefault)?.id ?? null) : null, trackingNumber: '' });
  };
  const addAndPick = (body) => add.mutate(body, { onSuccess: (c) => { set({ courierId: c.id }); setTyping(false); setName(''); } });
  // Open as soon as a courier is chosen: a courier just added is not in the list for a moment, and the boxes were shut
  // for that moment -- whatever was typed then was lost (18 Dec 2026, on a phone).
  const chosen = mine.find(c => c.id === value.courierId);

  return (
    <div className="sh-how">
      <div className="sh-methods" role="radiogroup" aria-label="How it goes">
        {METHODS.map(m => (
          <button key={m.id} type="button" role="radio" aria-checked={value.method === m.id} className={value.method === m.id ? 'on' : ''} onClick={() => choose(m.id)} disabled={add.isPending}>
            <m.icon size={18} /> {m.label}
          </button>
        ))}
      </div>

      {value.method === 'COURIER' && (
        <>
          <div className="sh-label">Courier</div>
          <div className="sh-chips">
            {mine.map(c => (
              <button key={c.id} type="button" className={value.courierId === c.id ? 'on' : ''} aria-pressed={value.courierId === c.id} onClick={() => set({ courierId: c.id })}>{c.name}</button>
            ))}
            {ideas.map(s => (
              <button key={s.name} type="button" className="idea" disabled={add.isPending} onClick={() => addAndPick(s)}><Plus size={12} /> {s.name}</button>
            ))}
            {!typing && <button type="button" className="idea" onClick={() => setTyping(true)}>Other…</button>}
          </div>
          {typing && (
            <div className="sh-other">
              <input className="input-field" maxLength={40} autoFocus placeholder="Courier name, e.g. Professional Couriers" value={name} onChange={(e) => setName(e.target.value)} />
              <button type="button" className="btn-primary" disabled={!name.trim() || add.isPending} onClick={() => addAndPick({ name: name.trim() })}>Add</button>
            </div>
          )}
          <label className="sh-label" htmlFor="ship-number">Tracking number</label>
          <input id="ship-number" className="input-field sh-number" maxLength={40} disabled={!value.courierId}
            placeholder={value.courierId ? 'On the courier slip (you can add it later)' : 'Choose the courier first'}
            value={value.trackingNumber ?? ''} onChange={(e) => set({ trackingNumber: e.target.value })} />
          {/* The courier's own tracking page for this parcel (18 Dec 2026). A courier with a saved page needs nothing typed. */}
          <label className="sh-label" htmlFor="ship-link">Tracking link</label>
          <input id="ship-link" className="input-field sh-number" maxLength={300} inputMode="url" autoComplete="off" disabled={!value.courierId}
            placeholder={!value.courierId ? 'Choose the courier first' : chosen?.trackingLink ? `${chosen.name}'s page is used by itself` : 'Paste the courier\'s tracking link (optional)'}
            value={value.trackingUrl ?? ''} onChange={(e) => set({ trackingUrl: e.target.value })} />
        </>
      )}
      {value.method === 'OWN' && <p className="sh-note">Your own delivery person takes it. No tracking number is needed; mark it delivered when it arrives.</p>}
      {value.method === 'PICKUP' && <p className="sh-note">The customer collects it at the shop. It counts as delivered when you press the button below.</p>}
      {/* Our tracking page goes to the customer on WhatsApp by itself (owner 18 Dec 2026); untick to send nothing. */}
      {value.method !== 'PICKUP' && customer?.phone ? (
        <label className="sh-tell">
          <input type="checkbox" checked={value.notify !== false} onChange={(e) => set({ notify: e.target.checked })} />
          <span><b>Send {customer.name ? customer.name.split(' ')[0] : 'the customer'} the tracking link on WhatsApp</b>
            <small>Goes as soon as you press Mark as sent, with your shop's tracking page.</small></span>
        </label>
      ) : null}
    </div>
  );
}

/** What the server wants with a new dispatch. */
export const courierForDispatch = (v) =>
  v?.method === 'PICKUP' ? { method: 'PICKUP' }
    : v?.courierId ? { courierId: v.courierId, trackingNumber: (v.trackingNumber ?? '').trim() || null, trackingUrl: (v.trackingUrl ?? '').trim() || null, notify: v.notify !== false }
    : null;
