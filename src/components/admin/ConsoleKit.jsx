import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CircleHelp, Search as SearchIcon, Copy, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import BottomSheet from '../common/BottomSheet';
import { useAdminClients, useAdminOffersHealth, useAdminTillHealth } from '../../hooks/admin/useAdminConsole';
import './console.css';

/**
 * The pieces every Platform Console page is made of (23 Dec 2026, owner: "redesign best", "not clumsy").
 * One page title, one kind of list, one kind of box. Styles: console.css, the .cx- rules.
 */

/** A page: its title (the green bar on a phone), a button if it has one, and "?" for what the page is about. */
export function ConsolePage({ title, action, guide, onBack, children }) {
  const [help, setHelp] = useState(false);
  return (
    <div className="cx-page">
      <div className="cx-top">
        <header className="cx-head">
          {onBack && <button type="button" className="cx-ib cx-back" onClick={onBack} aria-label="Back"><ArrowLeft size={21} /></button>}
          <h1>{title}</h1>
          {guide && <button type="button" className="cx-ib cx-guide" onClick={() => setHelp(true)} aria-label={`About ${title}`}><CircleHelp size={20} /></button>}
        </header>
        {action && <div className="cx-act">{action}</div>}
      </div>
      {children}
      {help && <BottomSheet title={`About ${title}`} onClose={() => setHelp(false)}>{guide}</BottomSheet>}
    </div>
  );
}

export function Search({ value, onChange, label }) {
  return <label className="cx-search"><SearchIcon size={18} aria-hidden="true" /><input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={label} aria-label={label} /></label>;
}

/** Filters: [{ id, label, count }]. A count of undefined shows no number. */
export function Chips({ items, value, onChange, label = 'Show', disabled }) {
  return (
    <div className="cx-chips" role="group" aria-label={label}>
      {items.map(i => (
        <button key={i.id} type="button" className={`cx-chip${value === i.id ? ' on' : ''}`} aria-pressed={value === i.id} disabled={disabled} onClick={() => onChange(i.id)}>
          {i.label}{i.count !== undefined && <> <b>{i.count}</b></>}
        </button>
      ))}
    </div>
  );
}

export function Tabs({ items, value, onChange, label }) {
  const strip = useRef(null);
  // On a phone the strip slides: keep the chosen tab in sight.
  useEffect(() => { const el = strip.current, on = el?.querySelector('.on'); if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }, [value]);
  return (
    <div ref={strip} className="cx-tabs" role="tablist" aria-label={label}>
      {items.map(i => <button key={i.id} type="button" role="tab" aria-selected={value === i.id} className={`cx-tab${value === i.id ? ' on' : ''}`} onClick={() => onChange(i.id)}>{i.label}</button>)}
    </div>
  );
}

export const Tag = ({ tone = '', children }) => <span className={`cx-tag ${tone}`}>{children}</span>;
export const Waiting = ({ rows = 6 }) => <div className="cx-wait" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <i key={i} />)}</div>;
export const Empty = ({ children }) => <div className="cx-list"><div className="cx-empty">{children}</div></div>;
export function Switch({ on, label, disabled, onClick }) {
  return <button type="button" role="switch" aria-checked={!!on} aria-label={label} disabled={disabled} onClick={onClick} className={`cx-sw${on ? ' on' : ''}`} />;
}

/** The first few rows and a button for the rest, so a page is never thousands of pixels long. */
export function useShowMore(rows, step = 25, resetOn = '') {
  const [state, setState] = useState({ key: resetOn, n: step });
  const n = state.key === resetOn ? state.n : step;
  const left = Math.max(0, rows.length - n);
  const more = rows.length > step && (
    <div className="cx-more">
      {left > 0 && <button type="button" className="btn-secondary" onClick={() => setState({ key: resetOn, n: n + step })}>Show {Math.min(step, left)} more</button>}
      <span>{Math.min(n, rows.length)} of {rows.length}</span>
    </div>
  );
  return [rows.slice(0, n), more];
}

export function CopyButton({ text, children = 'Copy', className = 'btn-secondary' }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={className} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); }
      catch { toast.error('Could not copy. Select the text and copy it by hand.'); }
    }}>{done ? <Check size={16} /> : <Copy size={16} />} {done ? 'Copied' : children}</button>
  );
}

/* ── Dates, said the way a person says them ── */
const dayOf = (d) => new Date(d).setHours(0, 0, 0, 0);
export function dayName(at) {
  const days = Math.round((dayOf(Date.now()) - dayOf(at)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const d = new Date(at);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
export const clock = (at) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
export const when = (at) => (at ? `${dayName(at)}, ${clock(at)}` : 'Never');
/** Short enough for a column: "3 min ago", "Today, 10:40 am", "Yesterday", "19 Dec", "Never". */
export function ago(at) {
  if (!at) return 'Never';
  const mins = Math.round((Date.now() - new Date(at).getTime()) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const day = dayName(at);
  return day === 'Today' ? `Today, ${clock(at)}` : day;
}

const ROLE = { SUPER_ADMIN: 'Owner' };
export const roleName = (r) => ROLE[r] ?? (r.charAt(0) + r.slice(1).toLowerCase()).replace(/_/g, ' ');
export const rolesOf = (u) => (u.roles ?? []).map(r => roleName(r.role.name)).join(', ') || 'No role';

/** Shop names by id, for the pages whose own answer carries only the id. */
export function useShopNames() {
  const { data } = useAdminClients();
  return useMemo(() => {
    const names = new Map((data ?? []).map(c => [c.clientId, c.shopName]));
    return (id) => (id ? names.get(id) || id : 'No shop');
  }, [data]);
}

/** What needs ScaleEzy's help at each shop, in words: bills stuck or refused, offers and Shopify. Map of id to sentences. */
export function useShopProblems() {
  const tills = useAdminTillHealth().data?.clients;
  const offers = useAdminOffersHealth().data?.clients;
  return useMemo(() => {
    const out = new Map();
    const add = (id, tab, text) => { if (!out.has(id)) out.set(id, []); out.get(id).push({ tab, text }); };
    for (const c of tills ?? []) {
      if (c.stuck > 0) add(c.clientId, 'tills', `${c.stuck} ${c.stuck === 1 ? 'bill is' : 'bills are'} stuck on the way from the till`);
      if (c.refused7d > 0) add(c.clientId, 'tills', `${c.refused7d} ${c.refused7d === 1 ? 'bill was' : 'bills were'} refused in the last 7 days`);
    }
    for (const c of offers ?? []) for (const a of c.attention) add(c.clientId, 'offers', a);
    return out;
  }, [tills, offers]);
}
