import { categoryWord } from '../lib/categoryWord';
import { resolveTryOnCategory } from '../lib/photoSets';
import { limitToast } from '../components/PhotoLimitWarning';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import ConfirmModal from '../components/ConfirmModal';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, Loader2, ArrowLeft, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { hasPartPaise, PAISA_MESSAGE } from '../utils/money';
import { useProduct } from '../context/ProductContext';
import { useCreateProduct, useUpdateProduct, useSameNameProducts } from '../hooks/useProducts';
import { mapProductFormToApiPayload } from '../mappers/product.mapper';
import { buildVariantSku } from '../utils/skuUtils';
import { bulkCreateVariants, getVariants } from '../services/variant.service';
import { putImageBytes, registerImage, dataUrlToFile } from '../services/image.service';
import { startPhotoJobs } from '../services/photoJobs.service';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../lib/queryKeys';
import { useCatalogData } from '../hooks/useCatalogConfig';
import { colorInfoFor } from '../utils/colorOptions';
import { useLocationContext } from '../contexts/LocationContext';
import ImageLightbox from '../components/ImageLightbox';
import PhotoViewer from '../components/PhotoViewer';
import { uploadsOf, SLOT_LABEL } from '../lib/uploadOrder';
import { usePermission } from '../hooks/usePermission';
import { isMeasured, toBase, storedPrice, priceProblem } from '../lib/units';
import { whatOf } from '../components/products/WhatAreYouAdding';
import { useFabrics } from '../hooks/useFabrics';
import { FABRIC_FIELDS } from '../components/products/fabricFields';

const VIEW_ORDER = ['front', 'left', 'right'];

export default function ProductPreview() {
  const { productData, resetProductData } = useProduct();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { colors } = useCatalogData();
  const { can } = usePermission();
  // The page layout lives in index.css (.pv): laid out for the room the page has, on every screen.
  const { currentLocation, locations } = useLocationContext();
  const [applyToAllLocations, setApplyToAllLocations] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [ask, setAsk] = useState(null); // the open question: 'publish' | 'draft' (same name already there) | 'everywhere'
  // Covers the WHOLE publish sequence, not just the create request. createMutation.isPending
  // flips back to false the moment the product POST resolves, but the flow then goes on to
  // create variants and upload every image -- around 20s in practice -- and during that
  // window the button went live again with the product already created. A second click
  // there produces a duplicate product.
  const [isSubmitting, setSubmitting] = useState(false);
  // Locked at the first press, before the screen redraws: presses in the same instant made one product each (10 Dec 2026).
  const locked = useRef(false);
  const setIsSubmitting = (on) => { locked.current = on; setSubmitting(on); };
  // Which step of the publish sequence is running, so the button can name it instead of
  // spinning generically through work the user has no way to account for.
  const [phase, setPhase] = useState(null);
  // "Saving photos 2 of 3" while they upload (27 Nov 2026: publishing used to leave first and upload behind, and a
  // product was found live with no photos at all -- the tab had gone before a single upload started).
  const [photoProgress, setPhotoProgress] = useState({ done: 0, total: 0 });

  const createMutation = useCreateProduct();
  const updateMutation = useUpdateProduct();
  const sameName = useSameNameProducts(productData.title, productData.id);

  // The same resolution the picker used, from the same module. This is the screen that
  // actually writes colorName onto the variant, so a copy that disagreed with the picker
  // would save a colour the shopkeeper never chose.
  const getColorInfo = (code) => colorInfoFor(code, colors);

  // Cloth is typed in metres (12.5), never whole pieces: parseInt would count 12.5 m as 12 and under-value the cost.
  const measuredHere = isMeasured(productData.selling?.soldBy);
  // Fabric or material (chosen on step 1): no sizes to check, and its kind says what it is.
  const { data: fabricsInfo } = useFabrics();
  const fabricHere = whatOf(productData.selling ?? { soldBy: 'PIECE' }, fabricsInfo) === 'FABRIC';
  const kindLabel = fabricsInfo?.kinds?.find(k => k.key === productData.selling?.kind)?.label ?? null;
  let totalUnits = 0;
  Object.values(productData.units).forEach(sizeObj => {
    Object.values(sizeObj).forEach(val => {
      totalUnits += measuredHere ? (Number(String(val || 0).replace(',', '.')) || 0) : parseInt(val || 0, 10);
    });
  });
  totalUnits = Math.round(totalUnits * 100) / 100;

  // Value the opening stock cell by cell, rather than units x base price.
  //
  // The old line here was `totalUnits * price`, which is only correct when every size and
  // colour sells for the same money. Ticking "different price per size or colour" and
  // entering 3000/3200/3400/3600 across four colours still showed 26 x 3000 -- an estimate
  // wrong by 8,800 rupees on the one screen a merchant reads before publishing. The SAVE
  // path below already resolves the per-variant price correctly, so the number shown and
  // the number written disagreed.
  //
  // Same fallback rule as buildVariants: a per-variant price when one was typed, otherwise
  // the base price. Keeping the two in step is the whole point.
  let estimatedValue = 0;
  Object.entries(productData.units || {}).forEach(([colorCode, sizeObj]) => {
    Object.entries(sizeObj || {}).forEach(([size, val]) => {
      const qty = (isMeasured(productData.selling?.soldBy) ? Number(String(val || 0).replace(',', '.')) : parseInt(val || 0, 10)) || 0;
      const perVariant = productData.perVariantPricing
        ? Number(productData.variantPrices?.[colorCode]?.[size] || 0)
        : 0;
      estimatedValue += qty * (perVariant > 0 ? perVariant : (parseFloat(productData.price) || 0));
    });
  });

  // What the same stock COST, which is the figure Inventory shows once this is saved --
  // it values stock at cost, never at retail. Showing only the retail number here meant
  // seeing 78,000 on this screen and 46,800 on the next one with nothing to explain the
  // gap, which reads as the save having gone wrong.
  const openingCost = Number(productData.costPrice || 0);
  const estimatedCostValue = openingCost > 0 ? totalUnits * openingCost : 0;

  /*
   * Every photograph the wizard is holding, across every colour, flattened for this screen.
   *
   * Photographs are kept per colour now (see ProductContext.variantPhotos), so the checklist
   * and the picture both have to look across all of them. A shop that photographed only the
   * blue one has photos; the preview should show blue rather than an empty grey box.
   */
  const allPhotos = useMemo(() => {
    const uploads = [];
    const generated = [];
    for (const set of Object.values(productData.variantPhotos || {})) {
      uploads.push(...uploadsOf(set));
      for (const view of VIEW_ORDER) {
        const dataUrl = set?.generatedViews?.[view];
        if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) generated.push(dataUrl);
      }
    }
    return { uploads, generated };
  }, [productData.variantPhotos]);

  const hasPhotos = allPhotos.uploads.length > 0 || allPhotos.generated.length > 0;

  /*
   * What this page can actually show you.
   *
   * The picture and the checklist read the same thing, deliberately. They used to read two
   * different places -- the checklist looked at the uploads, the picture at a field only the
   * AI path ever wrote -- so a shopkeeper who had just chosen four photographs was shown a
   * preview with no photographs in it, immediately before being asked to publish.
   */
  const uploadedFileUrls = useMemo(
    () => allPhotos.uploads.map(u => URL.createObjectURL(u.file)),
    [allPhotos]
  );

  // Object URLs hold their file in memory until revoked, and this page is reached repeatedly
  // via Back to Edit.
  useEffect(() => () => {
    uploadedFileUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } });
  }, [uploadedFileUrls]);

  // The shop's own photographs lead, the generated model shots follow -- the same order the
  // product itself will be saved in, so this screen is a preview rather than a different view.
  const previewPhotos = [
    ...uploadedFileUrls.map((src, i) => ({ src, label: SLOT_LABEL[allPhotos.uploads[i]?.slot] ?? null })),
    ...allPhotos.generated.map(src => ({ src, label: null }))
  ];

  // Single source of truth for both the checklist display and whether Publish is
  // actually clickable -- these used to drift apart (checklist showed complete while
  // the button stayed enabled regardless), letting an incomplete product reach the
  // backend and fail with a raw validation error the user had to dig out of DevTools.
  // Each says what to do, and where (10 Dec 2026): what is missing is named with a button that goes there.
  const checklist = [
    { label: productData.title?.trim() ? 'Choose a category' : 'Add a name', to: '/add/general', done: Boolean(productData.title?.trim()) && Boolean(productData.category) },
    ...(fabricHere ? [] : [{ label: 'Choose a size', to: '/add/measurements', done: productData.selectedSizes.length > 0 }]),
    { label: 'Choose a colour', to: '/add/measurements', done: productData.selectedColors.length > 0 },
    { label: 'Set the price', to: '/add/measurements', done: Number(productData.price) > 0 },
    // A service (fall and pico) is work, not a piece on a shelf: no photo needed to sell it (17 Dec 2026, the walk).
    ...(productData.isService ? [] : [{ label: 'Add a photo', to: '/add/upload', done: hasPhotos }]),
  ];
  const canPublish = checklist.every(item => item.done);

  const handlePublish = async ({ publish }) => {
    if (locked.current) return;
    // Step 2 refuses these too; this is for a price changed and come straight back to.
    if (hasPartPaise(productData.price) || hasPartPaise(productData.costPrice)) {
      toast.error(PAISA_MESSAGE);
      return;
    }
    // `isPublished` is what product.mapper.ts reads to decide ACTIVE vs DRAFT, and nothing
    // in the app ever set it -- so every product created through this wizard was written as
    // DRAFT no matter what, and there is no other UI anywhere that can activate one
    // (ProductDetails offers only Archive/Restore/Trash). The visible symptom was the
    // dashboard's "Active Products" card sitting permanently at 0 while the catalog filled
    // up. This button is the publish action -- reaching it means the checklist passed -- so
    // say so explicitly rather than relying on a flag that is never written.
    // How it is sold (PLAN-fabrics.md). For cloth by the metre the prices typed are per metre and are stored per
    // centimetre, and the stock typed in metres is stored in centimetres -- so every bill and report stays right.
    const selling = productData.selling ?? { soldBy: 'PIECE' };
    const measured = isMeasured(selling.soldBy);
    if (measured) {
      const bad = priceProblem(productData.price, selling.soldBy) || (Number(productData.costPrice) > 0 && priceProblem(productData.costPrice, selling.soldBy));
      if (bad) { toast.error(bad); return; }
    }
    const perUnitToStored = (v) => (measured ? storedPrice(v, selling.soldBy) : Number(v));
    const payload = {
      ...mapProductFormToApiPayload(productData),
      status: publish ? 'ACTIVE' : 'DRAFT',
      ...(selling.soldBy && selling.soldBy !== 'PIECE' ? {
        soldBy: selling.soldBy,
        kind: selling.kind ?? null,
        widthCm: Number.isInteger(selling.widthCm) ? selling.widthCm : null,
        minCut: Number.isInteger(selling.minCut) ? selling.minCut : null,
        rollSize: Number.isInteger(selling.rollSize) ? selling.rollSize : null,
        cutReturnable: !!selling.cutReturnable,
        // Cloth by the metre is unstitched, whatever the first step said (a garment is a piece).
        ...(selling.soldBy === 'METRE' || selling.soldBy === 'KILOGRAM' ? { productType: 'UNSTITCHED' } : {}),
        basePrice: perUnitToStored(productData.price)
      } : (selling.kind ? { kind: selling.kind } : {}))
      // A material (any unit) is kept out of selling (PLAN-boutique-sync.md).
      ,...(selling.sellInShop === false ? { sellInShop: false } : {})
    };
    setIsSubmitting(true);

    // Build variant payload from sizes x colors x units.
    // Takes the product code the BACKEND assigned, not the one in `payload`: the backend
    // generates its own sequential code (PRD-0007) and ignores whatever the client sent,
    // while product.mapper.ts fabricates a throwaway `SE-<random>` when the form has no
    // code. SKUs were therefore prefixed with a random number unrelated to the product --
    // and two products drawing the same random number produced duplicate SKUs, whose
    // creation failures were only ever counted as "skipped".
    const buildVariants = (productCode) => {
      const variants = [];
      productData.selectedColors.forEach(colorCode => {
        const colorInfo = getColorInfo(colorCode);
        productData.selectedSizes.forEach(size => {
          // A length typed in metres (12.5) is kept in centimetres (1250); pieces as before.
          const typed = productData.units?.[colorCode]?.[size] || '0';
          const qty = measured ? (toBase(typed, 'METRE') ?? 0) : parseInt(typed, 10);
          // Shared with the "Generate Variants" panel on an existing product, which used to
          // build SKUs by its own different rules -- see utils/skuUtils.js.
          const sku = buildVariantSku(productCode, colorInfo.name, size);
          // The per-variant price when one was typed, otherwise nothing -- leaving it unset
          // means the variant falls back to the product's base price, which is what a shop
          // selling every size at one price wants and is how the backend resolves it anyway.
          const perVariant = productData.perVariantPricing
            ? Number(productData.variantPrices?.[colorCode]?.[size] || 0)
            : 0;
          const cost = Number(productData.costPrice || 0);

          variants.push({
            sku,
            size,
            colorName: colorInfo.name,
            hexCode: colorInfo.value,
            quantity: qty,
            ...(perVariant > 0 ? { sellingPrice: perUnitToStored(perVariant) } : {}),
            // Sent so the opening stock is VALUED, not merely counted. Without it the pieces
            // enter with no cost and the first purchase order is averaged against a zero that
            // was never true -- which priced a 4,999 saree at 98 rupees.
            ...(cost > 0 ? { costPrice: perUnitToStored(cost) } : {})
          });
        });
      });
      return variants;
    };

    // Persists both the AI-generated catalog views and the original flat-lay
    // reference uploads to Supabase + the backend, so they show up together on the
    // product's Images tab. Runs after the product exists so images can be scoped
    // under its productId in storage.
    // Snapshotted before anything resets the form, because uploads now continue after the
    // user has left this screen and productData will have been cleared by then.
    /*
     * Photographs, snapshotted per colour.
     *
     * One entry per colour the shop chose, holding what they photographed and what Try-On
     * made from it. Taken now because the uploads carry on after this screen is gone and
     * the wizard's state will have been cleared by then.
     */
    const photoPayload = {
      title: productData.title,
      colours: (productData.selectedColors?.length ? productData.selectedColors : ['']).map(code => {
        const set = productData.variantPhotos?.[code] || {};
        return {
          code,
          name: code ? getColorInfo(code).name : productData.title,
          hex: code ? String(getColorInfo(code).value || '').toLowerCase() : null,
          /*
           * The slot each photograph came from travels with it.
           *
           * Object.values() threw the keys away here, so the drape and the blouse piece arrived
           * as two indistinguishable GALLERY photographs. The four-view job then took "the
           * primary, or else the first" -- and a shop that uploaded the blouse before the saree
           * had the blouse sent as the saree, so the model was photographed wearing a blouse
           * piece as a drape. Nothing failed and nothing was said.
           *
           * In the order of lib/uploadOrder: the garment first, close-ups last, each file once.
           */
          uploads: uploadsOf(set),
          generatedViews: set.generatedViews || {},
          // Ticked on the photos step. The views are not made there any more -- see
          // GarmentPhotoshootUploader -- so this is the wish, and it is acted on below once the
          // product and its variants exist for the photographs to belong to.
          wantViews: set.wantViews === true,
          // Never decided on the photos step: on by default (30 Nov 2026), acted on only where a photo was saved.
          wantViewsByDefault: set.wantViews === undefined
        };
      })
    };

    /**
     * Puts every colour's photographs where they belong.
     *
     * Three things this has to get right, none of which the old product-wide version had to:
     *
     *  - A photograph belongs to a COLOUR, and a colour is several variants (red/S, red/M,
     *    red/L). The bytes go up once and each of that colour's variants is pointed at them,
     *    so a shop on a slow connection does not send the same saree three times.
     *  - The shop's OWN photograph is kept and shown, listed before the generated ones. It
     *    used to be filed as RAW_UPLOAD, which the storefront hides -- so the one real
     *    photograph of the garment was the one nobody could see.
     *  - A colour with nothing is simply skipped. It is not an error and nothing is said
     *    about it here; the shop was already told on the photos step and can add it later.
     */
    const persistImages = async (productId, onProgress = () => {}) => {
      // Which variant is which colour. Read back from the server rather than assumed,
      // because bulkCreateVariants renames a clashing SKU and skips what it cannot save --
      // so the variants that exist are not always the variants that were asked for.
      let variantsByHex = new Map();
      try {
        const res = await getVariants(productId);
        for (const v of (res?.data ?? res ?? [])) {
          const key = String(v.hexCode || '').toLowerCase();
          if (!variantsByHex.has(key)) variantsByHex.set(key, []);
          variantsByHex.get(key).push(v.id);
        }
      } catch (err) {
        // Not fatal. Without the variant list the photographs still go on the product, which
        // is where they used to live -- worse than intended, far better than lost.
        console.error('Could not read the new variants back; photos will not be split by colour:', err);
      }

      let wanted = 0, done = 0;
      // How many there are in all, told up front so the button can count them down.
      const total = photoPayload.colours.reduce((n, c) => n + c.uploads.length
        + VIEW_ORDER.filter(v => typeof c.generatedViews[v] === 'string' && c.generatedViews[v].startsWith('data:')).length, 0);
      let tried = 0;
      onProgress({ done: 0, total });
      /*
       * Colours whose photograph really reached storage.
       *
       * A generation is made FROM that photograph, so asking for one where the upload failed
       * would spend a generation to be told there is no source. Counted per colour rather than
       * from `done`, which is a total across all of them.
       */
      const photographed = new Set();

      for (const colour of photoPayload.colours) {
        const generated = VIEW_ORDER
          .map(view => ({ view, dataUrl: colour.generatedViews[view] }))
          .filter(g => typeof g.dataUrl === 'string' && g.dataUrl.startsWith('data:'));

        if (colour.uploads.length === 0 && generated.length === 0) continue;

        /*
         * The front view leads, when there is one.
         *
         * It is the photograph a shopper should meet first and the one try-on puts on them, so
         * it is the main photograph by default. The shop can still change that with the star on
         * the Images tab -- "by default" is the whole point, not "for ever".
         *
         * When nothing was generated, the first photograph the shop took leads instead. A colour
         * must never end up with no main photograph at all: half this app reads "the primary
         * one", and a colour without one falls back to another colour's.
         */
        const frontLeads = generated.some(g => g.view === 'front');

        const variantIds = variantsByHex.get(colour.hex) || [];
        // No variant to hang it on -- a colour whose variants all failed to save, or a
        // product with no colours at all. The photograph goes on the product so it is not
        // thrown away; [undefined] runs the loop below exactly once with no variantId.
        const targets = variantIds.length > 0 ? variantIds : [undefined];

        let orderIndex = 0;
        // The id of this colour's FIRST photograph -- the flat-lay the generated views were
        // made from. Recorded on each generated view so the shop can always answer "where did
        // this picture come from", and so deleting the flat-lay does not orphan the answer.
        let cameFromId = null;

        // The shop's own photographs first: a real picture of the real garment leads, and
        // the generated model shots follow it.
        for (const upload of colour.uploads) {
          const file = upload.file;
          wanted++;
          try {
            const stored = await putImageBytes(productId, file);
            for (const variantId of targets) {
              const saved = await registerImage(productId, stored, {
                variantId,
                isPrimary: !frontLeads && orderIndex === 0,
                altText: `${photoPayload.title} - ${colour.name}`,
                imageType: 'GALLERY',
                generated: false,
                // Which piece it is, so the photo studio is handed the drape and the blouse
                // as the two different things they are.
                ...(upload.slot ? { slot: upload.slot } : {}),
                orderIndex
              });
              if (!cameFromId) cameFromId = (saved?.data ?? saved)?.id ?? null;
            }
            orderIndex++;
            done++;
            photographed.add(colour.code);
          } catch (err) {
            console.error(`Failed to upload the ${colour.name} photo:`, err);
          }
          onProgress({ done: ++tried, total });
        }

        for (const { view, dataUrl } of generated) {
          wanted++;
          try {
            const stored = await putImageBytes(productId, dataUrlToFile(dataUrl, `${view}.jpg`));
            for (const variantId of targets) {
              await registerImage(productId, stored, {
                variantId,
                /*
                 * The front view leads -- unless there isn't one, in which case the first
                 * generated view does.
                 *
                 * A generation that is stopped, or fails part-way, can leave a colour with
                 * back and side and no front. `view === 'front'` alone then made NOTHING the
                 * main photograph, and a colour with no main photograph falls back to another
                 * colour's -- so a half-finished blue was shown as red. Seen for real: a
                 * colour left holding one view, marked primary=false.
                 */
                isPrimary: view === 'front' || (!frontLeads && colour.uploads.length === 0 && orderIndex === 0),
                altText: `${photoPayload.title} - ${colour.name}, ${view} view`,
                imageType: 'GALLERY',
                generated: true,
                // Recorded as a column, not left to be read back out of the alt text. Try-on asks
                // for this colour's FRONT view, and that has to be a fact it can look up.
                view,
                ...(cameFromId ? { generatedFromId: cameFromId } : {}),
                orderIndex
              });
            }
            orderIndex++;
            done++;
          } catch (err) {
            console.error(`Failed to upload the generated ${colour.name} ${view} view:`, err);
          }
          onProgress({ done: ++tried, total });
        }
      }

      // Photos that did not save are told by savePhotosThenLeave, once, with the way to add them.

      /*
       * The four catalog views, for every colour that asked for them.
       *
       * This is the whole reason the photos step no longer holds a stream open. It used to
       * generate in the tab: press a button, watch a progress bar for the better part of a
       * minute, per colour, on a screen you could not leave -- and closing it threw the work
       * away after it had been paid for. Now the wizard only records the wish, and the work
       * starts here, at the first moment a job has a real product and real variants to attach
       * itself to.
       *
       * Deliberately the LAST thing that happens, and deliberately after the photographs are
       * registered: the server works out its own source picture from what the product has, and
       * it can only find one that is already there.
       *
       * A colour with no code is a product with no colours at all -- there is no variant for the
       * photographs to belong to, so there is nothing to generate against either.
       */
      // can(): a tick saved in a draft by someone who could make them must not fire for someone who cannot.
      // Only for a garment the studio makes: the dress type may have been changed after the tick.
      const asked = can('tryon:generate') && resolveTryOnCategory(productData.dressType) ? photoPayload.colours.filter(c => c.wantViews && c.code) : [];
      // By default (nothing chosen) for a dress type the studio makes: started wherever a photo was saved, silently skipped
      // where none was (that is not something the shop asked for).
      const byDefault = can('tryon:generate') && resolveTryOnCategory(productData.dressType)
        ? photoPayload.colours.filter(c => c.wantViewsByDefault && c.code && photographed.has(c.code)) : [];
      const askFor = [...asked.filter(c => photographed.has(c.code)), ...byDefault].map(c => c.name);

      /*
       * Asked for, and not started. The safety net, and it exists because the silent version
       * really happened: a colour was ticked, its photograph was then removed on the photos
       * step, and publishing skipped it without a word -- the shop was left waiting for
       * photographs that were never coming. It covers the upload failing here too, which is the
       * same outcome arrived at a different way.
       */
      const couldNot = asked.filter(c => !photographed.has(c.code)).map(c => c.name);
      if (couldNot.length > 0) {
        toast.error(
          `We could not start the catalog views for ${couldNot.join(', ')} \u2014 there is no photograph `
          + `of ${couldNot.length === 1 ? 'it' : 'them'} to work from. Add one from the product's Images tab.`,
          { duration: 10000 }
        );
      }

      if (askFor.length > 0) {
        onProgress({ done: tried, total, stage: 'views' });
        try {
          const result = await startPhotoJobs({ productId, kind: 'VIEWS', colours: askFor });
          const started = result?.made?.length ?? 0;
          // A limit reached: queued, and they WAIT -- made by themselves once it is raised (30 Nov 2026).
          if (started > 0 && result?.waiting) {
            limitToast(`The catalog views are waiting. ${result.waiting}`, 'views-waiting');
          } else if (started > 0) {
            toast.success(
              started === 1
                ? 'We are making the catalog views now. We will tell you when they are ready.'
                : `We are making the catalog views for ${started} colours. We will tell you when they are ready.`,
              { duration: 7000 }
            );
          }
          // Said one at a time, because which colour had which problem is the only part the
          // shop can do anything about.
          for (const r of result?.refused ?? []) toast.error(`${r.colour}: ${r.why}`);
        } catch (err) {
          console.error('Could not start the catalog views:', err);
          toast.error(
            err?.message
            || 'The product is saved, but the catalog views could not be started. You can make them from its Images tab.'
          );
        }
      }

      /*
       * Tell the product list, now that there is something to tell it.
       *
       * The create mutation invalidates it too, but that fires when the product ROW is made --
       * before any of this ran. So the list refetched a product with no photographs and no job,
       * then sat on that: staleTime is 30s and refetchOnWindowFocus is off, and the grid's own
       * polling only starts when a job is present, which that snapshot said there was not. The
       * card showed "No photo" on a saree that had eight, with nothing to make it look again.
       *
       * This runs after the uploads AND after the jobs are queued, which is the first moment the
       * answer is worth asking for.
       */
      queryClient.invalidateQueries({ queryKey: queryKeys.products });
      queryClient.invalidateQueries({ queryKey: ['images', productId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.variants(productId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.product(productId) });
      return { wanted, done };
    };

    /*
     * Photos are saved BEFORE leaving this screen (27 Nov 2026), counted on the button, with the browser asked to
     * warn if the tab is closed meanwhile. The button stays disabled throughout, so pressing it again cannot make a
     * second product -- the reason the uploads were once moved behind the navigation. Any photo that did not save:
     * straight to the product's Images tab, where it can be added at once, instead of a list that hides it.
     */
    const savePhotosThenLeave = async (productId, doneWords) => {
      let result = { wanted: 0, done: 0 };
      if (productId) {
        setPhase('photos');
        try {
          result = await persistImages(productId, setPhotoProgress);
        } catch (err) {
          console.error('Image upload failed after the product was saved:', err);
          result = { wanted: Math.max(1, result.wanted), done: 0 };
        }
      }
      const missed = result.wanted - result.done;
      if (missed > 0) {
        toast.error(`${doneWords}, but ${missed} of ${result.wanted} photo${result.wanted === 1 ? '' : 's'} did not save. Add ${missed === 1 ? 'it' : 'them'} here on the Images tab.`, { duration: 12000 });
      } else {
        toast.success(doneWords);
      }
      setPhase(null);
      setPhotoProgress({ done: 0, total: 0 });
      setIsSubmitting(false);
      resetProductData();
      navigate(missed > 0 && productId ? `/products/${productId}?tab=images` : '/products');
    };

    if (productData.id) {
      // EDITING AN EXISTING PRODUCT SAVES FIELDS ONLY -- NOT VARIANTS.
      //
      // `buildVariants` above is computed for the create path below and is deliberately not
      // used here: mapProductFormToApiPayload carries no variants and no supplierId, and
      // calling bulkCreateVariants on an already-published product would re-submit SKUs that
      // exist, which the server renames to `-2` rather than rejects. That turns an edit into
      // a silent duplication.
      //
      // Nothing reaches this branch today -- loadProductForEdit is defined in ProductContext
      // and called from nowhere, and no other code sets productData.id -- so this is a trap
      // for whoever wires up "Edit product", not a live bug. When that happens, new colour and
      // size combinations must be diffed against the product's existing variants and only the
      // genuinely new ones sent; adding them from the product page (VariantTable's generator,
      // which now carries cost, price and supplier) is the supported route in the meantime.
      updateMutation.mutate(
        { id: productData.id, data: payload },
        {
          onSuccess: () => {
            void savePhotosThenLeave(productData.id, 'Product updated');
          },
          onError: () => { setPhase(null); setIsSubmitting(false); }
        }
      );
    } else {
      createMutation.mutate(payload, {
        onSuccess: async (res) => {
          // res.data is the created product object (api interceptor returns response.data)
          const newProductId = res?.data?.id;
          const newProductCode = res?.data?.productCode || payload.productCode;
          const variants = buildVariants(newProductCode);

          if (newProductId && variants.length > 0) {
            try {
              // The button says what it is doing rather than sitting on a generic spinner:
              // creating variants and their opening stock is several round trips and is the
              // slowest part of publishing.
              setPhase('variants');
              const res = await bulkCreateVariants(newProductId, variants, applyToAllLocations, productData.supplierId);

              // A PARTIAL failure comes back as HTTP 200 with { created, skipped, errors },
              // so it never reaches the catch below. That is how a customer published a
              // product with two variants, got a green "Product created successfully", was
              // navigated away, and only found one variant later: the one that failed was
              // counted in a field nobody read.
              const summary = res?.data || {};
              const skipped = summary.skipped || 0;
              if (skipped > 0) {
                const why = (summary.errors || [])
                  .map((e) => (e?.sku ? `${e.sku}: ${e.reason || 'could not be created'}` : String(e?.reason || e)))
                  .slice(0, 3)
                  .join('; ');
                toast.error(
                  `Product created, but ${skipped} of ${variants.length} variants did not save` +
                  `${why ? ` — ${why}` : ''}. Add them from the product page.`,
                  { duration: 12000 }
                );
              }
              // The variant exists but its opening quantity did not apply, so the advice is
              // to set the quantity -- NOT to add the variant again, which would duplicate it.
              if (summary.stockNotApplied?.length) {
                const list = summary.stockNotApplied
                  .map((s) => `${s.sku} (${s.quantity})`).slice(0, 3).join(', ');
                toast.error(
                  `These variants were created but their opening stock was not added: ${list}. ` +
                  `Set the quantity from the product page — do not add the variants again.`,
                  { duration: 14000 }
                );
              }

              // Told rather than left to be discovered on a label later.
              if (summary.adjusted?.length) {
                const list = summary.adjusted
                  .map((a) => `${a.used}`).slice(0, 3).join(', ');
                toast(`Two sizes or colours would have had the same code, so ${list.includes(',') ? 'these were' : 'this one was'} given its own: ${list}`, { duration: 8000, icon: 'ℹ️' });
              }
            } catch (err) {
              console.error('Variant creation failed:', err);
              // Silently swallowing this left a published product with no sellable
              // variants and no indication anything went wrong.
              toast.error(err?.message || 'The product was created but its variants could not be added. Add them from the product page.');
            }
          }

          // The one confirmation, raised only once the photos are saved too (see savePhotosThenLeave).
          await savePhotosThenLeave(newProductId, publish ? 'Product published' : 'Draft saved');
        },
        onError: () => { setPhase(null); setIsSubmitting(false); }
      });
    }
  };

  const isPending = isSubmitting || createMutation.isPending || updateMutation.isPending;
  // Ticked, or never decided (on by default since 30 Nov 2026) for a dress type the studio makes.
  const wantsViews = can('tryon:generate') && Object.values(productData.variantPhotos || {})
    .some(v => v?.wantViews !== false && !!resolveTryOnCategory(productData.dressType));
  // Closing or reloading the tab while the product or its photos are saving: the browser asks first.
  useEffect(() => {
    if (!isPending) return undefined;
    const ask = (e) => { e.preventDefault(); e.returnValue = ''; return ''; };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [isPending]);
  // A draft is a save-point, not a finished listing -- the whole reason to save one is that
  // the product ISN'T ready yet. So it only needs enough to identify the product, matching
  // how Shopify/Zoho let you park an incomplete item; the full checklist still gates
  // Publish, which is what actually makes it sellable.
  const canSaveDraft = Boolean(productData.title?.trim()) && Boolean(productData.category);

  const rupees = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: Number(v || 0) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  const unit = measuredHere ? 'm' : '';
  const typedQty = (code, size) => { const v = productData.units?.[code]?.[size]; return measuredHere ? (Number(String(v || 0).replace(',', '.')) || 0) : parseInt(v || 0, 10) || 0; };
  // One price, or "₹3,000 to ₹3,600" when sizes or colours sell for different money.
  const prices = productData.perVariantPricing
    ? productData.selectedColors.flatMap(c => productData.selectedSizes.map(s => Number(productData.variantPrices?.[c]?.[s] || 0) || Number(productData.price || 0)))
    : [Number(productData.price || 0)];
  const low = prices.length ? Math.min(...prices) : 0, high = prices.length ? Math.max(...prices) : 0;
  const cost = Number(productData.costPrice || 0);
  const oneSize = productData.selectedSizes.length <= 1;
  const facts = [
    { label: 'Type', value: productData.isService ? 'Service' : fabricHere ? (kindLabel ?? 'Fabric or material') : measuredHere ? 'Unstitched' : productData.productType },
    ...(fabricHere ? [] : [{ label: 'Dress type', value: productData.dressType }]),
    { label: 'Fabric', value: productData.fabric },
    { label: 'Design', value: productData.craft },
    { label: 'Brand', value: productData.brand },
    // Tax on the review too (20 Dec 2026), so a wrong HSN or rate is caught before publishing, not on the first bill.
    { label: 'HSN code', value: String(productData.hsnCode ?? '').trim() || null },
    { label: 'GST', value: productData.taxSlabbed ? '5% up to ₹2,500 a piece, 18% above' : (productData.taxRateBps !== '' && productData.taxRateBps != null ? `${Number(productData.taxRateBps) / 100}%` : null) }
  ];
  // The kind's type (16 Dec 2026) beside the kind: "Border · Ganga-Jamuna".
  if (fabricHere && productData.selling?.kindType) facts[0] = { ...facts[0], value: `${facts[0].value} · ${productData.selling.kindType}` };
  const blank = [...facts.filter(f => !f.value && f.label !== 'HSN code' && f.label !== 'GST').map(f => f.label.toLowerCase()), ...(productData.description?.trim() ? [] : ['description'])];
  // More about it and the fabric details: only the ones filled in (all optional, so never in "Not added").
  const fdForm = productData.fabricDetails ?? {};
  const more = [
    { label: 'Occasion', value: (productData.occasions ?? []).join(', ') },
    { label: 'Saree type', value: productData.weave }, { label: 'Pattern', value: productData.pattern },
    { label: 'Border', value: productData.border }, { label: 'Blouse', value: productData.blouse },
    ...FABRIC_FIELDS.map(f => ({ label: f.label.replace(' (m)', ''), value: fdForm[f.key] != null && String(fdForm[f.key]).trim() !== '' ? `${fdForm[f.key]}${f.number ? ' m' : ''}` : null }))
  ].filter(f => f.value);
  facts.push(...more);
  const missing = checklist.filter(item => !item.done);
  const edit = (to, what) => <button type="button" className="pv-edit" onClick={() => navigate(to)} aria-label={`Edit ${what}`}>Edit</button>;

  const ready = canPublish ? (
    <p className="pv-ready"><CheckCircle size={18} aria-hidden="true" /> Ready to publish</p>
  ) : (
    <div className="pv-missing" role="status">
      <p>{missing.length} thing{missing.length === 1 ? '' : 's'} left to publish</p>
      <ul>
        {missing.map(item => (
          <li key={item.label}><span>{item.label}</span><button type="button" className="btn-secondary" onClick={() => navigate(item.to)} aria-label={`${item.label}: go there`}>Go</button></li>
        ))}
      </ul>
    </div>
  );
  const totals = totalUnits > 0 && (
    <dl className="pv-rows pv-totals">
      <div><dt>{measuredHere ? 'Stock' : 'Pieces'}</dt><dd>{measuredHere ? `${totalUnits} m` : totalUnits}</dd></div>
      <div><dt>Worth</dt><dd>{rupees(estimatedValue)}</dd></div>
      {estimatedCostValue > 0 && <div><dt>What it cost you</dt><dd>{rupees(estimatedCostValue)}</dd></div>}
      {estimatedCostValue > 0 && estimatedValue > estimatedCostValue && <div className="strong"><dt>Profit if it all sells</dt><dd>{rupees(estimatedValue - estimatedCostValue)}</dd></div>}
    </dl>
  );
  // Warnings are asked in a popup at the press (owner, 10 Dec 2026), not written into the page.
  const twin = !productData.id ? sameName[0] : null;
  const press = (publish) => (twin ? setAsk(publish ? 'publish' : 'draft') : handlePublish({ publish }));
  const publishButton = (
    <button type="button" className="btn-primary pv-go" onClick={() => press(true)} disabled={isPending || !canPublish}>
      {productData.id ? 'Update product' : 'Publish product'}
    </button>
  );
  // Parked now, published when it is ready: it only needs a name and a category.
  const draftButton = !productData.id && (
    <button type="button" className="btn-secondary pv-draft" onClick={() => press(false)} disabled={isPending || !canSaveDraft}
      title={!canSaveDraft ? 'Add a product name and category first' : 'Save without publishing. It is not sold until you publish it.'}>
      Save as draft
    </button>
  );
  const viewsLine = wantsViews && hasPhotos && <p className="pv-note"><Sparkles size={15} aria-hidden="true" /> <span>Catalog views on a model start when you publish</span></p>;
  const saving = isPending && <SavingSteps phase={phase} progress={photoProgress} wantsViews={wantsViews} editing={!!productData.id} />;

  /*
   * 10 Dec 2026, from the owner's mockup. Laid out for the room the page has (a container query, not the window):
   *   computer   photos | details | publish, which stays in view
   *   tablet     photos | details, with the publish bar pinned at the bottom
   *   phone      photos to swipe, details, and the same pinned bar
   * The photos are whole and as tall as a garment; stock is shown colour by colour; a blank field is named once instead of
   * a row of "N/A"; and when something is missing the page names it and takes you there.
   */
  return (
    <div className="animate-fade-in pv">
      <div className="pv-top">
        <button type="button" className="btn-secondary" onClick={() => navigate('/add/upload')} disabled={isPending}><ArrowLeft size={16} aria-hidden="true" /> Back</button>
        <div>
          <h1>{productData.id ? 'Check and update' : 'Check and publish'}</h1>
          <p>Nothing is saved until you press a button.</p>
        </div>
      </div>

      <div className="pv-wrap">
        <div className="pv-grid">
          <section className="pv-photos" aria-label="Photos">
            <PhotoViewer photos={previewPhotos} onOpen={setLightboxSrc} onAdd={() => navigate('/add/upload')} />
          </section>

          <section className="pv-details">
            <div>
              <p className="pv-cat">{categoryWord(productData.category) || 'No category yet'}</p>
              <div className="pv-name"><h2>{productData.title || 'No name yet'}</h2>{edit('/add/general', 'the name and details')}</div>
              <p className="pv-price">{high > 0 ? (low === high ? rupees(low) : `${rupees(low)} to ${rupees(high)}`) : 'No price yet'}{high > 0 && measuredHere ? <small> a metre</small> : null}</p>
              {cost > 0 && high > 0 && (
                <p className="pv-sub">You pay {rupees(cost)}{low === high && low > cost ? <>, so {rupees(low - cost)} profit on each{measuredHere ? ' metre' : ''}</> : null}</p>
              )}
            </div>

            <div className="pv-sec">
              <div className="pv-h"><h3>Stock</h3>{edit('/add/measurements', 'prices and stock')}</div>
              {productData.isService ? <p className="pv-sub">A service keeps no stock.</p> : productData.selectedColors.length === 0 ? <p className="pv-sub">No colours chosen yet.</p> : (
                <dl className="pv-rows">
                  {productData.selectedColors.map(code => {
                    const info = getColorInfo(code);
                    const sum = productData.selectedSizes.reduce((t, s) => t + typedQty(code, s), 0);
                    return (
                      <div key={code}>
                        <dt><span className="pv-dot" style={{ background: info.value }} aria-hidden="true" />{info.name}{oneSize && productData.selectedSizes[0] && !fabricHere ? <small>{productData.selectedSizes[0]}</small> : null}</dt>
                        <dd>{oneSize
                          ? (sum > 0 ? (measuredHere ? `${sum} ${unit}` : `${sum} piece${sum === 1 ? '' : 's'}`) : <span className="pv-sub">None yet</span>)
                          : <span className="pv-sizes">{productData.selectedSizes.map(s => <span key={s} className={typedQty(code, s) > 0 ? '' : 'none'}>{s} <b>{typedQty(code, s)}</b></span>)}</span>}</dd>
                      </div>
                    );
                  })}
                </dl>
              )}
              <div className="pv-narrow">{totals}</div>
              {totalUnits > 0 && (
                <div>
                  <p className="pv-sub">{applyToAllLocations ? 'This stock goes into every location.' : `This stock goes into ${currentLocation?.name || 'the store chosen at the top'}.`}</p>
                  {(locations?.length ?? 2) > 1 && (
                    <label className="pv-check">
                      <input type="checkbox" checked={applyToAllLocations} onChange={(e) => (e.target.checked ? setAsk('everywhere') : setApplyToAllLocations(false))} disabled={isPending} />
                      Put the same number in every location
                    </label>
                  )}
                </div>
              )}
            </div>

            <div className="pv-sec">
              <div className="pv-h"><h3>Details</h3>{edit('/add/general', 'the details')}</div>
              {facts.some(f => f.value) && <dl className="pv-rows">{facts.filter(f => f.value).map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>}
              {productData.description?.trim() && <p className="pv-desc">{productData.description}</p>}
              {blank.length > 0 && <p className="pv-sub">Not added: {blank.join(', ')}. You can leave these.</p>}
            </div>
            <div className="pv-narrow">{viewsLine}</div>
          </section>

          <aside className="pv-aside" aria-label="Publish">
            <div className="pv-card">
              {saving || <>{ready}{totals}{viewsLine}<div className="pv-btns">{publishButton}{draftButton}</div></>}
            </div>
          </aside>
        </div>

        <div className="pv-foot" aria-label="Publish">
          {saving || <>{ready}<div className="pv-btns">{draftButton}{publishButton}</div></>}
        </div>
      </div>

      <ConfirmModal
        isOpen={ask === 'publish' || ask === 'draft'}
        onClose={() => setAsk(null)}
        onConfirm={() => { const publish = ask === 'publish'; setAsk(null); handlePublish({ publish }); }}
        title="You already have this name"
        message={`"${twin?.title ?? ''}"${twin?.productCode ? ` (${twin.productCode})` : ''} is already in your products. This adds a second one. If it is a different product, cancel and change the name.`}
        confirmText={ask === 'draft' ? 'Save anyway' : 'Publish anyway'}
      />
      <ConfirmModal
        isOpen={ask === 'everywhere'}
        onClose={() => setAsk(null)}
        onConfirm={() => { setApplyToAllLocations(true); setAsk(null); }}
        title="Put this stock in every location?"
        message={`Each of your ${locations?.length ?? ''} locations gets ${totalUnits} ${measuredHere ? 'm' : totalUnits === 1 ? 'piece' : 'pieces'}. Your total becomes ${Math.round(totalUnits * (locations?.length ?? 1) * 100) / 100}${measuredHere ? ' m' : ''}.`}
        confirmText="Yes, every location"
      />
      <ImageLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </div>
  );
}

/**
 * While a product is being saved (27 Nov 2026): what is happening, step by step, in the box the owner pressed.
 * Replaces the checklist and both buttons, so nothing looks pressable while it works.
 */
function SavingSteps({ phase, progress, wantsViews, editing }) {
  const photosTotal = progress?.total ?? 0;
  const order = ['save', 'variants', 'photos', 'views'];
  const at = progress?.stage === 'views' ? 'views' : phase === 'photos' ? 'photos' : phase === 'variants' ? 'variants' : 'save';
  const state = (key) => (order.indexOf(key) < order.indexOf(at) ? 'done' : key === at ? 'now' : 'next');
  const steps = [
    { key: 'save', label: editing ? 'Saving your changes' : at === 'save' ? 'Saving the product' : 'Product saved' },
    ...(editing ? [] : [{ key: 'variants', label: at === 'save' || at === 'variants' ? 'Adding sizes and colours' : 'Sizes and colours added' }]),
    ...(photosTotal > 0 ? [{ key: 'photos', label: 'Saving photos', count: `${Math.min(progress.done + (state('photos') === 'now' ? 1 : 0), photosTotal)} of ${photosTotal}` }] : []),
    ...(wantsViews && photosTotal > 0 ? [{ key: 'views', label: 'Starting the catalog views' }] : [])
  ];
  const pct = photosTotal ? Math.round((Math.min(progress.done, photosTotal) / photosTotal) * 100) : 0;
  return (
    <div role="status" aria-live="polite">
      <p style={{ fontSize: '16px', fontWeight: 600, margin: 0 }}>{editing ? 'Saving your product' : 'Publishing your product'}</p>
      <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 18px' }}>Keep this page open until it&rsquo;s done.</p>
      <div style={{ display: 'grid', gap: '12px' }}>
        {steps.map(st => {
          const s = state(st.key);
          return (
            <div key={st.key}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', color: s === 'next' ? 'var(--text-secondary)' : 'var(--text-primary)' }}>
                {s === 'done' ? <CheckCircle size={18} color="var(--accent-gold)" />
                  : s === 'now' ? <Loader2 size={18} className="animate-spin" />
                  : <span style={{ width: 18, height: 18, borderRadius: '50%', border: '1.5px solid var(--border-light)', display: 'inline-block', flex: '0 0 18px' }} />}
                <span>{st.label}</span>
                {st.count && s !== 'next' ? <span style={{ marginLeft: 'auto', fontSize: '13px', color: 'var(--text-secondary)' }}>{st.count}</span> : null}
              </div>
              {st.key === 'photos' && s === 'now' ? (
                <div style={{ height: 6, background: 'var(--bg-input)', borderRadius: 3, margin: '8px 0 0 28px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(6, pct)}%`, height: 6, background: 'var(--accent-gold)', borderRadius: 3, transition: 'width .3s ease-out' }} />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {photosTotal > 0 ? (
        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '16px 0 0', paddingTop: '12px', borderTop: '1px solid var(--border-light)' }}>
          Big photos are made smaller first. On a slow connection this can take a minute.
        </p>
      ) : null}
    </div>
  );
}
