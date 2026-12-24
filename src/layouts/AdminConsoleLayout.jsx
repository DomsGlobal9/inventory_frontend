import React, { Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bug, Gauge, HeartPulse, Inbox, LifeBuoy, Link2, Menu, MessageCircle, Plus, ScrollText, ShieldCheck, Store, Users } from 'lucide-react';
import PageLoading from '../components/common/PageLoading';
import { usePlatformAdmin } from '../context/PlatformAdminContext';
import { useTheme } from '../contexts/ThemeContext';
import { useAdminLeads, useAdminSupportTickets, useAdminTryOnFailures } from '../hooks/admin/useAdminConsole';
import { useConsoleLive } from '../hooks/useLiveUpdates';
import { api } from '../lib/api';
import '../components/admin/console.css';

/**
 * The Platform Console's frame (redesigned 23 Dec 2026): a grouped side bar on a computer; on a phone a green title bar
 * (drawn by each page), five buttons at the bottom, and a More page with everything else.
 */
const BASE = '/platformconsole';
export const CONSOLE_NAV = [
  ['Shops', [
    { path: 'clients', name: 'Clients', icon: Store },
    { path: 'leads', name: 'Leads', icon: Inbox },
    { path: 'onboarding', name: 'Add a client', icon: Plus },
    { path: 'users', name: 'Users', icon: Users }
  ]],
  ['Watch', [
    { path: 'health', name: 'Shop health', icon: HeartPulse },
    { path: 'errors', name: 'Errors', icon: Bug },
    { path: 'whatsapp', name: 'WhatsApp', icon: MessageCircle },
    { path: 'support', name: 'Support', icon: LifeBuoy }
  ]],
  ['Set', [
    { path: 'photo-limits', name: 'Photo limits', icon: Gauge },
    { path: 'short-links', name: 'Short links', icon: Link2 },
    // Who can reach the console at all, and what everybody did: last, together.
    { path: 'platform-admins', name: 'Platform admins', icon: ShieldCheck },
    { path: 'audit-log', name: 'Audit log', icon: ScrollText }
  ]]
];
const BOTTOM = [
  { path: 'clients', name: 'Clients', icon: Store }, { path: 'leads', name: 'Leads', icon: Inbox },
  { path: 'health', name: 'Health', icon: HeartPulse }, { path: 'errors', name: 'Errors', icon: Bug }, { path: 'more', name: 'More', icon: Menu }
];

/** What is waiting for somebody, by page: { count, says }. Seen from any page, so nothing waits for a visit. */
export function useConsoleCounts() {
  const outage = useAdminTryOnFailures({ days: 1, limit: 1 }).data?.outage;
  const leads = useAdminLeads().data?.meta?.countsByStatus?.NEW ?? 0;
  const tickets = (useAdminSupportTickets().data ?? []).filter(t => t.status === 'OPEN').length;
  const waiting = useQuery({
    queryKey: ['admin', 'boutique-join-requests', 'count'],
    queryFn: async () => (await api.get('/admin/boutique-join-requests/count')).data,
    refetchInterval: 60_000, retry: false
  }).data?.waiting ?? 0;
  return {
    clients: waiting && { count: waiting, says: `${waiting} boutique client${waiting === 1 ? '' : 's'} waiting to join` },
    leads: leads && { count: leads, says: `${leads} new lead${leads === 1 ? '' : 's'}` },
    support: tickets && { count: tickets, says: `${tickets} open ticket${tickets === 1 ? '' : 's'}` },
    errors: outage && { count: outage.failures, says: `${outage.failures} try-on failures in the last hour`, to: 'errors?tab=tryon' }
  };
}
const Count = ({ of }) => (of ? <span className="cx-n" title={of.says} aria-label={of.says}>{of.count}</span> : null);

/** Dark mode and Sign out: at the foot of the side bar, and on the phone's More page. */
export function useConsoleActions() {
  const { logout } = usePlatformAdmin();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  return {
    theme, toggleTheme,
    signOut: async () => { await logout(); navigate(`${BASE}/login`, { replace: true }); }
  };
}

export default function AdminConsoleLayout() {
  useConsoleLive();
  const { admin } = usePlatformAdmin();
  const { theme, toggleTheme, signOut } = useConsoleActions();
  const counts = useConsoleCounts();
  const { pathname } = useLocation();
  const main = useRef(null);
  // The Console's colours, for the page and for every pop-up drawn into <body>.
  useLayoutEffect(() => { document.body.classList.add('cx-body'); return () => document.body.classList.remove('cx-body'); }, []);
  useEffect(() => { main.current?.scrollTo(0, 0); }, [pathname]);
  const to = (i) => `${BASE}/${counts[i.path]?.to ?? i.path}`;
  // On a phone, a page that is not one of the four opens from More, so More is the one lit.
  const inBottom = BOTTOM.slice(0, 4).some(i => pathname.startsWith(`${BASE}/${i.path}`));

  return (
    <div className="cx console-shell">
      <aside className="cx-side">
        <div className="cx-logo">scale<i>ezy</i> Console</div>
        <nav aria-label="Console">
          {CONSOLE_NAV.map(([group, items]) => (
            <div key={group}>
              <div className="cx-grp">{group}</div>
              {items.map(i => (
                <NavLink key={i.path} to={to(i)} className={({ isActive }) => `cx-nav${isActive ? ' on' : ''}`}>
                  <i.icon size={18} aria-hidden="true" />{i.name}<Count of={counts[i.path]} />
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="cx-foot">
          {admin?.name}<br />{admin?.email}
          <div><button type="button" onClick={toggleTheme}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button><button type="button" onClick={signOut}>Sign out</button></div>
        </div>
      </aside>

      <main className="cx-main console-main" ref={main}>
        <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
      </main>

      <nav className="cx-bot" aria-label="Console pages">
        {BOTTOM.map(i => (
          <NavLink key={i.path} to={to(i)} className={({ isActive }) => (isActive || (i.path === 'more' && !inBottom) ? 'on' : '')}>
            <i.icon size={21} aria-hidden="true" />{i.name}
            <Count of={i.path === 'more' ? counts.support : counts[i.path]} />
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
