import React, { useEffect, useRef, useState } from 'react';
import { shrinkForUpload, MAX_PICK_BYTES } from '../../services/image.service';
import { Image as ImageIcon, Upload, Trash2, ArrowUp, ArrowDown, Eye, EyeOff, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  useShopBanners, useAddBanner, useEditBanner, useReorderBanners, useRemoveBanner,
  useAnnouncement, useSaveAnnouncement
} from '../../hooks/useOnlineShop';
import ConfirmModal from '../ConfirmModal';
import Select from '../common/Select';
import DateField from '../common/DateField';
import TickWarning from '../common/TickWarning';

/**
 * Settings -> Online shop -> Banners: the pictures across the top of the shop, the way every shop
 * the owner buys from has them.
 *
 * Three things a banner can do when it is tapped, and no more: nothing, a search, or one product.
 * "Silk sarees" pointing at a search for silk needs no collections feature and cannot go stale --
 * if the shop stops selling silk the banner lands on an empty search that says so, rather than on
 * a broken page. A product code is checked by the server before it is saved, so the owner hears
 * about a wrong code here and not from a customer.
 *
 * Order is changed with up and down rather than by dragging: the owner may well be doing this on
 * a phone behind the counter, where dragging a row inside a scrolling page is a fight.
 */

const MAX_BANNERS = 6;
const MAX_BYTES = 15 * 1024 * 1024;

/* One banner shape (29 Oct), the server's rule said early: 3 times as wide as tall, a tenth either way,
   1200 across at least. Checked before uploading so a wrong picture is refused at once, not after it. */
const SHAPE = { ratio: 3, give: 0.1, minWidth: 1200, example: '1920 × 640' };
const rightShape = (w, h) => w / h >= SHAPE.ratio * (1 - SHAPE.give) && w / h <= SHAPE.ratio * (1 + SHAPE.give);
function shapeProblem(w, h) {
  if (!rightShape(w, h)) return `A banner must be 3 times as wide as it is tall, for example ${SHAPE.example} pixels. This picture is ${w} × ${h}. Crop it to that shape and choose it again.`;
  if (w < SHAPE.minWidth) return `This picture is ${w} × ${h}, too small to stay sharp on a laptop. Use one at least ${SHAPE.minWidth} pixels wide, for example ${SHAPE.example}.`;
  return null;
}
/* The size it is SHOWN at: the browser turns a sideways phone photo the right way up, as the server does. */
const sizeOf = (dataUrl) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
  img.onerror = () => resolve(null); // unreadable: the server says why
  img.src = dataUrl;
});

const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(new Error('That file could not be read.'));
  r.readAsDataURL(file);
});

const card = { padding: '20px 22px', marginBottom: '16px' };
const h3 = { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 600, margin: '0 0 4px', color: 'var(--text-primary)' };
const hint = { fontSize: '12px', color: 'var(--text-secondary)', margin: '0 0 14px' };
const label = { display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' };
const tiny = { padding: '5px 9px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' };

/** Where a banner goes, shared by the row being edited and the one being added. */
function LinkFields({ kind, value, onKind, onValue, idPrefix }) {
  return (
    <div style={{ display: 'grid', gap: '10px', gridTemplateColumns: 'minmax(150px, 200px) 1fr' }}>
      <div>
        <label style={label} htmlFor={`${idPrefix}-kind`}>When tapped</label>
        <Select id={`${idPrefix}-kind`} className="input-field" value={kind} onChange={(e) => onKind(e.target.value)} style={{ width: '100%' }}>
          <option value="NONE">Nothing happens</option>
          <option value="SEARCH">Search for something</option>
          <option value="PRODUCT">Open one product</option>
        </Select>
      </div>
      {kind === 'NONE' ? <div /> : (
        <div>
          <label style={label} htmlFor={`${idPrefix}-value`}>
            {kind === 'SEARCH' ? 'Search for' : 'Product code'}
          </label>
          <input id={`${idPrefix}-value`} className="input-field" value={value} maxLength={120}
            onChange={(e) => onValue(e.target.value)} style={{ width: '100%' }}
            placeholder={kind === 'SEARCH' ? 'silk' : 'SAR-0012'} />
        </div>
      )}
    </div>
  );
}

/** Where a banner shows on the shop (24 Oct). One banner may be in several; none = kept but hidden. */
const PLACES = [
  { k: 'HOME_TOP', label: 'Home: top slider' },
  { k: 'HOME_MIDDLE', label: 'Home: between products' },
  { k: 'PRODUCT', label: 'Product page' }
];

function PlaceChips({ value, onChange }) {
  const flip = (k) => onChange(value.includes(k) ? value.filter(x => x !== k) : PLACES.map(p => p.k).filter(x => x === k || value.includes(x)));
  return (
    <div>
      <span style={label}>Show on</span>
      <div role="group" aria-label="Show on" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {PLACES.map(p => {
          const on = value.includes(p.k);
          return (
            <button key={p.k} type="button" role="checkbox" aria-checked={on} onClick={() => flip(p.k)}
              style={{
                padding: '6px 11px', borderRadius: '999px', fontSize: '12px', cursor: 'pointer',
                border: `1px solid ${on ? 'var(--accent-primary, #1f4d36)' : 'var(--border-light)'}`,
                background: on ? 'var(--bg-hover)' : 'transparent', color: on ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontWeight: on ? 600 : 400
              }}>
              {on ? '✓ ' : ''}{p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** "Show from / until": optional days in the shop's own time zone; empty means no limit. */
function DateFields({ from, until, onFrom, onUntil, idPrefix }) {
  return (
    <div style={{ display: 'grid', gap: '10px', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
      <div>
        <label style={label} htmlFor={`${idPrefix}-from`}>Show from (optional)</label>
        <DateField id={`${idPrefix}-from`} aria-label="Show from" placeholder="From now" value={from} max={until || undefined}
          onChange={onFrom} style={{ width: '100%' }} />
      </div>
      <div>
        <label style={label} htmlFor={`${idPrefix}-until`}>Show until (optional)</label>
        <DateField id={`${idPrefix}-until`} aria-label="Show until" placeholder="No end" value={until} min={from || undefined}
          onChange={onUntil} style={{ width: '100%' }} />
      </div>
    </div>
  );
}

const shortDay = (d) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');

/** What the shop shows of it right now, in a word. */
function StateTag({ state, from }) {
  const s = {
    LIVE: ['Showing now', 'rgba(16,185,129,.12)', 'rgb(16,140,90)'],
    SOON: [`Starts ${shortDay(from)}`, 'rgba(245,158,11,.14)', 'rgb(180,110,10)'],
    ENDED: ['Ended', 'rgba(107,114,128,.14)', 'rgb(90,96,108)'],
    OFF: ['Hidden', 'rgba(107,114,128,.14)', 'rgb(90,96,108)'],
    NOWHERE: ['Not placed anywhere', 'rgba(220,38,38,.10)', 'rgb(185,28,28)']
  }[state];
  if (!s) return null;
  return <span data-state={state} style={{ fontSize: '11px', fontWeight: 600, padding: '3px 9px', borderRadius: '999px', background: s[1], color: s[2], whiteSpace: 'nowrap' }}>{s[0]}</span>;
}

/** One banner, with its own unsaved changes. */
function Row({ banner, index, count, onMove, busy }) {
  const edit = useEditBanner();
  const remove = useRemoveBanner();
  const [asking, setAsking] = useState(false);

  const fromBanner = () => ({
    heading: banner.heading ?? '', subtext: banner.subtext ?? '',
    linkKind: banner.linkKind ?? 'NONE', linkValue: banner.linkValue ?? '',
    placements: banner.placements ?? ['HOME_TOP'], showFrom: banner.showFrom ?? '', showUntil: banner.showUntil ?? ''
  });
  const [form, setForm] = useState(fromBanner);

  // Reset when the server sends a different truth back -- after a reorder, say, every row is
  // handed a new object and a half-typed heading in another row must not be carried over to it.
  useEffect(() => {
    setForm(fromBanner());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [banner.id, banner.heading, banner.subtext, banner.linkKind, banner.linkValue, (banner.placements ?? []).join(), banner.showFrom, banner.showUntil]);

  const changed =
    form.heading !== (banner.heading ?? '') ||
    form.subtext !== (banner.subtext ?? '') ||
    form.linkKind !== (banner.linkKind ?? 'NONE') ||
    form.linkValue !== (banner.linkValue ?? '') ||
    form.placements.join() !== (banner.placements ?? ['HOME_TOP']).join() ||
    form.showFrom !== (banner.showFrom ?? '') ||
    form.showUntil !== (banner.showUntil ?? '');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const working = busy || edit.isPending || remove.isPending;

  /* Removing is for good: the picture is deleted from storage, not just unhooked. So it is asked
     properly, naming what goes, rather than with a grey browser box. Hiding is the undoable one. */
  const drop = () => remove.mutateAsync(banner.id).then(() => setAsking(false));

  return (
    <li style={{
      border: '1px solid var(--border-light)', borderRadius: '10px', padding: '12px',
      marginBottom: '10px', opacity: banner.active ? 1 : 0.62
    }}>
      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
        {/* The banner shape, whole, as the shop page shows it. */}
        <div style={{ flex: '0 0 auto', width: '168px' }}>
          <img src={banner.imageUrl} alt=""
            style={{ width: '100%', aspectRatio: '3 / 1', objectFit: 'contain', background: 'var(--bg-secondary, #f4f4f5)', borderRadius: '7px', border: '1px solid var(--border-light)', display: 'block' }} />
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
            {banner.width} × {banner.height}
          </div>
          {/* Put up before the one-shape rule: it still shows, whole, with bands at its sides. */}
          {!rightShape(banner.width, banner.height) ? (
            <div style={{ fontSize: '11px', color: 'var(--warning, #b45309)', marginTop: '4px', lineHeight: 1.35 }}>
              Not the banner shape. Replace it with a {SHAPE.example} picture so it fills the banner.
            </div>
          ) : null}
          <div style={{ marginTop: '6px' }}><StateTag state={banner.state} from={banner.showFrom} /></div>
        </div>

        <div style={{ flex: '1 1 280px', minWidth: 0, display: 'grid', gap: '10px' }}>
          <div style={{ display: 'grid', gap: '10px', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
            <div>
              <label style={label} htmlFor={`b-${banner.id}-h`}>Big words (optional)</label>
              <input id={`b-${banner.id}-h`} className="input-field" value={form.heading} maxLength={60}
                onChange={(e) => set('heading', e.target.value)} placeholder="Festival collection" style={{ width: '100%' }} />
            </div>
            <div>
              <label style={label} htmlFor={`b-${banner.id}-s`}>Small words (optional)</label>
              <input id={`b-${banner.id}-s`} className="input-field" value={form.subtext} maxLength={120}
                onChange={(e) => set('subtext', e.target.value)} placeholder="New silks just in" style={{ width: '100%' }} />
            </div>
          </div>

          <LinkFields idPrefix={`b-${banner.id}`} kind={form.linkKind} value={form.linkValue}
            onKind={(k) => setForm(f => ({ ...f, linkKind: k, linkValue: k === 'NONE' ? '' : f.linkValue }))}
            onValue={(v) => set('linkValue', v)} />

          <PlaceChips value={form.placements} onChange={(v) => set('placements', v)} />
          <DateFields idPrefix={`b-${banner.id}`} from={form.showFrom} until={form.showUntil}
            onFrom={(v) => set('showFrom', v)} onUntil={(v) => set('showUntil', v)} />

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn-primary" style={tiny} disabled={!changed || working}
              onClick={() => edit.mutate({ id: banner.id, ...form })}>
              {edit.isPending ? <Loader2 size={12} className="animate-spin" /> : null} Save
            </button>
            <button type="button" className="btn-secondary" style={tiny} disabled={working}
              onClick={() => edit.mutate({ id: banner.id, active: !banner.active })}>
              {banner.active ? <><EyeOff size={13} /> Hide it</> : <><Eye size={13} /> Show it</>}
            </button>
            <button type="button" className="btn-secondary" style={tiny} disabled={working || index === 0}
              onClick={() => onMove(index, -1)} aria-label="Move this banner earlier"><ArrowUp size={13} /></button>
            <button type="button" className="btn-secondary" style={tiny} disabled={working || index === count - 1}
              onClick={() => onMove(index, 1)} aria-label="Move this banner later"><ArrowDown size={13} /></button>
            <button type="button" className="btn-secondary" style={{ ...tiny, marginLeft: 'auto', color: 'var(--danger, #dc2626)' }}
              disabled={working} onClick={() => setAsking(true)}><Trash2 size={13} /> Remove</button>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={asking}
        onClose={() => setAsking(false)}
        onConfirm={drop}
        title="Remove this banner?"
        message={
          (banner.heading ? `"${banner.heading}" ` : 'This banner ') +
          'comes off your shop straight away and the picture is deleted for good. If you only want ' +
          'it off the shop for now, use Hide it instead.'
        }
        confirmText="Remove it"
        confirmStyle="danger"
      />
    </li>
  );
}

export default function ShopBanners() {
  const { data: banners, isLoading } = useShopBanners();
  const add = useAddBanner();
  const reorder = useReorderBanners();
  const fileRef = useRef(null);

  const [picked, setPicked] = useState(null); // { dataUrl, name }
  const blank = { heading: '', subtext: '', linkKind: 'NONE', linkValue: '', placements: ['HOME_TOP'], showFrom: '', showUntil: '' };
  const [draft, setDraft] = useState(blank);

  const list = banners ?? [];
  const full = list.length >= MAX_BANNERS;

  const choose = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    if (picked.size > MAX_PICK_BYTES) return toast.error('That file is far bigger than a photo. Save it as a JPEG and choose it again.');
    if (/heic|heif/i.test(picked.type) || /\.(heic|heif)$/i.test(picked.name)) {
      return toast.error('This is an iPhone HEIC photo. Share it as a JPEG (or set the camera to "Most Compatible") and choose it again.');
    }
    // A big photo is made smaller here instead of being refused (owner 9 Dec); the server still checks 15 MB.
    const file = await shrinkForUpload(picked);
    if (file.size > MAX_BYTES) return toast.error('That picture is still larger than 15 MB after making it smaller. Save it as a JPEG and choose it again.');
    try {
      const dataUrl = await readAsDataUrl(file);
      const size = await sizeOf(dataUrl);
      const problem = size && shapeProblem(size.w, size.h);
      if (problem) return toast.error(problem);
      setPicked({ dataUrl, name: file.name });
    } catch (err) { toast.error(err?.message || 'That picture could not be read.'); }
  };

  const put = () => {
    add.mutate({ base64: picked.dataUrl, ...draft }, {
      onSuccess: () => { setPicked(null); setDraft(blank); }
    });
  };

  /** Swap with the neighbour, and send the whole order -- the server takes the list, not a move. */
  const move = (index, by) => {
    const ids = list.map(b => b.id);
    const to = index + by;
    if (to < 0 || to >= ids.length) return;
    [ids[index], ids[to]] = [ids[to], ids[index]];
    reorder.mutate(ids);
  };

  if (isLoading) {
    return <div className="card" style={{ ...card, color: 'var(--text-muted)' }}><Loader2 size={16} className="animate-spin" /> Loading…</div>;
  }

  return (
    <>
    <AnnouncementBar />
    <div className="card" style={card}>
      <h3 style={h3}><ImageIcon size={16} /> Banners</h3>
      <p style={hint}>
        Pictures on your shop. Choose where each one shows — the slider at the top of the home page,
        between the products, or on every product page — and, if you like, the days it shows. Every banner
        is one shape: <strong>3 times as wide as it is tall, 1920 × 640 pixels is best</strong> (at least
        1200 wide). Pictures of other shapes are refused, so the whole banner shows on every phone and laptop.
      </p>

      {list.length > 0 && (
        <ul style={{ listStyle: 'none', margin: '0 0 16px', padding: 0 }}>
          {list.map((b, i) => (
            <Row key={b.id} banner={b} index={i} count={list.length} onMove={move} busy={reorder.isPending} />
          ))}
        </ul>
      )}

      {/* ── Adding one ───────────────────────────────────────────────────────────────── */}
      {picked ? (
        <div style={{ border: '1px dashed var(--border-light)', borderRadius: '10px', padding: '12px' }}>
          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
            <div style={{ flex: '0 0 auto', width: '168px' }}>
              <img src={picked.dataUrl} alt="The banner you chose"
                style={{ width: '100%', aspectRatio: '3 / 1', objectFit: 'contain', background: 'var(--bg-secondary, #f4f4f5)', borderRadius: '7px', border: '1px solid var(--border-light)', display: 'block' }} />
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', overflowWrap: 'anywhere' }}>{picked.name}</div>
            </div>
            <div style={{ flex: '1 1 280px', minWidth: 0, display: 'grid', gap: '10px' }}>
              <div style={{ display: 'grid', gap: '10px', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
                <div>
                  <label style={label} htmlFor="nb-h">Big words (optional)</label>
                  <input id="nb-h" className="input-field" value={draft.heading} maxLength={60}
                    onChange={(e) => setDraft(d => ({ ...d, heading: e.target.value }))} placeholder="Festival collection" style={{ width: '100%' }} />
                </div>
                <div>
                  <label style={label} htmlFor="nb-s">Small words (optional)</label>
                  <input id="nb-s" className="input-field" value={draft.subtext} maxLength={120}
                    onChange={(e) => setDraft(d => ({ ...d, subtext: e.target.value }))} placeholder="New silks just in" style={{ width: '100%' }} />
                </div>
              </div>
              <LinkFields idPrefix="nb" kind={draft.linkKind} value={draft.linkValue}
                onKind={(k) => setDraft(d => ({ ...d, linkKind: k, linkValue: k === 'NONE' ? '' : d.linkValue }))}
                onValue={(v) => setDraft(d => ({ ...d, linkValue: v }))} />
              <PlaceChips value={draft.placements} onChange={(v) => setDraft(d => ({ ...d, placements: v }))} />
              <DateFields idPrefix="nb" from={draft.showFrom} until={draft.showUntil}
                onFrom={(v) => setDraft(d => ({ ...d, showFrom: v }))} onUntil={(v) => setDraft(d => ({ ...d, showUntil: v }))} />
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" className="btn-primary" disabled={add.isPending} onClick={put}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  {add.isPending ? <><Loader2 size={14} className="animate-spin" /> Adding…</> : 'Add this banner'}
                </button>
                <button type="button" className="btn-secondary" disabled={add.isPending} onClick={() => setPicked(null)}>
                  Choose a different picture
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <button type="button" className="btn-secondary" disabled={full} onClick={() => fileRef.current?.click()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
            <Upload size={15} /> {list.length ? 'Add another banner' : 'Add a banner'}
          </button>
          <p style={{ ...hint, margin: '8px 0 0' }}>
            {full
              ? `You have the most banners a shop can have (${MAX_BANNERS}). Remove one to add another.`
              : `${list.length} of ${MAX_BANNERS} used. A shop with no banners simply starts at its products.`}
          </p>
        </>
      )}

      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={choose} style={{ display: 'none' }} aria-label="Choose a banner picture" />
    </div>
    </>
  );
}

/**
 * The one line across the top of every shop page ("Diwali sale: 10% off till 5 Nov"): words, where a tap
 * goes, on or off, and optional days. Saved as a whole, like a form, since it is one small thing.
 */
function AnnouncementBar() {
  const { data, isLoading } = useAnnouncement();
  const save = useSaveAnnouncement();
  const empty = { text: '', linkKind: 'NONE', linkValue: '', active: false, showFrom: '', showUntil: '' };
  const [form, setForm] = useState(empty);
  useEffect(() => {
    if (data) setForm({ text: data.text ?? '', linkKind: data.linkKind ?? 'NONE', linkValue: data.linkValue ?? '', active: !!data.active, showFrom: data.showFrom ?? '', showUntil: data.showUntil ?? '' });
  }, [data]);
  if (isLoading) return null;
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const changed = !data || ['text', 'linkKind', 'linkValue', 'showFrom', 'showUntil'].some(k => (form[k] ?? '') !== (data[k] ?? '')) || form.active !== !!data.active;
  return (
    <div className="card" style={card} aria-label="Announcement bar">
      <h3 style={{ ...h3, justifyContent: 'space-between' }}>
        <span>Top announcement bar</span>
        {data?.text ? <StateTag state={data.state} from={data.showFrom} /> : null}
      </h3>
      <p style={hint}>One short line of words across the top of every page of your shop, in your shop's colour. No picture.</p>
      <div style={{ display: 'grid', gap: '10px' }}>
        <div>
          <label style={label} htmlFor="ann-text">Words</label>
          <input id="ann-text" className="input-field" value={form.text} maxLength={90}
            onChange={(e) => set('text', e.target.value)} placeholder="Diwali sale: 10% off everything till 5 Nov" style={{ width: '100%' }} />
        </div>
        <LinkFields idPrefix="ann" kind={form.linkKind} value={form.linkValue}
          onKind={(k) => setForm(f => ({ ...f, linkKind: k, linkValue: k === 'NONE' ? '' : f.linkValue }))}
          onValue={(v) => set('linkValue', v)} />
        <DateFields idPrefix="ann" from={form.showFrom} until={form.showUntil}
          onFrom={(v) => set('showFrom', v)} onUntil={(v) => set('showUntil', v)} />
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-primary)' }}>
          <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} /> Show it on the shop
        </label>
        <TickWarning show={!!form.active} style={{ margin: 0 }}>
          {form.showFrom ? 'Shoppers see this line at the top of every page from the start day, once you save.' : 'Shoppers see this line at the top of every page as soon as you save.'}
        </TickWarning>
        <div>
          <button type="button" className="btn-primary" style={tiny} disabled={!changed || save.isPending}
            onClick={() => save.mutate(form)}>
            {save.isPending ? <Loader2 size={12} className="animate-spin" /> : null} Save
          </button>
        </div>
      </div>
    </div>
  );
}
