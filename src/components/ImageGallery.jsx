import HowItWorks from './common/HowItWorks';
import React, { useRef, useState, useMemo, useEffect } from 'react';
import LoadFailed from './LoadFailed';
import { Upload, X, Star, Loader2, ImageOff, EyeOff, Eye, ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useImages, useUploadImage, useDeleteImage, useUpdateImage, useRotateImage, invalidateProductPhotoCounts } from '../hooks/useImages';
import { useQueryClient } from '@tanstack/react-query';
import { useVariants } from '../hooks/useVariants';
import toast from 'react-hot-toast';
import ConfirmModal from './ConfirmModal';
import PageLoader from './PageLoader';
import ColourVariantsPanel from './ColourVariantsPanel';
import CatalogViewsPanel from './CatalogViewsPanel';
import { usePermission } from '../hooks/usePermission';
import { useProductShopify } from '../hooks/useShopify';
import { api } from '../lib/api';
import SareePhotosModal from './SareePhotosModal';
import { putImageBytes, registerImage, isHeic, asJpegIfHeic, HEIC_WORDS, NOT_A_PHOTO, MAX_PICK_BYTES } from '../services/image.service';

/**
 * Photographs, arranged by the thing they are photographs OF.
 *
 * This was one flat pile per product. The schema has carried a variantId on every image since
 * the beginning and not one of the 54 images in the database used it -- so a shop selling a
 * saree in five colours uploaded five pictures into a heap, and nothing on the screen said
 * which colour still had none. "This product has photos" is not a useful answer when the red
 * one has three and the blue one has none; the customer looking at blue sees the red saree.
 *
 * So a section per variant, always listed even when empty. An empty section is the point: it
 * is the only way a missing photograph announces itself. Shots that belong to the product as a
 * whole -- the fabric, the border, the drape -- keep a section of their own.
 */

const describeVariant = (v) =>
  [v.colorName, v.size].filter(Boolean).join(' · ') || v.sku;

export default function ImageGallery({ productId, dressType }) {
  // Shopify is named only to a shop with a Shopify store connected (owner, 10 Dec 2026).
  const onShopify = !!useProductShopify(productId).data;
  const canEdit = usePermission().can('product:update');
  const fileInputRef = useRef(null);
  // How far a multi-photo upload has got, so the button can say so.
  const [batch, setBatch] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [working, setWorking] = useState(null);   // the photo whose copies are being changed together
  // Which section the file picker was opened from, so the upload lands where it was asked
  // for. null means the product as a whole.
  const [uploadTarget, setUploadTarget] = useState(null);
  // The saree colour whose boxes popup is open (SareePhotosModal, 9 Dec).
  const [sareeFor, setSareeFor] = useState(null);

  const { data, isLoading, isError, error, refetch } = useImages(productId);
  const { data: variantData } = useVariants(productId);
  const uploadMutation = useUploadImage(productId);
  const deleteMutation = useDeleteImage(productId);
  const updateMutation = useUpdateImage(productId);
  const rotateMutation = useRotateImage(productId);
  const queryClient = useQueryClient();

  /*
   * Turning a photo (30 Nov 2026). Each tap turns the picture on screen at once; taps made within a moment of each
   * other are sent as ONE turn (three taps = three quarters), so tapping round to the right angle is one save, not
   * three. While the server turns the file the photo shows "Turning…"; then the list is read again and the turned
   * file replaces it. turning: { [imageId]: quarter turns shown but not yet saved }.
   */
  const [turning, setTurning] = useState({});
  const [savingTurn, setSavingTurn] = useState(null);
  const turnTimers = useRef({});
  const taps = useRef({});
  const turnPhoto = (imageId) => {
    if (savingTurn === imageId) return;
    taps.current[imageId] = (taps.current[imageId] ?? 0) + 1;
    setTurning(t => ({ ...t, [imageId]: taps.current[imageId] }));
    clearTimeout(turnTimers.current[imageId]);
    turnTimers.current[imageId] = setTimeout(() => {
      const turns = (taps.current[imageId] ?? 0) % 4;
      const done = () => {
        delete taps.current[imageId];
        setTurning(t => { const { [imageId]: _, ...rest } = t; return rest; });
      };
      if (turns === 0) { done(); return; } // turned all the way round: nothing to save
      setSavingTurn(imageId);
      rotateMutation.mutateAsync({ imageId, turns }).catch(() => undefined).finally(() => { setSavingTurn(null); done(); });
    }, 700);
  };
  useEffect(() => () => Object.values(turnTimers.current).forEach(clearTimeout), []);

  const images = data || [];
  const variants = variantData?.data || variantData || [];
  const [confirmState, setConfirmState] = useState({ isOpen: false });

  /*
   * Which photograph is open full-size, and the list it belongs to.
   *
   * Up here with the other hooks, and not beside the card that opens it: there is an
   * `if (isLoading) return` further down, and a useState after it changes how many hooks this
   * component calls between one render and the next. React notices and the whole product page
   * goes to the error boundary -- "Something went wrong" over a page that was working.
   *
   * The list is carried rather than looked up, so the arrows walk the colour the shopkeeper is
   * actually looking at instead of every photograph on the product -- pressing next in the blue
   * ones and landing in the red ones is not what the arrow appears to promise.
   */
  const [viewer, setViewer] = useState(null);

  /**
   * One group per COLOUR (2 Dec 2026), plus one for photos tied to no colour.
   *
   * This was a group per size row: "Maroon · S", "Maroon · M"... A photo belongs to a colour, and is stored once per
   * size of it (the shop, the till and Shopify read it per size), so a saree in six sizes showed the same photo six
   * times -- and "Add photos" under Maroon · S put it on S only, so owners added it again under M, L... and made real
   * copies. Now: one section per colour, each photo shown ONCE (rows with the same stored file are one photo), adding
   * puts it on every size of the colour, and Delete / Main / Show / Hide / Turn act on all its copies together.
   *
   * Built from the VARIANTS, not from the images, so a colour with no photo still appears -- the only way a missing
   * photograph announces itself.
   */
  const colourOf = (v) => (v?.colorName || '').trim().toLowerCase();
  // Sizes as a shop reads them: XS S M L XL XXL..., then numbers (28, 30, 32), then anything else A-Z.
  const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', 'XXXL', '4XL', '5XL', 'FREE', 'FREE SIZE'];
  const bySize = (a, b) => {
    const ia = SIZE_ORDER.indexOf(String(a).toUpperCase()), ib = SIZE_ORDER.indexOf(String(b).toUpperCase());
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    const na = parseFloat(a), nb = parseFloat(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return String(a).localeCompare(String(b));
  };
  const groups = useMemo(() => {
    const fileOf = (img) => img.storagePath || img.url;
    const colours = new Map();
    for (const v of variants) {
      const k = colourOf(v);
      if (!colours.has(k)) colours.set(k, { variants: [], name: (v.colorName || '').trim(), hexCode: v.hexCode || null });
      colours.get(k).variants.push(v);
    }
    const hasColours = [...colours.keys()].some(Boolean);
    /** The rows of one stored file, as one photo: the main one leads; copies = every row's id; on = the sizes it is on. */
    const asPhotos = (rows) => {
      const byFile = new Map();
      for (const r of rows) {
        const k = fileOf(r);
        if (!byFile.has(k)) byFile.set(k, []);
        byFile.get(k).push(r);
      }
      return [...byFile.values()].map(list => {
        const lead = list.find(r => r.isPrimary) || list[0];
        return { ...lead, isPrimary: list.some(r => r.isPrimary), copies: list.map(r => r.id), on: new Set(list.map(r => r.variantId).filter(Boolean)) };
      }).sort((x, y) => (y.isPrimary ? 1 : 0) - (x.isPrimary ? 1 : 0) || (x.orderIndex ?? 0) - (y.orderIndex ?? 0));
    };

    const loose = images.filter(i => !i.variantId);
    const sections = loose.length > 0 ? [{
      key: 'product',
      variantIds: [],
      readOnly: true,
      title: 'Not tied to a colour',
      hint: 'Taken before photos were kept per colour. These show for every colour — move them by adding them to the colour they are of, then removing them here.',
      images: asPhotos(loose)
    }] : [];

    for (const [k, c] of colours) {
      const ids = c.variants.map(v => v.id);
      const idSet = new Set(ids);
      const sizes = c.variants.map(v => v.size).filter(Boolean).sort(bySize);
      sections.push({
        key: `colour:${k}`,
        variantIds: ids,
        title: c.name || (hasColours ? 'No colour' : (c.variants.length > 1 ? 'All sizes' : describeVariant(c.variants[0]))),
        hint: sizes.length > 1 ? `Sizes ${sizes.join(' · ')} — each photo is used for all of them` : (sizes[0] ? `Size ${sizes[0]}` : c.variants[0]?.sku),
        hexCode: c.hexCode,
        sizesById: new Map(c.variants.map(v => [v.id, v.size || v.sku])),
        images: asPhotos(images.filter(i => i.variantId && idSet.has(i.variantId)))
      });
    }
    return sections;
  }, [images, variants]);

  const colourGroups = groups.filter(g => !g.readOnly);
  const missingCount = colourGroups.filter(g => g.images.length === 0).length;

  // slot 'pallu': the "Add pallu photo" button (owner 9 Dec) -- the photo goes in already marked as the pallu.
  const uploadSlot = useRef(null);
  const openPicker = (groupKey, slot = null) => {
    setUploadTarget(groupKey);
    uploadSlot.current = slot;
    if (fileInputRef.current) fileInputRef.current.multiple = !slot;
    fileInputRef.current?.click();
  };
  // The counts on the products list follow the photos, and this list is read again.
  const refresh = () => { invalidateProductPhotoCounts(queryClient, productId); return refetch(); };

  /*
   * Several photographs at once.
   *
   * A saree comes off the camera as four or five pictures and they were added one at a time:
   * press Add photo, find the folder, pick one, wait, press Add photo, find the folder again.
   * The picker takes the lot now.
   *
   * Uploaded one after another rather than all at once, deliberately. They arrive in the order
   * they were picked, which is the order they appear in, and a shop on a slow connection sends
   * one photograph at a time instead of five competing for the same line.
   */
  const handleFileChange = async (e) => {
    const chosen = [...(e.target.files || [])];
    // Reset the input first: picking the same file twice in a row fires no change event
    // otherwise, so a failed upload could not simply be retried with the same photo.
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!chosen.length) return;

    // Said once for the whole batch, naming what was left out rather than just refusing.
    // Any size is taken and made smaller before it goes up (owner 9 Dec: "we need to take it and resize"); only a
    // file far bigger than any camera photo (80 MB) is left out. An iPhone HEIC is turned into a JPEG where this
    // browser can open it (Safari) and skipped in words where it cannot.
    const tooBig = chosen.filter(f => f.size > MAX_PICK_BYTES);
    const heicAll = chosen.filter(f => !tooBig.includes(f) && isHeic(f));
    const heicBad = [];
    const usable = [];
    for (const f of chosen) {
      if (tooBig.includes(f)) continue;
      if (!heicAll.includes(f)) { usable.push(f); continue; }
      try { usable.push(await asJpegIfHeic(f)); } catch { heicBad.push(f); }
    }

    if (heicBad.length) {
      toast.error(heicBad.length === 1
        ? `"${heicBad[0].name}" ${HEIC_WORDS}`
        : `${heicBad.length} iPhone HEIC photos were skipped: this browser cannot open them. Share them as JPEGs (on the iPhone: Settings > Camera > Formats > Most Compatible) and add them again.`, { duration: 8000 });
    }
    if (tooBig.length) {
      toast.error(`${tooBig.length} ${tooBig.length === 1 ? 'file is' : 'files are'} over 80 MB, far bigger than a photo, and ${tooBig.length === 1 ? 'was' : 'were'} skipped.`);
    }
    if (!usable.length) return;

    // The colour the picker was opened from: the file is stored ONCE and put on every size of it (2 Dec 2026).
    // The first photo of a set becomes the main one, only if the colour had none.
    const group = groups.find(g => g.key === uploadTarget);
    if (!group || !group.variantIds.length) return;
    const hadNone = group.images.length === 0;

    const slot = uploadSlot.current;
    uploadSlot.current = null;
    if (slot) usable.splice(1);   // one pallu photo per colour
    setBatch({ done: 0, total: usable.length });
    setUploading(true);
    let added = 0;
    let firstRow = null;
    const notPhotos = [];
    try {
      for (const file of usable) {
        let stored;
        // A file that is not really a photo is skipped and named; the rest still go up (2 Dec 2026).
        try { stored = await putImageBytes(productId, file); }
        catch (e) { if (String(e?.message).includes(NOT_A_PHOTO)) { notPhotos.push(file.name); continue; } throw e; }
        for (const variantId of group.variantIds) {
          // After the colour's photos already there (order 0 put a new photo level with the main one).
          const row = await registerImage(productId, stored, { isPrimary: hadNone && added === 0 && !slot, variantId, orderIndex: group.images.length + added, ...(slot ? { slot } : {}) });
          firstRow = firstRow ?? (row?.data ?? row)?.id ?? null;
        }
        added++;
        setBatch({ done: added + notPhotos.length, total: usable.length });
      }
      // A new pallu photo takes the colour's pallu mark from any older one (the server moves it).
      if (slot && firstRow) await api.post(`/products/images/${firstRow}/part`, { part: slot }).catch(() => undefined);
      if (added) toast.success(slot === 'pallu' ? 'Pallu photo added. The catalog views copy the pallu from it.' : added === 1 ? 'Photo added.' : `${added} photos added.`);
      if (notPhotos.length) toast.error(notPhotos.length === 1 ? `"${notPhotos[0]}" ${NOT_A_PHOTO}` : `${notPhotos.length} files could not be opened as photos and were skipped: ${notPhotos.join(', ')}.`, { duration: 8000 });
    } catch (err) {
      toast.error(added > 0 ? `${added} of ${usable.length} photos added. The rest could not be saved just now.` : 'The photo could not be saved just now. Please try again.');
    } finally {
      setBatch(null);
      setUploading(false);
      await refresh();
    }
  };

  /** Change every copy of one photo (one per size), one after another, then read the list again. */
  const onAll = async (photo, step, failed) => {
    setWorking(photo.id);
    try { for (const id of photo.copies ?? [photo.id]) await step(id); }
    catch { toast.error(failed); }
    finally { setWorking(null); await refresh(); }
  };
  const setPrimary = (photo) => onAll(photo, id => api.patch(`/products/images/${id}`, { isPrimary: true }), 'The main photo could not be changed just now.');

  const handleDelete = (photo) => {
    const n = photo.copies?.length ?? 1;
    setConfirmState({
      isOpen: true,
      title: 'Delete this photo?',
      message: n > 1
        ? `It is removed from all ${n} sizes of this colour and from storage. There is no undo — you would have to upload it again.`
        : 'It is removed from the product and from storage. There is no undo — you would have to upload it again.',
      confirmText: 'Delete',
      confirmStyle: 'danger',
      // One after another: the stored file goes with the last copy (image.service keeps a shared file).
      onConfirm: () => onAll(photo, id => api.delete(`/products/images/${id}`), 'The photo could not be deleted just now.')
    });
  };

  /** A photo on some sizes of a colour only (from before 2 Dec): put it on the rest too, the same stored file. */
  const applyToAllSizes = (photo, group) => {
    const missing = group.variantIds.filter(id => !photo.on.has(id));
    return onAll({ ...photo, copies: missing }, variantId => registerImage(productId,
      { storagePath: photo.storagePath, publicUrl: photo.url, fileName: photo.fileName, fileSize: photo.fileSize },
      { variantId, imageType: photo.imageType || 'GALLERY', altText: photo.altText }), 'The photo could not be added to the other sizes just now.');
  };

  if (isLoading) return <PageLoader text="LOADING IMAGES..." />;

  const itemVariants = {
    hidden: { opacity: 0, scale: 0.95 },
    show: { opacity: 1, scale: 1 }
  };

  /*
   * A flat-lay reference is not a photograph of the product.
   *
   * When Try-On generates a product's views, the picture the merchant uploaded to generate them
   * from is kept as RAW_UPLOAD -- a garment laid flat on a table. The shop deliberately shows only
   * COVER and GALLERY, so a product with four generated views and one reference has five photos
   * here and four online. That is right, and it looked like a bug: nothing on this screen said
   * which was which, so the only way to find out was to count them in two places.
   */
  const isReference = (image) => image.imageType === 'RAW_UPLOAD';

  /** Promote a reference to a real photo, for a merchant who wants it in the shop after all. */
  const showInShop = (photo) => onAll(photo, id => api.patch(`/products/images/${id}`, { imageType: 'GALLERY' }), 'The photo could not be changed just now.');

  /*
   * And the way back, which did not exist.
   *
   * A shop that uploaded a flat-lay before there was anywhere to say "this is only a reference"
   * put a photograph of cloth on a table into their shop window, and the only way out was to
   * delete it -- which also threw away the picture their generated views came from.
   */
  const hideFromShop = (photo) => onAll(photo, id => api.patch(`/products/images/${id}`, { imageType: 'RAW_UPLOAD' }), 'The photo could not be changed just now.');

  // Counted as photos, not rows: a photo on six sizes is one photo.
  /*
   * Which photo shows the pallu (owner 9 Dec, "add pallu photo mark"): the catalog studio copies the real pallu from it
   * instead of guessing. Sarees only, the shop's own photos only. One call: the server marks every size's copy and moves
   * the colour's mark to this photo.
   */
  const isSaree = /saree/i.test(dressType || '');
  const PIECES = ['blouse', 'top', 'top-front', 'top-back', 'bottom', 'saree', 'full-dress'];
  const canMarkPallu = (image) => isSaree && canEdit && !image.generated && !PIECES.includes(image.slot || '');
  const togglePallu = async (photo) => {
    const on = photo.slot === 'pallu';
    setWorking(photo.id);
    try {
      await api.post(`/products/images/${photo.id}/part`, { part: on ? null : 'pallu' });
      toast.success(on ? 'Pallu mark removed.' : 'Marked as the pallu photo. The catalog views copy the pallu from it.');
    } catch (e) { toast.error(e?.response?.data?.message || 'The pallu mark could not be saved just now.'); }
    finally { setWorking(null); await refresh(); }
  };

  const allPhotos = groups.flatMap(g => g.images);
  const referenceCount = allPhotos.filter(i => i.imageType === 'RAW_UPLOAD').length;

  const renderImage = (image, list, index, group) => (
    <motion.div
      variants={itemVariants}
      initial="hidden"
      animate="show"
      key={image.id}
      exit={{ opacity: 0, scale: 0.9 }}
      style={{
        position: 'relative',
        /*
         * 3:4, the shape the catalog views are now made in.
         *
         * These tiles were square, and a 3:4 photograph in a square box with object-fit cover
         * loses about a quarter off the top and bottom -- the head and the feet. Those are
         * precisely what the photo studio's framing rule was added to guarantee, so the
         * thumbnails were hiding the one thing worth looking at. A flat-lay is landscape and is
         * cropped at the sides here instead, which it was anyway.
         */
        aspectRatio: '3 / 4',
        borderRadius: '8px',
        overflow: 'hidden',
        border: image.isPrimary ? '2px solid var(--accent-gold)' : '1px solid var(--border-light)',
        background: 'var(--bg-input)'
      }}
    >
      {/* The picture itself opens it. Tapping a photograph to see it bigger is the gesture
          people already have; the button beside it is for anyone who does not try that. */}
      <img
        key={image.url}
        src={image.url}
        alt={image.altText || 'Product image'}
        onClick={() => setViewer({ list, index })}
        style={{
          width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in',
          // Dimmed, so which ones a customer actually sees is obvious at a glance.
          opacity: isReference(image) ? 0.55 : 1,
          // Turned on screen at once while the server turns the file.
          transform: turning[image.id] ? `rotate(${turning[image.id] * 90}deg)` : undefined,
          transition: 'transform 200ms ease-out'
        }}
      />
      {savingTurn === image.id && (
        <div role="status" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
          background: 'rgba(0,0,0,.35)', color: '#fff', fontSize: '12px', fontWeight: 600 }}>
          <Loader2 size={16} className="animate-spin" /> Turning…
        </div>
      )}

      {group && group.variantIds.length > 1 && image.on && image.on.size < group.variantIds.length && !isReference(image) && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '7px 8px', background: 'linear-gradient(to top, rgba(0,0,0,.8), transparent)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
          <span style={{ color: '#fff', fontSize: '10.5px', fontWeight: 600 }}>
            Only on {[...image.on].map(id => group.sizesById.get(id)).filter(Boolean).join(', ')}
          </span>
          {canEdit && (
            <button type="button" onClick={() => applyToAllSizes(image, group)} disabled={working === image.id}
              style={{ color: '#fff', background: 'rgba(255,255,255,.2)', border: 0, cursor: 'pointer', padding: '3px 8px', borderRadius: '4px', fontSize: '10.5px', fontWeight: 600 }}
              title="Use this photo for every size of this colour">
              All sizes
            </button>
          )}
        </div>
      )}
      {working === image.id && (
        <div role="status" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.35)', color: '#fff' }}>
          <Loader2 size={18} className="animate-spin" />
        </div>
      )}
      {isReference(image) && (
        <div style={{
          position: 'absolute', left: 0, right: 0, bottom: 0, padding: '7px 8px',
          background: 'linear-gradient(to top, rgba(0,0,0,.78), transparent)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px'
        }}>
          <span style={{ color: '#fff', fontSize: '10px', fontWeight: 600, letterSpacing: '.03em' }}
            title="This is the photo Try-On generated the others from. Customers do not see it.">
            NOT IN YOUR SHOP
          </span>
          {canEdit && <button
            onClick={() => showInShop(image)}
            disabled={working === image.id}
            style={{
              color: '#fff', background: 'rgba(255,255,255,.18)', border: 0, cursor: 'pointer',
              padding: '3px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: 600
            }}
            title="Show this photo in your online shop too"
          >
            Show it
          </button>}
        </div>
      )}
      {(canMarkPallu(image) || (isSaree && image.slot === 'pallu')) && (
        <button type="button" className={`pallu-pill${image.slot === 'pallu' ? ' on' : ''}`}
          onClick={canMarkPallu(image) ? () => togglePallu(image) : undefined} disabled={working === image.id || !canMarkPallu(image)}
          aria-pressed={image.slot === 'pallu'}
          title={image.slot === 'pallu' ? 'This photo shows the pallu. Tap to remove the mark.' : 'Tap if this photo shows the pallu: the catalog views copy the real pallu from it.'}
          style={{ bottom: (isReference(image) || (group && group.variantIds.length > 1 && image.on && image.on.size < group.variantIds.length)) ? '36px' : '8px' }}>
          {image.slot === 'pallu' ? '✓ Pallu' : 'Pallu?'}
        </button>
      )}
      <div className="photo-actions" style={{
        position: 'absolute', top: 0, left: 0, right: 0,
        padding: '8px', display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap',
        background: 'linear-gradient(to bottom, rgba(0,0,0,0.5), transparent)'
      }}>
        {image.isPrimary ? (
          <span className="photo-badge" title="The main photo: shown first, in your shop too" style={{
            background: 'var(--accent-gold)', color: '#000',
            borderRadius: '4px', fontWeight: 'bold',
            alignSelf: 'center'
          }}>
            MAIN
          </span>
        ) : canEdit ? (
          <button
            onClick={() => setPrimary(image)}
            disabled={working === image.id}
            style={{ color: '#fff', background: 'rgba(0,0,0,0.5)', padding: '6px', borderRadius: '4px', display: 'flex' }}
            title="Use this as the main photo"
          >
            <Star size={14} />
          </button>
        ) : <span />}
        <div className="photo-buttons" style={{ display: 'flex', gap: '6px', alignSelf: 'flex-start', flexWrap: 'wrap', justifyContent: 'flex-end', marginLeft: 'auto' }}>
          {/* Deliberately worded "View larger", because the crossed-out eye beside it means
              something else entirely -- hide this from the shop -- and two eyes a few pixels
              apart meaning opposite things is how somebody unpublishes a photograph they only
              wanted a closer look at. */}
          <button
            className="photo-view-btn"
            onClick={() => setViewer({ list, index })}
            style={{ color: '#fff', background: 'rgba(0,0,0,0.5)', padding: '6px', borderRadius: '4px', display: 'flex' }}
            title="View larger"
            aria-label="View this photo larger"
          >
            <Eye size={14} />
          </button>
          {/* Only on a photo customers can see, and never on the main one: hiding the picture a
              product leads with would empty its place in the shop. */}
          {canEdit && !isReference(image) && !image.isPrimary && (
            <button
              onClick={() => hideFromShop(image)}
              disabled={working === image.id}
              style={{ color: '#fff', background: 'rgba(0,0,0,0.5)', padding: '6px', borderRadius: '4px', display: 'flex' }}
              title="Keep this as a flat-lay reference, out of your shop"
            >
              <EyeOff size={14} />
            </button>
          )}
          {/* The shop's own photos only: the studio's are made upright. */}
          {canEdit && !image.generated && (
            <button
              type="button"
              onClick={() => turnPhoto(image.id)}
              disabled={savingTurn === image.id}
              style={{ color: '#fff', background: 'rgba(0,0,0,0.5)', padding: '6px', borderRadius: '4px', display: 'flex', cursor: 'pointer' }}
              title="Turn right (tap again to keep turning). Turns it in your shop too."
              aria-label="Turn this photo to the right"
            >
              <RotateCw size={14} />
            </button>
          )}
          {canEdit && <button
            onClick={() => handleDelete(image)}
            disabled={working === image.id}
            style={{ color: '#fff', background: 'rgba(239, 68, 68, 0.8)', padding: '6px', borderRadius: '4px', display: 'flex' }}
            title="Delete this photo"
          >
            <X size={14} />
          </button>}
        </div>
      </div>
    </motion.div>
  );

  /*
   * A panel that GROWS, not a window that scrolls inside a page that also scrolls.
   *
   * This was flex:1 with minHeight:0 and an overflow-y:auto strip inside it -- the house pattern
   * for a tab whose content fits a screen. The Images tab never did: a section per colour, each
   * a row of 160px pictures, with the two generation cards above them. On a normal laptop the
   * header, the four stat cards and the tab strip leave a few hundred pixels, so the whole
   * gallery arrived as a letterbox with a scrollbar of its own -- scroll the page to reach the
   * card, then scroll again inside it, with photographs cut in half at both edges. Reported as
   * "the layout changed".
   *
   * index.css already carries .mobile-no-scroll for exactly this problem, and every other tab on
   * this screen has it. The Images tab is the one that never got it, and it is the one that
   * needed it most. It grows now, and the page scrolls, at every width.
   */
  return (
    <div className="glass-panel photo-panel" style={{ padding: '32px', display: 'flex', flexDirection: 'column' }}>
      {/* Two photos a row on a phone (30 Nov 2026, owner: "make those images two per row"): one filled the width. */}
      <style>{`
      /* The buttons on a photo: 32px squares (owner, 30 Nov: "the buttons are too big"). The phone rule that makes
         every button 44px (index.css) made four of them cover a half-width photo. */
      .photo-actions button { min-height: 32px !important; min-width: 32px !important; width: 32px; height: 32px;
        padding: 0 !important; display: inline-flex !important; align-items: center; justify-content: center; border-radius: 6px !important; }
      .photo-badge { font-size: 10px; padding: 3px 7px; line-height: 1; }
      @media (max-width: 600px) {
        .photo-panel { padding: 16px !important; }
        .photo-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 10px !important; }
        .photo-actions { padding: 6px !important; gap: 4px !important; }
        .photo-buttons { gap: 4px !important; }
        /* 30px on a phone, and at most four on a photo so they stay in ONE row on a half-width photo (owner, 30 Nov:
           "buttons are not in good alignment" -- five wrapped to two rows). "View larger" goes: on a phone the photo
           itself is tapped to see it bigger, and still is. */
        .photo-actions .photo-view-btn { display: none !important; }
        .photo-actions button { min-height: 30px !important; min-width: 30px !important; width: 30px; height: 30px; }
        .photo-badge { padding: 3px 6px; }
      }`}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap', marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>Product Images</h3>
            <HowItWorks title="Your product photos" id="photos">
              <HowItWorks.H>1. The buttons on a photo</HowItWorks.H>
              <HowItWorks.Row k="★ Star" v="Make it the main photo (shown first)" />
              <HowItWorks.Row k="Eye" v="See it bigger" />
              <HowItWorks.Row k="Eye crossed out" v="Keep it as a reference, out of your shop" />
              <HowItWorks.Row k="↻ Turn" v="Turn it to the right" />
              <HowItWorks.Row k="× (red)" v="Delete it" last />
              <HowItWorks.H>2. Turning a photo that came out sideways</HowItWorks.H>
              <HowItWorks.P>Tap <b>↻</b> once to turn it a quarter to the right. Tap again to keep turning: two taps turn it upside down, three taps turn it to the left. It turns on the screen straight away, and is saved a moment after your last tap.</HowItWorks.P>
              <HowItWorks.P>The photo itself is turned, so it shows turned <b>everywhere</b>: here, in your online shop{onShopify ? ', on Shopify' : ''} and at the till. Nothing else to do.</HowItWorks.P>
              <HowItWorks.P>Only your own photos can be turned. The photos the studio makes are already upright, so they have no ↻ button.</HowItWorks.P>
              <HowItWorks.H>3. Which photos customers see</HowItWorks.H>
              <HowItWorks.P>Every photo except the faded ones marked <b>NOT IN YOUR SHOP</b>. Those are flat-lays kept for the studio to work from. Tap <b>Show it</b> on one to put it in your shop too.</HowItWorks.P>
              <HowItWorks.H>4. A photo for each colour</HowItWorks.H>
              <HowItWorks.P>Add photos under the colour they show, so a customer who picks Red sees the red one. A photo added to a colour is used for every size of it, and is shown here once. Photos under "Not tied to a colour" show for every colour.</HowItWorks.P>
              {/saree/i.test(dressType || '') && <HowItWorks.P>Saree: tap <b>Pallu?</b> on the photo that shows the pallu. The catalog views then copy the real pallu from it instead of guessing. One pallu photo per colour.</HowItWorks.P>}
            </HowItWorks>
          </div>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
            {/* The count, not just a list. A shop with twelve colours cannot see at a glance
                which ones are missing by scrolling; this says so in one line. */}
            {variants.length === 0
              ? 'Add sizes and colours first, then each one can have its own photo.'
              : missingCount > 0
                // Two different numbers decide two different words. The NOUN counts the total
                // ("of 2 variants"), the VERB agrees with how many are missing ("1 ... has").
                // Taking both from one of them gives "1 of 2 variants have" or "1 of 2 variant
                // has"; only splitting them reads like English.
                ? `${missingCount} of ${colourGroups.length} ${colourGroups.length === 1 ? 'colour' : 'colours'} ${missingCount === 1 ? 'has' : 'have'} no photo yet.`
                : 'Every colour has at least one photo.'}
            {/* Both numbers, in one line, so "five here and four online" is never a mystery. */}
            {referenceCount > 0 && (
              <span style={{ display: 'block', marginTop: '4px' }}>
                {allPhotos.length - referenceCount} of these {allPhotos.length - referenceCount === 1 ? 'is' : 'are'} shown
                in your online shop. {referenceCount === 1 ? 'The other is a' : `The other ${referenceCount} are`} flat-lay
                {referenceCount === 1 ? ' reference' : ' references'} Try-On generated from.
              </span>
            )}
          </p>
        </div>
        {sareeFor && <SareePhotosModal productId={productId} group={sareeFor} onClose={() => setSareeFor(null)} onDone={refresh} />}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/*"
          multiple
          style={{ display: 'none' }}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
        {/*
          Offered here as well as in the Add Product wizard, because the two cases that actually
          need it happen later: a colour added months after the product went online, and a colour
          the shop looked at afterwards and did not like. It renders nothing unless there is a
          generated front view to copy and a colour with no photograph at all.
        */}
        {/*
          Before the colours: this is the step that unlocks them. A product whose only photograph
          was uploaded by hand has no generated front view, so the colours card stays hidden --
          making the views here is what makes it appear.
        */}
        {!isError && (
          <CatalogViewsPanel
            productId={productId}
            dressType={dressType}
            variants={variants}
            images={images}
            onChanged={refetch}
          />
        )}
        {!isError && (
          <ColourVariantsPanel
            productId={productId}
            dressType={dressType}
            variants={variants}
            images={images}
            onChanged={refetch}
          />
        )}
        {isError ? <LoadFailed what="images" error={error} onRetry={refetch} /> : groups.map(group => (
          <section key={group.key}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                {group.hexCode && (
                  <span style={{ width: '14px', height: '14px', borderRadius: '50%', background: group.hexCode, border: '1px solid var(--border-light)', flexShrink: 0 }} />
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {group.title}
                    <span style={{ marginLeft: '8px', fontSize: '12px', fontWeight: 400, color: 'var(--text-muted)' }}>
                      {group.images.length > 0
                        ? `${group.images.length} ${group.images.length === 1 ? 'photo' : 'photos'}`
                        : 'no photos'}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{group.hint}</div>
                </div>
              </div>
              {/* No Add on the loose section: there is nothing left that a photograph of the
                  product as a whole is the right answer to. */}
              {canEdit && !group.readOnly && (
                <button
                  className="btn-secondary"
                  // A saree: the boxes popup (saree, blouse, pallu, more), like Add Product (owner 9 Dec).
                  onClick={() => (isSaree ? setSareeFor(group) : openPicker(group.key))}
                  disabled={uploading}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}
                >
                  {uploading && uploadTarget === group.key
                    ? <><Loader2 size={15} className="animate-spin" />
                        {batch && batch.total > 1 ? `Uploading ${batch.done + 1} of ${batch.total}…` : 'Uploading…'}</>
                    : <><Upload size={15} /> Add photos</>}
                </button>
              )}

            </div>

            {group.images.length === 0 ? (
              /* Stated, not left blank. An empty row is how a shopkeeper finds the colour
                 whose photo nobody ever took -- before a customer does. */
              <div style={{
                padding: '20px', borderRadius: '8px', border: '1px dashed var(--border-light)',
                display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-muted)', fontSize: '13px'
              }}>
                <ImageOff size={16} />
                No photo of {group.title} yet. A customer choosing it would see another colour.
              </div>
            ) : (
              <div className="photo-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(160px, 100%), 1fr))', gap: '16px' }}>
                <AnimatePresence>
                  {group.images.map((img, i) => renderImage(img, group.images, i, group))}
                </AnimatePresence>
              </div>
            )}
          </section>
        ))}
      </div>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ isOpen: false })}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
        confirmStyle={confirmState.confirmStyle}
      />

      {viewer && (
        <PhotoViewer
          images={viewer.list}
          startAt={viewer.index}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  );
}

/**
 * One photograph, as large as the screen allows, with the rest of its colour behind the arrows.
 *
 * A grid of thumbnails is fine for finding a picture and useless for judging one -- the border,
 * the zari, the weave are the reason the shop took the photograph, and none of them survive a
 * 120px square. Opened by tapping the picture or the eye beside it.
 *
 * Three ways through it, because there are three kinds of hands here: the arrows for a mouse, the
 * arrow keys for a keyboard, and a swipe for the phone a shopkeeper is actually holding.
 */
function PhotoViewer({ images, startAt, onClose }) {
  const [at, setAt] = useState(startAt);
  const touchX = useRef(null);

  const count = images.length;
  // Wraps, so the end of the list is not a dead end somebody has to back out of.
  const go = (step) => setAt(i => (i + step + count) % count);

  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    /*
     * The page behind must not move while this is open. On a phone a swipe meant for the next
     * photograph otherwise drags the product page around underneath it, and closing leaves the
     * shopkeeper somewhere they did not choose to be.
     *
     * The real work is touchAction: 'none' on the overlay below -- this app's body is already
     * overflow hidden and the scrolling happens in .main-content, so locking the body alone
     * would have looked right and done nothing. Restored to whatever it was rather than cleared,
     * for the same reason.
     */
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  // A list that shrinks under it -- a photograph deleted in another tab -- must not leave this
  // pointing past the end and rendering nothing.
  const image = images[Math.min(at, count - 1)];
  if (!image) return null;

  const arrow = {
    position: 'absolute', top: '50%', transform: 'translateY(-50%)',
    background: 'rgba(0,0,0,.55)', color: '#fff', border: 0, cursor: 'pointer',
    width: '44px', height: '44px', borderRadius: '50%',
    display: 'grid', placeItems: 'center'
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      data-no-sheet
      aria-label="Photograph"
      onClick={onClose}
      onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchX.current;
        touchX.current = null;
        // 45px, so a tap with a slightly unsteady thumb is still a tap and not a swipe.
        if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1);
      }}
      style={{
        position: 'fixed', inset: 0, zIndex: 1100,
        background: 'rgba(8,10,14,.92)', display: 'grid', placeItems: 'center',
        // 'none', not 'pan-y': a vertical pan on the overlay scrolls whatever is behind it, and
        // the swipe here is read from touchstart/touchend, so no browser panning is wanted at all.
        padding: '16px', touchAction: 'none'
      }}
    >
      {/* Clicking the dark space closes it; clicking the photograph must not. */}
      <img
        src={image.url}
        alt={image.altText || 'Product photograph'}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '100%', maxHeight: '86vh', objectFit: 'contain', borderRadius: '6px', display: 'block' }}
      />

      <button
        onClick={(e) => { e.stopPropagation(); onClose(); }}
        aria-label="Close"
        style={{ position: 'absolute', top: '14px', right: '14px', ...arrow, width: '40px', height: '40px', transform: 'none' }}
      >
        <X size={20} />
      </button>

      {count > 1 && (
        <>
          <button onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="Previous photo"
            style={{ ...arrow, left: '12px' }}>
            <ChevronLeft size={22} />
          </button>
          <button onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="Next photo"
            style={{ ...arrow, right: '12px' }}>
            <ChevronRight size={22} />
          </button>
          <span style={{
            position: 'absolute', bottom: '18px', left: '50%', transform: 'translateX(-50%)',
            color: '#fff', background: 'rgba(0,0,0,.55)', padding: '4px 12px',
            borderRadius: '12px', fontSize: '12px'
          }}>
            {Math.min(at, count - 1) + 1} of {count}
          </span>
        </>
      )}
    </div>,
    document.body
  );
}
