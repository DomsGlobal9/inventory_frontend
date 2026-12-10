import React, { useState, useMemo, useEffect, useRef } from "react";
import { isImageFile, imageFilesFrom } from '../utils/imageFile';
import { useIsTouchDevice } from '../hooks/useIsTouchDevice';
import { AlertCircle, CheckCircle, X, ImagePlus, Plus } from "lucide-react";
import { useProduct } from "../context/ProductContext";
import ImageLightbox from "./ImageLightbox";
import { resolveTryOnCategory } from '../lib/photoSets';
import { usePermission } from '../hooks/usePermission';
import PhotoAskSheet from './PhotoAskSheet';
import { asJpegIfHeic, isHeic, MAX_PICK_BYTES } from '../services/image.service';

/** iPhone HEIC photos made JPEGs as they are added (or refused in words), so the preview and the shop can show them. */
async function settleHeic(list, onRefused) {
  const out = [], refused = [];
  for (const f of list) {
    if (f.size > MAX_PICK_BYTES) { refused.push(`"${f.name}" is far bigger than a photo. Save it as a JPEG and choose it again.`); continue; }
    if (!isHeic(f)) { out.push(f); continue; }
    try { out.push(await asJpegIfHeic(f)); } catch (e) { refused.push(e?.message); }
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
function PhotoTiles({ photos, previews, onAdd, onOpen, onRemove, label, large = false }) {
  const [over, setOver] = useState(false);
  return (
    <div className={`up-tiles${large ? ' large' : ''}${over ? ' over' : ''}`}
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
        <span>{photos.length ? 'Add more' : 'Add'}</span>
      </button>
    </div>
  );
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

  /*
   * Restored from the wizard rather than started empty.
   *
   * These slots used to live only in this component, which had two consequences. Coming
   * back through "Back to Edit" showed empty slots even though the files were still held
   * in productData, and -- because the component starts blank on every mount -- an effect
   * that wrote this state out would have wiped them. That is the remount problem the guard
   * on the plain-photo effect below was added to dodge.
   *
   * Reading them back fixes both: the slots show what you chose, and writing them out
   * afterwards is then safe because there is nothing blank to overwrite them with.
   */
  const [files, setFiles] = useState(() => {
    const empty = { "full-dress": null, "top-front": null, "top-back": null, bottom: null };
    const stored = mine.sourceFiles;
    // The plain path stores an array; only the slot map belongs here.
    if (!stored || Array.isArray(stored) || typeof stored !== 'object') return empty;
    const restored = { ...empty };
    for (const [key, value] of Object.entries(stored)) {
      if (value instanceof File) restored[key] = value;
    }
    return restored;
  });
  const [previews, setPreviews] = useState({});
  const [dragOverKey, setDragOverKey] = useState(null);
  // The sheet that is open: { kind: 'box', key } | { kind: 'more' } | { kind: 'plain' } | { kind: 'photo', list, i }.
  const [asking, setAsking] = useState(null);
  // One picker for a box, one for "as many as you like"; what is being filled is remembered while the picker is open.
  const pickOne = useRef(null);
  const pickMany = useRef(null);
  const target = useRef(null);

  const isSaree = productData.dressType?.toLowerCase() === 'saree';
  const tryOnCategory = useMemo(() => resolveTryOnCategory(productData.dressType), [productData.dressType]);
  const tryOnEligible = tryOnCategory !== null;

  // Plain multi-photo upload for dress types the Try-On API doesn't support at all --
  // no fixed slots, no generation, these just become the product's gallery photos.
  //
  // Read back from the colour's saved set, like the slot map above. Switching colour and
  // switching back remounts this component, and starting at [] meant the effect below
  // immediately wrote that empty list over photographs the shop had already chosen.
  const [plainPhotos, setPlainPhotos] = useState(() =>
    Array.isArray(mine.sourceFiles) ? mine.sourceFiles.filter(f => f instanceof File) : []);
  const [plainPreviews, setPlainPreviews] = useState([]);

  const fields = useMemo(() => {
    if (isSaree) {
      return [
        { key: "saree", label: "Saree", hint: "Full drape", required: true },
        { key: "blouse", label: "Blouse", hint: "Blouse piece", required: false },
        // Owner 9 Dec: "give an upload box for the pallu pic, then it goes with the pallu tag". Saved as slot 'pallu':
        // the catalog studio copies the real pallu from it instead of guessing.
        { key: "pallu", label: "Pallu", hint: "Close-up", required: false },
      ];
    }
    return [
      { key: "full-dress", label: "Full Dress", hint: "Complete outfit", required: true },
      { key: "top", label: "Top", hint: "Kurti or shirt", required: true },
      { key: "bottom", label: "Bottom", hint: "Pant or skirt", required: true },
    ];
  }, [isSaree]);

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

  useEffect(() => {
    const urls = plainPhotos.map((f) => URL.createObjectURL(f));
    setPlainPreviews(urls);
    // This effect runs on every mount regardless of which branch below actually
    // renders (hooks can't be conditional) -- without the eligibility guard it wiped
    // out the AI-eligible path's slot uploads (real flat-lay photographs, set by
    // startGeneration's COMPLETE handler) back to [] the moment the component
    // remounted, e.g. after "Back to Edit" and returning without regenerating.
    if (!tryOnEligible) setPhotosFor(colorCode, { sourceFiles: plainPhotos });
    return () => { urls.forEach((u) => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plainPhotos, tryOnEligible]);

  /*
   * The slot uploads are photographs of the product whether or not anybody presses
   * Generate.
   *
   * They used to reach the wizard from one place only: the COMPLETE handler of the
   * generation job. So a shopkeeper who uploaded a saree, saw the slot say "Ready", and
   * went straight to Review met a preview with no picture in it, "At Least 1 Photo"
   * unticked, and a greyed-out Publish button -- with nothing on screen connecting any of
   * that to the Generate step they had skipped. The checklist and the button agreed with
   * each other, which is why it read as the app being broken rather than as a step being
   * missed.
   *
   * Publishing already handles this correctly: persistImages uploads these as this
   * COLOUR's photographs whether or not anything was generated from them -- the shop's own
   * photograph is kept and shown alongside the generated views, never replaced by them.
   */
  useEffect(() => {
    if (!tryOnEligible) return;
    setPhotosFor(colorCode, { sourceFiles: files });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, tryOnEligible]);

  const addPlainPhotos = async (fileList) => {
    // NOT f.type.startsWith('image/'): a camera capture on iOS arrives as
    // application/octet-stream or with no type at all, and this box silently dropped it.
    setError(null);
    const imagesOnly = await settleHeic(imageFilesFrom(fileList), setError);
    if (imagesOnly.length === 0) return;
    setPlainPhotos((prev) => [...prev, ...imagesOnly]);
  };

  const removePlainPhoto = (index) => {
    setPlainPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  /*
   * The shop's OWN photographs of this colour, on top of the flat-lay.
   *
   * The AI path had two fixed slots and nothing else, so a shop with a good photograph of
   * the drape, the border or the pallu had nowhere to put it -- the only way in was the
   * flat-lay slot, which is the picture the model shots get generated FROM. These are
   * ordinary photographs: as many as they like, in one go, from the gallery or the camera,
   * and they are shown in the shop alongside the generated views rather than instead of them.
   */
  const [extraPhotos, setExtraPhotos] = useState(() =>   // [{ file, slot }]: slot 'border', 'work' or null
    (Array.isArray(mine.extraFiles) ? mine.extraFiles : [])
      .map((file, i) => ({ file, slot: mine.extraSlots?.[i] ?? null })).filter(p => p.file instanceof File));
  const [extraPreviews, setExtraPreviews] = useState([]);

  useEffect(() => {
    const urls = extraPhotos.map(p => URL.createObjectURL(p.file));
    setExtraPreviews(urls);
    if (tryOnEligible) setPhotosFor(colorCode, { extraFiles: extraPhotos.map(p => p.file), extraSlots: extraPhotos.map(p => p.slot) });
    return () => { urls.forEach(u => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extraPhotos, tryOnEligible]);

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

      if (!tryOnEligible) {
        e.preventDefault();
        addPlainPhotos([file]);
        return;
      }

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
        setError(`Add the ${missing.label} photo first -- that is the picture the views are made from.`);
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
    else if (where.kind === 'plain') addPlainPhotos(picked);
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
    </>
  );
  const problem = error && <p className="up-error" role="alert"><AlertCircle size={18} aria-hidden="true" /> <span>{error}</span></p>;

  /** The open sheet, in the words of what was tapped. */
  const sheet = () => {
    if (!asking) return null;
    const close = () => setAsking(null);
    if (asking.kind === 'photo') {
      const plain = asking.list === 'plain';
      const slot = plain ? null : extraPhotos[asking.i]?.slot ?? null;
      const src = (plain ? plainPreviews : extraPreviews)[asking.i];
      const mark = isSaree && !plain;
      return (
        <PhotoAskSheet title={mark ? 'This photo shows' : 'Photo'} src={src} onClose={close}
          choices={mark ? TAGS.map(t => ({ label: t.label, hint: t.hint, on: slot === t.slot, pick: () => { tagExtra(asking.i, t.slot); close(); } })) : []}
          onView={() => { close(); setLightboxSrc(src); }}
          onRemove={() => { (plain ? removePlainPhoto : removeExtraPhoto)(asking.i); close(); }} />
      );
    }
    const field = asking.kind === 'box' ? fields.find(f => f.key === asking.key) : null;
    const filled = !!field && !!files[field.key];
    return (
      <PhotoAskSheet title={field ? field.label : asking.kind === 'plain' ? 'Photos' : 'More photos'} src={filled ? previews[field.key] : null} onClose={close}
        filled={filled} several={!field} camera={isTouch} onGallery={() => { close(); openGallery(asking); }} onCamera={(list) => take(asking, list)}
        onView={filled ? () => { close(); setLightboxSrc(previews[field.key]); } : null}
        onRemove={filled ? () => { clearField(field.key); close(); } : null} />
    );
  };

  // The studio makes model photos of sarees, lehengas, anarkalis, kurtis and shararas only. For anything else there is
  // nothing to make them from, so the shop adds its own photos and those become the gallery.
  if (!tryOnEligible) {
    return (
      <div className="up-page">
        <div className="up-col">
          <h3 className="up-h">{colorLabel ? `Photos of the ${colorLabel} one` : 'Product photos'}</h3>
          <p className="up-sub">
            {productData.dressType ? `We don't make model photos of "${productData.dressType}" yet, so add your own. ` : ''}
            {isTouch ? 'You can add several at once.' : 'Choose several at once, or drop them here.'}
          </p>
          <PhotoTiles large photos={plainPhotos.map(file => ({ file, slot: null }))} previews={plainPreviews} label="Add photos"
            onAdd={(list) => (list ? addPlainPhotos(list) : tap({ kind: 'plain' }))} onRemove={removePlainPhoto}
            onOpen={(i) => setAsking({ kind: 'photo', list: 'plain', i })} />
        </div>
        {/* A refused photo (an iPhone HEIC this browser cannot open) used to just not appear. Said, under the photos. */}
        {problem}
        {pickers}
        {sheet()}
      </div>
    );
  }

  return (
    <div className="up-page split">
      {/* The boxes: tall like the garment, the main one large and the other two beside it. */}
      <section className="up-col">
        <h3 className="up-h">{colorLabel ? `Photos of the ${colorLabel} one` : isSaree ? 'Saree photos' : 'Garment photos'}</h3>
        <p className="up-sub">Lay it flat and photograph it. {isTouch ? 'Tap a box to add its photo.' : 'Click a box, or drop a photo on it.'}</p>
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
                  aria-label={file ? `${label} photo: change it` : `Add the ${label} photo${required ? ', needed' : ', optional'}`}>
                  {file ? <>{previews[key] && <img src={previews[key]} alt="" />}<span className="up-tag">{label}</span></> : (
                    <>
                      <ImagePlus size={26} aria-hidden="true" />
                      <strong>{label}</strong>
                      <small>{hint}</small>
                      <em>{required ? 'Needed' : 'Optional'}</em>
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
          <h4 className="up-h small">{colorLabel ? `More photos of the ${colorLabel} one` : 'More photos'} <span>Optional</span></h4>
          <p className="up-sub">{isSaree ? 'The border, the work, a close-up of the weave.' : 'The neck, the sleeves, a close-up of the fabric.'} Shoppers see these in your shop.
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
        {can('tryon:generate') && (
          <label className={`up-views${wantViews ? ' on' : ''}`}>
            <input type="checkbox" checked={wantViews} onChange={toggleViews} />
            <span>
              <strong>Make catalog views{colorLabel ? ` for the ${colorLabel} one` : ''}</strong>
              <small>Front, left and right, on a model. We start when you publish, so you don&apos;t wait here. Your own photo stays too.</small>
              {wantViews && !missingSource && <span className="up-ok"><CheckCircle size={15} aria-hidden="true" /> We&apos;ll make these when you publish. They count towards your monthly photo limit.</span>}
              {missingSource && <span className="up-warn"><AlertCircle size={15} aria-hidden="true" /> {wantViews
                ? `Put the ${missingSource.label.toLowerCase()} photo back, or this colour is skipped.`
                : `Add the ${missingSource.label.toLowerCase()} photo first: the views are made from it.`}</span>}
            </span>
          </label>
        )}
        {problem}
      </div>

      {pickers}
      {sheet()}
    </div>
  );
}
