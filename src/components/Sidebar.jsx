import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, ShoppingBag, Box, Users, Settings, Package, Truck, RotateCcw, FileText, LogOut, Moon, Sun, User, Tag, MapPinned, Clapperboard, PanelLeftClose } from 'lucide-react';
import { usePermission } from '../hooks/usePermission';
import { useShippingAccess } from '../hooks/useShippingDesk';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import AppSwitcher from './apps/AppSwitcher';
import { useAppSwitch } from './apps/useAppSwitch';
import BrandLockup from './BrandLockup';
import ShopBrand from './ShopBrand';

// permission: null/undefined means "visible to any authenticated user". Every entry
// below is now gated by the same permission key the matching backend route enforces.
const NAV_ITEMS = [
  // "/" serves the public marketing page, so this has to name the dashboard route itself --
  // otherwise the first item in the sidebar signs the shopkeeper out of their own app, in
  // appearance if not in fact.
  { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, permission: 'dashboard:view' },
  { name: 'Products', path: '/products', icon: Package, permission: 'product:view' },
  // Returns are a tab of Orders (24 Oct): /returns lights up Orders. Someone who may see returns but
  // not orders still gets a Returns entry of their own, or they would have no way in.
  { name: 'Orders', path: '/orders', icon: ShoppingBag, permission: 'sales_order:view', also: ['/returns'] },
  // Parcels, courier prices and the wallet (11 Dec 2026): only a shop on ScaleEzy Logistics, only its shipping people.
  { name: 'Logistics', path: '/logistics', icon: Truck, logistics: true },
  { name: 'Returns', path: '/returns', icon: RotateCcw, permission: 'return:view', unless: 'sales_order:view' },
  { name: 'Inventory', path: '/inventory', icon: Box, permission: 'inventory:view' },
  // Where a piece is kept. Open to a salesperson too, who has no inventory:view.
  { name: 'Shelves', path: '/shelves', icon: MapPinned, permission: 'shelf:view' },
  { name: 'Purchase Orders', path: '/inventory/purchase-orders', icon: FileText, permission: 'purchase_order:view' },
  { name: 'Offers', path: '/offers', icon: Tag, permission: 'offer:view' },
  { name: 'Customers', path: '/customers', icon: Users, permission: 'customer:view' },
  // The pieces from an Instagram reel, behind one link to the online shop (PLAN-reel-links.md).
  { name: 'Reel links', path: '/reel-links', icon: Clapperboard, permission: 'reel_link:view' },
  // The day book lives inside Settings rather than in this list. It is something you open to
  // close off a day, not a place you work from, and the list was already overflowing on a
  // short window -- which is how it and Reports ended up below the fold and undiscoverable.
  { name: 'Settings', path: '/settings', icon: Settings, permission: null },
];

/*
 * Closed to a strip of icons on a computer (30 Nov 2026, owner: "make the sidebar close and open on desktop too";
 * chose "icons only"). Remembered per browser. Phones and tablets keep their slide-out menu: there the closed state
 * does nothing (index.css scopes it to wider screens).
 */
const KEY = 'scaleezy_sidebar_closed';
const readClosed = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

export default function Sidebar({ isOpen }) {
  const location = useLocation();
  const [closed, setClosed] = useState(readClosed);
  const toggle = () => setClosed(c => {
    const next = !c;
    try { localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* private window: just for now */ }
    return next;
  });
  // Closed: a name tag slides out beside the icon under the pointer (owner, 1 Dec: "be creative"). Fixed, so the
  // strip's clipping does not cut it off; the strip has no transform on a computer, so fixed is the window's.
  const [tag, setTag] = useState(null);
  useEffect(() => { if (!closed) setTag(null); }, [closed]);
  const showTag = (name) => (e) => {
    if (!closed) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTag({ name, top: r.top + r.height / 2, left: (e.currentTarget.closest('aside')?.getBoundingClientRect().right ?? r.right) + 10 });
  };

  const { can } = usePermission();
  const { user } = useAuth();
  const { signOut, dialogs } = useAppSwitch();
  const { theme, toggleTheme } = useTheme();

  const ship = useShippingAccess();
  const navItems = NAV_ITEMS
    .filter((item) => (item.logistics ? ship.parcels || ship.wallet : can(item.permission) && !(item.unless && can(item.unless))))
    // Somebody who keeps the accounts goes straight to the wallet: the parcels are not theirs.
    .map((item) => (item.logistics && !ship.parcels ? { ...item, path: '/logistics/wallet' } : item));

  // The longest nav path that the current URL sits under. Exact match first, then a match on
  // a path segment boundary so /reportsomething never counts as being under /reports.
  const under = (p) => location.pathname === p || location.pathname.startsWith(p + '/');
  const matches = navItems.flatMap(i =>
    i.path === '/'
      ? (location.pathname === '/' ? [{ path: i.path, len: 1 }] : [])
      : [i.path, ...(i.also ?? [])].filter(under).map(p => ({ path: i.path, len: p.length }))
  );
  const activePath = matches.reduce((best, m) => (m.len > best.len ? m : best), { path: '', len: 0 }).path;

  // On a short window the nav list is taller than the space it has, so the last few entries
  // sit below the fold behind a 6px scrollbar that is easy to miss entirely -- which meant
  // Reports and Day Book looked as though they did not exist. Two small things fix that:
  // the current page is scrolled into view, and a soft fade marks that the list continues.
  const navRef = useRef(null);
  const [edges, setEdges] = useState({ above: false, below: false });

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    nav.querySelector('.nav-link.active')?.scrollIntoView({ block: 'nearest' });
    const update = () => setEdges({
      above: nav.scrollTop > 4,
      below: nav.scrollHeight - nav.scrollTop - nav.clientHeight > 4
    });
    update();
    nav.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(nav);
    return () => { nav.removeEventListener('scroll', update); ro.disconnect(); };
  }, [activePath, navItems.length]);

  const FADE = '28px';
  const navMask = edges.above || edges.below
    ? `linear-gradient(to bottom, ${edges.above ? 'transparent, #000 ' + FADE : '#000'}, ${edges.below ? '#000 calc(100% - ' + FADE + '), transparent' : '#000'})`
    : undefined;

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''} ${closed ? 'closed' : ''}`} data-sidebar-closed={closed ? 'true' : 'false'}>
      {/* Brand, and the button that closes / opens the menu on a computer */}
      <div className="sidebar-head">
        {/* Our logo and the shop's own, taking turns. */}
        <Link to="/dashboard" aria-label="Scaleezy Inventory, go to dashboard" className="sidebar-brand" style={{ textDecoration: 'none', display: 'block', transition: 'opacity 0.2s' }} onMouseOver={(e) => e.currentTarget.style.opacity = '0.85'} onMouseOut={(e) => e.currentTarget.style.opacity = '1'}>
          <ShopBrand className="in-sidebar"><BrandLockup width={168} /></ShopBrand>
        </Link>
        {/* Open: "close the menu". Closed: the same icon turned round, "open the menu" (no badge, owner 1 Dec). */}
        <button type="button" className="sidebar-toggle" onClick={toggle} aria-expanded={!closed}
          aria-label={closed ? 'Open the menu' : 'Close the menu'} title={closed ? 'Open the menu' : 'Close the menu'}>
          <PanelLeftClose size={18} className="sidebar-toggle-icon" aria-hidden="true" />
        </button>
      </div>

      {/* Which ScaleEzy app this is, and the way to the others (only for people who have others). */}
      <AppSwitcher where="side" closed={closed} onTag={(name) => (name ? showTag(name) : setTag(null))} />
      <AppSwitcher where="menu" />

      {/* Navigation */}
      {/* minHeight: 0 overrides the flex-item default of min-height: auto, which
          otherwise refuses to let this shrink below its content's natural height --
          without it, on a short viewport this pushes the footer chip below down past
          the last nav items instead of scrolling internally, crowding the two together. */}
      <nav ref={navRef} data-tour="sidebar" aria-label="Main menu" style={{
        flex: 1, minHeight: 0, padding: '24px 0', display: 'flex', flexDirection: 'column',
        gap: '8px', overflowY: 'auto',
        // Fades whichever end has more beyond it, rather than cutting off flat, so a clipped
        // list reads as "there is more this way" instead of "this is the end". Both ends
        // matter: scrolled down to reach Reports, Dashboard is hidden above just as silently.
        maskImage: navMask
      }}>
        {navItems.map((item, i) => {
          const Icon = item.icon;
          // Only the most specific match lights up. A plain startsWith would highlight
          // "Reports" as well as "Day Book" while sitting on /reports/daybook, since one
          // path is a prefix of the other.
          const isActive = item.path === activePath;

          return (
            <NavLink
              key={item.name}
              // `end` stops react-router adding its own "active" class on a prefix match.
              // Without it both "Inventory" and "Purchase Orders" light up on /inventory/purchase-orders,
              // and both "Reports" and "Day Book" on /reports/daybook, whatever this
              // component decides. Which single item is lit is settled by activePath above.
              end
              to={item.path}
              className={`nav-link ${isActive ? 'active' : ''}`}
              // Closed to icons: the name slides out on hover (the tag below), and is read out.
              aria-label={closed ? item.name : undefined}
              // The names leave and come back one after another, top first.
              style={{ '--i': i }}
              onMouseEnter={showTag(item.name)} onMouseLeave={() => setTag(null)}
              onFocus={showTag(item.name)} onBlur={() => setTag(null)}
            >
              <Icon size={20} style={{ flexShrink: 0 }} />
              <span className="nav-text">{item.name}</span>
            </NavLink>
          );
        })}
      </nav>
      {closed && tag && (
        <span className="sidebar-tag" role="tooltip" style={{ top: tag.top, left: tag.left }} key={tag.name}>{tag.name}</span>
      )}

      {/* Footer / User short info */}
      <div data-tour="account" className="sidebar-account" style={{ padding: '16px', borderTop: '1px solid var(--border-light)', flexShrink: 0 }}>
        <div className="sidebar-account-card" title={closed ? `${user?.name || 'User'}${user?.email ? ` · ${user.email}` : ''}` : undefined} style={{ 
          display: 'flex', alignItems: 'center', gap: '10px', 
          padding: '8px', borderRadius: '12px',
          backgroundColor: 'var(--bg-card)', 
          border: '1px solid var(--border-light)',
          transition: 'all 0.2s'
        }}>
           <div style={{
              width: '36px', height: '36px', borderRadius: '50%', flexShrink: 0,
              backgroundColor: 'var(--primary-color)', display: 'flex',
              alignItems: 'center', justifyContent: 'center', color: 'var(--bg-dark)'
           }}>
             <User size={18} />
           </div>
           
           <div className="sidebar-account-text" style={{ flex: 1, overflow: 'hidden' }}>
             <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
               {user?.name || 'User'}
             </div>
             <div style={{ fontSize: '12px', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
               {user?.email || ''}
             </div>
           </div>

           {/* Small phones only: the top bar has no room for it there. */}
           <button type="button" className="btn-icon sidebar-theme" onClick={toggleTheme} aria-label="Light or dark theme" title="Light or dark theme">
             {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
           </button>
           <button
             onClick={signOut}
             title="Sign out"
             aria-label="Sign out"
             style={{
               width: '32px', height: '32px', borderRadius: '8px', border: 'none',
               display: 'flex', alignItems: 'center', justifyContent: 'center',
               background: 'transparent', cursor: 'pointer', color: 'var(--text-secondary)',
               flexShrink: 0, transition: 'all 0.2s'
             }}
             onMouseOver={(e) => {
               e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.1)';
               e.currentTarget.style.color = '#ef4444';
             }}
             onMouseOut={(e) => {
               e.currentTarget.style.backgroundColor = 'transparent';
               e.currentTarget.style.color = 'var(--text-secondary)';
             }}
           >
             <LogOut size={16} />
           </button>
        </div>
      </div>
      {dialogs}
    </aside>
  );
}
