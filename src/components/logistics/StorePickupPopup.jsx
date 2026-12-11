import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BottomSheet from '../common/BottomSheet';
import { useCourierStores } from '../../hooks/useShippingDesk';

/**
 * A store couriers cannot collect from yet, because its PIN code, address or mobile number is missing or was not accepted:
 * a popup for whoever manages the stores, once a day, on the Logistics page (warnings are popups, the owner's rule). One
 * that is only being set up says nothing: there is nothing to do.
 */
const KEY = 'scaleezy_store_pickup_seen';
const today = () => new Date().toLocaleDateString('en-CA');
export default function StorePickupPopup() {
  const navigate = useNavigate();
  const { data } = useCourierStores();
  const [show, setShow] = useState(false);
  const need = (data?.on && data.stores ? data.stores : []).filter(s => ['DETAILS_NEEDED', 'ACTION_NEEDED'].includes(s.status));
  const due = need.length > 0;
  useEffect(() => {
    if (!due || show || localStorage.getItem(KEY) === today()) return undefined;
    const t = setTimeout(() => {
      if ([...document.querySelectorAll('[role=dialog]')].some(d => d.checkVisibility?.({ visibilityProperty: true }) ?? true)) return;
      localStorage.setItem(KEY, today()); setShow(true);
    }, 900);
    return () => clearTimeout(t);
  }, [due, show]);
  if (!show || !due) return null;
  return (
    <BottomSheet title="Store details needed for pickup" onClose={() => setShow(false)} foot={<>
      <button type="button" className="btn-primary" onClick={() => navigate('/settings?section=LOCATIONS')}>Update store details</button>
      <button type="button" className="btn-secondary" onClick={() => setShow(false)}>Not now</button>
    </>}>
      <p>Couriers cannot collect from {need.length === 1 ? 'this store' : 'these stores'} yet.</p>
      {need.map(s => <p key={s.id}><b>{s.name}</b><br />{s.message}</p>)}
    </BottomSheet>
  );
}
