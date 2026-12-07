import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Package, Receipt, Truck, User } from 'lucide-react';
import { api } from '../lib/api';

/**
 * Suggestions as you type, under the search box at the top of every page (7 Dec 2026, the owner: "whenever I am
 * searching for a customer or anything, even entering half a number, it should suggest").
 *
 * The same rule as every ScaleEzy module: from 2 letters or 4 digits, about 250 ms after the last key, at most 8, a
 * number matched by its digits anywhere in a phone. What a person may see is decided by the server, by their role.
 */

const MIN_DIGITS = 4;
/** Whether what is typed is long enough to ask: 2 letters, or 4 digits when it is a number. */
export const askable = (q) => {
  const t = String(q || '').trim();
  if (/^[+\d\s\-.()]+$/.test(t)) return t.replace(/\D/g, '').length >= MIN_DIGITS;
  return t.length >= 2;
};

/** The suggestions for what is typed, waiting for typing to pause. */
export function useSuggestions(query, { enabled = true } = {}) {
  const [settled, setSettled] = useState('');
  useEffect(() => { const t = setTimeout(() => setSettled(String(query || '').trim()), 250); return () => clearTimeout(t); }, [query]);
  const on = enabled && askable(settled);
  const r = useQuery({
    queryKey: ['search-suggest', settled],
    queryFn: async () => (await api.get('/search/suggest', { params: { q: settled } })).data,
    enabled: on, staleTime: 10_000
  });
  const items = useMemo(() => (r.data?.groups ?? []).flatMap(g => g.items), [r.data]);
  // Still typing (or the answer is for an older query): not "nothing matches" yet.
  const waiting = on && (r.isFetching || settled !== String(query || '').trim());
  return { asked: on, settled, groups: on ? r.data?.groups ?? [] : [], items: on ? items : [], waiting, failed: r.isError };
}

const KIND = {
  customer: { label: 'Customers', Icon: User },
  order: { label: 'Bills and orders', Icon: Receipt },
  supplier: { label: 'Suppliers', Icon: Truck },
  purchase_order: { label: 'Purchase orders', Icon: ClipboardList },
  product: { label: 'Products', Icon: Package }
};

/** The typed part shown in the words, as typed or, for a number, the same digits inside a phone. */
function Marked({ text, q }) {
  const s = String(text ?? '');
  const t = String(q || '').trim();
  if (!s || !t) return s;
  const isNum = /^[+\d\s\-.()]+$/.test(t);
  if (isNum) {
    let digits = t.replace(/\D/g, '');
    if (/^0[6-9]/.test(digits)) digits = digits.slice(1);
    if (digits.length < MIN_DIGITS) return s;
    // Walk the shown text matching digits only, so "+91 98765 43210" marks "98765 4" for "987654".
    const at = [];
    for (let i = 0; i < s.length; i++) if (/\d/.test(s[i])) at.push(i);
    const plain = at.map(i => s[i]).join('');
    const k = plain.indexOf(digits);
    if (k < 0) return s;
    const from = at[k], to = at[k + digits.length - 1] + 1;
    return <>{s.slice(0, from)}<mark className="ss-mark">{s.slice(from, to)}</mark>{s.slice(to)}</>;
  }
  const k = s.toLowerCase().indexOf(t.toLowerCase());
  if (k < 0) return s;
  return <>{s.slice(0, k)}<mark className="ss-mark">{s.slice(k, k + t.length)}</mark>{s.slice(k + t.length)}</>;
}

export const SS_CSS = `
.ss-list { background: var(--bg-card); border: 1px solid var(--border-light); border-radius: 10px; padding: 4px 0 6px; box-shadow: 0 10px 30px rgba(0,0,0,.12); max-height: min(70vh, 520px); overflow-y: auto; }
.ss-pop { position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 60; min-width: 320px; }
.ss-grp { font-size: 12px; color: var(--text-secondary); margin: 0; padding: 8px 12px 4px; }
.ss-it { display: flex; align-items: center; gap: 10px; padding: 7px 12px; cursor: pointer; }
.ss-it[aria-selected="true"] { background: var(--bg-hover); }
.ss-ic { width: 28px; height: 28px; border-radius: 8px; background: var(--bg-input); display: flex; align-items: center; justify-content: center; color: var(--text-secondary); flex: none; }
.ss-tx { min-width: 0; }
.ss-l { font-size: 13.5px; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ss-d { font-size: 12px; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ss-mark { background: rgba(212, 245, 92, .55); color: inherit; border-radius: 3px; padding: 0 1px; }
.ss-foot { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 8px 12px 2px; margin-top: 4px; border-top: 1px solid var(--border-light); font-size: 12px; color: var(--text-secondary); }
.ss-foot a { color: var(--brand-solid); font-weight: 600; text-decoration: none; }
.ss-none { padding: 10px 12px; font-size: 13px; color: var(--text-secondary); margin: 0; }
@media (hover: none) { .ss-keys { display: none; } }
`;

/**
 * The list itself: groups in the server's order, the active row in step with the arrow keys. Rows are picked on
 * mouse-down (before the box loses focus) so a click never closes the list first.
 */
export function SuggestList({ id, query, s, active, onActive, onPick, onSeeAll, className = '' }) {
  if (!s.asked) return null;
  let n = -1;
  const custGroup = s.groups.find(g => g.type === 'customer');
  return (
    <div className={`ss-list ${className}`} id={id} role="listbox" aria-label="Suggestions">
      {s.items.length === 0 ? (
        <p className="ss-none" role="status">{s.waiting ? 'Looking…' : s.failed ? 'Suggestions are not available just now. Press Enter to search.' : `Nothing matches "${s.settled}"`}</p>
      ) : s.groups.map(g => {
        const { label, Icon } = KIND[g.type] ?? { label: g.type, Icon: Package };
        return (
          <div key={g.type} role="group" aria-label={label}>
            <p className="ss-grp" aria-hidden="true">{label}</p>
            {g.items.map(it => {
              n += 1;
              const i = n;
              return (
                <div key={`${it.type}:${it.id}`} id={`${id}-opt-${i}`} role="option" aria-selected={active === i} className="ss-it"
                  onMouseEnter={() => onActive(i)} onMouseDown={(e) => { e.preventDefault(); onPick(it); }}>
                  <span className="ss-ic" aria-hidden="true"><Icon size={15} /></span>
                  <span className="ss-tx">
                    <span className="ss-l" style={{ display: 'block' }}><Marked text={it.label} q={query} /></span>
                    {it.detail ? <span className="ss-d" style={{ display: 'block' }}><Marked text={it.detail} q={query} /></span> : null}
                  </span>
                </div>
              );
            })}
          </div>
        );
      })}
      {s.items.length > 0 && (
        <div className="ss-foot">
          <span className="ss-keys">↑ ↓ to move · Enter to open · Esc to close</span>
          {custGroup ? <a href={`/customers?q=${encodeURIComponent(s.settled)}`} onMouseDown={(e) => { e.preventDefault(); onSeeAll(`/customers?q=${encodeURIComponent(s.settled)}`); }}>See all customers matching</a> : null}
        </div>
      )}
    </div>
  );
}
