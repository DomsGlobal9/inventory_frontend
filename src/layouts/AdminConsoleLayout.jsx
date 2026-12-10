import React, { useState, Suspense } from 'react';
import PageLoading from '../components/common/PageLoading';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Building2, Users, Rocket, HeartPulse, ScrollText, Bug, LifeBuoy, LogOut, ShieldCheck, Sun, Moon, Inbox, Menu, X, BadgePercent, Link2, MessageCircle, Receipt, Gauge } from 'lucide-react';
import { usePlatformAdmin } from '../context/PlatformAdminContext';
import { useTheme } from '../contexts/ThemeContext';
import { useAdminTryOnFailures } from '../hooks/admin/useAdminConsole';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

const NAV_ITEMS = [
  { name: 'Clients', path: '/platformconsole/clients', icon: Building2 },
  { name: 'Users', path: '/platformconsole/users', icon: Users },
  { name: 'Leads', path: '/platformconsole/leads', icon: Inbox },
  { name: 'Onboarding', path: '/platformconsole/onboarding', icon: Rocket },
  { name: 'Inventory Health', path: '/platformconsole/health', icon: HeartPulse },
  { name: 'Offers & Shopify', path: '/platformconsole/offers-health', icon: BadgePercent },
  { name: 'Till link', path: '/platformconsole/till-health', icon: Receipt },
  { name: 'Errors', path: '/platformconsole/errors', icon: Bug },
  { name: 'Support', path: '/platformconsole/support', icon: LifeBuoy },
  { name: 'Photo limits', path: '/platformconsole/photo-limits', icon: Gauge },
  { name: 'Short Links', path: '/platformconsole/short-links', icon: Link2 },
  { name: 'WhatsApp', path: '/platformconsole/whatsapp', icon: MessageCircle },
  { name: 'Audit Log', path: '/platformconsole/audit-log', icon: ScrollText },
  // Last, and on its own: this is the only screen that changes who can reach the console.
  { name: 'Platform Admins', path: '/platformconsole/platform-admins', icon: ShieldCheck },
];

export default function AdminConsoleLayout() {
  const { admin, logout } = usePlatformAdmin();
  const navigate = useNavigate();
  // Use the app-wide ThemeContext rather than poking data-theme directly. The old local
  // state wrote the attribute by hand and never touched localStorage, so the console's
  // theme reset on every refresh -- and because ThemeContext's own state was left stale,
  // the client app's toggle then appeared dead on its first click.
  const { theme, toggleTheme } = useTheme();

  // The console had no mobile layout at all: a 260px sidebar that could not shrink, inside a
  // 100vw row. On a 375px phone that left 115px for the page, and there was no way to put the
  // sidebar away. Below 900px it becomes a drawer.
  const [navOpen, setNavOpen] = useState(false);

  // An outage (a spending cap, the photo studio down) is only useful if someone notices it, so it
  // shows on the menu from any console page, not only on the Errors page.
  const outage = useAdminTryOnFailures({ days: 1, limit: 1 }).data?.outage;
  const { data: joinCount } = useQuery({
    queryKey: ['admin', 'boutique-join-requests', 'count'],
    queryFn: async () => (await api.get('/admin/boutique-join-requests/count')).data,
    refetchInterval: 60_000, retry: false
  });
  const waitingToJoin = joinCount?.waiting ?? 0;

  const handleLogout = async () => {
    await logout();
    navigate('/platformconsole/login', { replace: true });
  };

  return (
    <div className="console-shell" style={{ display: 'flex', height: '100vh', width: '100%', backgroundColor: 'var(--bg-dark)', color: 'var(--text-primary)', fontFamily: 'Inter, -apple-system, sans-serif' }}>
      <style>{`
        .console-menu { display: none; }
        .console-scrim { display: none; }
        @media (max-width: 900px) {
          .console-menu {
            display: inline-flex; align-items: center; justify-content: center;
            position: fixed; top: 12px; left: 12px; z-index: 1002;
            width: 44px; height: 44px; border-radius: 10px;
            background: var(--bg-card); border: 1px solid var(--border-light);
            color: var(--text-primary); cursor: pointer;
          }
          .console-aside {
            position: fixed; top: 0; bottom: 0; left: 0; z-index: 1001;
            transform: translateX(-100%);
            transition: transform 0.25s ease;
            padding-left: env(safe-area-inset-left);
          }
          /* The shadow only when open: closed, it showed as a grey band down the screen's left edge. */
          .console-aside.open { transform: translateX(0); box-shadow: 2px 0 16px rgba(0,0,0,0.28); }
          /* The menu scrolls, so Sign Out at its foot can always be reached. dvh: the phone's own bars do
             not hide the bottom of it. */
          .console-shell { height: 100dvh !important; }
          .console-aside nav { overflow-y: auto; min-height: 0; overscroll-behavior: contain; }
          .console-scrim {
            display: block; position: fixed; inset: 0; z-index: 1000;
            background: rgba(0,0,0,0.5); backdrop-filter: blur(2px);
          }
          .console-main {
            padding: 68px max(16px, env(safe-area-inset-right)) calc(84px + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)) !important;
          }
        }
        /* Tables whose buttons matter become cards on a phone: Password was cut off by the box around the
           team table, with nothing to scroll it into view (5 Nov, owner). */
        @media (max-width: 720px) {
          .console-cards, .console-cards tbody, .console-cards tr, .console-cards td { display: block; width: 100%; }
          .console-cards thead { display: none; }
          .console-cards tr { padding: 12px 0; }
          .console-cards td { padding: 6px 16px !important; text-align: left !important; max-width: none !important; overflow-wrap: anywhere; white-space: normal !important; }
          .console-cards td button { min-height: 44px; }
          .console-cards td:empty { display: none; }
          .console-two { grid-template-columns: minmax(0, 1fr) !important; }
          .console-row { flex-wrap: wrap; gap: 12px !important; }
          .console-row > * { min-width: 0 !important; flex: 1 1 100% !important; width: auto !important; text-align: left !important; }
          .console-row button { flex: 1 1 0; justify-content: center; min-height: 44px; }
        }
        @media (prefers-reduced-motion: reduce) { .console-aside { transition: none; } }
      `}</style>

      <button
        className="console-menu"
        onClick={() => setNavOpen(o => !o)}
        aria-label={navOpen ? 'Close menu' : 'Open menu'}
      >
        {navOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {navOpen && <div className="console-scrim" onClick={() => setNavOpen(false)} />}

      <aside className={`console-aside${navOpen ? ' open' : ''}`} style={{ width: '260px', flexShrink: 0, borderRight: '1px solid var(--border-light)', backgroundColor: 'var(--bg-card)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ height: '72px', display: 'flex', alignItems: 'center', gap: '10px', padding: '0 24px', borderBottom: '1px solid var(--border-light)' }}>
          <ShieldCheck size={22} color="var(--accent-gold)" />
          <span style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text-primary)' }}>Platform Console</span>
        </div>

        <nav style={{ flex: 1, padding: '16px 12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const alarm = item.name === 'Errors' && outage;
            // Boutique clients waiting to join (16 Nov): counted beside Clients, so a request is seen from any page.
            const joinWaiting = item.name === 'Clients' ? waitingToJoin : 0;
            return (
              <NavLink
                key={item.path}
                to={alarm ? `${item.path}?tab=tryon` : item.path}
                onClick={() => setNavOpen(false)}
                style={({ isActive }) => ({
                  display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', borderRadius: '8px',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                  backgroundColor: isActive ? 'var(--bg-hover)' : 'transparent',
                  textDecoration: 'none', fontSize: '14px', fontWeight: isActive ? 600 : 500
                })}
              >
                <Icon size={18} />
                {item.name}
                {joinWaiting > 0 && (
                  <span title={`${joinWaiting} waiting to join`} aria-label={`${joinWaiting} boutique client${joinWaiting === 1 ? '' : 's'} waiting to join`}
                    style={{ marginLeft: 'auto', minWidth: '20px', padding: '1px 6px', borderRadius: '10px', background: 'var(--accent-gold)', color: '#1a1a1a', fontSize: '11px', fontWeight: 700, textAlign: 'center' }}>
                    {joinWaiting}
                  </span>
                )}
                {alarm && (
                  <span title={`${outage.failures} try-on failures in the last hour`} aria-label={`${outage.failures} try-on failures in the last hour`}
                    style={{ marginLeft: 'auto', minWidth: '20px', padding: '1px 6px', borderRadius: '10px', background: 'var(--accent-danger)', color: '#fff', fontSize: '11px', fontWeight: 700, textAlign: 'center' }}>
                    {outage.failures}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div style={{ padding: '16px', borderTop: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '13px', color: 'var(--text-primary)', marginBottom: '2px', fontWeight: 500 }}>{admin?.name}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{admin?.email}</div>
          </div>
          
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={toggleTheme}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '40px', padding: '8px', background: 'transparent', border: '1px solid var(--border-light)', borderRadius: '8px', color: 'var(--text-secondary)', cursor: 'pointer' }}
              onMouseOver={(e) => { e.currentTarget.style.backgroundColor = 'var(--bg-hover)'; e.currentTarget.style.color = 'var(--text-primary)'; }}
              onMouseOut={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
              title="Toggle Theme"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              onClick={handleLogout}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, gap: '8px', padding: '8px 12px', background: 'transparent', border: '1px solid var(--border-light)', borderRadius: '8px', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '13px' }}
              onMouseOver={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.1)'; e.currentTarget.style.color = 'var(--accent-danger)'; e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.2)'; }}
              onMouseOut={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.borderColor = 'var(--border-light)'; }}
            >
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </div>
      </aside>

      <main className="console-main" style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: '32px 40px', backgroundColor: 'var(--bg-dark)' }}>
        <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
      </main>
    </div>
  );
}
