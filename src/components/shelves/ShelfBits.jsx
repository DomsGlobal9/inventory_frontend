import React, { forwardRef, useEffect, useRef, useState } from 'react';
import { isMeasured, fromBase, toBase, factorOf, unitOf, formatQty } from '../../lib/units';
import { NavLink, useLocation } from 'react-router-dom';
import { ScanLine, Loader2, X, Minus, Plus, ChevronDown, MapPin, Search, PackagePlus, ArrowRightLeft, TriangleAlert, Settings2, ClipboardList, ClipboardCheck, Boxes, Map as MapIcon, Camera, Store } from 'lucide-react';
import BarcodeScanner, { scanningSupported } from '../BarcodeScanner';
import { usePermission } from '../../hooks/usePermission';
import { useLocationContext } from '../../contexts/LocationContext';
import { useShelfIssues } from '../../hooks/useShelves';
import PageHelp from '../common/PageHelp';

/**
 * The pieces every shelves screen shares: the header with its tabs, the scan box, the address chip,
 * the item thumbnail, the quantity stepper. Styled once here (sh-*), so the screens stay about what
 * they do.
 */

export const SHELF_CSS = `
  .sh-page { width: 100%; box-sizing: border-box; padding: clamp(12px, 3.5vw, 28px) 0; max-width: none; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; align-content: start; }
  .sh-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
  .sh-head h1 { font-size: clamp(22px, 3vw, 28px); margin: 0; display: flex; align-items: center; gap: 10px; }
  .sh-head p { margin: 4px 0 0; color: var(--text-secondary); font-size: 14px; }
  .sh-loc { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; background: var(--bg-input); border: 1px solid var(--border-light); font-size: 13px; color: var(--text-secondary); }
  .sh-loc { max-width: 100%; min-width: 0; } .sh-loc svg { flex-shrink: 0; }
  .sh-loc strong { color: var(--text-primary); font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Every task is always in view: the tabs wrap onto a second row instead of scrolling sideways, where nobody
     found Put away, Pick or Count (owner 9 Dec). On a phone they become one "All shelf tasks" button + sheet. */
  .sh-tabs { display: flex; flex-wrap: wrap; gap: 2px 6px; border-bottom: 1px solid var(--border-light); }
  .sh-switch { display: none; width: 100%; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 14px; border: 1px solid var(--border-light); background: var(--bg-card); color: var(--text-primary); font: inherit; cursor: pointer; text-align: left; }
  .sh-switch .sh-switch-now { flex: 1; min-width: 0; font-weight: 700; font-size: 16px; display: flex; align-items: center; gap: 8px; }
  .sh-switch .sh-switch-all { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 600; color: var(--brand-ink, var(--accent-primary)); white-space: nowrap; }
  .sh-sheet-back { position: fixed; inset: 0; z-index: 60; background: rgba(9, 9, 11, .45); display: flex; align-items: flex-end; }
  .sh-sheet { width: 100%; max-height: 85vh; overflow-y: auto; background: var(--bg-card); border-radius: 18px 18px 0 0; padding: 10px 16px calc(18px + env(safe-area-inset-bottom, 0px)); box-shadow: 0 -8px 30px rgba(0,0,0,.18); }
  .sh-sheet-grip { width: 40px; height: 4px; border-radius: 999px; background: var(--border-light); margin: 0 auto 12px; }
  .sh-sheet h2 { margin: 0 0 12px; font-size: 17px; display: flex; align-items: center; justify-content: space-between; }
  .sh-tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .sh-tile { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; min-height: 76px; padding: 12px; border-radius: 14px; border: 1px solid var(--border-light); background: var(--bg-input); color: var(--text-primary); text-decoration: none; font-weight: 600; font-size: 14px; }
  .sh-tile.active { border-color: var(--accent-primary); background: color-mix(in srgb, var(--accent-primary) 10%, var(--bg-card)); }
  .sh-tile .sh-count { position: absolute; top: 10px; right: 10px; }
  @media (max-width: 640px) {
    .sh-tabs { display: none; }
    .sh-switch { display: flex; }
  }
  .sh-tab { display: inline-flex; align-items: center; gap: 8px; padding: 10px 14px; border-radius: 10px 10px 0 0; color: var(--text-secondary); text-decoration: none; font-size: 14px; font-weight: 500; white-space: nowrap; border-bottom: 2px solid transparent; margin-bottom: -1px; }
  .sh-tab:hover { color: var(--text-primary); background: var(--bg-hover); }
  .sh-tab.active { color: var(--text-primary); border-bottom-color: var(--accent-primary); font-weight: 600; }
  .sh-count { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; background: var(--accent-warning); color: #111; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; }
  .sh-card { background: var(--bg-card); border: 1px solid var(--border-light); border-radius: 16px; padding: clamp(14px, 2.4vw, 20px); }
  .sh-scan { position: relative; }
  .sh-scan input { width: 100%; height: 56px; font-size: 17px; padding: 0 48px 0 50px; border-radius: 14px; }
  .sh-scan .sh-scan-icon { position: absolute; left: 16px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; }
  .sh-scan .sh-scan-end { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); display: flex; gap: 4px; align-items: center; color: var(--text-muted); }
  .sh-iconbtn { width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; border: none; background: transparent; color: var(--text-secondary); cursor: pointer; }
  .sh-iconbtn:hover { background: var(--bg-hover); color: var(--text-primary); }
  .sh-addr { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-weight: 700; letter-spacing: .02em; }
  .sh-chip { display: inline-flex; align-items: center; gap: 8px; padding: 4px 10px; border-radius: 8px; background: var(--bg-input); border: 1px solid var(--border-light); font-size: 13px; }
  .sh-dot { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; border: 1px solid var(--border-focus); }
  .sh-tag { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; text-transform: uppercase; letter-spacing: .04em; white-space: nowrap; }
  .sh-tag.floor { background: rgba(16,185,129,.12); color: var(--accent-success); }
  .sh-tag.back { background: rgba(245,158,11,.14); color: var(--accent-warning); }
  .sh-tag.muted { background: var(--bg-input); color: var(--text-muted); }
  .sh-thumb { border-radius: 10px; background: var(--bg-input); overflow: hidden; flex-shrink: 0; display: flex; align-items: center; justify-content: center; color: var(--text-muted); }
  .sh-thumb img { width: 100%; height: 100%; object-fit: cover; }
  .sh-stepper { display: inline-flex; align-items: center; border: 1px solid var(--border-light); border-radius: 12px; overflow: hidden; background: var(--bg-input); }
  .sh-stepper button { width: 44px; height: 44px; border: none; background: transparent; color: var(--text-primary); cursor: pointer; display: flex; align-items: center; justify-content: center; }
  .sh-stepper button:disabled { opacity: .35; cursor: default; }
  .sh-unit { font-size: 14px; font-weight: 600; color: var(--text-secondary); padding-right: 4px; }
  .sh-stepper input { width: 64px; height: 44px; text-align: center; border: none; background: transparent; color: var(--text-primary); font-size: 17px; font-weight: 700; -moz-appearance: textfield; }
  .sh-stepper input::-webkit-outer-spin-button, .sh-stepper input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .sh-empty { text-align: center; padding: clamp(28px, 6vw, 56px) 16px; color: var(--text-secondary); display: grid; gap: 10px; justify-items: center; }
  .sh-empty h3 { margin: 0; color: var(--text-primary); font-size: 17px; }
  .sh-empty p { margin: 0; max-width: 440px; font-size: 14px; }
  .sh-row { display: flex; align-items: center; gap: 12px; }
  .sh-page .btn-secondary, .sh-page .btn-primary { white-space: nowrap; }
  .sh-muted { color: var(--text-secondary); font-size: 13px; }
  .sh-grid-2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 18px; align-items: start; }
  .sh-split { display: grid; grid-template-columns: minmax(280px, 380px) minmax(0, 1fr); gap: 18px; align-items: start; }
  .sh-big-qty { font-size: 22px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .sh-list-btn { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; padding: 10px 12px; border-radius: 12px; border: 1px solid transparent; background: transparent; color: var(--text-primary); cursor: pointer; }
  .sh-list-btn:hover { background: var(--bg-hover); }
  .sh-list-btn.selected { background: var(--bg-hover); border-color: var(--border-focus); }
  .sh-section-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--text-muted); margin: 0 0 8px; }
  @media (max-width: 860px) {
    .sh-grid-2, .sh-split { grid-template-columns: minmax(0, 1fr); }
  }
  @media print { .sh-noprint { display: none !important; } }
`;

export function ShelfStyles() {
  return <style>{SHELF_CSS}</style>;
}

/*
 * In the order a day goes: find, put away, pick, move, count; then the occasional ones (the one-time
 * walk that records what is already on each shelf, the map); then problems and set-up. "Fill shelves"
 * read like Put away and stood second, so people opened it to put stock away (26 Oct).
 */
const TABS = [
  { to: '/shelves', label: 'Where is it?', icon: Search, permission: 'shelf:view', end: true, help: 'shelves-find' },
  { to: '/shelves/put-away', label: 'Put away', icon: PackagePlus, permission: 'shelf:putaway', help: 'shelves-put-away' },
  { to: '/shelves/refill', label: 'Refill floor', icon: Store, permission: 'shelf:putaway', help: 'shelves-refill' },
  { to: '/shelves/pick', label: 'Pick orders', icon: ClipboardList, permission: 'shelf:putaway', help: 'shelves-pick' },
  { to: '/shelves/move', label: 'Move', icon: ArrowRightLeft, permission: 'shelf:putaway', help: 'shelves-move' },
  { to: '/shelves/count', label: 'Count', icon: ClipboardCheck, permission: 'shelf:putaway', help: 'shelves-count' },
  { to: '/shelves/fill', label: 'Record shelves', icon: Boxes, permission: 'shelf:putaway', help: 'shelves-fill' },
  { to: '/shelves/map', label: 'Map', icon: MapIcon, permission: 'shelf:view', help: 'shelves-map' },
  { to: '/shelves/issues', label: 'Problems', icon: TriangleAlert, permission: 'shelf:view', badge: true, help: 'shelves-issues' },
  { to: '/shelves/setup', label: 'Set up racks', icon: Settings2, permission: 'shelf:manage', help: 'shelves-setup' }
];

/**
 * On a phone: one wide button saying where you are and "All shelf tasks", which opens every task as big tiles in a
 * sheet from the bottom. Nothing hides off the side of the screen.
 */
function TaskSwitcher({ tabs, current, open }) {
  const [show, setShow] = useState(false);
  const firstRef = useRef(null);
  const { pathname } = useLocation();
  useEffect(() => { setShow(false); }, [pathname]);
  useEffect(() => {
    if (!show) return undefined;
    firstRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') setShow(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [show]);
  const Now = current?.icon ?? Boxes;
  return (
    <>
      <button type="button" className="sh-switch sh-noprint" aria-haspopup="dialog" aria-expanded={show} onClick={() => setShow(true)}>
        <span className="sh-switch-now"><Now size={18} /> {current?.label ?? 'Shelves'}</span>
        <span className="sh-switch-all">All shelf tasks · {tabs.length} <ChevronDown size={16} /></span>
      </button>
      {show && (
        <div className="sh-sheet-back sh-noprint" onClick={() => setShow(false)}>
          <div className="sh-sheet" role="dialog" aria-modal="true" aria-label="All shelf tasks" onClick={(e) => e.stopPropagation()}>
            <div className="sh-sheet-grip" aria-hidden="true" />
            <h2>All shelf tasks <button type="button" className="sh-iconbtn" aria-label="Close" onClick={() => setShow(false)}><X size={18} /></button></h2>
            <div className="sh-tiles">
              {tabs.map((t, i) => (
                <NavLink key={t.to} to={t.to} end={t.end} ref={i === 0 ? firstRef : undefined} className={({ isActive }) => `sh-tile${isActive ? ' active' : ''}`}>
                  <t.icon size={22} />
                  {t.label}
                  {t.badge && open > 0 && <span className="sh-count" aria-label={`${open} open`}>{open > 99 ? '99+' : open}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Header, current location and tabs for every shelves screen. The "How it works" button is the current tab's. */
export function ShelvesLayout({ title, subtitle, icon: Icon, actions, children, needsLocation = true }) {
  const { can } = usePermission();
  const { currentLocation } = useLocationContext();
  const { pathname } = useLocation();
  const issues = useShelfIssues('OPEN', currentLocation?.id, 1);
  const open = issues.data?.open ?? 0;
  const path = pathname.replace(/\/+$/, '') || '/';
  const tabs = TABS.filter(t => can(t.permission));
  const current = TABS.find(t => t.to === path);
  const helpId = current?.help;
  return (
    <div className="sh-page">
      <ShelfStyles />
      <div className="sh-head">
        <div style={{ minWidth: 0 }}>
          <div className="page-title-row">
            <h1>{Icon && <Icon size={26} />} {title}</h1>
            {helpId && <span className="sh-noprint"><PageHelp id={helpId} /></span>}
          </div>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="sh-row" style={{ flexWrap: 'wrap', justifyContent: 'flex-end', minWidth: 0, maxWidth: '100%' }}>
          {currentLocation && (
            <span className="sh-loc" title={`${currentLocation.name}: change the location in the top bar`}>
              <MapPin size={14} /> <strong>{currentLocation.name}</strong>
            </span>
          )}
          {actions}
        </div>
      </div>
      <nav className="sh-tabs sh-noprint" aria-label="Shelves">
        {tabs.map(t => (
          <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `sh-tab${isActive ? ' active' : ''}`}>
            <t.icon size={16} /> {t.label}
            {t.badge && open > 0 && <span className="sh-count" aria-label={`${open} open`}>{open > 99 ? '99+' : open}</span>}
          </NavLink>
        ))}
      </nav>
      <TaskSwitcher tabs={tabs} current={current} open={open} />
      {needsLocation && !currentLocation ? (
        <div className="sh-card">
          <EmptyState icon={MapPin} title="Choose a location" text="Pick the store or godown you are working in from the top bar." />
        </div>
      ) : children}
    </div>
  );
}

/**
 * One box for a scanner and for typing. A scanner types fast and presses Enter, so Enter hands the
 * text over at once; typing is also passed on as it changes for live search.
 *
 * The camera is the third way in, and the only one a person walking the racks with a phone has:
 * every screen that uses this box -- putting away, picking, moving, counting, the map, "where is
 * it" -- asks for a shelf label or a price tag, which is exactly what a camera can read. It goes
 * through the same submit path as Enter, twin-scan guard and all, so a code is treated identically
 * however it arrived.
 */
export const ScanInput = forwardRef(function ScanInput({ value, onChange, onSubmit, placeholder, busy, autoFocus = true, label = 'Scan or search', clearOnSubmit = false }, ref) {
  const inner = useRef(null);
  const input = ref || inner;
  const [scanning, setScanning] = useState(false);
  // Some scanners send Enter twice in the same instant. The box is cleared through React state,
  // which has not redrawn yet, so the second Enter reads the same text and counts the same piece
  // again. Two real scans are never this close together (a person cannot be), so the twin is
  // dropped. 60ms is far below a genuine repeat and far above one screen redraw.
  const lastSubmit = useRef({ text: '', at: 0 });

  /* Enter, and the camera, both come through here so neither can drift from the other. */
  const hand = (raw) => {
    const text = String(raw ?? '').trim();
    const now = Date.now();
    if (!text || (lastSubmit.current.text === text && now - lastSubmit.current.at < 60)) return;
    lastSubmit.current = { text, at: now };
    onSubmit?.(text);
    if (clearOnSubmit) onChange('');
  };

  return (
    <div className="sh-scan">
      <ScanLine size={22} className="sh-scan-icon" />
      <input
        ref={input}
        className="input-field"
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        aria-label={label}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            hand(value);
          } else if (e.key === 'Escape' && value) {
            onChange('');
          }
        }}
      />
      <div className="sh-scan-end">
        {busy && <Loader2 size={18} className="animate-spin" />}
        {value && (
          <button type="button" className="sh-iconbtn" aria-label="Clear" onClick={() => { onChange(''); input.current?.focus(); }}>
            <X size={16} />
          </button>
        )}
        {scanningSupported() && (
          <button type="button" className="sh-iconbtn" aria-label="Scan with the camera" title="Scan with the camera"
            onClick={() => setScanning(true)}>
            <Camera size={18} />
          </button>
        )}
      </div>

      {scanning && (
        <BarcodeScanner
          title={placeholder || 'Point at the label'}
          onClose={() => setScanning(false)}
          onFound={(code) => {
            setScanning(false);
            onChange(code);
            hand(code);
            // Back to the box: on these screens one scan usually follows another.
            setTimeout(() => input.current?.focus(), 0);
          }}
        />
      )}
    </div>
  );
});

export function SpotChip({ address, name, colour, isShopFloor, size = 'md', showTag = true }) {
  const big = size === 'lg';
  return (
    <span className="sh-row" style={{ gap: 8, minWidth: 0, flexWrap: 'wrap' }}>
      {colour && <span className="sh-dot" style={{ background: colour }} title={colour} />}
      <span className="sh-addr" style={{ fontSize: big ? 20 : 14 }}>{address}</span>
      {name && <span className="sh-muted" style={{ fontSize: big ? 14 : 12, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>}
      {showTag && isShopFloor !== undefined && (
        <span className={`sh-tag ${isShopFloor ? 'floor' : 'back'}`}>{isShopFloor ? 'Shop floor' : 'Back room'}</span>
      )}
    </span>
  );
}

export function ItemThumb({ url, size = 48, label }) {
  return (
    <div className="sh-thumb" style={{ width: size, height: size }} aria-hidden={!label}>
      {url ? <img src={url} alt={label || ''} loading="lazy" /> : <span style={{ fontSize: size / 3 }}>👗</span>}
    </div>
  );
}

// "Free Size" is already a size: "Size Free Size" read twice over.
const sizeText = (s) => (!s ? null : /free/i.test(s) ? 'Free size' : `Size ${s}`);
export const itemDetail = (it) => [it.colorName, sizeText(it.size), it.sku].filter(Boolean).join(' · ');

/**
 * The number box for "how many". `value`, `min`, `max` are always in the item's STORED unit (pieces; centimetres for
 * fabric sold by the metre), so screens keep their arithmetic. With `soldBy` = METRE the box shows and takes metres
 * ("2.5"), and the - / + buttons step by `step` (25 cm unless told otherwise). Pieces work exactly as before.
 */
export function Stepper({ value, onChange, min = 1, max = 100000, label = 'Quantity', soldBy, step }) {
  const measured = isMeasured(soldBy);
  const by = step ?? (measured ? (soldBy === 'METRE' ? 25 : factorOf(soldBy) / 10) : 1);
  const show = (v) => (measured ? String(fromBase(v, soldBy)) : String(v));
  const parse = (raw) => (measured ? toBase(raw, soldBy) : (String(raw).trim() !== '' && Number.isInteger(Number(raw)) ? Number(raw) : null));
  const [text, setText] = useState(show(value));
  useEffect(() => { setText(show(value)); }, [value, soldBy]);
  const commit = (raw) => {
    const n = typeof raw === 'number' ? raw : parse(raw);
    const next = n !== null && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : min;
    onChange(next);
    setText(show(next));
  };
  return (
    <div className="sh-stepper" role="group" aria-label={label}>
      <button type="button" aria-label={measured ? 'Less' : 'One fewer'} disabled={value <= min} onClick={() => commit(value - by)}><Minus size={18} /></button>
      <input type={measured ? 'text' : 'number'} inputMode={measured ? 'decimal' : 'numeric'} value={text} min={measured ? undefined : min} max={measured ? undefined : max} aria-label={measured ? `${label} in ${unitOf(soldBy).many}` : label}
        onChange={(e) => {
          setText(e.target.value);
          // A good number in range counts at once, so scanning a shelf right after typing uses it.
          // Anything else (empty, 0, minus, half a piece, too many decimals) is reported as 0: the box and what the
          // screen is about to do must never disagree -- typing 0 and scanning a shelf used to put
          // one piece away, because the last good number was still being held here.
          const n = parse(e.target.value);
          if (n !== null && n >= min && n <= max) onChange(n);
          else onChange(0);
        }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(e.currentTarget.value); } }} />
      {measured && <span className="sh-unit" aria-hidden="true">{unitOf(soldBy).short}</span>}
      <button type="button" aria-label={measured ? 'More' : 'One more'} disabled={value >= max} onClick={() => commit(value + by)}><Plus size={18} /></button>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="sh-empty">
      {Icon && <Icon size={40} strokeWidth={1.5} />}
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

/** Pieces and cloth together but never added: "3 pieces · 18.50 m" (cm is cloth's stored unit). */
export const amount = (pcs = 0, cm = 0) => [pcs || !cm ? pieces(pcs) : null, cm ? formatQty(cm, 'METRE') : null].filter(Boolean).join(' · ');
/** "3 pieces"; with soldBy = METRE, "2.50 m" (n is in the stored unit). */
export const pieces = (n, soldBy) => (isMeasured(soldBy) ? formatQty(n, soldBy) : `${n} ${n === 1 ? 'piece' : 'pieces'}`);
