import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firstLandingPath } from '../../lib/access';
import { holdsEverything } from '../../lib/authority';
import { APP_INFO, POS_APP, appsOf, isPhone, noteApp, openCrm } from '../../lib/switchApp';
import AppOpening from './AppOpening';
import ConfirmModal from '../ConfirmModal';

/** The first page of Inventory this person may open. */
export const firstPage = (user) => firstLandingPath(p => !p || holdsEverything(user) || (user?.permissions ?? []).includes(p));

/** Where somebody who just signed in starts: the page they wanted, "Choose your app", or their first page. Null: only CRM, open that. */
export function startOf(user, wanted) {
  if (wanted && wanted !== '/dashboard') return wanted;
  const apps = appsOf(user);
  if (apps.length === 1 && apps[0] === 'crm') return null;
  return apps.length > 1 ? '/apps' : firstPage(user);
}

/**
 * Opening an app and signing out, the same from the choose page and from "Switch app". Put `dialogs` on the page once.
 *   Inventory  goes to the first page this person may open
 *   CRM        opens signed in (lib/switchApp)
 *   POS        has its own login: said first, then a new tab; on a phone it only says where to open it
 */
export function useAppSwitch() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [opening, setOpening] = useState(null);
  const [ask, setAsk] = useState(null); // 'pos' | 'out'

  // Coming back with the browser's Back button shows this page as it was left: not still "Opening CRM".
  useEffect(() => {
    const back = (e) => { if (e.persisted) setOpening(null); };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  const open = useCallback((app) => {
    if (app === 'pos') { setAsk('pos'); return; }
    if (app === 'crm') { setOpening('crm'); openCrm(user); return; }
    noteApp(user?.id, 'inventory');
    navigate(firstPage(user));
  }, [navigate, user]);

  const phone = isPhone();
  const both = appsOf(user).includes('crm') && appsOf(user).includes('inventory');
  const till = appsOf(user).includes('pos') ? ' A POS till that is open stays open.' : '';
  const dialogs = (
    <>
      {opening && <AppOpening app={opening} />}
      <ConfirmModal isOpen={ask === 'pos'} onClose={() => setAsk(null)} single={phone}
        title={phone ? 'Open POS on the counter' : 'POS opens in a new tab'}
        message={phone ? 'POS works on the counter computer or tablet, not on a phone.' : 'Sign in there with your POS login. Staff at the counter still use their PIN.'}
        confirmText={phone ? 'OK, got it' : 'Open POS'} cancelText="Not now"
        onConfirm={() => { if (!phone) window.open(POS_APP, '_blank', 'noopener'); }} />
      <ConfirmModal isOpen={ask === 'out'} onClose={() => setAsk(null)} title="Sign out?"
        message={both ? `This signs you out of ${APP_INFO.inventory.name} and ${APP_INFO.crm.name} on this device.${till}` : `You will need your email and password to sign in again.${till}`}
        confirmText="Sign out" cancelText="Stay"
        onConfirm={async () => { await logout(); navigate('/login', { replace: true }); }} />
    </>
  );
  return { open, signOut: () => setAsk('out'), dialogs };
}
