import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import BottomSheet from '../common/BottomSheet';
import AddMoney from './AddMoney';
import { rs, useShippingAccess } from '../../hooks/useShippingDesk';

/**
 * The shipping wallet is running low: a popup for whoever may add money, once a day, never a line in the page (the owner's
 * rule). Not while something else is being done: only on Dashboard, Orders and Logistics, and never over another popup.
 */
const KEY = 'scaleezy_low_wallet_seen';
const today = () => new Date().toLocaleDateString('en-CA');
export default function LowWalletPopup() {
  const access = useShippingAccess();
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);
  const [adding, setAdding] = useState(false);
  const w = access.balance.data;
  const due = access.pay && !!w?.inUse && !!w?.low && /^\/(dashboard|orders|logistics)?$/.test(pathname);
  useEffect(() => {
    if (!due || show || adding || localStorage.getItem(KEY) === today()) return undefined;
    const t = setTimeout(() => { if (![...document.querySelectorAll('[role=dialog]')].some(d => d.checkVisibility?.({ visibilityProperty: true }) ?? true)) { localStorage.setItem(KEY, today()); setShow(true); } }, 1500);
    return () => clearTimeout(t);
  }, [due, show, adding]);
  if (adding && w) return <AddMoney wallet={w} onClose={() => setAdding(false)} />;
  if (!show || !w) return null;
  return (
    <BottomSheet title="Low wallet balance" onClose={() => setShow(false)} foot={<>
      <button type="button" className="btn-primary" onClick={() => { setShow(false); setAdding(true); }}>Add money</button>
      <button type="button" className="btn-secondary" onClick={() => setShow(false)}>Not now</button>
    </>}><p>Your shipping wallet balance is <b>{rs(w.balance)}</b>. Add money to avoid delays in booking your parcels.</p></BottomSheet>
  );
}
