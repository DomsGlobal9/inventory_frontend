import HowItWorks from './common/HowItWorks';
import React, { useRef, useState, useMemo, useEffect } from 'react';
import LoadFailed from './LoadFailed';
import { Upload, X, Star, Loader2, EyeOff, Eye, ChevronLeft, ChevronRight, RotateCw, MoreHorizontal, Maximize2, Trash2, Check, Layers, RefreshCw } from 'lucide-react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useImages, useUploadImage, useDeleteImage, useUpdateImage, useRotateImage, invalidateProductPhotoCounts } from '../hooks/useImages';
import { useQueryClient } from '@tanstack/react-query';
import { useVariants } from '../hooks/useVariants';
import toast from 'react-hot-toast';
import ConfirmModal from './ConfirmModal';
import PageLoader from './PageLoader';
import CatalogPhotosCard from './CatalogPhotosCard';
import { usePermission } from '../hooks/usePermission';
import { useProductShopify } from '../hooks/useShopify';
import { api } from '../lib/api';
import SareePhotosModal from './SareePhotosModal';
import BottomSheet from './common/BottomSheet';
import Popover from './common/Popover';
import usePhone from '../hooks/usePhone';
import { resolveTryOnCategory, groupByColour, hasWholeSet } from '../lib/photoSets';
import { usePhotoJobs } from '../hooks/usePhotoJobs';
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

/** What a photo shows, under it: the studio's own views by name, the shop's by the box it was added in (10 Dec 2026). */
const VIEW_WORD = { front: 'Front', left: 'Left side', right: 'Right side', back: 'Back', closeup: 'Close-up', folded: 'Folded', table: 'Table' };
const SLOT_WORD = { saree: 'Saree', 'full-dress': 'Full outfit', blouse: 'Blouse', pallu: 'Pallu', border: 'Border', work: 'Work', top: 'Top', 'top-front': 'Top', 'top-back': 'Top, back', bottom: 'Bottom', folded: 'Folded' };
const wordFor = (image) => (image.generated ? VIEW_WORD[image.view] : SLOT_WORD[image.slot]) ?? (image.generated ? 'Catalog photo' : 'Your photo');

const describeVariant = (v) =>
  [v.colorName, v.size].filter(Boolean).join(' · ') || v.sku;

export default function ImageGallery({ productId, dressType }) {
  // Shopify is named only to a shop with a Shopify store connected (owner, 10 Dec 2026).
  const onShopify = !!useProductShopify(productId).data;
  const { can } = usePermission();
  const canEdit = can('product:update');
  const phone = usePhone();
  // The photo whose "..." is open: { id, key } (its colour). One button a photo; everything else is inside it.
  const [menu, setMenu] = useState(null);
  const menuAt = useRef(null);
  const [again, setAgain] = useState(null);       // the colour "Make again" was pressed on
  const { data: photoJobs } = usePhotoJobs(productId);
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
      hint: 'These show for every colour.',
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
        hint: sizes.length > 1 ? `Sizes ${sizes.join(', ')}` : null,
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
      // Nothing blank is sent (an older photo has no file name, and was refused), and the copy stays what the photo is:
      // the pallu, or a view the studio made (10 Dec 2026).
      { storagePath: photo.storagePath, publicUrl: photo.url, fileName: photo.fileName ?? undefined, fileSize: photo.fileSize ?? undefined },
      { variantId, imageType: photo.imageType || 'GALLERY', altText: photo.altText ?? undefined, orderIndex: photo.orderIndex ?? 0,
        generated: !!photo.generated, view: photo.view ?? undefined, slot: photo.slot ?? undefined }), 'The photo could not be added to the other sizes just now.');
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

  const partial = (image, group) => !!group && group.variantIds.length > 1 && !!image.on && image.on.size < group.variantIds.length && !isReference(image);
  /** Everything that can be done to one photo, in words. `stay`: the menu stays open (a photo is turned tap by tap). */
  const actionsFor = (image, list, index, group) => [
    { key: 'see', icon: Maximize2, label: 'See it full size', run: () => setViewer({ list, index }) },
    canEdit && !image.isPrimary && { key: 'main', icon: Star, label: 'Make it the main photo', run: () => setPrimary(image) },
    partial(image, group) && canEdit && { key: 'sizes', icon: Layers, label: 'Use it for all sizes', hint: `Now only ${[...image.on].map(id => group.sizesById.get(id)).filter(Boolean).join(', ')}`, run: () => applyToAllSizes(image, group) },
    canMarkPallu(image) && { key: 'pallu', icon: Check, label: image.slot === 'pallu' ? 'This is not the pallu' : 'This shows the pallu', run: () => togglePallu(image) },
    // The shop's own photos only: the studio's are made upright.
    canEdit && !image.generated && { key: 'turn', icon: RotateCw, label: 'Turn it', stay: true, run: () => turnPhoto(image.id) },
    // Never on the main one: hiding the photo a product leads with would empty its place in the shop.
    canEdit && isReference(image) && { key: 'show', icon: Eye, label: 'Show it in your shop', run: () => showInShop(image) },
    canEdit && !isReference(image) && !image.isPrimary && { key: 'hide', icon: EyeOff, label: 'Hide it from your shop', run: () => hideFromShop(image) },
    canEdit && { key: 'delete', icon: Trash2, label: 'Delete it', danger: true, run: () => handleDelete(image) }
  ].filter(Boolean);

  /** 10 Dec 2026 (owner: "don't make it clutter"): up to five icons sat on every photo. Now its name under it, one "...". */
  const renderImage = (image, list, index, group) => {
    const word = wordFor(image);
    return (
      <motion.div key={image.id} variants={itemVariants} initial="hidden" animate="show" exit={{ opacity: 0, scale: 0.9 }}
        className={`ph${image.isPrimary ? ' main' : ''}${isReference(image) ? ' off' : ''}`} data-photo={image.id}>
        {/* 3:4, the shape the catalog views are made in: a square cut off the head and the feet. */}
        <button type="button" className="ph-img" onClick={() => setViewer({ list, index })} aria-label={`${word}: see it full size`}>
          <img key={image.url} src={image.url} alt={image.altText || word} loading="lazy"
            style={{ transform: turning[image.id] ? `rotate(${turning[image.id] * 90}deg)` : undefined }} />
        </button>
        {(savingTurn === image.id || working === image.id) && (
          <div role="status" className="ph-busy"><Loader2 size={18} className="animate-spin" />{savingTurn === image.id ? ' Turning…' : ''}</div>
        )}
        {canEdit && (
          <button type="button" className="ph-more" aria-haspopup="dialog" aria-label={`${word}: change it`} disabled={working === image.id}
            onClick={(e) => { menuAt.current = e.currentTarget; setMenu(m => (m?.id === image.id ? null : { id: image.id, key: group.key })); }}>
            <MoreHorizontal size={18} />
          </button>
        )}
        <div className="ph-cap">
          <span>{word}</span>
          {partial(image, group) ? <small>Some sizes</small> : image.isPrimary ? <b className="photo-badge">Main</b> : isReference(image) ? <small>Not in your shop</small> : null}
        </div>
      </motion.div>
    );
  };

  /** The open "..." of a photo: a sheet with the photo itself on a phone, a small menu beside the button on a computer. */
  const photoMenu = () => {
    const group = menu && groups.find(x => x.key === menu.key);
    const index = group ? group.images.findIndex(x => x.id === menu.id) : -1;
    if (index < 0) return null;
    const image = group.images[index];
    const close = () => setMenu(null);
    const rows = actionsFor(image, group.images, index, group).map(({ key, icon: Icon, label, hint, danger, stay, run }) => (
      <button key={key} type="button" className={`ph-act${danger ? ' danger' : ''}`} disabled={key === 'turn' && savingTurn === image.id}
        onClick={() => { if (!stay) close(); run(); }}>
        <Icon size={19} aria-hidden="true" /><span>{label}{hint && <small>{hint}</small>}</span>
      </button>
    ));
    if (phone) return (
      <BottomSheet title={wordFor(image)} onClose={close}>
        <div className="ph-sheet-img"><img src={image.url} alt="" style={{ transform: turning[image.id] ? `rotate(${turning[image.id] * 90}deg)` : undefined }} /></div>
        <div>{rows}</div>
      </BottomSheet>
    );
    return <Popover anchorRef={menuAt} open onClose={close} label={`${wordFor(image)}: what to do`} className="ph-menu">{rows}</Popover>;
  };

  // "Make again" is offered on a colour whose three views are done and not being made right now.
  const canRedo = can('tryon:generate') && !!resolveTryOnCategory(dressType);
  const beingMade = new Set((photoJobs?.active ?? []).map(j => (j.colourKey ?? j.colourName).toLowerCase()));
  const finishedColours = new Set(canRedo ? groupByColour(variants, images).filter(c => hasWholeSet(c.images)).map(c => c.name.toLowerCase()) : []);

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
    <div className="glass-panel photo-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap', marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>Product Images</h3>
            <HowItWorks title="Your product photos" id="photos">
              <HowItWorks.H>1. Changing a photo</HowItWorks.H>
              <HowItWorks.P>Tap <b>...</b> on a photo. You can make it the main photo, turn it, hide it from your shop or delete it. Tap the photo itself to see it big.</HowItWorks.P>
              <HowItWorks.H>2. Turning a photo that came out sideways</HowItWorks.H>
              <HowItWorks.P>Tap <b>...</b>, then <b>Turn it</b>. Each tap is a quarter turn to the right, and it saves by itself. It shows turned everywhere: here, in your online shop{onShopify ? ', on Shopify' : ''} and at the till. Only your own photos can be turned.</HowItWorks.P>
              <HowItWorks.H>3. Which photos customers see</HowItWorks.H>
              <HowItWorks.P>Every photo except the faded ones marked <b>Not in your shop</b>. Those are kept for the photo studio to work from. To show one, tap <b>...</b>, then <b>Show it in your shop</b>.</HowItWorks.P>
              <HowItWorks.H>4. A photo for each colour</HowItWorks.H>
              <HowItWorks.P>Add photos under the colour they show, so a customer who picks Red sees the red one. A photo added to a colour is used for every size of it, and is shown here once. Photos under "Not tied to a colour" show for every colour.</HowItWorks.P>
              {/saree/i.test(dressType || '') && <HowItWorks.P>Saree: on the photo of the pallu, tap <b>...</b>, then <b>This shows the pallu</b>. The catalog photos then copy the real pallu instead of guessing. One pallu photo per colour.</HowItWorks.P>}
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
        {/* Making photos: every colour, its state and the next thing to do. Nothing for a garment the studio cannot make. */}
        {!isError && (
          <CatalogPhotosCard
            productId={productId}
            dressType={dressType}
            variants={variants}
            images={images}
            onChanged={refetch}
            again={again}
            onAgainClose={() => setAgain(null)}
          />
        )}
        {isError ? <LoadFailed what="images" error={error} onRetry={refetch} /> : groups.map(group => (
          <section key={group.key} className="ph-colour" data-colour={group.title}>
            <div className="ph-head">
              <div className="ph-name">
                {group.hexCode && <i style={{ background: group.hexCode }} aria-hidden="true" />}
                <div>
                  <b>{group.title}</b> <span>{group.images.length > 0 ? `${group.images.length} ${group.images.length === 1 ? 'photo' : 'photos'}` : 'No photo yet'}</span>
                  {group.hint && <small>{group.hint}</small>}
                </div>
              </div>
              {/* No Add on the loose section: there is nothing left that a photograph of the product as a whole is the right
                  answer to. */}
              <div className="ph-btns">
                {!group.readOnly && finishedColours.has(group.title.toLowerCase()) && !beingMade.has(group.title.toLowerCase()) && (
                  <button type="button" className="btn-secondary" onClick={() => setAgain(group.title)} aria-label={`Make ${group.title} again`}>
                    <RefreshCw size={15} aria-hidden="true" /> Make again
                  </button>
                )}
                {canEdit && !group.readOnly && (
                  <button type="button" className="btn-secondary" disabled={uploading} aria-label={`Add photos of ${group.title}`}
                    // A saree: the boxes popup (saree, blouse, pallu, more), like Add Product (owner 9 Dec).
                    onClick={() => (isSaree ? setSareeFor(group) : openPicker(group.key))}>
                    {uploading && uploadTarget === group.key
                      ? <><Loader2 size={15} className="animate-spin" /> {batch && batch.total > 1 ? `Uploading ${batch.done + 1} of ${batch.total}…` : 'Uploading…'}</>
                      : <><Upload size={15} aria-hidden="true" /> Add photos</>}
                  </button>
                )}
              </div>
            </div>
            {group.images.length > 0 && (
              <div className="photo-grid">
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

      {photoMenu()}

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
