import React, { useEffect, useRef } from 'react';
import { Link, Navigate } from 'react-router-dom';
import PageLoader from '../components/PageLoader';
import { ArrowRight, LogOut, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { APP_INFO, appsOf, isPhone, lastApp } from '../lib/switchApp';
import AppScene from '../components/apps/AppScene';
import Arrived from '../components/apps/Arrived';
import ShopBrand from '../components/ShopBrand';
import { useAppSwitch } from '../components/apps/useAppSwitch';

/**
 * "Choose your app" (23 Dec 2026, PLAN-one-login.md): after signing in, for a person with two or more ScaleEzy apps. The
 * one they opened last is big and first. Also what a shop without Inventory sees in place of Inventory's screens, with
 * Team members, the one place its people are kept.
 *
 * Each device has its own layout (components/apps/apps.css, .pka-page): panels side by side on a computer, the last one across the top
 * with the rest below it on an upright tablet, and full-width bands that fill the screen on a phone.
 */
export default function ChooseApp() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { open, signOut, dialogs } = useAppSwitch();
  const apps = appsOf(user);
  const noInventory = Array.isArray(user?.modules) && !user.modules.includes('inventory');
  const last = apps.length > 1 && apps.includes(lastApp(user?.id)) ? lastApp(user?.id) : null;
  const order = last ? [last, ...apps.filter(a => a !== last)] : apps;
  const boutique = noInventory && (user?.modules ?? []).includes('boutique');
  const first = String(user?.name ?? '').trim().split(/\s+/)[0];
  const lineOf = (a) => (a === 'pos' && isPhone() ? 'Open it on the counter computer or tablet' : APP_INFO[a].line);

  // Read out first; the next Tab is the first app, not the links above it.
  const title = useRef(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);

  if (isLoading && !isAuthenticated) return <PageLoader fullScreen />;
  if (!isAuthenticated) return <>{dialogs}<Navigate to="/login" replace /></>;
  if (apps.length === 1 && apps[0] === 'inventory') return <Navigate to="/dashboard" replace />;

  return (
    <div className="pka-page" data-testid={noInventory ? 'no-inventory-home' : 'choose-app'}>
      <Arrived />
      <header className="pka-head">
        <ShopBrand className="in-chooser">
          <span className="auth-logo pka-logo">
            <img src="/scaleezy-logo.png" alt="Scaleezy" className="logo-on-light" />
            <img src="/scaleezy-logo-dark.png" alt="Scaleezy" className="logo-on-dark" />
          </span>
        </ShopBrand>
        <div className={`pka-head-links${noInventory ? ' pka-two' : ''}`}>
          {noInventory && <Link className="pka-quiet" to="/settings?section=USERS" title="Team members"><Users size={18} aria-hidden="true" /><span>Team members</span></Link>}
          <button type="button" className="pka-quiet" onClick={signOut} title="Sign out"><LogOut size={18} aria-hidden="true" /><span>Sign out</span></button>
        </div>
      </header>
      <main className="pka-main">
        <div className="pka-say">
          <h1 ref={title} tabIndex={-1}>{first ? `Hello ${first}` : 'Hello'}{apps.length > 1 ? ', choose your app' : ''}</h1>
          {user?.shopName && <p>{user.shopName}</p>}
        </div>
        {apps.length ? (
          <ul className={`pka-apps pka-n${order.length}${last ? ' pka-has-last' : ''}`}>
            {order.map((a, i) => (
              <li key={a} style={{ '--i': i }}>
                <button type="button" className={`pka-panel pka-${a}`} onClick={() => open(a)} data-testid={`app-${a}`}>
                  <AppScene app={a} large />
                  <span className="pka-words">
                    {a === last && <small>You used this last time</small>}
                    <b>{APP_INFO[a].name}</b>
                    <span>{lineOf(a)}</span>
                  </span>
                  <ArrowRight className="pka-go" size={24} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pka-none">{boutique ? 'Your shop uses the Boutique app. Open it as you always do.' : 'No ScaleEzy app is switched on for you yet. Please ask your shop owner, or ScaleEzy support.'}</p>
        )}
        {boutique && apps.length > 0 && <p className="pka-none">Your Boutique app also runs on ScaleEzy. Open it as you always do.</p>}
      </main>
      {dialogs}
    </div>
  );
}
