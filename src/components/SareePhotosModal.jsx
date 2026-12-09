import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Images, ImagePlus, Loader2, Check, Camera } from 'lucide-react';
import { CameraButton } from './PhotoCamera';
import { useIsTouchDevice } from '../hooks/useIsTouchDevice';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { putImageBytes, registerImage, MAX_PICK_BYTES, NOT_A_PHOTO, isHeic, asJpegIfHeic, HEIC_WORDS } from '../services/image.service';

/*
 * Add photos to one colour of a saree, the way Add Product asks for them (owner 9 Dec: "a popup for a variant: saree,
 * blouse, pallu and optional images"). Each photo keeps what it shows (slot), so the catalog studio is given the drape
 * as the saree, the blouse as the blouse and the pallu as the pallu -- no marking afterwards.
 *
 * Friendly on a phone (owner: "is it user friendly?"): one trip to the gallery for the whole shoot ("Choose photos"),
 * then a tap on a photo says what it is. The first one fills Saree by itself -- the full drape is usually the first
 * shot. A box can still be tapped to pick its one photo. A sheet from the bottom on a phone, a box in the middle on a
 * computer; it scrolls inside itself and never makes the page longer.
 */
const BOXES = [
  { slot: 'saree', label: 'Saree', hint: 'Full drape' },
  { slot: 'blouse', label: 'Blouse', hint: 'Optional' },
  { slot: 'pallu', label: 'Pallu', hint: 'Optional' },
];
const NAME = { saree: 'Saree', blouse: 'Blouse', pallu: 'Pallu' };

export default function SareePhotosModal({ productId, group, onClose, onDone }) {
  // Every photo chosen, in order, with what it shows: 'saree' | 'blouse' | 'pallu' | null (just a photo).
  const [photos, setPhotos] = useState([]);       // [{ id, file, slot }]
  const [open, setOpen] = useState(null);         // id of the photo whose "what is it" choices are showing
  const [busy, setBusy] = useState(null);         // { done, total }
  const many = useRef(null);
  // A phone or tablet: the camera too (owner 9 Dec), the in-app one that never sends the browser to the background.
  const isTouch = useIsTouchDevice();
  const one = useRef(null);
  const oneFor = useRef(null);

  const urls = useMemo(() => Object.fromEntries(photos.map(p => [p.id, URL.createObjectURL(p.file)])), [photos]);
  useEffect(() => () => Object.values(urls).forEach(u => URL.revokeObjectURL(u)), [urls]);
  useEffect(() => {
    // Escape while the camera is open closes the camera only, never this popup and the photos chosen in it.
    const onKey = (e) => { if (e.key === 'Escape' && !busy && document.querySelectorAll('[role=dialog]').length <= 1) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const fits = (f) => {
    if (f.size <= MAX_PICK_BYTES) return true;
    toast.error(`"${f.name}" is far bigger than a photo. Save it as a JPEG and choose it again.`);
    return false;
  };
  const newId = () => Math.random().toString(36).slice(2);
  /*
   * An iPhone HEIC photo is turned into a JPEG here, when it is picked, where the browser can open it (Safari); where it
   * cannot, it is left out and said in words at once -- not found out on Save as "could not be saved" (9 Dec).
   */
  const usable = async (list) => {
    const out = [];
    for (const f of [...list]) {
      if (!fits(f)) continue;
      if (!isHeic(f)) { out.push(f); continue; }
      try { out.push(await asJpegIfHeic(f)); } catch { toast.error(`"${f.name}" ${HEIC_WORDS}`, { duration: 9000 }); }
    }
    return out;
  };
  /** Several at once: the first fills Saree if it is empty, the rest are just photos until tapped. */
  const addMany = async (list) => {
    const files = await usable(list);
    setPhotos(ps => {
      const next = [...ps];
      for (const file of files) next.push({ id: newId(), file, slot: next.some(p => p.slot === 'saree') ? null : 'saree' });
      return next;
    });
  };
  /** One photo straight into a box (what was there before becomes just a photo). */
  const addTo = async (slot, picked) => {
    if (!picked) return;
    const [file] = await usable([picked]);
    if (file) setPhotos(ps => [...ps.map(p => (p.slot === slot ? { ...p, slot: null } : p)), { id: newId(), file, slot }]);
  };
  /** Say what a photo shows; a box holds one, so the photo that was in it becomes just a photo. */
  const setSlot = (id, slot) => { setPhotos(ps => ps.map(p => (p.id === id ? { ...p, slot } : slot && p.slot === slot ? { ...p, slot: null } : p))); setOpen(null); };
  const remove = (id) => { setPhotos(ps => ps.filter(p => p.id !== id)); setOpen(null); };
  const inBox = (slot) => photos.find(p => p.slot === slot);
  // Whether this colour has a main photo yet. Updated after a save, so Save-again after a failure never hands "main"
  // to the retried photo (found by the worst-case robot, 9 Dec).
  const noMainYet = useRef(group.images.length === 0);
  // Set the instant Save is pressed: a double tap must not start a second save before the button turns off.
  const saving = useRef(false);

  const save = async () => {
    if (!photos.length || busy || saving.current) return;
    saving.current = true;
    // The drape first: it is the main photo when the colour had none.
    const order = [...photos].sort((a, b) => (a.slot === 'saree' ? -1 : b.slot === 'saree' ? 1 : 0));
    setBusy({ done: 0, total: order.length });
    let added = 0, palluRow = null;
    const failed = [];
    const savedIds = [];
    for (const [n, { id, slot, file }] of order.entries()) {
      try {
        const stored = await putImageBytes(productId, file);
        for (const variantId of group.variantIds) {
          const row = await registerImage(productId, stored, { variantId, isPrimary: noMainYet.current && added === 0, orderIndex: group.images.length + n, ...(slot ? { slot } : {}) });
          if (slot === 'pallu') palluRow = palluRow ?? (row?.data ?? row)?.id ?? null;
        }
        added++;
        savedIds.push(id);
        noMainYet.current = false;
      } catch (e) {
        const m = String(e?.message || '');
        failed.push(m.includes(NOT_A_PHOTO) || m.includes(HEIC_WORDS) || m.includes('larger than 15 MB') ? m : `"${file.name}" could not be saved just now. Check the connection and press Save again.`);
      }
      setBusy({ done: n + 1, total: order.length });
    }
    // A new pallu photo takes the colour's pallu mark from any older one (the server moves it).
    if (palluRow) await api.post(`/products/images/${palluRow}/part`, { part: 'pallu' }).catch(() => undefined);
    if (added) toast.success(`${added} photo${added === 1 ? '' : 's'} added to ${(group.title || group.name)}.`);
    if (failed.length) toast.error(failed.join(' '), { duration: 9000 });
    setBusy(null);
    saving.current = false;
    // What was saved leaves the popup, so pressing Save again sends only what failed -- never a photo twice (9 Dec).
    setPhotos(ps => ps.filter(p => !savedIds.includes(p.id)));
    await onDone?.();
    if (!failed.length) onClose();
  };

  const opened = photos.find(p => p.id === open);

  return (
    <div className="sp-back" onClick={() => !busy && onClose()}>
      <div className="sp-sheet" role="dialog" aria-modal="true" aria-label={`Add photos: ${(group.title || group.name)}`} onClick={(e) => e.stopPropagation()}>
        <div className="sp-grip" aria-hidden="true" />
        <div className="sp-head">
          <h2>Add photos · {(group.title || group.name)}</h2>
          <button type="button" className="sp-x" aria-label="Close" onClick={onClose} disabled={!!busy}><X size={18} /></button>
        </div>

        <div className={`sp-pickers${isTouch ? ' two' : ''}`}>
          <button type="button" className="sp-choose" onClick={() => many.current?.click()} disabled={!!busy}>
            <Images size={20} /> {isTouch ? 'Gallery' : photos.length ? 'Choose more photos' : 'Choose photos'}
            <small>{isTouch ? 'Pick several at once' : 'All the photos of this saree at once'}</small>
          </button>
          {isTouch && (
            // A photo taken goes where a picked one would: Saree first, then "Other photos" to tap.
            <CameraButton className="sp-choose" onFiles={addMany} disabled={!!busy} title={`Photograph ${group.title || group.name}`}>
              <Camera size={20} /> Camera
              <small>Take a photo now</small>
            </CameraButton>
          )}
        </div>
        <input ref={many} type="file" accept="image/*" multiple hidden onChange={(e) => { addMany(e.target.files || []); e.target.value = ''; }} />

        <div className="sp-boxes" aria-label="What the photos show">
          {BOXES.map(b => {
            const p = inBox(b.slot);
            return (
              <button key={b.slot} type="button" className={`sp-box${p ? ' filled' : ''}`} disabled={!!busy}
                onClick={() => (p ? setOpen(p.id) : (oneFor.current = b.slot, one.current?.click()))}
                aria-label={p ? `${b.label}: ${p.file.name}. Tap to change` : `Choose the ${b.label} photo`}>
                <span className="sp-frame">{p ? <img src={urls[p.id]} alt="" /> : <ImagePlus size={20} />}</span>
                <strong>{b.label}</strong>
                <small>{p ? 'Tap to change' : b.hint}</small>
              </button>
            );
          })}
        </div>
        <input ref={one} type="file" accept="image/*" hidden onChange={(e) => { addTo(oneFor.current, e.target.files?.[0]); e.target.value = ''; }} />

        {photos.some(p => !p.slot) && (
          <div className="sp-more">
            <div className="sp-more-h"><strong>Other photos</strong><small>Tap one to say what it shows</small></div>
            <div className="sp-more-row">
              {photos.filter(p => !p.slot).map(p => (
                <button key={p.id} type="button" className={`sp-thumb${open === p.id ? ' on' : ''}`} onClick={() => setOpen(open === p.id ? null : p.id)}
                  aria-label={`${p.file.name}: tap to say what it shows`} disabled={!!busy}>
                  <img src={urls[p.id]} alt="" />
                </button>
              ))}
            </div>
          </div>
        )}

        {opened && (
          <div className="sp-what" role="group" aria-label="This photo shows">
            <img src={urls[opened.id]} alt="" />
            <div>
              <strong>This photo shows</strong>
              <div className="sp-chips">
                {BOXES.map(b => (
                  <button key={b.slot} type="button" className={opened.slot === b.slot ? 'on' : ''} onClick={() => setSlot(opened.id, b.slot)}>
                    {opened.slot === b.slot && <Check size={14} />} {NAME[b.slot]}
                  </button>
                ))}
                <button type="button" className={!opened.slot ? 'on' : ''} onClick={() => setSlot(opened.id, null)}>{!opened.slot && <Check size={14} />} Something else</button>
                <button type="button" className="sp-drop" onClick={() => remove(opened.id)}>Remove</button>
              </div>
            </div>
          </div>
        )}

        <div className="sp-foot">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={!!busy}>Cancel</button>
          <button type="button" className="btn-primary" onClick={save} disabled={!photos.length || !!busy}>
            {busy ? <><Loader2 size={15} className="animate-spin" /> Saving {Math.min(busy.done + 1, busy.total)} of {busy.total}…</>
              : photos.length ? `Save ${photos.length} photo${photos.length === 1 ? '' : 's'}` : 'Save photos'}
          </button>
        </div>
      </div>
    </div>
  );
}
