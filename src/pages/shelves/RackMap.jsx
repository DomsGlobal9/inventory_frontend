import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Map as MapIcon, Loader2, Search } from 'lucide-react';
import { useLocationContext } from '../../contexts/LocationContext';
import { useDebounced } from '../../hooks/useCounterSale';
import { useSpotTree, useShelfFind, useSpot, kindLabel } from '../../hooks/useShelves';
import { ShelvesLayout, ScanInput, EmptyState, amount } from '../../components/shelves/ShelfBits';
import SpotContents from '../../components/shelves/SpotContents';
import { qtyShown } from '../../lib/units';

/**
 * The shop at a glance: each area, its racks and cupboards side by side in walking order, and their
 * shelves as cells. Type an item and the cells holding it light up with how many are there.
 */
export default function RackMap() {
  const { currentLocation } = useLocationContext();
  const locationId = currentLocation?.id;
  const tree = useSpotTree(locationId);
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 300);
  const find = useShelfFind(q, locationId);
  const [openSpot, setOpenSpot] = useState(null);
  const spot = useSpot(openSpot);

  // spotId -> what is there of the searched items: pieces, and cloth in centimetres, never added together
  const lit = useMemo(() => {
    const m = new Map();
    for (const item of find.data?.items ?? []) {
      for (const place of item.places ?? []) for (const s of place.shelves) {
        const at = m.get(s.spotId) ?? { pieces: 0, cm: 0 };
        at[item.soldBy === 'METRE' ? 'cm' : 'pieces'] += s.quantity;
        m.set(s.spotId, at);
      }
    }
    return q ? m : new Map();
  }, [find.data, q]);
  const max = Math.max(1, ...[...(tree.data?.spots ?? [])].flatMap(function all(n) { return [(n.pieces ?? 0) + (n.cm ?? 0) / 100, ...(n.children ?? []).flatMap(all)]; }));

  return (
    <ShelvesLayout title="Rack map" icon={MapIcon} subtitle="Every area, rack and shelf in walking order, with how many pieces each holds. Search for an item to light up the shelves that have it.">
      <div className="sh-card" style={{ display: 'grid', gap: 10 }}>
        <ScanInput value={text} onChange={setText} busy={find.isFetching} placeholder="Type or scan an item" label="Search the map" />
        {q && <span className="sh-muted">{lit.size ? `Found on ${lit.size} ${lit.size === 1 ? 'shelf' : 'shelves'}.` : find.isFetching ? 'Searching…' : `Not on any shelf here.`}</span>}
      </div>

      {tree.isLoading ? <div className="sh-card sh-muted"><Loader2 size={16} className="animate-spin" /> Loading…</div>
        : !tree.data?.spots?.length ? <div className="sh-card"><EmptyState icon={MapIcon} title="No racks or shelves here yet" text="Set them up under Set up racks." /></div>
        : (
          /* Racks side by side (22 Dec 2026): each was a full-width box holding two small shelves on its left, and the
             map ran on for metres. A rack with more than four shelves keeps the whole width. */
          <div className="rm-grid">
            {tree.data.spots.map(area => (
              <section key={area.id} className="sh-card" style={{ display: 'grid', gap: 12, alignContent: 'start', opacity: area.active ? 1 : 0.5, ...((area.children?.length ?? 0) > 4 ? { gridColumn: '1 / -1' } : {}) }}>
                <div className="sh-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <span className="sh-row" style={{ gap: 8 }}>
                    <span className="sh-addr" style={{ fontSize: 18 }}>{area.address}</span>
                    {area.name && <span className="sh-muted">{area.name}</span>}
                    <span className={`sh-tag ${area.isShopFloor ? 'floor' : 'back'}`}>{area.isShopFloor ? 'Shop floor' : 'Back room'}</span>
                  </span>
                  <span className="sh-muted">{amount(area.branchPieces, area.branchCm)}</span>
                </div>
                <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 6 }}>
                  {(area.children?.length ? area.children : [area]).map(unit => (
                    <Unit key={unit.id} unit={unit} lit={lit} max={max} onOpen={setOpenSpot} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

      {openSpot && spot.data && (
        createPortal(<div role="dialog" aria-modal="true" data-no-sheet onClick={() => setOpenSpot(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', zIndex: 1000, display: 'grid', placeItems: 'center', padding: 16 }}>
          <div data-sheet onClick={(e) => e.stopPropagation()} style={{ width: 'min(560px, 100%)', maxHeight: '85vh', overflowY: 'auto', background: 'var(--bg-card)' }}>
            <SpotContents data={spot.data} onClose={() => setOpenSpot(null)} onFind={(it) => { setOpenSpot(null); setText(it.sku); }} />
          </div>
        </div>, document.body)
      )}
    </ShelvesLayout>
  );
}

/** A rack or cupboard: its shelves stacked top to bottom as cells, boxes inside a shelf side by side. */
function Unit({ unit, lit, max, onOpen }) {
  const rows = unit.children?.length ? unit.children : [unit];
  return (
    <div style={{ minWidth: 150, flex: '0 0 auto', display: 'grid', gap: 6, alignContent: 'start', border: '1px solid var(--border-light)', borderRadius: 12, padding: 8, background: 'var(--bg-input)', opacity: unit.active ? 1 : 0.5 }}>
      <div className="sh-row" style={{ gap: 6, justifyContent: 'space-between' }}>
        <span className="sh-row" style={{ gap: 6, minWidth: 0 }}>
          {unit.colour && <span className="sh-dot" style={{ background: unit.colour }} />}
          <span className="sh-addr" style={{ fontSize: 13 }}>{unit.code}</span>
        </span>
        <span className="sh-muted" style={{ fontSize: 11 }}>{unit.name || kindLabel(unit.kind)}</span>
      </div>
      {rows.map(row => (
        <div key={row.id} style={{ display: 'flex', gap: 4 }}>
          {(row.children?.length ? row.children : [row]).map(cell => <Cell key={cell.id} cell={cell} lit={lit} max={max} onOpen={onOpen} label={row.children?.length ? `${row.code}-${cell.code}` : cell.code} />)}
        </div>
      ))}
    </div>
  );
}

function Cell({ cell, lit, max, onOpen, label }) {
  const here = lit.get(cell.id);
  const pcs = cell.branchPieces ?? cell.pieces ?? 0, cm = cell.branchCm ?? cell.cm ?? 0;
  const holds = pcs > 0 || cm > 0;
  const short = (p, c) => [p ? `${p} ${p === 1 ? 'pc' : 'pcs'}` : null, c ? qtyShown(c, 'METRE') : null].filter(Boolean).join(' · ');
  const fill = Math.min(1, (pcs + cm / 100) / max);
  return (
    <button type="button" onClick={() => onOpen(cell.children?.length ? null : cell.id)} title={`${cell.address}${cell.name ? ` — ${cell.name}` : ''}: ${amount(pcs, cm)}`}
      style={{
        flex: 1, minWidth: 44, minHeight: 44, borderRadius: 8, cursor: 'pointer', display: 'grid', placeItems: 'center', padding: 4,
        border: here ? '2px solid var(--accent-success)' : '1px solid var(--border-light)',
        background: here ? 'rgba(16,185,129,.22)' : `color-mix(in srgb, var(--text-primary) ${Math.round(fill * 12)}%, var(--bg-card))`,
        color: 'var(--text-primary)', opacity: cell.active ? 1 : 0.4, boxShadow: here ? '0 0 0 3px rgba(16,185,129,.18)' : 'none'
      }}>
      <span className="sh-addr" style={{ fontSize: 11 }}>{label}</span>
      {/* "Shelf 2" over "23 pcs", or "empty": a lone number under a lone number, and a dot for empty, said nothing (26 Oct). */}
      <span style={{ fontSize: here ? 15 : 11, fontWeight: here ? 800 : 500, color: here ? 'var(--accent-success)' : 'var(--text-secondary)' }}>
        {here != null ? `${here.cm ? short(here.pieces, here.cm) : here.pieces} here` : holds ? short(pcs, cm) : 'empty'}
      </span>
    </button>
  );
}
