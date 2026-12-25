import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { TriangleAlert, CheckCircle2, Loader2, ClipboardCheck, ChevronDown, ChevronRight } from 'lucide-react';
import { useLocationContext } from '../../contexts/LocationContext';
import { usePermission } from '../../hooks/usePermission';
import { useShelfIssues, useResolveIssue, ISSUE_KINDS } from '../../hooks/useShelves';
import { ShelvesLayout, EmptyState, pieces, amount } from '../../components/shelves/ShelfBits';
import { Switch } from '../../components/settings/SettingsKit';

const FILTERS = [
  { value: 'OPEN', label: 'To fix' },
  { value: 'RESOLVED', label: 'Fixed' },
  { value: 'ALL', label: 'All' }
];

/** Short words for the line; the full sentence (issue.message) opens under it. Missing is less, a count over is more. */
const SHORT = {
  NOT_FOUND_ON_SHELF: { word: 'Missing', tone: 'miss', sign: '−' },
  COUNT_BELOW_SHELVES: { word: 'More than recorded', tone: 'more', sign: '+' },
  SOLD_FROM_BACK_ROOM: { word: 'Sold from back room', tone: 'info', sign: '' },
  AUTO_TAKEN_FROM_SHELF: { word: 'Shelf chosen by the app', tone: 'info', sign: '' }
};

const when = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * Shelf problems: what the shelf rule could not do cleanly. Never corrected quietly -- someone looks, checks the shelf,
 * moves or recounts, and marks it fixed with a note.
 *
 * Redesigned 22 Dec 2026 (owner's mockup): one big card per problem made a page of 60 problems metres long. Now they
 * are grouped by shelf -- you walk to a shelf -- with "Count this shelf" and "Open the shelf" on its header, one line per
 * problem (what, which piece, how many off), and the full sentence and Mark fixed open when the line is tapped.
 */
export default function ShelfIssues() {
  const { currentLocation } = useLocationContext();
  const { can } = usePermission();
  const [status, setStatus] = useState('OPEN');
  const [everywhere, setEverywhere] = useState(false);
  const [page, setPage] = useState(1);
  const issues = useShelfIssues(status, everywhere ? null : currentLocation?.id, page);
  const rows = issues.data?.issues ?? [];
  const pages = issues.data?.pages ?? 1;

  // Grouped by shelf, in the order the server gave (newest first), so the newest shelf is on top.
  const groups = [];
  const byKey = new Map();
  for (const issue of rows) {
    const key = issue.spot?.id ?? issue.address ?? 'none';
    if (!byKey.has(key)) { const g = { key, spot: issue.spot, address: issue.spot?.address ?? issue.address, location: issue.location, latest: issue.createdAt, items: [] }; byKey.set(key, g); groups.push(g); }
    byKey.get(key).items.push(issue);
  }
  const open = rows.filter(i => i.status !== 'RESOLVED');
  // Pieces and cloth (cm) apart: 2 m missing from a roll read "200 pieces missing".
  const sum = (kind) => open.filter(i => i.kind === kind).reduce((t, i) => { t[i.item?.soldBy === 'METRE' ? 'cm' : 'pcs'] += Number(i.quantity) || 0; return t; }, { pcs: 0, cm: 0 });
  const missing = sum('NOT_FOUND_ON_SHELF'), extra = sum('COUNT_BELOW_SHELVES');
  const figure = (t) => (t.cm ? amount(t.pcs, t.cm) : t.pcs), noun = (t) => (t.cm ? '' : t.pcs === 1 ? 'piece ' : 'pieces ');
  const onThisPage = pages > 1 ? ' on this page' : '';

  return (
    <ShelvesLayout title="Shelf problems" icon={TriangleAlert} needsLocation={false}
      subtitle="When a count or a sale did not match what a shelf should hold, it shows here. Check the shelf, fix it, then mark it fixed.">
      <div className="sh-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div role="tablist" className="sh-row" style={{ gap: 6 }}>
          {FILTERS.map(f => (
            <button key={f.value} role="tab" aria-selected={status === f.value} type="button"
              className={status === f.value ? 'btn-primary' : 'btn-secondary'} style={{ padding: '6px 14px' }}
              onClick={() => { setStatus(f.value); setPage(1); }}>
              {f.label}{f.value === 'OPEN' && issues.data ? ` (${issues.data.open})` : ''}
            </button>
          ))}
        </div>
        <span className="sh-row sh-muted" style={{ gap: 10 }}>
          Every location
          <Switch on={everywhere} onChange={(v) => { setEverywhere(v); setPage(1); }} label="Every location" />
        </span>
      </div>

      {status === 'OPEN' && rows.length > 0 && (
        <div className="spb-sum" aria-label="Summary">
          <div><b>{groups.length}</b><span>{groups.length === 1 ? 'shelf' : 'shelves'} to check{onThisPage}</span></div>
          {(missing.pcs > 0 || missing.cm > 0) && <div><b className="miss">{figure(missing)}</b><span>{noun(missing)}missing{onThisPage}</span></div>}
          {(extra.pcs > 0 || extra.cm > 0) && <div><b className="more">{figure(extra)}</b><span>{noun(extra)}more than recorded{onThisPage}</span></div>}
        </div>
      )}

      {issues.isLoading ? (
        <div className="sh-card sh-muted"><Loader2 size={16} className="animate-spin" /> Loading…</div>
      ) : rows.length === 0 ? (
        <div className="sh-card">
          <EmptyState icon={status === 'OPEN' ? CheckCircle2 : ClipboardCheck}
            title={status === 'OPEN' ? 'Nothing needs a look' : 'No problems here'}
            text={status === 'OPEN' ? 'The shelves and the stock agree.' : 'Resolved issues will be listed here.'} />
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {groups.map(g => <ShelfGroup key={g.key} group={g} everywhere={everywhere} canResolve={can('shelf:manage')} canMove={can('shelf:putaway')} />)}
          {pages > 1 && (
            <div className="sh-row" style={{ justifyContent: 'space-between' }}>
              <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button>
              <span className="sh-muted">Page {page} of {pages}</span>
              <button className="btn-secondary" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next</button>
            </div>
          )}
        </div>
      )}
    </ShelvesLayout>
  );
}

const SHOW_FIRST = 4;

function ShelfGroup({ group, everywhere, canResolve, canMove }) {
  const [all, setAll] = useState(false);
  const openOnes = group.items.filter(i => i.status !== 'RESOLVED');
  const shown = all ? group.items : group.items.slice(0, SHOW_FIRST);
  const firstVariant = openOnes[0]?.item?.variantId;
  return (
    <section className="spb-grp" aria-label={group.address ? `Shelf ${group.address}` : 'Not on a shelf'}>
      <header className="spb-grp-h">
        <span className="spb-code">{group.address ?? 'Not on a shelf'}</span>
        <span className="sh-muted spb-meta">
          {group.items.length} {group.items.length === 1 ? 'problem' : 'problems'} · {everywhere && group.location?.name ? `${group.location.name} · ` : ''}latest {when(group.latest)}
        </span>
        {group.spot && openOnes.length > 0 && (
          <span className="spb-acts">
            {canMove && <Link className="btn-secondary spb-btn" to={`/shelves/count?spot=${group.spot.id}`}>Count this shelf</Link>}
            {canMove && <Link className="btn-secondary spb-btn" to={`/shelves/move?spot=${group.spot.id}${firstVariant ? `&variant=${firstVariant}` : ''}`}>Open the shelf</Link>}
          </span>
        )}
      </header>
      {shown.map(issue => <IssueLine key={issue.id} issue={issue} canResolve={canResolve} canMove={canMove} />)}
      {group.items.length > SHOW_FIRST && (
        <button type="button" className="spb-more" onClick={() => setAll(v => !v)}>
          {all ? 'Show fewer' : `Show ${group.items.length - SHOW_FIRST} more on this shelf`}
        </button>
      )}
    </section>
  );
}

function IssueLine({ issue, canResolve, canMove }) {
  const resolve = useResolveIssue();
  const [open, setOpen] = useState(false);
  const [marking, setMarking] = useState(false);
  const [note, setNote] = useState('');
  const resolved = issue.status === 'RESOLVED';
  const k = SHORT[issue.kind] ?? { word: ISSUE_KINDS[issue.kind] ?? issue.kind, tone: 'info', sign: '' };
  const detail = [issue.item.colorName, issue.item.size, issue.item.sku].filter(Boolean).join(' · ');
  return (
    <div className={`spb-line${open ? ' open' : ''}`}>
      <button type="button" className="spb-line-main" aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <span className={`spb-kind ${resolved ? 'done' : k.tone}`}>{resolved ? 'Fixed' : k.word}</span>
        <span className="spb-item"><b>{issue.item.title}</b><span>{detail}</span></span>
        <span className={`spb-qty ${resolved ? '' : k.tone}`}>{k.sign}{pieces(issue.quantity, issue.item?.soldBy)}</span>
        {open ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
      </button>
      {open && (
        <div className="spb-detail">
          <p>{issue.message}</p>
          <span className="sh-muted">{issue.location?.name} · {when(issue.createdAt)}</span>
          {issue.spot && issue.spot.address !== issue.address && <span className="sh-muted">That shelf is now {issue.spot.address}.</span>}
          {resolved ? (
            <span className="sh-muted">Fixed {issue.resolvedAt ? when(issue.resolvedAt) : ''}{issue.resolutionNote ? ` — “${issue.resolutionNote}”` : ''}</span>
          ) : (
            <div className="sh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {issue.spot && canMove && <Link to={`/shelves/move?spot=${issue.spot.id}&variant=${issue.item.variantId}`} className="btn-secondary spb-btn">Move them</Link>}
              {canResolve && !marking && <button type="button" className="btn-secondary spb-btn" onClick={() => setMarking(true)}>Mark fixed</button>}
              {canResolve && marking && (
                <form style={{ display: 'flex', gap: 8, flex: 1, minWidth: 260, flexWrap: 'wrap' }}
                  onSubmit={(e) => { e.preventDefault(); resolve.mutate({ issueId: issue.id, note }); }}>
                  <input className="input-field" autoFocus value={note} maxLength={500} onChange={(e) => setNote(e.target.value)}
                    placeholder="What you found or did (optional)" style={{ flex: 1, minWidth: 180 }} aria-label="What you found or did" />
                  <button type="submit" className="btn-primary" disabled={resolve.isPending}>{resolve.isPending ? 'Saving…' : 'Save as fixed'}</button>
                  <button type="button" className="btn-secondary" onClick={() => setMarking(false)}>Cancel</button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
