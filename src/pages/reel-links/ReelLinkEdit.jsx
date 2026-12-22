import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { QRCodeCanvas } from 'qrcode.react';
import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, GripVertical, X } from 'lucide-react';
import {
  useReelLink, useReelOverview, useNextReelTitle, usePieceSearch, useReelKinds,
  useCreateReelLink, useUpdateReelLink, useSwitchReelLink, useDeleteReelLink
} from '../../hooks/useReelLinks';
import { usePermission } from '../../hooks/usePermission';
import PageLoader from '../../components/PageLoader';
import ConfirmModal from '../../components/ConfirmModal';
import Select from '../../components/common/Select';
import Popover from '../../components/common/Popover';
import { RL_CSS, Thumb, ReelSwitch, QrDialog, ReelVideoDialog, instagramPlayer, copy, priceText, stockText } from './shared';
import PageHelp from '../../components/common/PageHelp';

const MAX = 12;
const FILTERS = [{ key: null, label: 'All' }, { key: 'new', label: 'New this week' }, { key: 'instock', label: 'In stock' }];

/** True when dark words read better on this colour than white does (the shop does the same for its own buttons). */
function isLight(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return false;
  const h = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (L + 0.05) / 0.0594 > 1.05 / (L + 0.05);
}

/**
 * One of the shop's own lists (Settings -> Catalogue: Craft / work, Occasion, Saree type...) as a chip that opens its
 * values, each with how many pieces have it. A value no piece has yet is shown greyed: it is still the shop's list.
 */
function KindGroup({ group, onPick }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  // A list none of the shop's pieces uses yet steps back (still there to plan ahead with).
  const empty = !group.values.some(v => v.count > 0);
  return (
    <>
      <button ref={ref} type="button" className={`rl-chip${empty ? ' quiet' : ''}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        {group.label} <ChevronDown size={13} aria-hidden="true" />
      </button>
      <Popover anchorRef={ref} open={open} onClose={() => setOpen(false)} label={group.label}>
        <div className="rl-kinds" role="listbox" aria-label={group.label}>
          {/* Values with pieces first, then (after a line) the rest of the list, each part in the shop's own order. */}
          {[...group.values.filter(v => v.count), ...group.values.filter(v => !v.count)].map((v, i, all) => (
            <React.Fragment key={v.value}>
              {!v.count && i > 0 && all[i - 1].count ? <hr className="rl-kinds-gap" aria-hidden="true" /> : null}
              <button type="button" role="option" aria-selected="false" className={`rl-kind${v.count ? '' : ' none'}`}
                onClick={() => { setOpen(false); onPick({ type: group.type, value: v.value, label: v.label, typeLabel: group.label, count: v.count }); }}>
                <span>{v.label}</span><small>{v.count}</small>
              </button>
            </React.Fragment>
          ))}
          <p className="rl-kinds-note">This list is in Settings, Catalogue. Add one there and it shows here.</p>
        </div>
      </Popover>
    </>
  );
}

/** The chosen kind as one chip ("Occasion: Wedding"), or a chip per list to choose one. */
function KindChips({ kinds, value, onChange, clearable = true }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const groups = (kinds ?? []).filter(g => g.values?.length);
  if (value) {
    return (
      <span className="rl-chip on rl-kindon">
        {value.typeLabel ? `${value.typeLabel}: ` : ''}{value.label}
        {clearable ? <button type="button" className="rl-kindx" aria-label={`Clear ${value.label}`} onClick={() => onChange(null)}><X size={13} /></button> : null}
      </span>
    );
  }
  if (!groups.length) return <span className="rl-note">Add crafts, occasions and saree types in Settings, Catalogue to pick by them.</span>;
  // Lists with pieces first; the order inside each part stays the shop's own.
  const used = (g) => g.values.some(v => v.count > 0);
  const ordered = [...groups.filter(used), ...groups.filter(g => !used(g))];
  // The first four, the rest behind "More filters" (22 Dec 2026): ten list buttons filled three rows before a piece showed.
  const FIRST = 4;
  const shown = moreOpen || ordered.length <= FIRST + 1 ? ordered : ordered.slice(0, FIRST);
  return (
    <>
      {shown.map(g => <KindGroup key={g.type} group={g} onPick={onChange} />)}
      {ordered.length > FIRST + 1 && (
        <button type="button" className="rl-chip rl-morefilters" aria-expanded={moreOpen} onClick={() => setMoreOpen(v => !v)}>
          {moreOpen ? 'Fewer filters' : `More filters (${ordered.length - FIRST})`}
        </button>
      )}
    </>
  );
}

/**
 * The shopper's page as it opens (17 Nov 2026, "Frames"): one piece fills the screen, a swipe brings the next, and the
 * last screen lists them all. The shopper's order is the shop's, with what can be bought first and, inside that, a
 * piece that has a photograph before one that has none -- so the reel never opens on an empty screen.
 */
function PhonePreview({ shop, pieces, emptyText = 'Pick pieces to see them here.' }) {
  const rank = (p) => (p.inStock > 0 ? 0 : 2) + (p.photo ? 0 : 1);
  const shown = pieces.filter(p => !p.hidden).map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map(x => x.p);
  const [first, next] = shown;
  const accent = shop?.accent || '#8b1a2b';
  return (
    <div>
      <p className="rl-colh" style={{ textAlign: 'center' }}>What the shopper sees</p>
      <div className="rl-phone" style={{ '--rl-accent': accent, '--rl-accent-ink': isLight(accent) ? '#16181d' : '#ffffff' }}>
        <div className="rl-ph-band">
          {shown.length > 1 ? <div className="rl-ph-segs" aria-hidden="true">{shown.map((p, i) => <i key={p.productId} className={i === 0 ? 'on' : ''} />)}</div> : null}
          <div className="rl-ph-shop">{shop?.shopName || 'Your shop'}</div>
        </div>
        {!first ? <p className="rl-ph-empty">{emptyText}</p> : (
          <>
            <div className={`rl-ph-shot${first.inStock > 0 ? '' : ' gone'}`}>
              {first.photo ? <img src={first.photo} alt="" /> : <span>Photo coming soon</span>}
            </div>
            <div className="rl-ph-panel">
              <div className="rl-ph-count">{shown.length > 1 ? `1 of ${shown.length} in this reel` : 'From our reel'}</div>
              <div className="rl-ph-name">{first.title}</div>
              <div className="rl-ph-price">{first.inStock > 0 ? priceText(first) : 'Sold out'}</div>
              {first.colour ? <div className="rl-ph-colour">{first.colour}, as in the reel</div> : null}
              <div className={`rl-ph-go${first.inStock > 0 ? '' : ' line'}`}>{first.inStock > 0 ? 'Add to bag' : 'Ask on WhatsApp'}</div>
              <div className="rl-ph-next">
                {next ? (
                  <>
                    <Thumb src={next.photo} size="sm" />
                    <span><small>Next in the reel</small><b>{next.title}</b></span>
                  </>
                ) : <span><small>{shown.length > 1 ? 'End of the reel' : 'After this'}</small><b>{shown.length > 1 ? 'See the whole look' : 'More from the shop'}</b></span>}
              </div>
            </div>
          </>
        )}
      </div>
      {shown.length > 1 ? <p className="rl-ph-note">One piece a screen. A swipe brings the next; the last screen lists all {shown.length}.</p> : null}
    </div>
  );
}

/** After saving: the link, its QR, the caption line, on / off, and the opens. */
function SharePanel({ link, manage, onSwitch, onDelete, busy, onQr }) {
  const url = link.shortUrl || link.pageUrl;
  // Only a title that says "Reel 12" has a number to put in the caption; digits elsewhere in a title are not one.
  const number = (/\breel\s+(\d+)\b/i.exec(link.title) || [])[1];
  const caption = number ? `Shop this look: link in bio, reel ${number}.` : 'Shop this look: link in bio.';
  return (
    <div className="rl-card rl-share">
      {url ? (
        <div className="rl-share-top">
          <button type="button" className="rl-qr" onClick={onQr} aria-label="Show the QR code bigger"><QRCodeCanvas value={url} size={92} level="M" marginSize={1} /></button>
          <div style={{ minWidth: 0 }}>
            <div className="rl-sub">Link for this reel</div>
            <div className="rl-url" style={{ margin: '4px 0 8px' }}>{url.replace(/^https?:\/\//, '')}</div>
            <div className="rl-row-actions">
              <button type="button" className="btn-secondary" onClick={() => copy(url)}>Copy link</button>
              <a className="btn-secondary" href={link.pageUrl || url} target="_blank" rel="noreferrer">Open</a>
            </div>
          </div>
        </div>
      ) : <span className="rl-warn">The link is not ready yet. Choose your online shop address in Settings, Online shop.</span>}
      <div>
        <div className="rl-sub">Caption line</div>
        <div className="rl-row-actions" style={{ justifyContent: 'space-between', marginTop: 4, flexWrap: 'nowrap' }}><span style={{ fontSize: 13.5 }}>{caption}</span><button type="button" className="btn-secondary" onClick={() => copy(caption, 'Caption')}>Copy</button></div>
      </div>
      <p className="rl-note">Where it works: a story's link sticker, your bio link, and WhatsApp or direct messages. Instagram does not let people tap a link in a caption.</p>
      {!link.active && <p className="rl-warn" style={{ margin: 0 }}>Switched off. Shoppers see "This look is no longer available" and your new arrivals.</p>}
      <div className="rl-row-actions" style={{ justifyContent: 'space-between' }}>
        <span className="rl-row-actions">
          {manage && <ReelSwitch on={link.active} disabled={busy} onChange={onSwitch} label={link.active ? 'Switch this reel link off' : 'Switch this reel link on'} />}
          <span className="rl-sub">{link.active ? 'Live' : 'Off'}</span>
        </span>
        <span className="rl-sub">Opened by {link.opened.toLocaleString('en-IN')} {link.opened === 1 ? 'person' : 'people'}</span>
      </div>
      {manage && <button type="button" className="btn-secondary" disabled={busy} onClick={onDelete} style={{ color: 'var(--accent-danger)', justifySelf: 'start' }}>Delete reel link</button>}
    </div>
  );
}

/**
 * One editor per reel link: going from one straight to another (Back, Forward, or "new" becoming the saved one) starts
 * a fresh editor, so the last one's pieces and "changed" mark never carry over.
 */
export default function ReelLinkEditPage() {
  const { id } = useParams();
  return <ReelLinkEdit key={id || 'new'} />;
}

function ReelLinkEdit() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const { can } = usePermission();
  const manage = can('reel_link:manage');

  const overview = useReelOverview();
  const existing = useReelLink(isNew ? null : id);
  const next = useNextReelTitle({ enabled: isNew && manage });
  const create = useCreateReelLink();
  const update = useUpdateReelLink(id);
  const switcher = useSwitchReelLink(id);
  const remove = useDeleteReelLink();

  const [title, setTitle] = useState('');
  const [reelUrl, setReelUrl] = useState('');
  const [playing, setPlaying] = useState(false);
  const [pieces, setPieces] = useState([]);
  // 7 Dec 2026: 'PICK' = hand-picked pieces (up to 12); 'KIND' = everything of one kind from the shop's Settings lists,
  // kept up to date by itself (kind = { type, value, label, typeLabel }).
  const [mode, setMode] = useState('PICK');
  const [kind, setKind] = useState(null);
  const [titleTouched, setTitleTouched] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [dragFrom, setDragFrom] = useState(null);
  const [dragOver, setDragOver] = useState(null);
  // Read in the same tick it is set: a double-click delivers both clicks before React re-renders a disabled button.
  const inFlight = useRef(false);

  // Unsaved changes: the browser asks before the tab is closed or reloaded, and the page's own ways out ask too.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  // The page's own ways out ask in the app's own box (it was the browser's confirm(), 17 Nov 2026: no native boxes).
  const [leaveTo, setLeaveTo] = useState(null);
  const leave = (to) => { if (dirty) setLeaveTo(to); else navigate(to); };
  // Every other way out inside the app asks too: the sidebar, the top bar, a link in the page. Caught before React
  // sees the click (capture, on the document), so the link does not navigate; a new tab or another site is left alone.
  useEffect(() => {
    if (!dirty) return undefined;
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(`${url.pathname}${url.search}${url.hash}`);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [dirty]);

  // The saved reel link fills the form once; after that the form is the person's until they save.
  const fillFrom = (d) => { setTitle(d.title); setReelUrl(d.reelUrl || ''); setPieces(d.kind ? [] : d.pieces); setMode(d.kind ? 'KIND' : 'PICK'); setKind(d.kind || null); };
  useEffect(() => {
    if (!isNew && existing.data && !loaded) { fillFrom(existing.data); setLoaded(true); }
  }, [isNew, existing.data, loaded]);
  useEffect(() => { if (isNew && next.data?.title && !title) setTitle(next.data.title); }, [isNew, next.data, title]);

  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState(null);
  // A kind to narrow the picker by (A), separate from the link's own kind (B).
  const [pickKind, setPickKind] = useState(null);
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const kinds = useReelKinds({ enabled: manage });
  const search = usePieceSearch(debounced, { enabled: manage && mode === 'PICK', filter, kind: pickKind });
  // What an "everything of one kind" link shows right now: for the preview beside it.
  const kindSearch = usePieceSearch('', { enabled: manage && mode === 'KIND' && !!kind, kind });

  const position = useMemo(() => new Map(pieces.map((p, i) => [p.productId, i + 1])), [pieces]);
  const change = (fn) => { setPieces(fn); setDirty(true); };
  const addAll = (list) => change(have => [...have, ...list.filter(p => !have.some(h => h.productId === p.productId)).map(p => ({ ...p, colour: p.colours?.[0] ?? null }))].slice(0, MAX));
  const chooseKind = (k) => {
    setKind(k); setDirty(true);
    // A new link's title follows the kind until the person types their own ("Wedding", "Kalamkari").
    if (k && (isNew ? !titleTouched : false)) setTitle(k.label);
  };
  const toggle = (p) => change(list => list.some(x => x.productId === p.productId)
    ? list.filter(x => x.productId !== p.productId)
    : list.length >= MAX ? list : [...list, { ...p, colour: p.colours?.[0] ?? null }]);
  const moveTo = (from, to) => change(list => { if (to < 0 || to >= list.length || from === to) return list; const out = [...list]; const [x] = out.splice(from, 1); out.splice(to, 0, x); return out; });
  const drop = (i) => change(list => list.filter((_, k) => k !== i));
  const setColour = (i, colour) => change(list => list.map((p, k) => (k === i ? { ...p, colour } : p)));

  if (overview.isLoading || (!isNew && existing.isLoading)) return <PageLoader />;
  if (!isNew && existing.isError) {
    return (
      <div className="rl-page"><style>{RL_CSS}</style>
        <div className="rl-card"><h2 style={{ marginTop: 0 }}>This reel link is not here</h2><p className="rl-note">{existing.error?.message || 'It may have been deleted.'}</p>
          <Link className="btn-secondary" style={{ marginTop: 12, display: 'inline-flex' }} to="/reel-links">Back to reel links</Link></div>
      </div>
    );
  }
  if (isNew && !manage) return <div className="rl-page"><div className="rl-card">You cannot make reel links. Ask the shop owner.</div></div>;

  const saving = create.isPending || update.isPending;
  const save = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (mode === 'KIND' && !kind) { inFlight.current = false; toast.error('Choose the kind this link shows, for example an occasion or a craft.'); return; }
    const body = mode === 'KIND'
      ? { title, reelUrl, kind: { type: kind.type, value: kind.value } }
      : { title, reelUrl, pieces: pieces.map(p => ({ productId: p.productId, colour: p.colour })), ...(existing.data?.kind ? { kind: null } : {}) };
    try {
      if (isNew) {
        const made = await create.mutateAsync(body);
        setDirty(false);
        toast.success('Reel link saved. Copy the link on the right.');
        navigate(`/reel-links/${made.id}`, { replace: true });
      } else {
        const saved = await update.mutateAsync(body);
        setPieces(saved.kind ? [] : saved.pieces); setDirty(false);
        toast.success('Changes saved. The link stays the same.');
      }
    } catch (e) { toast.error(e?.message || 'The reel link could not be saved.'); }
    finally { inFlight.current = false; }
  };
  const discard = () => { if (existing.data) fillFrom(existing.data); else { setPieces([]); setReelUrl(''); setTitle(next.data?.title ?? ''); setMode('PICK'); setKind(null); } setDirty(false); };
  const switchTo = async (on) => {
    try { await switcher.mutateAsync(on); toast.success(on ? 'Reel link switched on' : 'Reel link switched off'); }
    catch (e) { toast.error(e?.message || 'That did not work. Try again.'); }
  };

  const link = !isNew ? existing.data : null;
  const found = search.data ?? [];
  const full = pieces.length >= MAX;
  // The pieces of the chosen kind not in the reel yet: what "Add all" would add.
  const notIn = found.filter(f => !position.get(f.productId));
  // Someone who may only look (no reel_link:manage) sees the saved link's own first pieces instead.
  // Only for a chosen kind: with none, the search's key is the plain picker's, whose pieces must not show here.
  const kindShown = !kind ? [] : manage ? (kindSearch.data ?? []) : (link?.kind ? link.pieces ?? [] : []);
  // How many pieces the kind has: the saved link's count, else the Settings list's count for that value.
  const kindCount = (link?.kind && kind && link.kind.type === kind.type && link.kind.value === kind.value ? link.kindCount : null) ?? kind?.count ?? kindShown.length;
  const previewPieces = mode === 'KIND' ? kindShown.slice(0, MAX).map(p => ({ ...p, colour: null })) : pieces;

  return (
    <div className="rl-page">
      <style>{RL_CSS}</style>
      <header className="rl-head">
        <div>
          <Link to="/reel-links" onClick={(e) => { e.preventDefault(); leave('/reel-links'); }} className="rl-crumb"><ArrowLeft size={14} /> Reel links</Link>
          <div className="page-title-row">
            <h1>{isNew ? 'New reel link' : link.title}</h1>
            <PageHelp id="reel-links" />
          </div>
        </div>
        {manage && (
          <div className="rl-row-actions">
            {dirty && <span className="rl-unsaved">Changes not saved</span>}
            {!isNew && dirty && <button type="button" className="btn-secondary" onClick={discard}>Discard</button>}
            {isNew && <button type="button" className="btn-secondary" onClick={() => leave('/reel-links')}>Cancel</button>}
            <button type="button" className="btn-primary" disabled={saving || (!isNew && !dirty)} onClick={save}>{saving ? 'Saving…' : isNew ? 'Save and get link' : 'Save changes'}</button>
          </div>
        )}
      </header>

      <div className={`rl-studio${manage ? '' : ' view'}`}>
        {manage ? (
          <section className="rl-card rl-a-pick" aria-label="Pick the pieces in the reel">
            <div className="rl-seg" role="group" aria-label="This link shows">
              <button type="button" aria-pressed={mode === 'PICK'} onClick={() => { if (mode !== 'PICK') { setMode('PICK'); setDirty(true); } }}>Hand-picked pieces</button>
              <button type="button" aria-pressed={mode === 'KIND'} onClick={() => { if (mode !== 'KIND') { setMode('KIND'); setDirty(true); } }}>Everything of one kind</button>
            </div>
            {mode === 'KIND' ? (
              <>
                <p className="rl-colh">1. Choose the kind</p>
                <div className="rl-chips" role="group" aria-label="Kind">
                  <KindChips kinds={kinds.data} value={kind} onChange={chooseKind} />
                </div>
                <p className="rl-note" style={{ marginTop: 10 }}>
                  The link shows every published piece of this kind, newest first, up to {link?.kindMax ?? 60}. It keeps itself up to date: a new piece of this kind joins by itself, a sold-out one moves to the end, and one you bin or unpublish drops off.
                </p>
                {kind && (kindSearch.isLoading ? <p className="rl-note" style={{ marginTop: 14 }}>Finding pieces…</p>
                  : kindShown.length === 0 ? <p className="rl-note" style={{ marginTop: 14 }}>No published pieces are {kind.label} yet. Give pieces this {kind.typeLabel?.toLowerCase() || 'kind'} on their product page, and they show here.</p>
                  : (
                    <div className="rl-pick" aria-live="polite">
                      {kindShown.map(p => (
                        <div key={p.productId} className="rl-tile" style={{ cursor: 'default' }}>
                          <span className="ph" style={{ display: 'block' }}>
                            <Thumb src={p.photo} size="lg" />
                            {!(p.inStock > 0) && <span className="so">Out of stock</span>}
                          </span>
                          <span className="cap" style={{ display: 'block' }}>{p.title}<small>{priceText(p)}</small></span>
                        </div>
                      ))}
                    </div>
                  ))}
              </>
            ) : (<>
            <p className="rl-colh">1. Pick the pieces in the reel</p>
            <input className="input-field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, product code or SKU, or scan a barcode" aria-label="Search pieces" />
            <div className="rl-chips" role="group" aria-label="Show">
              {FILTERS.map(f => <button key={f.label} type="button" className={`rl-chip${filter === f.key ? ' on' : ''}`} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</button>)}
            </div>
            {/* Narrow by the shop's own lists (craft, occasion, saree type...), then pick (7 Dec 2026). */}
            <div className="rl-chips" role="group" aria-label="By kind">
              <KindChips kinds={kinds.data} value={pickKind} onChange={setPickKind} />
            </div>
            {pickKind && notIn.length > 0 && !full && (
              <p className="rl-note" style={{ margin: '10px 0 0' }}>
                {found.length} {found.length === 1 ? 'piece is' : 'pieces are'} {pickKind.label}.{' '}
                <button type="button" className="rl-link" onClick={() => addAll(notIn)}>
                  {notIn.length + pieces.length > MAX ? `Add the first ${MAX - pieces.length}` : notIn.length === found.length ? 'Add all' : `Add the other ${notIn.length}`}
                </button>{' '}or tap the ones you want.
              </p>
            )}
            {full && <p className="rl-warn" style={{ margin: '10px 0 0' }}>A reel link holds up to {MAX} pieces. Tap a chosen piece to take it out.</p>}
            {search.isLoading ? <p className="rl-note" style={{ marginTop: 14 }}>Finding pieces…</p>
              : found.length === 0 && !pieces.length ? <p className="rl-note" style={{ marginTop: 14 }}>{debounced ? `No published pieces match "${debounced}".` : filter ? 'No published pieces here yet.' : 'No published pieces yet. Publish a product to put it in a reel.'}</p>
              : (
                <div className="rl-pick" aria-live="polite">
                  {/* The chosen pieces stay in view even when the search moves on, so they can be taken out here too. */}
                  {[...pieces.filter(p => !found.some(f => f.productId === p.productId)), ...found].map(p => {
                    const n = position.get(p.productId);
                    const blocked = !n && full;
                    return (
                      <button type="button" key={p.productId} className={`rl-tile${n ? ' in' : ''}${blocked ? ' full' : ''}`} disabled={blocked}
                        aria-pressed={!!n} aria-label={`${p.title}${n ? `, number ${n} in the reel` : ''}`} onClick={() => toggle(p)}>
                        <span className="ph" style={{ display: 'block' }}>
                          <Thumb src={p.photo} size="lg" />
                          {n && <span className="n">{n}</span>}
                          {!(p.inStock > 0) && <span className="so">Out of stock</span>}
                        </span>
                        <span className="cap" style={{ display: 'block' }}>{p.title}<small>{priceText(p)}</small></span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>)}
          </section>
        ) : null}

        <section className="rl-card rl-a-order" aria-label="The reel's pieces in order">
          {mode === 'KIND' ? (
            <>
              <p className="rl-colh">{manage ? '2. ' : ''}What this link shows</p>
              {kind ? (
                <div className="rl-kindsum">
                  {kind.typeLabel ? <small>{kind.typeLabel}</small> : null}
                  <b>{kind.label}</b>
                  <span>{kindCount} {kindCount === 1 ? 'piece' : 'pieces'} now, in stock first. New ones join by themselves.</span>
                </div>
              ) : <p className="rl-note" style={{ marginBottom: 14 }}>Choose a kind first: an occasion, a craft, a saree type...</p>}
            </>
          ) : (<>
          <p className="rl-colh">{manage ? '2. ' : ''}Order them as they appear ({pieces.length} of {MAX})</p>
          {pieces.length === 0 ? <p className="rl-note" style={{ marginBottom: 14 }}>No pieces yet. Tap the pieces the reel shows{manage ? ' in your products' : ''}.</p> : (
            <div style={{ marginBottom: 8 }}>
              {pieces.map((p, i) => (
                <div key={p.productId} className={`rl-line${dragFrom === i ? ' drag' : ''}${dragOver === i && dragFrom !== i ? ' over' : ''}`}
                  draggable={manage} onDragStart={() => setDragFrom(i)} onDragEnd={() => { setDragFrom(null); setDragOver(null); }}
                  onDragOver={(e) => { if (dragFrom === null) return; e.preventDefault(); setDragOver(i); }}
                  onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) moveTo(dragFrom, i); setDragFrom(null); setDragOver(null); }}>
                  <span className="rl-grip" aria-hidden="true">{manage && <GripVertical size={16} />}</span>
                  <span className="rl-line-ph"><Thumb src={p.photo} size="sm" /><span className="rl-num" aria-hidden="true">{i + 1}</span></span>
                  <div style={{ minWidth: 0 }}>
                    <div className="rl-line-name" title={p.title}>{p.title}</div>
                    <div className="rl-line-sub">
                      {priceText(p)} · {stockText(p)}
                      {/* One colour (or one chosen elsewhere): said on the same line. More than one: picked below. */}
                      {!(p.colours?.length > 1 && manage) && (p.colour || p.colours?.[0]) ? ` · ${p.colour || p.colours[0]}` : ''}
                    </div>
                    {p.hidden ? <div className="rl-warn rl-line-sub">Not shown to shoppers: {p.hidden.toLowerCase()}.</div>
                      : !(p.inStock > 0) ? <div className="rl-warn rl-line-sub">Sold out. Shoppers see it last, greyed.</div> : null}
                    {p.colours?.length > 1 && manage && (
                      <div className="rl-colour">
                        <Select aria-label={`Colour of ${p.title}`} value={p.colour ?? ''} onChange={(e) => setColour(i, e.target.value || null)}>
                          {p.colours.map(c => <option key={c} value={c}>{c}</option>)}
                        </Select>
                      </div>
                    )}
                  </div>
                  {manage && (
                    <div className="rl-order">
                      <button type="button" className="rl-icon-btn" aria-label={`Move ${p.title} up`} disabled={i === 0} onClick={() => moveTo(i, i - 1)}><ArrowUp size={15} /></button>
                      <button type="button" className="rl-icon-btn" aria-label={`Move ${p.title} down`} disabled={i === pieces.length - 1} onClick={() => moveTo(i, i + 1)}><ArrowDown size={15} /></button>
                      <button type="button" className="rl-icon-btn" aria-label={`Remove ${p.title}`} onClick={() => drop(i)}><X size={15} /></button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          </>)}
          <label className="rl-field" style={{ marginTop: 14 }}><span>Title the shopper sees</span>
            <input className="input-field" value={title} maxLength={80} disabled={!manage} onChange={(e) => { setTitle(e.target.value); setTitleTouched(true); setDirty(true); }} placeholder="Reel 12: Diwali silk edit" />
          </label>
          <label className="rl-field" style={{ marginBottom: 0 }}><span>Instagram reel address (optional)</span>
            <div className="rl-urlrow">
              <input className="input-field" value={reelUrl} disabled={!manage} onChange={(e) => { setReelUrl(e.target.value); setDirty(true); }} placeholder="https://www.instagram.com/reel/..." />
              {instagramPlayer(reelUrl) && <button type="button" className="btn-secondary" onClick={(e) => { e.preventDefault(); setPlaying(true); }}>Play reel</button>}
            </div>
          </label>
          {/* What the address does, in words (17 Nov: shoppers get a "Watch reel" link to Instagram). */}
          <p className="rl-note" style={{ margin: '6px 0 0' }}>
            {reelUrl && !instagramPlayer(reelUrl) ? 'Paste the reel\'s Instagram address (instagram.com/reel/...) to play it here and give shoppers a "Watch reel" link.'
              : 'Plays here with "Play reel". Shoppers on the link\'s page get a "Watch reel" button that opens it on Instagram.'}
          </p>
          {playing && <ReelVideoDialog reelUrl={reelUrl} title={title} onClose={() => setPlaying(false)} />}
        </section>

        <aside className="rl-sticky rl-a-side">
          <PhonePreview shop={overview.data} pieces={previewPieces} emptyText={mode === 'KIND' ? 'Choose a kind to see its pieces here.' : undefined} />
          {link ? <SharePanel link={link} manage={manage} busy={switcher.isPending || remove.isPending} onSwitch={switchTo} onDelete={() => setConfirmDelete(true)} onQr={() => setQrOpen(true)} />
            : <div className="rl-card"><b>Link and QR code</b><p className="rl-note" style={{ marginTop: 4 }}>Save to get this reel's link, its QR code and a caption line to copy.</p></div>}
        </aside>
      </div>

      <QrDialog url={qrOpen && link ? (link.shortUrl || link.pageUrl) : null} name={link?.code} title={link?.title} onClose={() => setQrOpen(false)} />
      <ConfirmModal
        isOpen={!!leaveTo}
        onClose={() => setLeaveTo(null)}
        title="Leave without saving?"
        message="Your changes to this reel link will be lost."
        confirmText="Leave"
        confirmStyle="danger"
        onConfirm={() => navigate(leaveTo)}
      />
      <ConfirmModal
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this reel link?"
        message="It goes from your list and your bio page. Anyone who opens the link sees that the look is no longer available, with your new arrivals."
        confirmText="Delete"
        confirmStyle="danger"
        onConfirm={async () => {
          try { await remove.mutateAsync(id); toast.success('Reel link deleted'); navigate('/reel-links', { replace: true }); }
          catch (e) { toast.error(e?.message || 'It could not be deleted.'); throw e; }
        }}
      />
    </div>
  );
}
