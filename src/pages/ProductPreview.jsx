import { resolveTryOnCategory } from '../lib/photoSets';
import { limitToast } from '../components/PhotoLimitWarning';
import React, { useState, useMemo, useEffect } from 'react';
import TickWarning from '../components/common/TickWarning';
import { useNavigate } from 'react-router-dom';
import { Image as ImageIcon, CheckCircle, Loader2, ArrowLeft, Eye } from 'lucide-react';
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
import { usePermission } from '../hooks/usePermission';
import { isMeasured, toBase, storedPrice, priceProblem } from '../lib/units';
import { whatOf } from '../components/products/WhatAreYouAdding';
import { useFabrics } from '../hooks/useFabrics';

const VIEW_ORDER = ['front', 'left', 'right'];

export default function ProductPreview() {
  const { productData, resetProductData } = useProduct();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { colors } = useCatalogData();
  const { can } = usePermission();
  // The page layout lives in index.css (.pp-grid): laid out for the room the page has, on every screen.
  const { currentLocation, locations } = useLocationContext();
  const [applyToAllLocations, setApplyToAllLocations] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  // Covers the WHOLE publish sequence, not just the create request. createMutation.isPending
  // flips back to false the moment the product POST resolves, but the flow then goes on to
  // create variants and upload every image -- around 20s in practice -- and during that
  // window the button went live again with the product already created. A second click
  // there produces a duplicate product.
  const [isSubmitting, setIsSubmitting] = useState(false);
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

  // Calculate totals
  const totalVariants = productData.selectedSizes.length * productData.selectedColors.length;
  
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
      const source = set?.sourceFiles;
      for (const f of [...(Array.isArray(source) ? source : Object.values(source || {})), ...(set?.extraFiles || [])]) {
        if (f instanceof File) uploads.push(f);
      }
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
    () => allPhotos.uploads.map(f => URL.createObjectURL(f)),
    [allPhotos]
  );

  // Object URLs hold their file in memory until revoked, and this page is reached repeatedly
  // via Back to Edit.
  useEffect(() => () => {
    uploadedFileUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } });
  }, [uploadedFileUrls]);

  // The shop's own photographs lead, the generated model shots follow -- the same order the
  // product itself will be saved in, so this screen is a preview rather than a different view.
  const previewImages = [...uploadedFileUrls, ...allPhotos.generated];

  // Single source of truth for both the checklist display and whether Publish is
  // actually clickable -- these used to drift apart (checklist showed complete while
  // the button stayed enabled regardless), letting an incomplete product reach the
  // backend and fail with a raw validation error the user had to dig out of DevTools.
  const checklist = [
    { label: 'Product Information', done: Boolean(productData.title?.trim()) && Boolean(productData.category) },
    ...(fabricHere ? [] : [{ label: 'Sizes Added', done: productData.selectedSizes.length > 0 }]),
    { label: 'Colors Added', done: productData.selectedColors.length > 0 },
    { label: 'Base Price Set', done: Number(productData.price) > 0 },
    { label: 'At Least 1 Photo', done: hasPhotos },
  ];
  const canPublish = checklist.every(item => item.done);

  const handlePublish = async ({ publish }) => {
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
            reorderLevel: 5,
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
        const source = set.sourceFiles;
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
           * Extra photographs carry no slot: they are whatever else the shop wanted to show.
           */
          uploads: [
            ...(Array.isArray(source)
              ? source.map(file => ({ file, slot: null }))
              : Object.entries(source || {}).map(([slot, file]) => ({ file, slot }))),
            ...(set.extraFiles || []).map(file => ({ file, slot: null }))
          ].filter(u => u.file instanceof File)
            /*
             * Each file once (13 Nov 2026). A photograph in a slot AND in the extras (or added twice) was
             * uploaded twice and showed twice in the shop -- Swathy Reddy's sarees. The slotted one is kept,
             * since it comes first. Same name, size and time taken = the same file.
             */
            .filter((u, i, all) => all.findIndex(o => o.file.name === u.file.name && o.file.size === u.file.size && o.file.lastModified === u.file.lastModified) === i),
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
      const asked = can('tryon:generate') ? photoPayload.colours.filter(c => c.wantViews && c.code) : [];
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
                  .map((a) => `${a.requested} -> ${a.used}`).slice(0, 3).join(', ');
                toast(`Renamed to keep SKUs unique: ${list}`, { duration: 8000, icon: 'ℹ️' });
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
    .some(v => v?.wantViews === true || (v?.wantViews === undefined && !!resolveTryOnCategory(productData.dressType)));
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

  const EyeOverlay = ({ src, alt }) => (
    <button
      onClick={(e) => { e.stopPropagation(); setLightboxSrc(src); }}
      title="View full size"
      style={{
        position: 'absolute', top: '8px', right: '8px',
        width: '28px', height: '28px', borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,0.6)', border: 'none', color: '#fff', cursor: 'pointer', zIndex: 1
      }}
    >
      <Eye size={14} />
    </button>
  );

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px', paddingTop: '32px' }}>
      <div>
        <button
          className="btn-secondary"
          style={{ display: 'flex', alignItems: 'center', gap: '8px', border: 'none', paddingLeft: 0 }}
          onClick={() => navigate('/add/upload')}
        >
          <ArrowLeft size={16} />
          BACK TO EDIT
        </button>
      </div>

      {/*
        Three columns that become three rows when there is no room for three columns.
        This was one unwrapping flex row with 48px gutters: on a 375px phone the
        1 : 2 : 1 split left roughly 62px, 124px and 62px, so the photo thumbnails
        rendered 25px wide, "Total Variants (Sizes x Colors)" broke across four lines and
        the publishing checklist -- the thing the page exists to get you through -- was a
        62px ribbon. Nothing overflowed; it was all on screen and none of it was legible.

        flex-basis rather than a media query so each column asks for the width it actually
        needs and drops to its own row when the screen cannot give it.
      */}
      {/*
        27 Nov 2026: laid out for the room the page really has (a container query on the page, not the window).
        The three wrapping columns needed ~1080px beside the menu; on a laptop they got ~960px, so the Publish box
        fell to the bottom-left under the photos. Now:
          wide     photos | details | publish (sticky)
          laptop   photos + details stacked | publish (sticky)
          phone    one column: photos, details, publish
      */}
      <div className="pp-wrap">
      <div className="pp-grid">
      {/* Photos */}
      <div className="pp-photos">
        <div className="glass-panel" style={{ position: 'relative', height: '500px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
          {previewImages && previewImages.length > 0 ? (
            <>
              <img src={previewImages[0]} alt="Main product" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <EyeOverlay src={previewImages[0]} alt="Main product" />
            </>
          ) : (
            <ImageIcon size={64} color="var(--border-focus)" />
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
          {/*
            Every photo, not the first three.
            slice(1, 4) capped this at one enlarged primary plus three thumbnails, so a
            product uploaded with six photographs previewed as four and said nothing about
            the other two. This is the screen whose whole job is to show what is about to be
            published, and it was quietly showing less than that. The grid already wraps, so
            the rest simply continue onto the next row.
          */}
          {(previewImages || []).slice(1).map((url, i) => (
            <div key={i} className="glass-panel" style={{ position: 'relative', aspectRatio: '3/4', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <img src={url} alt={`Thumbnail ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <EyeOverlay src={url} alt={`Thumbnail ${i + 1}`} />
            </div>
          ))}
          {(!previewImages || previewImages.length <= 1) && [1, 2, 3].map(i => (
            <div key={i} className="glass-panel" style={{ aspectRatio: '3/4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ImageIcon size={24} color="var(--border-focus)" />
            </div>
          ))}
        </div>
      </div>

      {/* Details */}
      <div className="pp-details">
        <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: '24px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)', letterSpacing: '0.1em' }}>
            {productData.category} &nbsp;•&nbsp; {productData.brand || 'No Brand'}
          </span>
          <h2 style={{ fontSize: '32px', marginTop: '8px' }}>
            {productData.title || 'Untitled Product'}
          </h2>
          <p style={{ marginTop: '16px', color: 'var(--text-secondary)' }}>
            {productData.description || 'No description provided.'}
          </p>
        </div>
        
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '20px 32px' }}>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>PRODUCT TYPE</span>
            <p style={{ marginTop: '8px', fontSize: '16px' }}>{fabricHere ? (kindLabel ?? 'Fabric or material') : measuredHere ? 'Unstitched' : (productData.productType || 'N/A')}</p>
          </div>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>MATERIAL</span>
            <p style={{ marginTop: '8px', fontSize: '16px' }}>{productData.fabric || 'N/A'}</p>
          </div>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>DESIGN TYPE</span>
            <p style={{ marginTop: '8px', fontSize: '16px' }}>{productData.craft || 'N/A'}</p>
          </div>
          {!fabricHere && <div>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>DRESS TYPE</span>
            <p style={{ marginTop: '8px', fontSize: '16px' }}>{productData.dressType || 'N/A'}</p>
          </div>}
        </div>
        
        <div>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>AVAILABLE SIZES</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
            {productData.selectedSizes.length > 0 ? productData.selectedSizes.map(size => (
              <div key={size} style={{ minWidth: '40px', height: '32px', padding: '0 10px', whiteSpace: 'nowrap', border: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
                {size}
              </div>
            )) : <span style={{ color: 'var(--text-secondary)' }}>None selected</span>}
          </div>
        </div>
        
        <div>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>AVAILABLE COLORS</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginTop: '12px' }}>
            {productData.selectedColors.length > 0 ? productData.selectedColors.map(code => {
              const info = getColorInfo(code);
              return (
                <div key={code} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-light)', borderRadius: '4px' }}>
                  <div style={{ width: '16px', height: '16px', backgroundColor: info.value, borderRadius: '50%', border: '1px solid var(--border-light)' }} />
                  <span style={{ fontSize: '14px' }}>{info.name}</span>
                </div>
              );
            }) : <span style={{ color: 'var(--text-secondary)' }}>None selected</span>}
          </div>
        </div>
        
        <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '24px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>BASE PRICE</span>
          <p style={{ fontSize: '32px', fontFamily: 'var(--font-sans)', marginTop: '8px' }}>
            ₹{parseFloat(productData.price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
        </div>
        
        <div className="glass-panel" style={{ padding: '32px', marginTop: '16px' }}>
          <h3 style={{ fontSize: '14px', letterSpacing: '0.1em', marginBottom: '24px' }}>INVENTORY SUMMARY</h3>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
            <span style={{ color: 'var(--text-secondary)' }}>{fabricHere || measuredHere ? 'Colours' : 'Total Variants (Sizes x Colors)'}</span>
            <span>{totalVariants}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: totalUnits > 0 ? '16px' : '24px' }}>
            <span style={{ color: 'var(--text-secondary)' }}>{measuredHere ? 'Total stock' : 'Total Units (Stock)'}</span>
            <span>{measuredHere ? `${totalUnits.toFixed(2)} m` : totalUnits}</span>
          </div>
          {totalUnits > 0 && (
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={applyToAllLocations}
                  onChange={(e) => setApplyToAllLocations(e.target.checked)}
                />
                {applyToAllLocations
                  ? 'Stock these units at every location'
                  : `Stock these units at ${currentLocation?.name || 'the selected location'} only`}
              </label>
              <TickWarning show={applyToAllLocations && (locations?.length ?? 2) > 1}>
                Each of your {locations?.length ? `${locations.length} locations` : 'locations'} gets these {totalUnits} units, so the total stock becomes {locations?.length ? totalUnits * locations.length : 'that many times more'}.
              </TickWarning>
            </div>
          )}
          <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--accent-gold)' }}>WORTH AT SELLING PRICE</span>
              <span style={{ fontSize: '20px' }}>
                ₹{estimatedValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
            {estimatedCostValue > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>What it cost you</span>
                <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                  ₹{estimatedCostValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            )}
            {estimatedCostValue > 0 && estimatedValue > estimatedCostValue && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Profit if it all sells</span>
                <span style={{ fontSize: '14px' }}>
                  ₹{(estimatedValue - estimatedCostValue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
      
      {/* Publish: status, checklist, the buttons -- and while saving, the steps */}
      <div className="pp-aside">
        <div className="glass-panel pp-box">
          {isPending ? <SavingSteps phase={phase} progress={photoProgress} wantsViews={wantsViews} editing={!!productData.id} /> : <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>STATUS</span>
            <span style={{ fontSize: '12px', backgroundColor: 'var(--bg-input)', padding: '4px 8px', borderRadius: '4px', border: '1px solid var(--border-light)' }}>DRAFT</span>
          </div>
          
          <div style={{
            padding: '16px', borderRadius: '4px', marginBottom: '24px',
            backgroundColor: canPublish ? 'rgba(34, 197, 94, 0.1)' : 'var(--bg-input)',
            border: `1px solid ${canPublish ? 'rgba(34, 197, 94, 0.3)' : 'var(--border-light)'}`
          }}>
            <span style={{ fontSize: '12px', fontWeight: '500', color: canPublish ? '#22c55e' : 'var(--text-secondary)' }}>
              {canPublish ? 'READY TO PUBLISH' : 'COMPLETE THE CHECKLIST BELOW'}
            </span>
          </div>

          <h4 style={{ fontSize: '12px', letterSpacing: '0.1em', color: 'var(--text-secondary)', marginBottom: '16px' }}>PUBLISHING CHECKLIST</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '32px' }}>
            {checklist.map((item, idx) => (
              <div key={idx} style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <CheckCircle size={16} color={item.done ? 'var(--accent-gold)' : 'var(--border-light)'} />
                <span style={{ fontSize: '14px', color: item.done ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{item.label}</span>
              </div>
            ))}
          </div>

          {/* Said here, where the saving happens, as well as under the name on step 1. */}
          {!isPending && sameName.length > 0 && (   /* not while saving: the product being saved is the one it would find */
            <div role="status" style={{ padding: '10px 12px', marginBottom: '16px', borderRadius: '4px', fontSize: '13px', lineHeight: 1.4, background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', color: 'var(--text-primary)' }}>
              You already have a product called "{sameName[0].title}"{sameName[0].productCode ? ` (${sameName[0].productCode})` : ''}. Saving adds a second one. Go back and change the name if it is not a different product.
            </div>
          )}

          <button
            className="btn-primary"
            style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
            onClick={() => handlePublish({ publish: true })}
            disabled={isPending || !canPublish}
            title={!canPublish ? 'Complete the checklist above to publish' : undefined}
          >
            {productData.id ? 'UPDATE PRODUCT' : 'PUBLISH PRODUCT'}
          </button>

          {/* Publishing was previously the only way out of this screen, so a product that
              wasn't ready yet had to be either forced live or abandoned. Every inventory
              tool of this kind (Shopify, Zoho, Katana) pairs the two: park it as a draft
              now, publish when it's actually ready. Draft is also what the catalog already
              models -- ProductStatus.DRAFT exists and is excluded from Active Products. */}
          {!productData.id && (
            <button
              className="btn-secondary"
              style={{ width: '100%', marginTop: '12px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
              onClick={() => handlePublish({ publish: false })}
              disabled={isPending || !canSaveDraft}
              title={!canSaveDraft ? 'Add a product name and category first' : 'Save without publishing — it stays out of your active catalogue'}
            >
              SAVE AS DRAFT
            </button>
          )}
          
          <p style={{ textAlign: 'center', fontSize: '10px', color: 'var(--text-muted)', marginTop: '16px' }}>
            NOTHING IS SAVED UNTIL YOU PRESS A BUTTON ABOVE
          </p>
          </>}
        </div>
      </div>
      </div>
      </div>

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
    { key: 'save', label: editing ? 'Saving your changes' : 'Product saved' },
    ...(editing ? [] : [{ key: 'variants', label: 'Sizes and colours added' }]),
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
