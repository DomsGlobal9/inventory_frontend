import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, StopCircle, Upload, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { uploadImageFile } from '../services/image.service';
import {
  resolveTryOnCategory, groupByColour, viewsCandidates, sourceForViews, viewsMadeFor, progressText,
  wholeSetColours, photosToChooseFrom
} from '../lib/photoSets';
import { usePhotoJobs, useStartPhotoJobs, useCancelPhotoJob } from '../hooks/usePhotoJobs';
import PhotoJobOutcome from './PhotoJobOutcome';
import ConfirmModal from './ConfirmModal';
import { usePhotoLimit } from '../hooks/usePhotoJobs';
import { usePermission } from '../hooks/usePermission';
import Select from './common/Select';

/**
 * The three catalog views, made from a photograph the shop already has.
 *
 * Until recently this only existed in the Add a product wizard, which meant it only existed
 * during the one minute somebody was first typing a product in. Everything afterwards -- a
 * photograph taken later, a product imported from a sheet, a colour added months on -- had the
 * upload box and nothing else. A shop with one good photograph of a saree could not turn it into
 * a set.
 *
 * It also blocked the other half. "The colours with no photograph" copies from a GENERATED front
 * view, so a product whose only photograph was uploaded by hand never qualified: the card simply
 * did not appear, with nothing to say why. Making the views here is what unlocks it -- run this
 * once on the colour that has a photograph, and the other colours become available.
 *
 * What it does NOT do is reclassify the shop's own photograph. The wizard keeps the picture it
 * generated from as a hidden flat-lay reference, which is right there because the shop uploaded
 * it for that purpose. Here it is a photograph they chose to publish, and quietly hiding it from
 * their shop because they pressed a button about something else would be taking a decision that
 * is theirs.
 *
 * THE WORK IS NOT DONE HERE ANY MORE. This used to hold the stream open and save every view
 * itself, so whoever pressed the button had to stay on this screen for the better part of a
 * minute -- and closing the tab threw the work away after it had already been paid for. Now it
 * asks the server for a job and watches a row. Press it and walk off; it is still made.
 *
 * Which colours it offers is decided in lib/photoSets.js, shared with the colours panel, so the
 * two cannot disagree about what still needs doing.
 */
/** "Use this photo": shown only when a colour has more than one to choose between. */
/** What a photo is, in a word the shop recognises: the uploader's slot where it has one. */
const SLOT_WORD = { saree: 'Saree', 'full-dress': 'Full dress', folded: 'Folded', pallu: 'Pallu', border: 'Border' };
const MAX_EXTRAS = 3;

/**
 * Which photos of a colour to work from (26 Nov 2026). Tap a photo to make it the MAIN one (the whole saree). For a
 * saree, every other photo of it has an "Also use" tick: the studio copies the pallu and border from those instead of
 * guessing them (up to 3). The ticks start on, so the default is the most the studio can use.
 */
function PhotoChoice({ colour, chosen, onChoose, isSaree = false, extras = [], onToggleExtra }) {
  const photos = photosToChooseFrom(colour);
  if (photos.length < 2) return null;
  const full = extras.length >= MAX_EXTRAS;
  return (
    <div style={{ marginBottom: '12px' }}>
      <div id={`photo-choice-${colour.name}`} style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
        {isSaree
          ? <>Tap the photo that shows the <b>whole saree</b> to make it the main one. Tick &ldquo;Also use&rdquo; on photos of its pallu or border, so they are copied, not guessed.</>
          : <>Which photo of the {colour.name} one to use</>}
      </div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        {photos.map((image, index) => {
          const on = image.id === chosen;
          const also = !on && extras.includes(image.id);
          const word = SLOT_WORD[image.slot] ?? `Photo ${index + 1}`;
          return (
            <div key={image.id} style={{ display: 'grid', gap: '4px', justifyItems: 'center', width: '72px' }}>
              <button type="button" role="radio" aria-checked={on} aria-label={`Make ${word} the main photo`} onClick={() => onChoose(colour.name, image.id)}
                style={{ position: 'relative', width: '64px', height: '84px', padding: 0, borderRadius: '8px', overflow: 'hidden', cursor: 'pointer', background: 'var(--bg-hover)', border: on ? '2px solid var(--brand-deep, #164B1E)' : also ? '2px solid var(--brand-lime, #A6D92B)' : '1px solid var(--border-light)' }}>
                <img src={image.url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                {on && (
                  <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: 'var(--brand-deep, #164B1E)', color: '#fff', fontSize: '10px', fontWeight: 600, textAlign: 'center', padding: '2px 0' }}>Main</span>
                )}
              </button>
              <span style={{ fontSize: '11px', color: 'var(--text-secondary)', textAlign: 'center', lineHeight: 1.2 }}>{word}</span>
              {isSaree && !on && (
                <button type="button" role="checkbox" aria-checked={also} aria-label={`Also use ${word}`}
                  disabled={!also && full} title={!also && full ? `At most ${MAX_EXTRAS} extra photos` : undefined}
                  onClick={() => onToggleExtra?.(colour.name, image.id)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none', padding: 0, fontSize: '11px', cursor: !also && full ? 'not-allowed' : 'pointer', color: 'var(--text-primary)', opacity: !also && full ? 0.5 : 1 }}>
                  <span aria-hidden="true" style={{ width: '13px', height: '13px', borderRadius: '3px', border: '1.5px solid var(--brand-deep, #164B1E)', background: also ? 'var(--brand-deep, #164B1E)' : 'transparent', display: 'grid', placeItems: 'center', color: '#fff' }}>
                    {also && <Check size={10} />}
                  </span>
                  Also use
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CatalogViewsPanel({ productId, dressType, variants, images, onChanged }) {
  const category = useMemo(() => resolveTryOnCategory(dressType), [dressType]);
  // Progress and outcomes are for everyone; starting, redoing and stopping need the permission.
  const canMake = usePermission().can('tryon:generate');

  const { data: jobs } = usePhotoJobs(productId);
  const start = useStartPhotoJobs(productId);
  const cancel = useCancelPhotoJob(productId);

  const colours = useMemo(() => groupByColour(variants, images), [variants, images]);
  const candidates = useMemo(() => viewsCandidates(colours), [colours]);

  const [chosen, setChosen] = useState(null);
  const [uploading, setUploading] = useState(false);
  const flatLayRef = useRef(null);

  // Which of a colour's photographs to work from, when it has several: what the shop picked, or else
  // the one the server would choose by itself. A picked photograph that has since been deleted is forgotten.
  const [pickedPhotos, setPickedPhotos] = useState({});
  const choosePhoto = (colourName, imageId) => setPickedPhotos(p => ({ ...p, [colourName]: imageId }));
  const photoOf = (colour) => {
    const photos = photosToChooseFrom(colour);
    if (photos.length < 2) return undefined;
    const picked = pickedPhotos[colour.name];
    return photos.some(i => i.id === picked) ? picked : sourceForViews(colour)?.id;
  };

  // A saree's extra photos (sent as sareeExtras): what the shop ticked, else every other photo of it, up to 3 --
  // the same default the server uses. Always sent as a list, so the job uses exactly what the screen shows.
  const isSaree = category === 'SAREE';
  const [pickedExtras, setPickedExtras] = useState({});
  const extrasOf = (colour) => {
    if (!isSaree || !colour) return [];
    const main = photoOf(colour) ?? sourceForViews(colour)?.id;
    const photos = photosToChooseFrom(colour).filter(i => i.id !== main);
    const picked = pickedExtras[colour.name];
    return (picked ?? photos.slice(0, 3).map(i => i.id)).filter(id => photos.some(i => i.id === id));
  };
  const toggleExtra = (colourName, imageId) => {
    const colour = colours.find(c => c.name === colourName);
    const now = extrasOf(colour);
    setPickedExtras(p => ({ ...p, [colourName]: now.includes(imageId) ? now.filter(id => id !== imageId) : [...now, imageId].slice(0, 3) }));
  };

  /*
   * Colours whose four views are done, and can only be MADE AGAIN.
   *
   * There was no way to do this at all: a finished colour drops out of the candidate list, and
   * with nothing left to offer the whole panel returned null -- so a set that came back badly
   * framed was simply what the shop had. Kept as its own control rather than folded into the
   * list above, because repeating work the shop has already paid for is a different decision
   * from doing it the first time, and must be asked for rather than defaulted into.
   */
  /*
   * A colour already being worked on is not offered again, however finished its current set is.
   *
   * Pressing it would ask the server for a second job on the same colour, which the partial
   * unique index refuses -- so the shop would get a failure for doing exactly what the screen
   * invited them to do. Its progress is shown by the panel above instead.
   */
  const busyColours = useMemo(
    () => new Set((jobs?.active ?? []).map(j => j.colourName)),
    [jobs]
  );
  const finished = useMemo(
    () => wholeSetColours(colours).filter(c => !busyColours.has(c.name)),
    [colours, busyColours]
  );
  const [redoName, setRedoName] = useState(null);
  const [redoArmed, setRedoArmed] = useState(false);
  const redoTarget = finished.find(c => c.name === redoName) ?? finished[0] ?? null;

  /** Sets of views, and a saree's product photos, being made for this product right now. */
  const mine = useMemo(() => (jobs?.active ?? []).filter(j => j.kind === 'VIEWS' || j.kind === 'SHOTS'), [jobs]);

  // A colour being made is no longer a candidate -- it is already happening -- but it must still
  // be reachable, or its progress would have nowhere to show.
  const target = candidates.find(c => c.name === chosen)
    ?? colours.find(c => mine.some(j => j.kind === 'VIEWS' && j.colourName === c.name))
    ?? candidates[0]
    ?? null;

  const source = target ? sourceForViews(target) : null;
  const job = target ? mine.find(j => j.colourName === target.name && j.kind === 'VIEWS') : null;

  // How far a half-made colour got. Nought for one that has never been run.
  const madeSoFar = target ? viewsMadeFor(target.images).size : 0;

  /*
   * When a job of ours drops out of the active list it has finished, and the photographs it made
   * are in the database but not yet on this screen.
   *
   * Watching the IDS rather than a count: one finishing as another starts leaves the count
   * unchanged, and the shop would be left looking at a gallery still missing the set they had
   * just watched being made.
   */
  const wasActive = useRef([]);
  useEffect(() => {
    const now = mine.map(j => j.id);
    if (wasActive.current.some(id => !now.includes(id))) onChanged?.();
    wasActive.current = now;
  }, [mine, onChanged]);

  // colourName is passed explicitly, because "make them again" runs a colour that is deliberately
  // NOT the panel's current target -- a finished one.
  // This month's photo limit (owner 9 Dec: a popup, not a box that makes the screen longer): asked before queuing.
  const { data: photoLimit } = usePhotoLimit();
  const [limitAsk, setLimitAsk] = useState(null);
  const run = async (sourceImageId, colourName, kind = 'VIEWS', queueAnyway = false) => {
    const name = colourName ?? target?.name;
    if (!name) return;
    const limitWhy = kind === 'SHOTS' ? photoLimit?.shots : photoLimit?.views;
    if (limitWhy && !queueAnyway) { setLimitAsk({ why: limitWhy, args: [sourceImageId, colourName, kind] }); return; }
    const colour = colours.find(c => c.name === name);
    // A refusal (a limit reached, for one) is said once, by the start hook; nothing more is shown here.
    const result = await start.mutateAsync({
      productId,
      kind,
      colours: [name],
      ...(sourceImageId ? { sourceImageId } : {}),
      ...(isSaree ? { extraSourceImageIds: extrasOf(colour) } : {})
    }).catch(() => null);
    if (!result) return;
    // One message for one press (the same id, so a double tap never shows it twice); a refusal is said once.
    if (result?.made?.length && !result.waiting) {
      toast.success(kind === 'SHOTS'
        ? 'We are making the 3 product photos. You can carry on -- we will tell you when they are ready.'
        : 'We are making them. You can carry on -- we will tell you when they are ready.', { id: `photos-${productId}-${name}` });
    }
    // Refusals are said by the start hook (useStartPhotoJobs), once each: not repeated here.
  };

  /*
   * The flat-lay path: a colour with no photograph at all.
   *
   * Uploaded as RAW_UPLOAD rather than GALLERY, which is what keeps it out of the shop -- the
   * gallery shows it dimmed and labelled NOT IN YOUR SHOP, with a way to publish it after all if
   * the shop decides they want it there. Then it starts straight away, because choosing a
   * flat-lay IS the instruction; making somebody press a second button afterwards would be
   * asking them to confirm something they already said.
   *
   * The UPLOAD still happens here, and should: the file is in this browser and nowhere else.
   * Only the generation moved.
   */
  const chooseFlatLay = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !target) return;
    if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
      return toast.error('This is an iPhone HEIC photo. Share it as a JPEG (or set the camera to "Most Compatible") and choose it again.');
    }
    setUploading(true);
    try {
      const saved = await uploadImageFile(productId, file, {
        variantId: target.variantIds[0],
        imageType: 'RAW_UPLOAD',
        altText: `${target.name}, flat-lay`
      });
      /*
       * The row, not the envelope. uploadImageFile hands back what the API returned, and this
       * backend wraps everything in { success, data } -- so reading straight off it gave
       * undefined, the generation decided it had no source and returned without a word. The
       * flat-lay uploaded, nothing was made, and nothing said why.
       */
      const image = saved?.data ?? saved;
      if (!image?.id) throw new Error('That picture was saved but could not be read back.');
      onChanged?.();
      // The id, not the URL: the job outlives this page, and the server looks the picture up
      // again when it gets to it.
      await run(image.id);
    } catch (err) {
      console.error('Flat-lay upload failed:', err);
      toast.error(err?.message || 'That picture could not be saved. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  // Still shown when there is nothing left to photograph but something that can be made again --
  // which is the whole product, once every colour is finished.
  // Someone who may not make photos sees the card only while a set is being made or with a recent
  // outcome -- never the "give us a flat-lay" invitation they have no button for.
  const news = mine.length > 0 || (jobs?.recent ?? []).some(j => j.kind === 'VIEWS');
  if (!category || (canMake ? (!target && !redoTarget && mine.length === 0) : !news)) return null;

  return (
    <div style={{
      border: '1px solid var(--border-light)', borderRadius: '12px',
      padding: '16px', marginBottom: '20px'
    }}>
      {/* Everything here is about a colour that still NEEDS photographing. Once they all have
          their four views there is no target, and only the "make them again" control below
          remains -- which is the case that used to make this whole panel disappear. */}
      {target && (<>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
        <Camera size={18} />
        <h3 style={{ fontSize: '15px', fontWeight: 600, margin: 0 }}>
          {madeSoFar > 0 ? 'Finish the catalog views' : 'Make the three catalog views'}
        </h3>
      </div>

      <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '0 0 14px' }}>
        {/*
          A colour that was stopped part-way is its own case, and saying so plainly is the whole
          point of it being offered again. Telling them "we take your photograph and make four
          views" when they are looking at two of those views already on the screen below reads as
          the app not knowing what it has.
        */}
        {madeSoFar > 0 ? (
          <>
            <b>{target.name}</b> stopped at {progressText(target)} views. Making them again gives
            you the whole set &mdash;{' '}
            {source?.generated
              ? 'we work from the front view it already has.'
              : 'we work from your own photograph again.'}{' '}
            The {madeSoFar === 1 ? 'one you have is' : `${madeSoFar} you have are`} replaced with
            the new set, so they all match.
          </>
        ) : source ? (
          <>
            We take your photograph of the <b>{target.name}</b> one and make the three views a
            catalogue wants &mdash; front, left and right &mdash; on a model.{' '}
            {category === 'SAREE' && <>With them come three product photos without a model: a fabric close-up, the saree folded, and a table scene.{' '}</>}
            {source.imageType === 'RAW_UPLOAD'
              ? 'Your flat-lay stays out of your shop.'
              : 'Your own photograph stays exactly where it is.'}{' '}
            Photograph the other views yourself instead if you would rather.
          </>
        ) : (
          <>
            <b>{target.name}</b> has no photograph yet. Give us a flat-lay of it &mdash; the piece
            laid out flat on a table &mdash; and we make the three views from that. The flat-lay is
            kept as a reference and <b>is not shown in your shop</b>, so a picture of cloth on a
            table never ends up in your shop window.
          </>
        )}
      </p>

      {canMake && candidates.length > 1 && !job && (
        <div style={{ marginBottom: '12px' }}>
          <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
            Which colour to photograph
          </label>
          <Select className="input-field" aria-label="Which colour to photograph" value={target.name}
            onChange={(e) => setChosen(e.target.value)} style={{ maxWidth: '260px' }}>
            {candidates.map(c => (
              <option key={c.name} value={c.name}>
                {c.name}{viewsMadeFor(c.images).size > 0 ? ` (${progressText(c)})` : ''}
              </option>
            ))}
          </Select>
        </div>
      )}

      {canMake && !job && <PhotoChoice colour={target} chosen={photoOf(target)} onChoose={choosePhoto} isSaree={isSaree} extras={extrasOf(target)} onToggleExtra={toggleExtra} />}

      {canMake && !job && (
        <>
          <input ref={flatLayRef} type="file" accept="image/png,image/jpeg,image/webp"
            onChange={chooseFlatLay} style={{ display: 'none' }} />
          <button type="button" className="btn btn-primary"
            onClick={() => (source ? run(photoOf(target)) : flatLayRef.current?.click())}
            disabled={uploading || start.isPending}
            style={{ padding: '9px 16px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            {source
              ? (start.isPending ? 'STARTING…' : (madeSoFar > 0 ? 'MAKE THE WHOLE SET' : 'MAKE THE THREE VIEWS'))
              : <><Upload size={15} /> {uploading ? 'UPLOADING…' : 'CHOOSE A FLAT-LAY'}</>}
          </button>
        </>
      )}
      </>)}

      {/* Every set being made, not only the colour picked above: one being made again is not that colour. */}
      {mine.map(job => (
        <div key={job.id} className={job.status === 'QUEUED' && job.notBefore && /limit|allowance/i.test(job.message || '') ? 'photo-job-row waiting-limit' : 'photo-job-row'}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginTop: '10px' }}>
          <p style={{ fontSize: '14px', margin: 0 }}>
            {/*
              Our words, not the far end's. It reports things like "Starting AI Generation
              Pipeline......", which is a sentence written for whoever built it -- a saree shop
              owner should not be reading about pipelines on their own product screen.
            */}
            {/* Waiting because the studio was busy or a daily limit was reached: its own sentence says when it tries again. */}
            {job.status === 'QUEUED' && job.notBefore && job.message
              ? `${job.colourName}: ${job.message}`
              : job.kind === 'SHOTS'
              ? (job.status === 'QUEUED' ? `The ${job.colourName} product photos are next in line…` : `Making the ${job.colourName} product photos…`)
              : job.status === 'QUEUED'
                ? `The ${job.colourName} views are next in line…`
                : `Making the ${job.colourName} views…`}
            <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
              {job.kind === 'SHOTS'
                ? `${job.shotsDone ?? 0} of 3 done.`
                : `${(job.viewsDone ?? 0) + (job.productShots ? (job.shotsDone ?? 0) : 0)} of ${(job.viewsTotal ?? 3) + (job.productShots ? 3 : 0)} done.`}{' '}
              {/* Waiting on the month's limit: not "we will tell you when they are ready" -- they wait for ScaleEzy (9 Dec). */}
              {job.status === 'QUEUED' && job.notBefore && /limit|allowance/i.test(job.message || '')
                ? <b>Waiting for the limit to be raised: made by themselves then.</b>
                : <><b>You can leave this page</b> &mdash; we will tell you when they are ready.</>}
            </span>
          </p>
          {canMake && <button type="button" className="btn" onClick={() => cancel.mutate(job.id)}
            disabled={cancel.isPending}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px' }}>
            <StopCircle size={16} /> Stop
          </button>}
        </div>
      ))}

      {/*
        * MAKE THEM AGAIN.
        *
        * A set comes back and it is simply not good enough -- the model is half out of frame, the
        * drape is wrong, the colour reads oddly. Until now that was the end of it: a finished
        * colour is not a candidate, so nothing offered it and this panel disappeared entirely.
        *
        * Asked for and then confirmed, because it spends a generation to replace photographs the
        * shop already has. Separated from the panel above by a rule for the same reason -- it
        * must never be the button somebody presses while meaning the other one.
        */}
      {canMake && redoTarget && !job && (
        <div style={{
          borderTop: target ? '1px solid var(--border-light)' : 'none',
          marginTop: target ? '16px' : 0,
          paddingTop: target ? '14px' : 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <RefreshCw size={16} />
            <h3 style={{ fontSize: '15px', fontWeight: 600, margin: 0 }}>Not happy with a set?</h3>
          </div>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '0 0 12px' }}>
            {redoTarget.name} has all three views. Making them again replaces them with a fresh set
            {sourceForViews(redoTarget)?.generated
              ? ', worked from the front view it already has.'
              : ', worked from your own photograph again.'}{' '}
            It uses one generation from your allowance.
          </p>

          {finished.length > 1 && (
            <div style={{ marginBottom: '12px' }}>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Which set to make again
              </label>
              <Select className="input-field" aria-label="Which set to make again" value={redoTarget.name}
                onChange={(e) => { setRedoName(e.target.value); setRedoArmed(false); }}
                style={{ maxWidth: '260px' }}>
                {finished.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
              </Select>
            </div>
          )}

          <PhotoChoice colour={redoTarget} chosen={photoOf(redoTarget)} onChoose={choosePhoto} isSaree={isSaree} extras={extrasOf(redoTarget)} onToggleExtra={toggleExtra} />

          {/* A saree that has its views: just the 3 product photos, its views kept. Not charged by the studio. */}
          {isSaree && !redoArmed && (
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '0 0 10px' }}>
              {redoTarget.images.some(i => i.generated && ['closeup', 'folded', 'table'].includes(i.view))
                ? 'Or keep these views and make new product photos (fabric close-up, folded, table scene). The old product photos are replaced. It does not use your allowance.'
                : 'Or keep these views and add the 3 product photos without a model: a fabric close-up, the saree folded, and a table scene. It does not use your allowance.'}
            </p>
          )}
          {redoArmed ? (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary"
                onClick={async () => { setRedoArmed(false); await run(photoOf(redoTarget), redoTarget.name); }}
                disabled={start.isPending}
                style={{ padding: '9px 16px', borderRadius: '8px' }}>
                {start.isPending ? 'STARTING…' : `YES, REPLACE THE ${redoTarget.name.toUpperCase()} SET`}
              </button>
              <button type="button" className="btn" onClick={() => setRedoArmed(false)}
                style={{ padding: '9px 16px', borderRadius: '8px' }}>
                Cancel
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {isSaree && (
                <button type="button" className="btn btn-primary" onClick={() => run(photoOf(redoTarget), redoTarget.name, 'SHOTS')}
                  disabled={start.isPending}
                  style={{ padding: '9px 16px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <Camera size={15} /> {start.isPending ? 'STARTING…' : (redoTarget.images.some(i => i.generated && ['closeup', 'folded', 'table'].includes(i.view)) ? 'MAKE NEW PRODUCT PHOTOS' : 'ADD THE 3 PRODUCT PHOTOS')}
                </button>
              )}
              <button type="button" className="btn" onClick={() => setRedoArmed(true)}
                style={{ padding: '9px 16px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <RefreshCw size={15} /> MAKE THEM AGAIN
              </button>
            </div>
          )}
        </div>
      )}

      <PhotoJobOutcome
        jobs={jobs?.recent}
        kind="SHOTS"
        doneText={(made) => `Product photos made: ${made.map(j => j.colourName).join(', ')}. They are after the views in the gallery.`}
      />
      <PhotoJobOutcome
        jobs={jobs?.recent}
        kind="VIEWS"
        doneText={(made) => made.length === 1
          ? `${made[0].colourName} is done. The other colours can be made from it now.`
          : `Made: ${made.map(j => j.colourName).join(', ')}. The other colours can be made from these now.`}
      />
      <ConfirmModal
        isOpen={!!limitAsk}
        onClose={() => setLimitAsk(null)}
        onConfirm={() => { const a = limitAsk?.args ?? []; setLimitAsk(null); run(a[0], a[1], a[2], true); }}
        title={limitAsk?.why ?? ''}
        message="If you go ahead, these photos wait in line and are made by themselves once ScaleEzy raises the limit, or when the next month starts. Nothing is charged while they wait. To get them sooner, ask ScaleEzy (Settings > Help and support) to raise the limit."
        confirmText="Queue them"
        confirmStyle="warning"
      />
    </div>
  );
}
