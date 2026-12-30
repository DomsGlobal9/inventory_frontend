import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../lib/api';
import { SUPER_ADMIN_APP, askForVisit, keptVisit, noteVisit } from '../lib/supportVisit';
import { keepSplash } from '../lib/splash';
import AppOpening from '../components/apps/AppOpening';
import ConfirmModal from '../components/ConfirmModal';

const COULD_NOT = 'The shop could not be opened just now. Please check your connection and try again.';

/**
 * /support-visit: ScaleEzy support opens a client's shop from Super Admin. Without a ticket this page makes a secret and
 * goes to ask Super Admin, where the person is signed in; with one (#t=) it signs this browser in to that shop.
 */
export default function SupportVisit() {
  const location = useLocation();
  const [problem, setProblem] = useState('');
  const done = useRef(false);
  const shop = new URLSearchParams(location.search).get('shop') ?? '';

  const ask = useCallback(() => {
    setProblem('');
    if (!shop) { setProblem('No shop was chosen. Please open it from Super Admin.'); return; }
    askForVisit(shop).catch(() => setProblem(COULD_NOT));
  }, [shop]);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const ticket = new URLSearchParams(location.hash.slice(1)).get('t');
    if (!ticket) { ask(); return; }
    window.history.replaceState(null, '', location.pathname + location.search);
    api.post('/auth/visit/enter', { ticket, verifier: keptVisit() ?? '' })
      .then(r => { noteVisit(r.data ?? r); keepSplash('inventory'); window.location.replace('/dashboard'); })
      .catch(e => setProblem(e?.message || COULD_NOT));
  }, [location, ask]);

  return (
    <>
      <AppOpening app="inventory" />
      <ConfirmModal isOpen={!!problem} onClose={() => window.location.replace(SUPER_ADMIN_APP)} title="The shop could not be opened" message={problem}
        confirmText="Try again" cancelText="Back to Super Admin" onConfirm={ask} />
    </>
  );
}
