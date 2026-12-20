import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Plus, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { uploadImageFile } from '../services/image.service';
import {
  resolveTryOnCategory, groupByColour, sourceForViews, viewsMadeFor, hasWholeSet, canWorkAlone, ownPhotosOf,
  photosToChooseFrom, VIEW_ORDER
} from '../lib/photoSets';
import { usePhotoJobs, useStartPhotoJobs, useCancelPhotoJob, usePhotoLimit } from '../hooks/usePhotoJobs';
import { usePermission } from '../hooks/usePermission';
import { useMediaQuery } from '../hooks/useMediaQuery';
import ConfirmModal from './ConfirmModal';
import Select from './common/Select';
import BottomSheet from './common/BottomSheet';

/**
 * Catalog photos of a product, every colour on one card (10 Dec 2026, owner: "see the UI and flow of one catalog and from
 * that making colours, is it user friendly or not").
 *
 * It was two cards ("Make the three catalog views" and "The colours still waiting for photographs") plus a "Not happy with
 * a set?" corner. The second card only appeared once the first had finished, so nobody with one photo and four colours was
 * told the other three could be made; it made ALL of them or none, though each one costs a run; and it skipped the photo
 * limit's question. Now it lists only what is left to do: a row for a colour with a photo, and under them the colours with
 * none, to tick and make from a finished one. A finished colour is not repeated here; "Make again" is on the colour itself
 * (ImageGallery), and opens the box below (again). With nothing left to do there is no card.
 *
 * A state is one or two words; why something waits or failed is told in a popup, never as a paragraph (owner, 10 Dec).
 *
 * Laid out for each device, not one squeezed into the other (owner, 10 Dec): a phone has short rows with one button each,
 * and every choice opens in a sheet with its button at the thumb; a computer shows the choices in place, side by side.
 *
 * The rules (what a colour is made from, what counts as finished) stay in lib/photoSets.js, the same as the server's. The
 * work happens on the server: this card asks for it and watches.
 */

const SLOT_WORD = { saree: 'Saree', 'full-dress': 'Full outfit', folded: 'Folded', pallu: 'Pallu', border: 'Border', work: 'Work' };
const MAX_EXTRAS = 3;
/** The server keeps at most this many waiting for one shop; asking for more refuses them all. */
const MAX_AT_ONCE = 10;
const RECENT_MS = 30 * 60 * 1000;
const frontOf = (c) => c.images.find(i => i.generated && i.view === 'front');
const PRODUCT_SHOTS = ['closeup', 'folded', 'table'];
const list = (names) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
/** It has a photo of its own that a set can be made from (a blouse piece alone is not one). */
const hasSource = (c) => canWorkAlone(c) && !!sourceForViews(c);

/**
 * Which photos of a colour to work from. Tap one to make it the MAIN one; for a saree every other photo has an "Also use"
 * tick (up to 3): the studio copies the pallu and border from those instead of guessing them.
 */
function PhotoChoice({ colour, chosen, onChoose, isSaree, extras, onToggleExtra }) {
  const full = extras.length >= MAX_EXTRAS;
  // The whole garment first, as people look for it; its parts after.
  const whole = (i) => (i.slot === 'saree' || i.slot === 'full-dress' ? 0 : 1);
  const photos = [...photosToChooseFrom(colour)].sort((a, b) => whole(a) - whole(b));
  return (
    <div className="cp-choice">
      <p id={`photo-choice-${colour.name}`}>{isSaree
        ? <>Tap the photo of the <b>whole saree</b>. Tick &ldquo;Also use&rdquo; on its pallu or border, so they are copied, not guessed.</>
        : 'Tap the photo to use.'}</p>
      <div className="cp-choice-row">
        {photos.map((image, index) => {
          const on = image.id === chosen;
          const also = !on && extras.includes(image.id);
          const word = SLOT_WORD[image.slot] ?? `Photo ${index + 1}`;
          return (
            <div key={image.id} className={`cp-pick${on ? ' main' : also ? ' also' : ''}`}>
              <button type="button" role="radio" aria-checked={on} aria-label={`Make ${word} the main photo`} onClick={() => onChoose(image.id)}>
                <img src={image.url} alt="" loading="lazy" />
                {on && <span>Main</span>}
              </button>
              <small>{word}</small>
              {isSaree && !on && (
                <label className={!also && full ? 'off' : ''} title={!also && full ? `At most ${MAX_EXTRAS} extra photos` : undefined}>
                  <input type="checkbox" checked={also} disabled={!also && full} aria-label={`Also use ${word}`} onChange={() => onToggleExtra(image.id)} />
                  Also use
                </label>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CatalogPhotosCard({ productId, dressType, variants, images, onChanged, again = null, onAgainClose, onAddDressType }) {
  const category = useMemo(() => resolveTryOnCategory(dressType), [dressType]);
  const isSaree = category === 'SAREE';
  const phone = useMediaQuery('(max-width: 640px)');
  // Progress and outcomes are for everyone; starting and stopping need the permission.
  const canMake = usePermission().can('tryon:generate');
  const { data: jobs } = usePhotoJobs(productId);
  const start = useStartPhotoJobs(productId);
  const cancel = useCancelPhotoJob(productId);
  const { data: photoLimit } = usePhotoLimit();

  const colours = useMemo(() => groupByColour(variants, images), [variants, images]);
  const active = useMemo(() => jobs?.active ?? [], [jobs]);
  const jobOf = (c) => active.find(j => (j.colourKey ?? j.colourName).toLowerCase() === c.name.toLowerCase());

  const [open, setOpen] = useState(null);            // { name } -- choosing its photos; or { what: 'colours' } (phone)
  const [pickedPhotos, setPickedPhotos] = useState({});
  const [pickedExtras, setPickedExtras] = useState({});
  const [unticked, setUnticked] = useState({});      // colours to make: all ticked until one is not
  const [copyFrom, setCopyFrom] = useState(null);
  const [uploadFor, setUploadFor] = useState(null);
  const [limitAsk, setLimitAsk] = useState(null);
  const [why, setWhy] = useState(null);              // { title, text }: why it waits, or did not finish
  const flatLay = useRef(null);
  const asking = useRef(false);

  // When a job leaves the list its photos are saved but not yet on this screen. The ids, not a count: one can finish as
  // another starts.
  const wasActive = useRef([]);
  useEffect(() => {
    const now = active.map(j => j.id);
    if (wasActive.current.some(id => !now.includes(id))) onChanged?.();
    wasActive.current = now;
  }, [active, onChanged]);

  /** The photo a set is made from: the one the shop picked, or the one the server would pick. */
  const photoOf = (c) => {
    const photos = photosToChooseFrom(c);
    if (photos.length < 2) return undefined;
    const picked = pickedPhotos[c.name];
    return photos.some(i => i.id === picked) ? picked : sourceForViews(c)?.id;
  };
  /** A saree's extra photos: what the shop ticked, or its other photos, up to 3 -- the server's own default. */
  const extrasOf = (c) => {
    if (!isSaree) return [];
    const main = photoOf(c) ?? sourceForViews(c)?.id;
    const photos = photosToChooseFrom(c).filter(i => i.id !== main);
    return (pickedExtras[c.name] ?? photos.slice(0, MAX_EXTRAS).map(i => i.id)).filter(id => photos.some(i => i.id === id));
  };
  const toggleExtra = (c, id) => {
    const now = extrasOf(c);
    setPickedExtras(p => ({ ...p, [c.name]: now.includes(id) ? now.filter(x => x !== id) : [...now, id].slice(0, MAX_EXTRAS) }));
  };

  /** Every start goes through here: the month's photo limit is asked about first, whichever button it was. */
  const ask = async (request, said, anyway = false) => {
    const why = request.kind === 'SHOTS' ? photoLimit?.shots : photoLimit?.views;
    if (why && !anyway) { setLimitAsk({ why, request, said }); return; }
    // Two presses in one moment are one request: the second would only come back as "already being made".
    if (asking.current) return;
    asking.current = true;
    const result = await start.mutateAsync({ productId, ...request }).catch(() => null);
    asking.current = false;
    if (!result) return; // said once, by the hook
    setOpen(null); onAgainClose?.();
    if (result.made?.length && !result.waiting) toast.success(`${said(result.made)} You can carry on. We will tell you when they are ready.`, { id: `photos-${productId}` });
  };
  const makeViews = (c, kind = 'VIEWS', sourceId = photoOf(c)) => ask(
    { kind, colours: [c.name], ...(sourceId ? { sourceImageId: sourceId } : {}), ...(isSaree ? { extraSourceImageIds: extrasOf(c).filter(id => id !== sourceId) } : {}) },
    () => (kind === 'SHOTS' ? `We are making the ${c.name} product photos.` : `We are making the ${c.name} photos.`)
  );

  // A colour with no photo at all, and none to copy: one photo of the cloth laid flat is enough. Choosing it is the
  // instruction, so it starts at once. Saved as RAW_UPLOAD: kept out of the shop.
  const gotFlatLay = async (e) => {
    const file = e.target.files?.[0];
    const c = colours.find(x => x.name === uploadFor);
    e.target.value = '';
    if (!file || !c) { setUploadFor(null); return; }
    if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
      setUploadFor(null);
      toast.error('This is an iPhone HEIC photo. Share it as a JPEG (or set the camera to "Most Compatible") and choose it again.');
      return;
    }
    try {
      const saved = await uploadImageFile(productId, file, { variantId: c.variantIds[0], imageType: 'RAW_UPLOAD', altText: `${c.name}, flat-lay` });
      const image = saved?.data ?? saved;
      if (!image?.id) throw new Error('That photo was saved but could not be read back. Refresh the page.');
      onChanged?.();
      await makeViews(c, 'VIEWS', image.id);
    } catch (err) {
      console.error('Flat-lay upload failed:', err);
      toast.error(err?.message || 'That photo could not be saved. Please try again.');
    } finally { setUploadFor(null); }
  };

  /** How a colour's last run ended, while it is still news: only the newest one, and nothing once a new one is going. */
  const noteOf = (c) => {
    const last = (jobs?.recent ?? []).filter(j => (j.colourKey ?? j.colourName).toLowerCase() === c.name.toLowerCase())
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
    if (!last || last.status === 'QUEUED' || last.status === 'RUNNING') return null;
    if (Date.now() - new Date(last.finishedAt || last.createdAt).getTime() > RECENT_MS) return null;
    if (last.status === 'DONE') return last.message ? { word: 'Ready, with a note', text: last.message } : null;
    if (last.status === 'CANCELLED') return { word: 'Stopped', text: last.message || 'Stopped. What was already made is kept.' };
    return { bad: true, word: 'Did not finish', text: last.message || 'That did not finish. Please try again.' };
  };

  const ready = colours.filter(c => hasWholeSet(c.images));
  const fronts = colours.filter(c => frontOf(c) && !jobOf(c));
  const withPhotos = colours.filter(c => hasWholeSet(c.images) || hasSource(c));
  const empty = colours.filter(c => !withPhotos.includes(c));
  // The colour the others are copied from: the shop's pick, else a finished one, else any with a front photo.
  const from = fronts.find(c => c.name === copyFrom) ?? fronts.find(c => hasWholeSet(c.images)) ?? fronts[0] ?? null;
  const waiting = from ? empty.filter(c => !jobOf(c)) : [];
  const ticked = waiting.filter(c => !unticked[c.name]).slice(0, Math.max(0, MAX_AT_ONCE - active.filter(j => j.kind !== 'SHOTS').length));
  // Nothing to copy yet: these wait for the first colour -- or, when no colour has a photo, they need one.
  const later = !from && withPhotos.length > 0 ? empty.filter(c => !jobOf(c)) : [];
  const hasShots = (c) => c.images.some(i => i.generated && PRODUCT_SHOTS.includes(i.view));
  /** A finished saree with none of the photos of the saree by itself: they can be added, and are not counted. */
  const wantsShots = (c) => isSaree && hasWholeSet(c.images) && ownPhotosOf(c.images).length > 0 && !hasShots(c);
  const rows = [
    ...withPhotos.filter(c => jobOf(c) || noteOf(c) || !hasWholeSet(c.images) || wantsShots(c)),
    ...empty.filter(c => jobOf(c) || noteOf(c) || (!from && withPhotos.length === 0))
  ];

  const news = active.length > 0 || colours.some(noteOf);
  // No dress type at all: the studio cannot tell a saree from a shirt, so it cannot start. This card used to vanish
  // without a word, which read as "the three views never started" (owner, 17 Dec 2026, a live saree saved without
  // one). Say what is missing and open the box that fixes it. A dress type the studio does not make stays silent.
  if (!category && !String(dressType ?? '').trim() && canMake && colours.length > 0 && onAddDressType) {
    return (
      <section className="cp" aria-label="Catalog photos">
        <div className="cp-head">
          <div>
            <h3>Catalog photos</h3>
            <p>This product has no dress type, so its photos on a model cannot be made. Choose one, like Saree or Kurti, and they can start.</p>
          </div>
          <button type="button" className="btn-secondary" onClick={onAddDressType}>Add the dress type</button>
        </div>
      </section>
    );
  }
  if (!category || colours.length === 0 || (!canMake && !news)) return null;

  const makeColours = () => ask(
    { kind: 'COLOUR', colours: ticked.map(c => c.name), sourceImageId: frontOf(from).id },
    (made) => `We are making ${list(made.map(j => j.colourName))}.`
  );
  const busy = start.isPending;

  const whyLink = (c, title, text) => <button type="button" className="cp-link" onClick={() => setWhy({ title: `${c.name}: ${title}`, text })}>Why?</button>;
  const choiceOf = (c) => photosToChooseFrom(c).length > 1 && (
    <PhotoChoice colour={c} chosen={photoOf(c)} onChoose={(id) => setPickedPhotos(p => ({ ...p, [c.name]: id }))} isSaree={isSaree} extras={extrasOf(c)} onToggleExtra={(id) => toggleExtra(c, id)} />
  );

  const row = (c) => {
    const job = jobOf(c);
    const note = !job && noteOf(c);
    const whole = hasWholeSet(c.images);
    const made = viewsMadeFor(c.images).size;
    const choices = photosToChooseFrom(c);
    const choosing = !job && !whole && open?.name === c.name;
    const shown = c.images.find(i => i.generated && i.view === 'front') ?? sourceForViews(c);
    let status, action = null;
    if (job) {
      const held = job.status === 'QUEUED' && job.notBefore && job.message;
      const total = job.kind === 'SHOTS' ? 3 : (job.viewsTotal ?? 3) + (job.productShots ? 3 : 0);
      const done = job.kind === 'SHOTS' ? (job.shotsDone ?? 0) : (job.viewsDone ?? 0) + (job.productShots ? (job.shotsDone ?? 0) : 0);
      status = <span className="cp-status making" role="status">
        {!held && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
        <span>{held ? 'Waiting' : job.status === 'QUEUED' ? 'Next in line' : `Making ${done} of ${total}`}</span>
        {held && whyLink(c, 'waiting', job.message)}
      </span>;
      action = <button type="button" className="btn-secondary" disabled={cancel.isPending} onClick={() => cancel.mutate(job.id)} aria-label={`Stop ${c.name}`}>Stop</button>;
    } else {
      const says = note ? note.word : whole ? (wantsShots(c) ? 'Product photos not made' : 'Ready') : made ? `${made} of 3 made` : hasSource(c) ? 'Your photo is here' : !from ? 'Needs one photo, laid flat' : 'No photo yet';
      status = <span className={`cp-status${note?.bad ? ' bad' : ''}`}>{whole && !note && !wantsShots(c) && <Check size={15} aria-hidden="true" />}<span>{says}</span>{note && whyLink(c, note.word.toLowerCase(), note.text)}</span>;
      if (whole) action = wantsShots(c) && <button type="button" className="btn-secondary" disabled={busy} onClick={() => makeViews(c, 'SHOTS')} aria-label={`Make product photos of ${c.name}`}>{phone ? 'Make' : 'Make product photos'}</button>;
      else if (hasSource(c)) action = <button type="button" className="btn-primary" disabled={busy} onClick={() => makeViews(c)} aria-label={`Make ${c.name} photos`}>{phone ? 'Make' : 'Make photos'}</button>;
      else if (!from) action = <button type="button" className="btn-primary" disabled={busy || !!uploadFor} onClick={() => { setUploadFor(c.name); flatLay.current?.click(); }} aria-label={`Add a photo of ${c.name}`}><Plus size={16} aria-hidden="true" /> {phone ? 'Add' : 'Add a photo'}</button>;
    }
    return (
      <li key={c.name} className="cp-row" data-colour={c.name}>
        <div className="cp-main">
          <div className="cp-thumb" aria-hidden="true">{shown ? <img src={shown.url} alt="" loading="lazy" /> : <span style={{ background: c.hex || undefined }} />}</div>
          <div className="cp-words">
            <b>{c.hex && <i style={{ background: c.hex }} aria-hidden="true" />}{c.name}</b>
            {status}
            {canMake && !job && !whole && hasSource(c) && choices.length > 1 && (
              <button type="button" className="cp-link" aria-expanded={choosing} onClick={() => setOpen(choosing ? null : { name: c.name })}>
                {choosing && !phone ? 'Done choosing' : `Uses ${1 + extrasOf(c).length} of ${choices.length} photos. Change`}
              </button>
            )}
          </div>
          {canMake && action}
        </div>
        {canMake && choosing && !phone && <div className="cp-more">{choiceOf(c)}</div>}
        {canMake && choosing && phone && (
          <BottomSheet title={`${c.name} photos to use`} onClose={() => setOpen(null)} foot={<button type="button" className="btn-primary" disabled={busy} onClick={() => makeViews(c)}>Make photos</button>}>
            {choiceOf(c)}
          </BottomSheet>
        )}
      </li>
    );
  };

  /** "Make again", asked for on the colour itself. */
  const againBox = () => {
    const c = canMake && again ? colours.find(x => x.name.toLowerCase() === again.toLowerCase()) : null;
    if (!c || jobOf(c)) return null;
    const own = ownPhotosOf(c.images);
    // Copied from another colour, nothing of its own: made again from that colour, never from its own (maybe wrong) copy.
    const copy = !own.length && fronts.find(x => x.name !== c.name && hasWholeSet(x.images));
    const shots = isSaree && own.length > 0;
    return (
      <BottomSheet title={`Make ${c.name} again`} onClose={onAgainClose} foot={<>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => (copy
          ? ask({ kind: 'COLOUR', colours: [c.name], sourceImageId: frontOf(copy).id }, () => `We are making ${c.name} again.`)
          : makeViews(c))}>Replace these photos</button>
        {shots && <button type="button" className="btn-secondary" disabled={busy} onClick={() => makeViews(c, 'SHOTS')}>{hasShots(c) ? 'Only new product photos' : 'Only add product photos'}</button>}
      </>}>
        <div className="cp-three">{VIEW_ORDER.map(v => c.images.find(i => i.generated && i.view === v)).filter(Boolean).map(i => <img key={i.id} src={i.url} alt={`${c.name}, ${i.view}`} />)}</div>
        <p>{copy ? <>Made again from <b>{copy.name}</b>. </> : null}The new photos replace these. It counts as one photo set.</p>
        {choiceOf(c)}
        {shots && <p>Product photos have no model: a close-up, the saree folded, and a table scene. Making only those does not count.</p>}
      </BottomSheet>
    );
  };

  const makeWords = ticked.length === 0 ? 'Tick a colour to make' : ticked.length === 1 ? `Make ${ticked[0].name}` : `Make ${ticked.length} colours`;
  const makeButton = <button type="button" className="btn-primary" disabled={busy || ticked.length === 0} onClick={makeColours}>{makeWords}</button>;
  const counts = ticked.length > 0 && <span className="cp-small">Counts as {ticked.length} photo set{ticked.length === 1 ? '' : 's'}.{waiting.filter(c => !unticked[c.name]).length > ticked.length ? ` ${MAX_AT_ONCE} at a time; make the rest after these.` : ''}</span>;
  // Said plainly (20 Dec 2026, owner's sphl test: Maroon got 3 photos where Dark Green has 7): a colour copy makes the
  // photos on the model; the saree-alone shots (folded, close-up, on a table) are not copied.
  const copyWords = from && <p>We copy the {from.name} photos on the model and change only the colour of the cloth. The design, the model and the pose stay the same.{isSaree ? ' The saree-alone photos (folded, close-up, on a table) are not copied: press Make product photos beside the colour once it is made.' : ''}</p>;
  const copySelect = from && fronts.length > 1 && (
    <div className="cp-from"><span>Copy from</span>
      <Select className="input-field" aria-label="Copy from which colour" value={from.name} onChange={(e) => setCopyFrom(e.target.value)}>
        {fronts.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
      </Select>
    </div>
  );
  const tick = (c) => setUnticked(u => ({ ...u, [c.name]: !u[c.name] }));
  const beside = canMake && (later.length > 0 || waiting.length > 0);

  const shownRows = canMake ? rows : rows.filter(c => jobOf(c) || noteOf(c));
  const boxes = (
    <>
      {againBox()}
      <ConfirmModal single isOpen={!!why} onClose={() => setWhy(null)} title={why?.title ?? ''} message={why?.text ?? ''} confirmText="OK" />
      <ConfirmModal
        isOpen={!!limitAsk}
        onClose={() => setLimitAsk(null)}
        onConfirm={() => { const a = limitAsk; setLimitAsk(null); if (a) ask(a.request, a.said, true); }}
        title={limitAsk?.why ?? ''}
        message="If you go ahead, these photos wait in line and are made by themselves once ScaleEzy raises the limit, or when the next month starts. Nothing is charged while they wait. To get them sooner, ask ScaleEzy (Settings > Help and support) to raise the limit."
        confirmText="Queue them"
        confirmStyle="warning"
      />
    </>
  );
  if (!shownRows.length && !beside) return boxes;

  return (
    <section className="cp" aria-label="Catalog photos">
      <div className="cp-head">
        <div>
          <h3>Catalog photos</h3>
          <p>{phone ? 'On a model, from your own photo.' : <>Front, left and right on a model, made from your own photo{isSaree ? ', plus 3 photos of the saree by itself' : ''}.</>}</p>
        </div>
        {colours.length > 1 && <span className="cp-count">{ready.length} of {colours.length} {phone ? '' : 'colours '}ready</span>}
      </div>

      <div className={`cp-body${beside && shownRows.length ? ' two' : ''}`}>
        <div className="cp-col">
          {shownRows.length > 0 && <ul className="cp-list">{shownRows.map(row)}</ul>}
          {active.some(j => !(j.status === 'QUEUED' && j.notBefore)) && <p className="cp-small">You can leave this page. We will tell you when they are ready.</p>}
          <input ref={flatLay} type="file" accept="image/*" hidden onChange={gotFlatLay} onCancel={() => setUploadFor(null)} aria-hidden="true" tabIndex={-1} />
        </div>

        {canMake && later.length > 0 && (phone
          ? <p className="cp-small">{list(later.map(c => c.name))} can be made from {withPhotos.length === 1 ? withPhotos[0].name : 'a finished colour'} next. No need to photograph {later.length === 1 ? 'it' : 'them'}.</p>
          : (
            <div className="cp-others">
              <h4>{list(later.map(c => c.name))} {later.length === 1 ? 'comes' : 'come'} next</h4>
              <p>No need to photograph {later.length === 1 ? 'it' : 'each one'}. Once the first colour is ready, we can make {later.length === 1 ? 'it' : 'the others'} from it.</p>
            </div>
          ))}

        {canMake && waiting.length > 0 && (phone ? (
          <div className="cp-rest">
            <span className="cp-dots" aria-hidden="true">{waiting.slice(0, 6).map(c => <i key={c.name} style={{ background: c.hex || undefined }} />)}</span>
            <p><b>{waiting.length === 1 ? waiting[0].name : `${waiting.length} colours`}</b> {waiting.length === 1 ? 'has' : 'have'} no photo. We can make {waiting.length === 1 ? 'it' : 'them'} from {from.name}.</p>
            <button type="button" className="btn-primary" onClick={() => setOpen({ what: 'colours' })}>{waiting.length === 1 ? `Make ${waiting[0].name}` : 'Choose colours to make'}</button>
            {open?.what === 'colours' && (
              <BottomSheet title="Make the other colours" onClose={() => setOpen(null)} foot={<>{counts}{makeButton}</>}>
                {copyWords}{copySelect}
                <div className="cp-ticks" role="group" aria-label="Colours to make">
                  {waiting.map(c => (
                    <button key={c.name} type="button" role="checkbox" aria-checked={!unticked[c.name]} aria-label={c.name} onClick={() => tick(c)}>
                      <span style={{ background: c.hex || undefined }} />{c.name}<i aria-hidden="true">{!unticked[c.name] && <Check size={16} strokeWidth={3} />}</i>
                    </button>
                  ))}
                </div>
              </BottomSheet>
            )}
          </div>
        ) : (
          <div className="cp-others">
            <h4>Make the other colours</h4>
            {copyWords}{copySelect}
            <div className="cp-make">
              <figure><img src={frontOf(from).url} alt="" /><figcaption>{from.name}</figcaption></figure>
              <ArrowRight size={20} aria-hidden="true" />
              <div className="cp-tiles" role="group" aria-label="Colours to make">
                {waiting.map(c => {
                  const on = !unticked[c.name];
                  return (
                    <button key={c.name} type="button" role="checkbox" aria-checked={on} aria-label={c.name} className={on ? 'on' : ''} onClick={() => tick(c)}>
                      <span style={{ background: c.hex || undefined }}><i aria-hidden="true">{on && <Check size={14} strokeWidth={3} />}</i></span>{c.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="cp-btns">{makeButton}{counts}</div>
            <p className="cp-small">Have the real piece? Use Add photos on that colour below instead.</p>
          </div>
        ))}
      </div>

      {boxes}
    </section>
  );
}
