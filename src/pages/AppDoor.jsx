import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { CRM_APP, appsOf, askForInventory, keptSecret, noteApp, ownPath } from '../lib/switchApp';
import AppOpening from '../components/apps/AppOpening';
import ConfirmModal from '../components/ConfirmModal';

const COULD_NOT = 'This could not be opened just now. Please check your connection and try again.';

/**
 * /connect: CRM is being opened, and asks whether somebody is signed in here. Yes: a ticket for CRM only, and back to it.
 * No: the sign-in page first, then here again. A refusal ("CRM is not switched on for you") is said, and stays in Inventory.
 */
export function Connect() {
  const { isLoading, isAuthenticated, user, refreshUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [problem, setProblem] = useState('');
  const asked = useRef(false);
  const q = new URLSearchParams(location.search);
  const challenge = q.get('c') ?? '';

  const go = useCallback(async () => {
    setProblem('');
    try {
      const r = await api.post('/auth/ticket', { app: 'crm', challenge });
      noteApp(user?.id, 'crm');
      window.location.replace(`${CRM_APP}/open#t=${r.ticket}`);
    } catch (e) {
      if (e?.authenticated === false || e?.statusCode === 401) { await refreshUser(); asked.current = false; return; }
      setProblem(e?.message || COULD_NOT);
    }
  }, [challenge, refreshUser, user?.id]);

  useEffect(() => {
    if (isLoading || !isAuthenticated || asked.current) return;
    asked.current = true;
    go();
  }, [isLoading, isAuthenticated, go]);

  if (!isLoading && !isAuthenticated) return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  const home = () => navigate(appsOf(user).length > 1 ? '/apps' : '/dashboard', { replace: true });
  return (
    <>
      <AppOpening app="crm" />
      <ConfirmModal isOpen={!!problem} onClose={home} title="CRM could not be opened" message={problem}
        confirmText="Try again" cancelText="Go back" onConfirm={go} />
    </>
  );
}

/**
 * /open: Inventory is being opened from CRM. Without a ticket it asks for one; with one (#t=) it signs this browser in.
 * Always through the other app, also when somebody is signed in here: on a shared counter that may be the person before.
 */
export function Open() {
  const location = useLocation();
  const [problem, setProblem] = useState('');
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const q = new URLSearchParams(location.search);
    const ticket = new URLSearchParams(location.hash.slice(1)).get('t');
    const enter = (next) => window.location.replace(ownPath(next) ?? '/dashboard');
    (async () => {
      if (!ticket) {
        return askForInventory(q.get('next')).catch(() => setProblem(COULD_NOT));
      }
      window.history.replaceState(null, '', '/open');
      const kept = keptSecret();
      try {
        await api.post('/auth/open', { ticket, verifier: kept?.verifier ?? '' });
        // A fresh page: nothing the last person's screens had loaded in this tab stays.
        enter(kept?.next);
      } catch (e) { setProblem(e?.message || COULD_NOT); }
    })();
  }, [location]);

  return (
    <>
      <AppOpening app="inventory" />
      <ConfirmModal isOpen={!!problem} onClose={() => window.location.replace('/login')} title="Inventory could not be opened" message={problem}
        confirmText="Try again" cancelText="Sign in" onConfirm={() => { setProblem(''); return askForInventory(null).catch(() => setProblem(COULD_NOT)); }} />
    </>
  );
}

