import React, { useState, useMemo, useEffect, useRef } from "react";
import { isImageFile, imageFilesFrom } from '../utils/imageFile';
import { useIsTouchDevice } from '../hooks/useIsTouchDevice';
import { CheckCircle, X, ImagePlus, Plus } from "lucide-react";
import { useProduct } from "../context/ProductContext";
import ImageLightbox from "./ImageLightbox";
import { resolveTryOnCategory } from '../lib/photoSets';
import { usePermission } from '../hooks/usePermission';
import PhotoAskSheet from './PhotoAskSheet';
import ConfirmModal from './ConfirmModal';
import { asJpegIfHeic, isHeic, MAX_PICK_BYTES, shrinkForUpload } from '../services/image.service';

/*
 * Every photo, as it is added: iPhone HEIC made a JPEG (or refused in words), and a big camera photo made the size it
 * will be uploaded at, ONCE, here (17 Dec 2026). The page used to keep the camera's original -- 40 MB, 48 MP, about
 * 190 MB once drawn -- for every colour and preview it until upload; on Android, Chrome is sent to the background while
 * the camera is open and a page that big is the first one closed ("not enough memory", found by TryOn). The upload's
 * own shrink then has nothing left to do (shrinkForUpload remembers what it made).
 */
async function settleHeic(list, onRefused) {
  const out = [], refused = [];
  for (const f of list) {
    if (f.size > MAX_PICK_BYTES) { refused.push(`"${f.name}" is far bigger than a photo. Save it as a JPEG and choose it again.`); continue; }
    try { out.push(isHeic(f) ? await shrinkForUpload(await asJpegIfHeic(f)) : await shrinkForUpload(f)); } catch (e) { refused.push(e?.message); }
  }
  if (refused.length) onRefused([...new Set(refused)].join(' '));
  return out;
}

/*
 * What a "more photos" picture of a saree shows (9 Dec): the studio is given a Border photo as THE border, a Work photo
 * for heavy embroidery or zari. The same words as the product page's popup (SareePhotosModal).
 */
const TAG_NAME = { border: 'Border', work: 'Work' };
const TAGS = [{ slot: 'border', label: 'Border' }, { slot: 'work', label: 'Work', hint: 'Embroidery, zari' }, { slot: null, label: 'Other' }];

/**
 * Photos of any number, in tall tiles like a garment, with one "+" tile on the end. Used for "More photos" and for a
 * garment the studio makes no model photos of. The whole row takes a drop from a computer.
 */
function PhotoTiles({ photos, previews, onAdd, onOpen, onRemove, label }) {
  const [over, setOver] = useState(false);
  return (
    <div className={`up-tiles${over ? ' over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files?.length) onAdd(e.dataTransfer.files); }}>
      {photos.map((p, i) => (
        <div key={i} className="up-tile filled">
          <button type="button" className="up-pick" onClick={() => onOpen(i)} aria-label={`Photo ${i + 1}${p.slot ? `, ${TAG_NAME[p.slot]}` : ''}: open it`}>
            <img src={previews[i]} alt="" />
            {p.slot && <span className="up-tag">{TAG_NAME[p.slot]}</span>}
          </button>
          <button type="button" className="up-x" onClick={() => onRemove(i)} aria-label={`Remove photo ${i + 1}`}><X size={14} /></button>
        </div>
      ))}
      <button type="button" className="up-tile up-pick add" onClick={() => onAdd(null)} aria-label={label}>
        <Plus size={22} aria-hidden="true" />
        <span>{photos.length ? 'Add more' : 'Add photos'}</span>
        {!photos.length && <small>or drop them here</small>}
      </button>
    </div>
  );
}

/**
 * The three boxes, by what is being sold (10 Dec 2026, owner: "photos upload when the product is not a saree: redesign").
 * One is needed, and only for the catalog views; the rest are extra. A kurta set used to ask for three, all "Needed",
 * though the studio works from the first alone. A garment the studio does not make used to get one bare list; it now has
 * the same boxes, front first, because the first photo is the one shoppers see.
 */
const BOXES = {
  SAREE: [
    { key: 'saree', label: 'Saree', hint: 'Full drape', required: true },
    { key: 'blouse', label: 'Blouse', hint: 'Blouse piece' },
    // Owner 9 Dec: saved as slot 'pallu', so the studio copies the real pallu instead of guessing.
    { key: 'pallu', label: 'Pallu', hint: 'Close-up' }
  ],
  SET: [
    { key: 'full-dress', label: 'Full outfit', hint: 'All pieces together', required: true },
    { key: 'top', label: 'Top', hint: 'Kurti or shirt' },
    { key: 'bottom', label: 'Bottom', hint: 'Pant or skirt' }
  ],
  // Not slots the server knows: saved as a plain list in this order.
  PLAIN: [{ key: 'front', label: 'Front', hint: 'Shoppers see this first', required: true }, { key: 'back', label: 'Back' }, { key: 'closeup', label: 'Close-up' }],
  CLOTH: [{ key: 'front', label: 'Fabric', hint: 'Laid open', required: true }, { key: 'back', label: 'Folded' }, { key: 'closeup', label: 'Close-up' }]
};
const MAIN = ['saree', 'full-dress', 'front'];
const isFile = (f) => f instanceof File;

/**
 * What a colour already holds, put into these boxes. The dress type may have been changed since (a saree that was really a
 * kurta): its main photo stays the main one and nothing is dropped -- what has no box goes to More photos.
 */
function startFrom(mine, fields, isSaree) {
  const files = Object.fromEntries(fields.map(f => [f.key, null]));
  const extras = (Array.isArray(mine.extraFiles) ? mine.extraFiles : []).map((file, i) => ({ file, slot: isSaree ? mine.extraSlots?.[i] ?? null : null })).filter(p => isFile(p.file));
  const stored = mine.sourceFiles;
  const list = Array.isArray(stored)
    ? stored.map((file, i) => [BOXES.PLAIN[i]?.key, file])
    : Object.entries(stored && typeof stored === 'object' ? stored : {});
  const homeless = [];
  for (const [key, file] of list) {
    if (!isFile(file)) continue;
    const to = key in files ? key : MAIN.includes(key) ? fields[0].key : null;
    if (to && !files[to]) files[to] = file; else homeless.push({ file, slot: null });
  }
  return { files, extras: [...homeless, ...extras] };
}

/**
 * Photographs for ONE colour.
 *
 * This used to hold the photographs for the whole product: one flat-lay, one set of
 * generated views, shown for every colour the shop sold. `colorCode` is now the colour
 * being photographed ("red_#FF0000"), and everything this component saves is saved under
 * it. The parent gives it a `key={colorCode}` so switching colour starts this component
 * again cleanly rather than carrying the previous colour's slots across.
 *
 * `colorCode` is optional. A product with no colours at all (a one-off, an alteration
 * service) still gets one plain set of photographs, saved under the empty key -- there is
 * no version of this screen that refuses to take a photograph.
 */
export default function GarmentPhotoshootUploader({ colorCode = '', colorLabel }) {
  const { productData, photosFor, setPhotosFor } = useProduct();
  const { can } = usePermission();
  const mine = photosFor(colorCode);

  const isSaree = productData.dressType?.toLowerCase() === 'saree';
  const tryOnCategory = useMemo(() => resolveTryOnCategory(productData.dressType), [productData.dressType]);
  const tryOnEligible = tryOnCategory !== null;
  const cloth = !!productData.selling?.kind || (productData.selling?.soldBy ?? 'PIECE') !== 'PIECE';
  const fields = isSaree ? BOXES.SAREE : tryOnEligible ? BOXES.SET : cloth ? BOXES.CLOTH : BOXES.PLAIN;

  // Read back from the wizard, not started empty: going to another colour or the preview and back keeps every photo.
  const [start] = useState(() => startFrom(mine, fields, isSaree));
  const [files, setFiles] = useState(start.files);
  const [previews, setPreviews] = useState({});
  const [dragOverKey, setDragOverKey] = useState(null);
  // The sheet that is open: { kind: 'box', key } | { kind: 'more' } | { kind: 'plain' } | { kind: 'photo', list, i }.
  const [asking, setAsking] = useState(null);
  // One picker for a box, one for "as many as you like"; what is being filled is remembered while the picker is open.
  const pickOne = useRef(null);
  const pickMany = useRef(null);
  const target = useRef(null);

  // Offer a camera only where there is one to offer -- see hooks/useIsTouchDevice.
  const isTouch = useIsTouchDevice();

  const [error, setError] = useState(null);
  const [lightboxSrc, setLightboxSrc] = useState(null);

  /**
   * Whether this colour is to be photographed on a model once the product is published.
   *
   * A CHOICE now, not an action. This step used to hold the stream open itself: press Generate
   * and wait the better part of a minute, watching a progress bar, on a screen you could not
   * leave -- and a shop adding a saree in five colours waited five times. The work now happens
   * on the server, and the only thing the wizard needs from the shop is whether they want it.
   *
   * Kept per colour in the wizard's own draft, so it survives a refresh like everything else
   * here, and read again by ProductPreview once the product and its variants really exist.
   */
  // 30 Nov 2026 (owner: "nothing manual -- I add products and the photos do not start"): ON by default once the
  // photo the views are made from is there, for a dress type the studio makes and a person who may make photos. An
  // explicit choice -- ticked or unticked -- always wins, and is kept in the draft.
  const sourceMissingNow = fields.find(f => f.required && !files[f.key]) ?? null;
  const wantViews = mine.wantViews === undefined
    ? (tryOnEligible && can('tryon:generate') && !sourceMissingNow)
    : mine.wantViews === true;

  /*
   * There is no longer anything to abort on the way out.
   *
   * This used to hold an AbortController and tell the far end to cancel if the shop navigated
   * away mid-stream, because leaving would otherwise have left a job burning the quota with
   * nobody to receive it. Nothing starts here now, so leaving costs nothing -- which is the
   * entire point of the change.
   */

  useEffect(() => {
    const newPreviews = {};
    for (const [key, file] of Object.entries(files)) {
      if (file) newPreviews[key] = URL.createObjectURL(file);
    }
    setPreviews(newPreviews);
    return () => {
      for (const url of Object.values(newPreviews)) {
        try { URL.revokeObjectURL(url); } catch { /* ignore */ }
      }
    };
  }, [files]);

  /*
   * The shop's OWN photographs of this colour, on top of the flat-lay.
   *
   * The AI path had two fixed slots and nothing else, so a shop with a good photograph of
   * the drape, the border or the pallu had nowhere to put it -- the only way in was the
   * flat-lay slot, which is the picture the model shots get generated FROM. These are
   * ordinary photographs: as many as they like, in one go, from the gallery or the camera,
   * and they are shown in the shop alongside the generated views rather than instead of them.
   */
  const [extraPhotos, setExtraPhotos] = useState(start.extras);   // [{ file, slot }]: slot 'border', 'work' or null
  const [extraPreviews, setExtraPreviews] = useState([]);

  useEffect(() => {
    const urls = extraPhotos.map(p => URL.createObjectURL(p.file));
    setExtraPreviews(urls);
    return () => { urls.forEach(u => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } }); };
  }, [extraPhotos]);

  // Everything chosen is kept with the product at once: these are its photos whether or not catalog views are made.
  useEffect(() => {
    setPhotosFor(colorCode, {
      sourceFiles: tryOnEligible ? files : fields.map(f => files[f.key] ?? null),
      extraFiles: extraPhotos.map(p => p.file), extraSlots: extraPhotos.map(p => p.slot)
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, extraPhotos, tryOnEligible]);

  const addExtraPhotos = async (fileList) => {
    // imageFilesFrom, not type.startsWith('image/'): an iOS camera capture arrives as
    // application/octet-stream or with no type at all and would be dropped silently.
    setError(null);
    const imagesOnly = await settleHeic(imageFilesFrom(fileList), setError);
    if (imagesOnly.length === 0) return;
    setExtraPhotos(prev => [...prev, ...imagesOnly.map(file => ({ file, slot: null }))]);
  };
  const tagExtra = (index, slot) => setExtraPhotos(prev => prev.map((p, i) => (i === index ? { ...p, slot } : p)));
  const removeExtraPhoto = (index) => setExtraPhotos(prev => prev.filter((_, i) => i !== index));

  // Paste an image (Ctrl/Cmd+V) anywhere on this step. In AI-eligible mode it lands in
  // the first still-empty named slot; in plain mode it's just appended to the list.
  // Re-registered whenever the relevant state changes so the handler never sees a
  // stale closure.
  useEffect(() => {
    const onPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageItem = Array.from(items).find((item) => item.type.startsWith('image/'));
      if (!imageItem) return;
      const file = imageItem.getAsFile();
      if (!file) return;

      e.preventDefault();
      const firstEmpty = fields.find((f) => !files[f.key]);
      // Slots first, then the shop's own photographs. Pasting used to do nothing once both
      // slots were filled, which reads as the paste having failed rather than as there being
      // nowhere left to put it.
      if (firstEmpty) handleFileChange(firstEmpty.key, file);
      else addExtraPhotos([file]);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, fields, tryOnEligible]);

  const handleFileChange = async (key, picked) => {
    if (!picked) return;
    setError(null);
    const [file] = await settleHeic([picked], setError);
    if (!file) return;
    setFiles((prev) => ({ ...prev, [key]: file }));
  };

  const clearField = (key) => {
    setFiles((prev) => ({ ...prev, [key]: null }));
  };

  /**
   * Ask for the four catalog views, or change your mind.
   *
   * It records a wish; it does not start anything. buildPayload, startGeneration and
   * stopGeneration used to live here -- the stream was opened from this component and every
   * view was saved into wizard state as a data URL, which is why the shop had to sit and watch
   * a progress bar for the better part of a minute per colour, on a screen they could not
   * leave. A shop adding a saree in five colours waited five times.
   *
   * The generation happens on the server now, and it can only start once the product and its
   * variants really exist -- a job has to be attached to something. That moment is publishing,
   * so ProductPreview reads this and starts the work the instant the product is created. Until
   * then this is one boolean in the wizard's own draft, saved and restored like everything else
   * on this screen.
   */
  /**
   * The photograph the views would be made from, or nothing.
   *
   * Checked on every render, not only when the box is ticked. A shop can tick the box and then
   * remove the picture -- to swap it for a better one, usually -- and the card went on saying
   * "we will make these as soon as you publish" over an empty slot. It was not true: publishing
   * skipped that colour, silently, and the shop found out by noticing photographs that never
   * arrived. Found by removing a photograph after ticking.
   */
  const missingSource = fields.find(f => f.required && !files[f.key]) ?? null;

  const toggleViews = () => {
    if (!wantViews) {
      const missing = missingSource;
      if (missing) {
        // The views are made FROM this photograph. Accepting the request without it would mean
        // failing quietly a screen later, when nobody is looking at this step any more.
        setError({ title: `Add the ${missing.label.toLowerCase()} photo first`, text: 'The catalog views are made from it. Add it in the big box, then tick this.' });
        return;
      }
    }
    setError(null);
    setPhotosFor(colorCode, { wantViews: !wantViews });
  };

  // ---- Opening a box: a phone or tablet asks "gallery or camera" from the bottom; a computer opens the picker at once
  // for an empty box. A box with a photo offers see / replace / remove on both (the same as the product page's popup).
  const openGallery = (where) => { target.current = where; (where.kind === 'box' ? pickOne : pickMany).current?.click(); };
  const take = (where, list) => {
    setAsking(null);
    const picked = [...(list || [])];
    if (!picked.length) return;
    if (where.kind === 'box') handleFileChange(where.key, picked[0]);
    else addExtraPhotos(picked);
  };
  const tap = (where) => {
    if (!isTouch && !(where.kind === 'box' && files[where.key])) { openGallery(where); return; }
    setAsking(where);
  };
  const onPicked = (e) => { const list = [...(e.target.files || [])]; e.target.value = ''; if (target.current) take(target.current, list); };

  const pickers = (
    <>
      <input ref={pickOne} type="file" accept="image/*" hidden onChange={onPicked} data-pick="one" />
      <input ref={pickMany} type="file" accept="image/*" multiple hidden onChange={onPicked} data-pick="many" />
      <ImageLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
      {/* Why a photo was not taken: a popup, not words that push the page (owner, 10 Dec 2026). */}
      <ConfirmModal single isOpen={!!error} onClose={() => setError(null)} title={error?.title ?? 'That photo was not added'} message={error?.text ?? error ?? ''} confirmText="OK" />
    </>
  );

  /** The open sheet, in the words of what was tapped. */
  const sheet = () => {
    if (!asking) return null;
    const close = () => setAsking(null);
    if (asking.kind === 'photo') {
      const slot = extraPhotos[asking.i]?.slot ?? null;
      const src = extraPreviews[asking.i];
      return (
        <PhotoAskSheet title={isSaree ? 'This photo shows' : 'Photo'} src={src} onClose={close}
          choices={isSaree ? TAGS.map(t => ({ label: t.label, hint: t.hint, on: slot === t.slot, pick: () => { tagExtra(asking.i, t.slot); close(); } })) : []}
          onView={() => { close(); setLightboxSrc(src); }}
          onRemove={() => { removeExtraPhoto(asking.i); close(); }} />
      );
    }
    const field = asking.kind === 'box' ? fields.find(f => f.key === asking.key) : null;
    const filled = !!field && !!files[field.key];
    return (
      <PhotoAskSheet title={field ? field.label : 'More photos'} src={filled ? previews[field.key] : null} onClose={close}
        filled={filled} several={!field} camera={isTouch} onGallery={() => { close(); openGallery(asking); }} onCamera={(list) => take(asking, list)}
        onView={filled ? () => { close(); setLightboxSrc(previews[field.key]); } : null}
        onRemove={filled ? () => { clearField(field.key); close(); } : null} />
    );
  };

  return (
    <div className="up-page split">
      {/* The boxes: tall like the garment, the main one large and the other two beside it. */}
      <section className="up-col">
        <h3 className="up-h">{colorLabel ? `${colorLabel} photos` : isSaree ? 'Saree photos' : 'Product photos'}</h3>
        <p className="up-sub">{tryOnEligible ? 'Lay it flat and photograph it. ' : ''}{isTouch ? 'Tap a box to add its photo.' : 'Click a box, or drop a photo on it.'}</p>
        <div className="up-board">
          {fields.map(({ key, label, hint, required }) => {
            const file = files[key];
            return (
              <div key={key} data-box={key} className={`up-box${file ? ' filled' : ''}${required && !file ? ' needed' : ''}${dragOverKey === key ? ' over' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragOverKey(key); }}
                onDragLeave={() => setDragOverKey((prev) => (prev === key ? null : prev))}
                onDrop={(e) => {
                  e.preventDefault(); setDragOverKey(null);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped && isImageFile(dropped)) handleFileChange(key, dropped);
                }}>
                <button type="button" className="up-pick" onClick={() => tap({ kind: 'box', key })}
                  aria-label={file ? `${label} photo: change it` : `Add the ${label} photo${required ? ', start here' : ', optional'}`}>
                  {file ? <>{previews[key] && <img src={previews[key]} alt="" />}<span className="up-tag">{label}</span></> : (
                    <>
                      <ImagePlus size={26} aria-hidden="true" />
                      <strong>{label}</strong>
                      {hint && <small>{hint}</small>}
                      <em>{required ? 'Start here' : 'Optional'}</em>
                    </>
                  )}
                </button>
                {file && <button type="button" className="up-x" onClick={() => clearField(key)} aria-label={`Remove the ${label} photo`}><X size={15} /></button>}
              </div>
            );
          })}
        </div>
      </section>

      <div className="up-col up-side">
        {/* Their own photos, as many as they like. Nothing here is required. */}
        <section>
          <h4 className="up-h small">More photos <span>Optional</span></h4>
          <p className="up-sub">{isSaree ? 'The border, the work, a close-up of the weave.' : cloth ? 'The border, the print, the other side.' : 'The neck, the sleeves, the fabric up close.'}
            {isSaree && extraPhotos.length > 0 ? ` ${isTouch ? 'Tap' : 'Click'} one to mark it Border or Work.` : ''}</p>
          <PhotoTiles photos={extraPhotos} previews={extraPreviews} label="Add more photos"
            onAdd={(list) => (list ? addExtraPhotos(list) : tap({ kind: 'more' }))} onRemove={removeExtraPhoto}
            onOpen={(i) => setAsking({ kind: 'photo', list: 'extra', i })} />
        </section>

        {/*
          A line to tick, not a button that runs for a minute: the views are made on the server once the product is
          published (there is nothing to attach them to before). The tick is KEPT when the photo goes, because the shop
          usually removes a photo to put a better one in its place; what changes is what the card says.
        */}
        {tryOnEligible && can('tryon:generate') && (
          <label className={`up-views${wantViews ? ' on' : ''}`}>
            <input type="checkbox" checked={wantViews} onChange={toggleViews} />
            <span>
              <strong>Make catalog views{colorLabel ? ` of ${colorLabel}` : ''}</strong>
              <small>Front, left and right, on a model. Made after you publish; your own photos stay.</small>
              {wantViews && !missingSource && <span className="up-ok"><CheckCircle size={15} aria-hidden="true" /> Counts as one photo set.</span>}
              {missingSource && <span className="up-need">Needs the {missingSource.label.toLowerCase()} photo.</span>}
            </span>
          </label>
        )}
      </div>

      {pickers}
      {sheet()}
    </div>
  );
}
