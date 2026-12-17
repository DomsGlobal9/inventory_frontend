import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Images, ImagePlus, Loader2, Camera, Plus, Trash2, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { CameraButton } from './PhotoCamera';
import { useIsTouchDevice } from '../hooks/useIsTouchDevice';
import { putImageBytes, registerImage, MAX_PICK_BYTES, NOT_A_PHOTO, isHeic, asJpegIfHeic, HEIC_WORDS, shrinkForUpload } from '../services/image.service';

/*
 * Add photos to one colour of a saree, the way Add Product asks for them: a box for the Saree (full drape), the Blouse
 * and the Pallu, and More photos. Each photo keeps which box it went in (slot), so the catalog studio is given the drape
 * as the saree, the blouse as the blouse and the pallu as the pallu.
 *
 * The box IS the choice (owner 9 Dec: "if I tap Camera, which box does it go to? When I tap Saree it should ask from the
 * bottom: upload or camera"). Tap a box: a sheet from the bottom asks Upload from gallery / Take a photo, and the photo
 * goes in THAT box; a filled box offers Replace / Remove. On a computer (no camera) an empty box opens the file picker
 * straight away. The popup is a sheet from the bottom on a phone and a box in the middle on a computer; it scrolls
 * inside itself and never makes the page longer.
 */
const BOXES = [
  { slot: 'saree', label: 'Saree', hint: 'Full drape' },
  { slot: 'blouse', label: 'Blouse', hint: 'Optional' },
  { slot: 'pallu', label: 'Pallu', hint: 'Optional' },
];
const NAME = { saree: 'Saree', blouse: 'Blouse', pallu: 'Pallu', more: 'More photos' };
/*
 * What a "more photos" picture shows (owner 9 Dec, "add border, work tag"): the catalog studio is given a Border photo
 * as THE border (its width and pattern are checked) and a Work photo for heavy embroidery or zari. Optional; Other = none.
 */
const TAGS = [
  { slot: 'border', label: 'Border' },
  { slot: 'work', label: 'Work', hint: 'Embroidery, zari' },
  { slot: null, label: 'Other' },
];
const BOX_SLOTS = ['saree', 'blouse', 'pallu'];

export default function SareePhotosModal({ productId, group, onClose, onDone }) {
  const [photos, setPhotos] = useState([]);       // [{ id, file, slot }] -- slot null = "more photos"
  const [asking, setAsking] = useState(null);     // the box whose "gallery or camera" sheet is open: a slot or 'more'
  const [tagging, setTagging] = useState(null);   // the "more photos" picture whose Border / Work / Other sheet is open
  const [busy, setBusy] = useState(null);         // { done, total }
  const isTouch = useIsTouchDevice();
  const pickOne = useRef(null);
  const pickMany = useRef(null);
  const target = useRef(null);
  // Whether this colour has a main photo yet; updated after a save so Save-again after a failure never moves "main".
  const noMainYet = useRef(group.images.length === 0);
  // Set the instant Save is pressed: a double tap must not start a second save.
  const saving = useRef(false);

  const urls = useMemo(() => Object.fromEntries(photos.map(p => [p.id, URL.createObjectURL(p.file)])), [photos]);
  useEffect(() => () => Object.values(urls).forEach(u => URL.revokeObjectURL(u)), [urls]);
  useEffect(() => {
    // Escape closes the top-most thing only: the camera (it handles itself), then the gallery/camera sheet, then this.
    const onKey = (e) => {
      if (e.key !== 'Escape' || busy) return;
      if (document.querySelectorAll('[role=dialog]').length > (asking || tagging ? 2 : 1)) return;   // the camera is open
      if (asking) { setAsking(null); return; }
      if (tagging) { setTagging(null); return; }
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose, asking, tagging]);

  const newId = () => Math.random().toString(36).slice(2);
  /* A file far bigger than a photo is refused; an iPhone HEIC is turned into a JPEG where the browser can, or said. */
  const usable = async (list) => {
    const out = [];
    for (const f of [...list]) {
      if (f.size > MAX_PICK_BYTES) { toast.error(`"${f.name}" is far bigger than a photo. Save it as a JPEG and choose it again.`); continue; }
      // Made the size it will go up at, now, not at upload: the camera's original (up to ~190 MB once drawn) was kept
      // and previewed in the meantime, and on Android that is what gets the page closed while the camera is open
      // (17 Dec 2026, "not enough memory", found by TryOn). shrinkForUpload remembers it, so the upload does not redo it.
      try { out.push(await shrinkForUpload(isHeic(f) ? await asJpegIfHeic(f) : f)); } catch { toast.error(`"${f.name}" ${HEIC_WORDS}`, { duration: 9000 }); }
    }
    return out;
  };
  /** Photos into a box (one; the one there before goes) or into More photos (any number). */
  const put = async (where, list) => {
    setAsking(null);
    const files = await usable(list);
    if (!files.length) return;
    setPhotos(ps => (where === 'more'
      ? [...ps, ...files.map(file => ({ id: newId(), file, slot: null }))]
      : [...ps.filter(p => p.slot !== where), { id: newId(), file: files[0], slot: where }]));
  };
  const inBox = (slot) => photos.find(p => p.slot === slot);
  // More photos: anything not in a box -- untagged, or tagged Border / Work.
  const more = photos.filter(p => !BOX_SLOTS.includes(p.slot));
  const remove = (id) => { setPhotos(ps => ps.filter(p => p.id !== id)); setAsking(null); setTagging(null); };
  const setTag = (id, slot) => { setPhotos(ps => ps.map(p => (p.id === id ? { ...p, slot } : p))); setTagging(null); };
  const openGallery = (where) => { target.current = where; (where === 'more' ? pickMany : pickOne).current?.click(); };
  /** Tap a box: a phone or tablet asks gallery or camera; a computer opens the picker (a filled box: replace / remove). */
  const tapBox = (where) => {
    if (busy) return;
    if (!isTouch && (where === 'more' || !inBox(where))) { openGallery(where); return; }
    setAsking(where);
  };

  const save = async () => {
    if (!photos.length || busy || saving.current) return;
    saving.current = true;
    // The drape leads, then plain photos, then the blouse and the parts. The main photo (when the colour has none) is the
    // Saree, else a plain photo -- never a close-up of the pallu, border or work unless there is nothing else.
    const rank = (s) => ['saree', null, 'blouse', 'pallu', 'border', 'work'].indexOf(s ?? null);
    const order = [...photos].sort((a, b) => rank(a.slot) - rank(b.slot));
    const mainId = order[0]?.id;
    setBusy({ done: 0, total: order.length });
    let added = 0, palluRow = null;
    const failed = [], savedIds = [];
    for (const [n, { id, slot, file }] of order.entries()) {
      try {
        const stored = await putImageBytes(productId, file);
        for (const variantId of group.variantIds) {
          const row = await registerImage(productId, stored, { variantId, isPrimary: noMainYet.current && id === mainId, orderIndex: group.images.length + n, ...(slot ? { slot } : {}) });
          if (slot === 'pallu') palluRow = palluRow ?? (row?.data ?? row)?.id ?? null;
        }
        added++; savedIds.push(id);
        if (id === mainId) noMainYet.current = false;
      } catch (e) {
        const m = String(e?.message || '');
        failed.push(m.includes(NOT_A_PHOTO) || m.includes(HEIC_WORDS) || m.includes('larger than 15 MB') ? m : `"${file.name}" could not be saved just now. Check the connection and press Save again.`);
      }
      setBusy({ done: n + 1, total: order.length });
    }
    // A new pallu photo takes the colour's pallu mark from any older one (the server moves it).
    if (palluRow) await api.post(`/products/images/${palluRow}/part`, { part: 'pallu' }).catch(() => undefined);
    if (added) toast.success(`${added} photo${added === 1 ? '' : 's'} added to ${group.title || group.name}.`);
    if (failed.length) toast.error(failed.join(' '), { duration: 9000 });
    setBusy(null);
    saving.current = false;
    // What was saved leaves the popup, so pressing Save again sends only what failed -- never a photo twice.
    setPhotos(ps => ps.filter(p => !savedIds.includes(p.id)));
    await onDone?.();
    if (!failed.length) onClose();
  };

  const askingPhoto = asking && asking !== 'more' ? inBox(asking) : null;

  return (
    <div className="sp-back" onClick={() => !busy && !asking && !tagging && onClose()}>
      <div className="sp-sheet" role="dialog" aria-modal="true" aria-label={`Add photos: ${group.title || group.name}`} onClick={(e) => e.stopPropagation()}>
        <div className="sp-grip" aria-hidden="true" />
        <div className="sp-head">
          <h2>Add photos · {group.title || group.name}</h2>
          <button type="button" className="sp-x" aria-label="Close" onClick={onClose} disabled={!!busy}><X size={18} /></button>
        </div>
        <p className="sp-note">Tap a box to add its photo.</p>

        <div className="sp-boxes">
          {BOXES.map(b => {
            const p = inBox(b.slot);
            return (
              <button key={b.slot} type="button" className={`sp-box${p ? ' filled' : ''}`} disabled={!!busy} onClick={() => tapBox(b.slot)}
                aria-label={p ? `${b.label} photo: tap to change` : `Add the ${b.label} photo`}>
                <span className="sp-frame">{p ? <img src={urls[p.id]} alt="" /> : <><ImagePlus size={22} /><em>Tap to add</em></>}</span>
                <strong>{b.label}</strong>
                <small>{p ? 'Tap to change' : b.hint}</small>
              </button>
            );
          })}
        </div>

        <div className="sp-more">
          <div className="sp-more-h"><strong>More photos</strong><small>Optional. Tap one to mark it Border or Work</small></div>
          <div className="sp-more-row">
            {more.map(p => (
              <div key={p.id} className="sp-thumb">
                <button type="button" className="sp-thumb-pick" disabled={!!busy} onClick={() => setTagging(p.id)}
                  aria-label={`${p.file.name}${p.slot ? `: ${NAME[p.slot] ?? p.slot}` : ''}. Tap to say what it shows`}>
                  <img src={urls[p.id]} alt="" />
                  {p.slot && <span className="sp-tag">{p.slot === 'border' ? 'Border' : 'Work'}</span>}
                </button>
                {!busy && <button type="button" className="sp-thumb-x" aria-label={`Remove ${p.file.name}`} onClick={() => remove(p.id)}><X size={12} /></button>}
              </div>
            ))}
            <button type="button" className="sp-add" onClick={() => tapBox('more')} disabled={!!busy} aria-label="Add more photos"><Plus size={20} /></button>
          </div>
        </div>

        <input ref={pickOne} type="file" accept="image/*" hidden onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) put(target.current, f); }} />
        <input ref={pickMany} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) put('more', f); }} />

        <div className="sp-foot">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={!!busy}>Cancel</button>
          <button type="button" className="btn-primary" onClick={save} disabled={!photos.length || !!busy}>
            {busy ? <><Loader2 size={15} className="animate-spin" /> Saving {Math.min(busy.done + 1, busy.total)} of {busy.total}…</>
              : photos.length ? `Save ${photos.length} photo${photos.length === 1 ? '' : 's'}` : 'Save photos'}
          </button>
        </div>
      </div>

      {/* What a "more photos" picture shows: Border / Work / Other, from the bottom. */}
      {tagging && (() => {
        const p = photos.find(x => x.id === tagging);
        if (!p) return null;
        return (
          <div className="sp-ask-back" onClick={(e) => { e.stopPropagation(); setTagging(null); }}>
            <div className="sp-ask" role="dialog" aria-modal="true" aria-label="This photo shows" onClick={(e) => e.stopPropagation()}>
              <div className="sp-grip" aria-hidden="true" />
              <div className="sp-ask-photo"><img src={urls[p.id]} alt="" /><h3>This photo shows</h3></div>
              {TAGS.map(t => (
                <button key={t.label} type="button" className={`sp-ask-opt${(p.slot ?? null) === t.slot ? ' on' : ''}`} onClick={() => setTag(p.id, t.slot)} aria-pressed={(p.slot ?? null) === t.slot}>
                  {(p.slot ?? null) === t.slot ? <Check size={20} /> : <span className="sp-ask-dot" aria-hidden="true" />} {t.label}
                  {t.hint && <small>{t.hint}</small>}
                </button>
              ))}
              <button type="button" className="sp-ask-opt danger" onClick={() => remove(p.id)}><Trash2 size={20} /> Remove this photo</button>
              <button type="button" className="sp-ask-cancel" onClick={() => setTagging(null)}>Cancel</button>
            </div>
          </div>
        );
      })()}

      {/* Gallery or camera, for the box tapped: a sheet from the bottom. */}
      {asking && (
        <div className="sp-ask-back" onClick={(e) => { e.stopPropagation(); setAsking(null); }}>
          <div className="sp-ask" role="dialog" aria-modal="true" aria-label={`${NAME[asking]}: add a photo`} onClick={(e) => e.stopPropagation()}>
            <div className="sp-grip" aria-hidden="true" />
            <h3>{NAME[asking]}</h3>
            <button type="button" className="sp-ask-opt" onClick={() => openGallery(asking)}>
              <Images size={20} /> {askingPhoto ? 'Replace from gallery' : 'Upload from gallery'}
              {asking === 'more' && <small>Pick several</small>}
            </button>
            {isTouch && (
              <CameraButton className="sp-ask-opt" title={`${NAME[asking]} photo`} onFiles={(f) => put(asking, f)}>
                <Camera size={20} /> {askingPhoto ? 'Take a new photo' : 'Take a photo'}
              </CameraButton>
            )}
            {askingPhoto && (
              <button type="button" className="sp-ask-opt danger" onClick={() => remove(askingPhoto.id)}><Trash2 size={20} /> Remove this photo</button>
            )}
            <button type="button" className="sp-ask-cancel" onClick={() => setAsking(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
