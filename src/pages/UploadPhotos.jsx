import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ArrowLeft, CheckCircle, Images } from 'lucide-react';
import { useProduct } from '../context/ProductContext';
import { useCatalogData } from '../hooks/useCatalogConfig';
import { colorInfoFor } from '../utils/colorOptions';
import GarmentPhotoshootUploader from '../components/GarmentPhotoshootUploader';

/**
 * Photographs, one colour at a time.
 *
 * This step used to take ONE set of photographs for the whole product. A shop selling the
 * same saree in five colours photographed one of them, and the other four went online
 * wearing a picture of a colour the customer would not receive -- with nothing anywhere on
 * the screen admitting it.
 *
 * Now each colour is its own card. Pick a colour, photograph it, move on. The card says
 * what that colour has, so "which ones still need a photo" is answered by looking rather
 * than by remembering.
 *
 * Nothing here is compulsory. Colours can be left empty and published, and photographed
 * later from the product's own Photos tab -- an unphotographed colour is a job for later,
 * not a locked door.
 */

/** How many photographs one colour is holding, counting what was uploaded and what was made. */
function countPhotos(photos) {
  const source = photos?.sourceFiles;
  const slots = Array.isArray(source)
    ? source.filter(Boolean).length
    : Object.values(source || {}).filter(Boolean).length;
  // The shop's own extra photographs count too -- a colour photographed six times by hand and
  // never run through the generator is a colour WITH photos, and saying "No photos yet" next
  // to six of them is the screen calling the shopkeeper a liar.
  const extras = (photos?.extraFiles || []).filter(Boolean).length;
  const generated = Object.values(photos?.generatedViews || {}).filter(v => typeof v === 'string' && v.startsWith('data:')).length;
  const uploaded = slots + extras;
  return { uploaded, generated, total: uploaded + generated };
}

/** One colour: its name, and a tick once it has a photo. A row to swipe on a phone, so ten colours are still one line. */
function ColourChip({ info, done, selected, onPick }) {
  const me = useRef(null);
  useEffect(() => { if (selected) me.current?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [selected]);
  return (
    <button ref={me} type="button" onClick={onPick} aria-pressed={selected} className={`up-colour${selected ? ' on' : ''}`} aria-label={`${info.name}, ${done ? 'has a photo' : 'no photo yet'}`}>
      <i style={{ background: info.value }} aria-hidden="true" />{info.name}{done && <Check size={16} aria-hidden="true" />}
    </button>
  );
}

export default function UploadPhotos() {
  const navigate = useNavigate();
  const { productData, photosFor } = useProduct();
  const { colors } = useCatalogData();

  const codes = productData.selectedColors || [];

  /*
   * A product with no colours still gets one set of photographs, under the empty key. The
   * wizard does not force a colour to be chosen, so without this the whole step would
   * simply not appear and the product would have no way to get a picture at all.
   */
  const colourList = useMemo(() => (
    codes.length > 0
      ? codes.map(code => ({ code, info: colorInfoFor(code, colors) }))
      : [{ code: '', info: { name: 'This product', value: 'var(--border-light)' } }]
  ), [codes, colors]);

  const [picked, setPicked] = useState(() => colourList[0]?.code ?? '');
  // A colour removed on the previous step while this one was open would otherwise leave the
  // uploader pointed at a colour that no longer exists.
  const current = colourList.find(c => c.code === picked) ?? colourList[0];

  const withPhotos = colourList.filter(c => countPhotos(photosFor(c.code)).total > 0).length;
  const showColourRow = colourList.length > 1;

  return (
    <div className="animate-fade-in up-step">
      {showColourRow && (
        <div className="up-colours">
          <div><h2>Photos by colour</h2><span>{withPhotos} of {colourList.length} done</span></div>
          <div className="up-colour-row" role="group" aria-label="Choose a colour to photograph">
            {colourList.map(({ code, info }) => (
              <ColourChip key={code} info={info} done={countPhotos(photosFor(code)).total > 0} selected={code === current.code} onPick={() => setPicked(code)} />
            ))}
          </div>
        </div>
      )}

      {/*
        Keyed by colour so switching colour starts the uploader again rather than carrying
        the previous colour's slots, previews and half-finished generation across. Without
        the key, picking blue after red showed red's flat-lay sitting in blue's slot.
      */}
      <GarmentPhotoshootUploader
        key={current.code || '__only__'}
        colorCode={current.code}
        colorLabel={showColourRow ? current.info.name : undefined}
      />

      {/*
        "Put this colour in the others too" used to sit here, and it could: it copied from a
        front view this step had just generated into wizard state. Nothing is generated here any
        more, so at this point there is no front view to copy from and the card had nothing to
        offer.

        It has not been lost -- it moved to where it now works better. Once the first colour's
        views are made (a minute or so after publishing, announced by the notice), the product's
        Images tab offers exactly this for every colour still waiting, one button, and the shop
        can walk away from that too. The line in the footer below points them at it.
      */}

      <div className="mobile-sticky-footer up-foot">
        {/*
          Said out loud rather than enforced. A shop that wants the other four colours
          photographed next week must be able to publish today -- so this is a reminder of
          what is still open, never a reason the button is grey.
        */}
        <span className="up-foot-say">
          <Images size={15} aria-hidden="true" />
          {/* Nothing here is a locked door: a colour left empty can be made from a finished one later, on the product. */}
          {withPhotos === colourList.length ? (showColourRow ? 'Every colour has a photo' : 'Photo added')
            : withPhotos === 0 ? 'You can add photos later too'
              : `${colourList.length - withPhotos} colour${colourList.length - withPhotos === 1 ? '' : 's'} without a photo. You can add ${colourList.length - withPhotos === 1 ? 'it' : 'them'} later`}
        </span>
        <div className="up-foot-go">
          <button type="button" className="btn-secondary" onClick={() => navigate(-1)}><ArrowLeft size={16} aria-hidden="true" /> Back</button>
          <button type="button" className="btn-primary" onClick={() => navigate('/preview')}>Review and publish <CheckCircle size={16} aria-hidden="true" /></button>
        </div>
      </div>
    </div>
  );
}
