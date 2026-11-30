import React, { useId } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';
import { isMeasured, unitOf } from '../../lib/units';
import { dateKey } from '../common/DateField';

/**
 * Pieces shared by the three "Suppliers on credit" screens (30 Nov 2026): the supplier's Buying terms, the
 * Credit deliveries list and one delivery. Words, figures and the dialog box they all use.
 */

/** Status in the owner's words. The server says "With us"; the screens speak to the owner, so "With you". */
export const STATUS = {
  OPEN: { words: 'With you', tone: 'neutral' },
  DUE: { words: 'Due: give back or buy out', tone: 'warning' },
  TO_PAY: { words: 'Nothing left, still to pay', tone: 'danger' },
  SETTLED: { words: 'Settled', tone: 'success' },
  CANCELLED: { words: 'Cancelled', tone: 'muted' }
};

export function StatusPill({ status }) {
  const s = STATUS[status] ?? { words: status, tone: 'neutral' };
  return <span className={`cr-pill cr-${s.tone}`}>{s.words}</span>;
}

/** Pieces with you are still the supplier's while these hold. */
export const PIECES_LEFT = ['OPEN', 'DUE'];

const num = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
/** "5" for pieces, "20.5 m" for cloth. */
export const qtyText = (n, unit) => (isMeasured(unit) ? `${num(n)} ${unitOf(unit).short}` : num(n));

/** A column of a delivery's lines added up per unit: "5", "20.5 m", or "3 + 2.5 m" when both. */
export function sumByUnit(lines, key) {
  const by = new Map();
  for (const l of lines ?? []) {
    const u = isMeasured(l.unit) ? l.unit : 'PIECE';
    by.set(u, (by.get(u) ?? 0) + Number(l[key] || 0));
  }
  const parts = [...by.entries()].filter(([, n]) => n > 0).map(([u, n]) => qtyText(n, u));
  return parts.length ? parts.join(' + ') : '0';
}

/** ₹ with Indian grouping; paise only when there are some. */
export function inr(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '₹0';
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}`;
}

const DAY = 86_400_000;
const dayStart = (d) => { const x = new Date(d); return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
/** Calendar days from today to a date: 0 today, 1 tomorrow, -2 two days ago. */
export const daysFromToday = (d) => Math.round((dayStart(d) - dayStart(Date.now())) / DAY);

export function relativeDay(d) {
  const n = daysFromToday(d);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

/** The list's Due column: when it is due, or what is still to pay once nothing is left. */
export function dueWords(d) {
  if (d.status === 'TO_PAY') return `${inr(d.money?.balance)} to pay`;
  if (d.status === 'SETTLED') return 'Paid in full';
  if (d.status === 'CANCELLED') return '—';
  return relativeDay(d.dueAt);
}

export const shortDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—');
export const longDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export const todayKey = () => dateKey(new Date());
export const daysAheadKey = (n) => { const t = new Date(); return dateKey(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n)); };

export const PAY_METHODS = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'BANK', label: 'Bank transfer' },
  { value: 'CHEQUE', label: 'Cheque' }
];
export const methodWords = (m) => PAY_METHODS.find(p => p.value === m)?.label ?? m ?? '';

/** A quantity as typed: whole pieces, or up to 2 decimals for cloth. '' -> 0. NaN when it is not a number. */
export function typedQty(v) {
  const t = String(v ?? '').trim().replace(',', '.');
  if (t === '') return 0;
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
}

/**
 * The box every action on these screens opens in: a real dialog (focus inside, Tab kept in, Escape closes),
 * drawn into <body> so no card's stacking can put it underneath anything.
 */
export function CreditDialog({ open, onClose, busy = false, title, sub, children, footer, width = 520 }) {
  const titleId = useId();
  const ref = useDialog(open, { onClose, canClose: !busy });
  if (!open) return null;
  return createPortal(
    <div className="cr-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} className="cr-dialog" style={{ maxWidth: width }}>
        <div className="cr-dialog-head">
          <div style={{ minWidth: 0 }}>
            <h2 id={titleId} style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>{title}</h2>
            {sub ? <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>{sub}</p> : null}
          </div>
          <button type="button" className="btn-icon" onClick={onClose} disabled={busy} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="cr-dialog-body">{children}</div>
        {footer ? <div className="cr-dialog-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
}

/** A radio row in the app's look (as GST and the other choices): label, and a line saying what it means. */
export function RadioRow({ name, checked, onChange, label, hint, disabled, children }) {
  return (
    <label className={`cr-radio${checked ? ' on' : ''}${disabled ? ' off' : ''}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} disabled={disabled} style={{ marginTop: '3px' }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontWeight: 600, display: 'block', fontSize: '14px', color: 'var(--text-primary)' }}>{label}</span>
        {hint ? <span style={{ display: 'block', fontSize: '12.5px', color: 'var(--text-secondary)' }}>{hint}</span> : null}
        {children}
      </span>
    </label>
  );
}
