import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { CRM_APP, appsOf, askForInventory, forgetCrm, joinedByTicket, joinedCrm, keptSecret, noteApp, openCrm, ownPath, whoIs } from '../lib/switchApp';
import { keepSplash } from '../lib/splash';
import AppOpening from '../components/apps/AppOpening';
import ConfirmModal from '../components/ConfirmModal';
import ChooseApp from './ChooseApp';
import { startOf } from '../components/apps/useAppSwitch';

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
      joinedCrm(user?.id);
      window.location.replace(`${CRM_APP}/open#t=${r.ticket}`);
    } catch (e) {
      if (e?.authenticated === false || e?.statusCode === 401) { await refreshUser(); asked.current = false; return; }
      setProblem(e?.message || COULD_NOT);
    }
  }, [challenge, refreshUser, user?.id]);

  useEffect(() => {
    // Not waiting for the sign-in check: the server answers both questions at once, and a 401 leads to the sign-in page.
    if (!isAuthenticated || asked.current) return;
    asked.current = true;
    go();
  }, [isAuthenticated, go]);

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
 * Through the other app also when somebody is signed in here: on a shared counter that may be the person before. Only when
 * CRM says who is asking (soft, who) and it is the very person signed in here does it open straight away.
 */
export function Open() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isLoading, isAuthenticated, user } = useAuth();
  const [problem, setProblem] = useState('');
  const done = useRef(false);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const ticket = new URLSearchParams(location.hash.slice(1)).get('t');
    const who = q.get('soft') === '1' && !ticket ? q.get('who') : null;
    if (done.current || (who && isLoading)) return;
    done.current = true;
    const enter = (next) => { keepSplash('inventory'); window.location.replace(ownPath(next) ?? '/dashboard'); };
    (async () => {
      if (!ticket) {
        if (who && isAuthenticated && who === await whoIs(user).catch(() => null)) { navigate(ownPath(q.get('next')) ?? '/dashboard', { replace: true }); return undefined; }
        return askForInventory(q.get('next')).catch(() => setProblem(COULD_NOT));
      }
      window.history.replaceState(null, '', '/open');
      const kept = keptSecret();
      try {
        await api.post('/auth/open', { ticket, verifier: kept?.verifier ?? '' });
        joinedByTicket();
        // A fresh page: nothing the last person's screens had loaded in this tab stays.
        enter(kept?.next);
      } catch (e) { setProblem(e?.message || COULD_NOT); }
    })();
  }, [location, isLoading, isAuthenticated, user, navigate]);

  return (
    <>
      <AppOpening app="inventory" />
      <ConfirmModal isOpen={!!problem} onClose={() => window.location.replace('/login')} title="Inventory could not be opened" message={problem}
        confirmText="Try again" cancelText="Sign in" onConfirm={() => { setProblem(''); return askForInventory(null).catch(() => setProblem(COULD_NOT)); }} />
    </>
  );
}

/** /apps: "Choose your app", or somebody who just signed in on the website (from=website) and is taken to where they start. */
export function Apps() {
  const { search } = useLocation();
  return new URLSearchParams(search).get('from') === 'website' ? <FromWebsite /> : <ChooseApp />;
}

/**
 * Signed in on www.scaleezy.com (lib/loginPage). One still screen until the session is known, then the page they wanted, the
 * chooser, CRM, or their first page. from=website leaves the address with it, so signing out later goes to the website again.
 * Nobody signed in after all: our own sign-in page, which says why, and never back to the website.
 */
function FromWebsite() {
  const { isLoading, isAuthenticated, user } = useAuth();
  const { search } = useLocation();
  const navigate = useNavigate();
  const [toCrm, setToCrm] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    if (isLoading || done.current) return;
    done.current = true;
    const next = ownPath(new URLSearchParams(search).get('next'));
    if (!isAuthenticated) {
      navigate(`/login?${new URLSearchParams({ from: 'website', ...(next && { next }) })}`, { replace: true });
      return;
    }
    forgetCrm(); // CRM may still have the person before: it asks again
    const start = startOf(user, next);
    if (start) navigate(start, { replace: true });
    else { setToCrm(true); openCrm(user, { replace: true }); }
  }, [isLoading, isAuthenticated, user, search, navigate]);

  return toCrm ? <AppOpening app="crm" /> : null;
}
