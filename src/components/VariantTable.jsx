import { gstPriceTrap } from './products/GstHelp';
import React, { useState, useRef, useEffect } from 'react';
import TickWarning from './common/TickWarning';
import { isMeasured, formatQty, pricePerUnit, storedPrice, priceProblem } from '../lib/units';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Plus, Trash2, Loader2, AlertCircle, Download, AlertTriangle, X, Copy, CheckCircle2, Printer, Info, Settings, Check, Truck, ImageOff, MapPinned } from 'lucide-react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { hasPartPaise, PAISA_MESSAGE } from '../utils/money';
import Barcode from 'react-barcode';
import { pdf } from '@react-pdf/renderer';
import { LabelDocument } from './LabelDocument';
import { useBranding } from '../hooks/useBranding';
import { LocationSettingsModal } from './LocationSettingsModal';
import { useVariants, useBulkCreateVariants, useDeleteVariant, useUpdateVariant } from '../hooks/useVariants';
import { useCatalogData } from '../hooks/useCatalogConfig';
import { useLocationContext } from '../contexts/LocationContext';
import { useVisibleRowWidth } from '../hooks/useVisibleRowWidth';
import { isLowStock } from '../utils/lowStock';
import { ProductLowStock } from './products/LowStock';
import { shadesOf, shadeCodeFor } from '../utils/colorOptions';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import VariantSuppliersPanel from './VariantSuppliersPanel';
import { buildVariantSku } from '../utils/skuUtils';
import { useSuppliers } from '../hooks/useSuppliers';
import { useProductShopify } from '../hooks/useShopify';
import PageLoader from './PageLoader';
import Select from './common/Select';
import { useExportWarning } from '../hooks/useExportWarning';
import { formatINR, formatINRExact } from '../utils/formatUtils';

/**
 * Sub-text under a money box, holding its line whether or not there is anything to say.
 *
 * Table cells centre what is in them. A cell with a note is taller than one without, so the
 * boxes in a row sat at different heights depending on which notes applied -- the cost box
 * high because it explains itself, the price box low because it usually does not.
 */
const CellNote = ({ children, color }) => (
  <span style={{
    fontSize: '10px', lineHeight: '14px', minHeight: '14px', display: 'block',
    color: color || 'var(--text-muted)'
  }}>
    {children || '\u00a0'}
  </span>
);

/** Stock breakdown columns: location, on hand, held, free. */
const GRID = '1fr 64px 52px 52px';
const HEAD = { fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 };
const HELD_COLOUR = 'var(--accent-warning, #b45309)';
/** Where an order came from, as a shop says it. */
const sourceLabel = (source) => ({ SHOPIFY: 'Shopify', POS: 'Till', ONLINE_SHOP: 'Online shop', ONLINE: 'Online', MANUAL: 'Added here' }[source]
  ?? String(source).charAt(0) + String(source).slice(1).toLowerCase().replace(/_/g, ' '));

/** The one size a saree comes in, spelled as the wizard spells it. */
const FREE_SIZE = 'Free Size';

export default function VariantTable({ productId, productName, productCode, productCategory, productDressType, productBasePrice, highlightVariantId, productSoldBy = 'PIECE', priceFromBoutique = false, stitchedGst = false }) {
  const [askExport, exportWarning] = useExportWarning();
  // Shopify is named only to a shop with a Shopify store connected (owner, 10 Dec 2026).
  const onShopify = !!useProductShopify(productId).data;
  // Cloth by the metre (PLAN-fabrics.md): prices are stored per cm and shown/typed per metre; stock is cm, shown in m.
  const measured = isMeasured(productSoldBy);
  const shownMoney = (stored) => (measured ? pricePerUnit(stored, productSoldBy) : Number(stored));
  // Stamped into the barcode-label PDF metadata; must be the real tenant.
  const { clientId } = useAuth();
  const { data, isLoading, isError } = useVariants(productId);
  const deleteMutation = useDeleteVariant(productId);
  const bulkCreateMutation = useBulkCreateVariants(productId);
  const updateVariantMutation = useUpdateVariant(productId);
  const { currentLocation } = useLocationContext();
  const { data: branding } = useBranding();
  // What was paid, and the profit worked out from it, are only for people who may see cost. The
  // server no longer sends the numbers to anyone else -- without this the columns would still be
  // drawn, showing an empty cost box to type into and "No cost data yet" as everyone's margin.
  const { can } = usePermission();
  const showCost = can('cost:view');
  // A boutique item is changed here too since 27 Nov 2026; the boutique app is told (priceFromBoutique only shows a note).
  const canEditPrice = can('product:update');
  const canEditCost = can('product:update') && can('cost:manage');
  // Lets the expanded supplier row size itself to the part of the table you can see.
  const scrollRef = useVisibleRowWidth();
  // Only read while the generator is open; the list is small and cached by the hook.
  const { data: suppliers = [] } = useSuppliers();

  // Scroll the scanned variant into view once the table has rendered it.
  const scannedRowRef = useRef(null);
  useEffect(() => {
    if (highlightVariantId && scannedRowRef.current) {
      scannedRowRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [highlightVariantId, data]);

  const [priceDrafts, setPriceDrafts] = useState({}); // { [variantId]: string } -- unconfirmed edits only
  const [costDrafts, setCostDrafts] = useState({}); // same, for the cost column
  const [profitInputs, setProfitInputs] = useState({}); // markup % -- a calculator, never stored
  const [showGenerator, setShowGenerator] = useState(false);
  const [selectedSizes, setSelectedSizes] = useState([]);
  const [selectedColors, setSelectedColors] = useState([]); // [{code, name, value}]
  const [activeShadeColor, setActiveShadeColor] = useState(null); // base color whose shades are open
  const [units, setUnits] = useState({}); // { colorCode: { size: qty } }
  const [applyToAllLocations, setApplyToAllLocations] = useState(false);
  // What these pieces COST. The Add Product wizard has always asked for this and sends it so
  // the opening stock is valued; this panel never did, so every variant added after publish
  // entered at zero and the first purchase order averaged against a cost that was never true.
  // 229 of the 273 variants in the live catalogue have no cost for exactly this reason.
  const [genCostPrice, setGenCostPrice] = useState('');
  // Per-variant selling price, keyed the same way as `units`. Empty means "use the product's
  // base price", which is how the backend resolves it and what a shop with one price wants.
  const [genPrices, setGenPrices] = useState({}); // { colorCode: { size: price } }
  const [genPerVariantPricing, setGenPerVariantPricing] = useState(false);
  // Who these are bought from. The wizard sends a supplier when creating a product; without
  // it here, anything added later arrives unsourced -- only 71 of 273 variants are linked.
  const [genSupplierId, setGenSupplierId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null); // { id, sku }
  const [selectedVariants, setSelectedVariants] = useState([]); // array of variant ids
  const [isPrinting, setIsPrinting] = useState(false);
  const [stockBreakdownVariant, setStockBreakdownVariant] = useState(null);
  // Which row has its supplier list open. One at a time: these each fetch, and several open
  // at once is a burst of requests for something nobody reads side by side.
  const [suppliersOpenFor, setSuppliersOpenFor] = useState(null); // stores the variant object
  const [locationSettingsVariant, setLocationSettingsVariant] = useState(null); // stores the variant object

  const { sizes: allSizes, sizesFor, colors: COLORS_PALETTE } = useCatalogData();
  // The sizes this kind of garment actually comes in. The flat list is every category's sizes run
  // together, so a women's kurti offered men's 3XL and a baby's 0-6M -- and "M" three times over,
  // which React also complained about because the buttons shared a key.
  const SIZES = React.useMemo(() => {
    const forCategory = productCategory ? sizesFor(productCategory) : allSizes;
    return [...new Set((forCategory ?? []).filter(Boolean))];
  }, [productCategory, sizesFor, allSizes]);

  const [copiedId, setCopiedId] = useState(null);

  const handleCopy = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const variants = data?.data || [];

  /*
   * Sarees come in one size. The wizard has always forced Free Size for them (Measurements.jsx);
   * this generator did not, and offered a saree XS to XXL (26 Oct). Also one-size: a product whose
   * variants are all Free Size already, whatever its dress type says -- adding a new colour to it
   * must not invent sizes it has never had.
   */
  const oneSize = String(productDressType ?? '').trim().toLowerCase() === 'saree'
    || (variants.length > 0 && variants.every(v => String(v.size ?? '').trim().toLowerCase() === FREE_SIZE.toLowerCase()));
  const sizesOffered = oneSize ? [FREE_SIZE] : SIZES;

  const toggleSize = (size) => {
    setSelectedSizes(prev => prev.includes(size) ? prev.filter(s => s !== size) : [...prev, size]);
  };

  const toggleColor = (color) => {
    setSelectedColors(prev => prev.some(c => c.code === color.code) ? prev.filter(c => c.code !== color.code) : [...prev, color]);
  };

  const toggleShade = (shade, baseColor) => {
    // Every shade of a colour used to get the identical label "<Colour> Shade", then a
    // positional number ("Red Shade 8") once that proved indistinguishable. Neither is a name
    // a supplier can read off a purchase order, and the number moves if the palette is
    // reordered. The shade carries its own name now -- see utils/colorOptions.
    toggleColor({
      code: shadeCodeFor(baseColor, shade.hex),
      name: shade.name,
      value: shade.hex
    });
  };

  const resetGenerator = () => {
    setSelectedSizes([]);
    setSelectedColors([]);
    setUnits({});
    setActiveShadeColor(null);
    setApplyToAllLocations(false);
    // The new fields belong here too. A cost or a supplier left behind from the last batch
    // would be applied silently to the next one -- the kind of wrong number nobody looks for
    // because they never typed it.
    setGenCostPrice('');
    setGenPrices({});
    setGenPerVariantPricing(false);
    setGenSupplierId('');
  };

  const handleUnitChange = (colorCode, size, value) => {
    if (value !== '' && !/^[0-9]*$/.test(value)) return;
    setUnits(prev => ({ ...prev, [colorCode]: { ...(prev[colorCode] || {}), [size]: value } }));
  };

  /** Size+colour pairs this product already has, so the generator cannot make them twice. */
  const existingPairs = React.useMemo(
    () => new Set((data?.data ?? []).map(v => `${(v.size ?? '').toLowerCase()}|${(v.colorName ?? '').toLowerCase()}`)),
    [data]
  );

  /** How many of the ticked boxes are genuinely new. */
  const newCombinations = selectedColors.reduce((n, color) => n + selectedSizes.filter(size =>
    !existingPairs.has(`${String(size).toLowerCase()}|${String(color.name).toLowerCase()}`)).length, 0);

  const handleGenerate = () => {
    if (selectedSizes.length === 0 || selectedColors.length === 0) return;

    // Without the product's real code there is no correct SKU to build, and inventing one is
    // what put twenty-four mismatched variants in the catalogue. Refuse rather than guess.
    if (!productCode) {
      toast.error('Cannot add variants: this product has no product code. Reload the page and try again.');
      return;
    }

    const cost = Number(genCostPrice || 0);

    const payload = [];
    let alreadyThere = 0;
    selectedColors.forEach(color => {
      selectedSizes.forEach(size => {
        // This product already comes in that size and colour. Making it again left two rows with
        // the same size and colour, different SKUs, and the stock split between them.
        if (existingPairs.has(`${String(size).toLowerCase()}|${String(color.name).toLowerCase()}`)) { alreadyThere += 1; return; }
        const quantity = parseInt(units[color.code]?.[size] || '0', 10) || 0;
        const perVariant = genPerVariantPricing
          ? Number(genPrices[color.code]?.[size] || 0)
          : 0;
        payload.push({
          // Same rule as the Add Product wizard, from one shared place so the two cannot
          // drift again: PRD-000054-BLA-XS, never SE-<random>-BLA-Free Size.
          sku: buildVariantSku(productCode, color.name, size),
          size: size,
          colorName: color.name,
          hexCode: color.value,
          quantity,
          // Omitted rather than sent as 0: an unset selling price means "use the product's
          // base price", which is how the backend resolves it. Sending 0 would mean free.
          ...(perVariant > 0 ? { sellingPrice: perVariant } : {}),
          // Sent so the opening stock is VALUED. This is the field whose absence priced a
          // 4,999 saree at 98 rupees on the first purchase order.
          ...(cost > 0 ? { costPrice: cost } : {})
        });
      });
    });

    if (payload.length === 0) {
      toast.error(alreadyThere === 1
        ? 'That size and colour is already on this product.'
        : 'Every one of those sizes and colours is already on this product.');
      return;
    }
    if (alreadyThere > 0) toast(`${alreadyThere} of those are already on this product, so they are left alone.`, { icon: 'ℹ️' });

    bulkCreateMutation.mutate(
      { variants: payload, applyToAllLocations, supplierId: genSupplierId || undefined },
      {
        onSuccess: () => {
          setShowGenerator(false);
          resetGenerator();
        }
      }
    );
  };

  const getStatus = (v) => {
    const qty = v.totalQuantity !== undefined ? v.totalQuantity : v.quantity;
    if (qty === 0) return { label: 'Out of Stock', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.1)' };
    // Shared rule, not a local comparison -- see utils/lowStock.
    if (isLowStock(qty, v.reorderLevel, v.mostStock)) return { label: 'Low Stock', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)' };
    return { label: 'In Stock', color: '#10b981', bg: 'rgba(16, 185, 129, 0.1)' };
  };

  // Margin is Selling Price vs Average Cost (the live weighted-average from actual
  // purchase receipts), not Cost Price -- Average Cost reflects what stock on hand
  // really cost, Cost Price is just a manually-typed reference figure. A variant with
  // no purchase history yet has averageCost = 0, which would show a fake 100% margin,
  // so that case is reported separately as "no cost data" instead.
  // Previews against the unconfirmed draft price when one is being typed, so the merchant
  // sees what a price WOULD do to their margin before committing it.
  // What the CURRENTLY SELECTED location does with this variant. The rest of this page
  // (stock figures, the location switcher in the top nav) is already location-scoped, but
  // the price columns were not: they showed the global sellingPrice and computed margin
  // against it, even when the selected location charges something else or doesn't sell the
  // item at all. Orders and barcode labels both honour the override, so the pricing screen
  // was the only surface still quoting a number the shop doesn't actually charge.
  const locationSettingFor = (v) => {
    const list = v.locationSettings || v.locationProfiles || [];
    return currentLocation?.id ? list.find(s => s.locationId === currentLocation.id) : undefined;
  };

  const locationPriceOf = (v) => {
    const setting = locationSettingFor(v);
    const override = setting?.priceOverride;
    return override === null || override === undefined || override === '' ? null : Number(override);
  };

  // Price this variant actually sells for at the selected location, mirroring the backend's
  // resolveVariantForLocation precedence: override -> variant sellingPrice.
  const effectivePriceOf = (v) => {
    const draft = priceDrafts[v.id];
    if (draft !== undefined) return Number(draft); // previewing an unconfirmed edit
    const override = locationPriceOf(v);
    if (override !== null) return override;
    if (v.sellingPrice) return Number(v.sellingPrice);
    // The product's own price is the last step of the backend's resolveVariantForLocation,
    // and it was missing here. That matters more than it sounds: adding a product asks for
    // one Base Price and never for a per-variant price, so 282 of 344 variants on this
    // platform are priced only at the product level. Without this line every one of them
    // reported "Set a price" and had no margin -- the margin feature was switched off for
    // most of the catalogue while the shop was selling perfectly well.
    return productBasePrice ? Number(productBasePrice) : null;
  };

  // What a markup is calculated against: the item's You pay when it is set, and the average
  // cost of the stock received only when it is not. Which one was used is shown in the UI so a
  // price is never derived from a number the merchant can't see.
  //
  // It used to be the other way round. The guide promises "what you paid plus 40%", and a
  // merchant who typed You pay 900 and 40% got 1177.40 -- 841 (an older delivery's average)
  // plus 40% -- with the 900 they had just typed sitting beside it.
  const effectiveCostOf = (v) => {
    const manual = v.costPrice ? Number(v.costPrice) : 0;
    if (manual > 0) return { value: manual, source: 'what you pay' };
    const avg = Number(v.averageCost || 0);
    if (avg > 0) return { value: avg, source: 'average cost of stock received' };
    return { value: 0, source: null };
  };

  const getMarginInfo = (v) => {
    const effectivePrice = effectivePriceOf(v);
    const sellingPrice = Number.isFinite(effectivePrice) && effectivePrice > 0 ? effectivePrice : null;
    // The same cost the profit-% box calculates from. It used to read averageCost alone, so a
    // variant with a hand-typed cost could have its price DERIVED from that cost by the box on
    // the left while the column on the right said "No cost data yet" about the very same row --
    // and the CSV export wrote both, a cost and "no cost data", side by side.
    const cost = effectiveCostOf(v).value;
    if (!sellingPrice) return { label: 'Set a price', color: 'var(--text-muted)', pct: null };
    if (cost <= 0) return { label: 'No cost data yet', color: 'var(--text-muted)', pct: null };

    const pct = ((sellingPrice - cost) / sellingPrice) * 100;
    // Below zero is not a thin margin, it is a loss on every piece sold, and it read as the
    // same red as 14%. A shop selling a 45,000 saree for 45,666 needs to be told, not tinted.
    if (pct < 0) return { label: `Loss ${Math.abs(pct).toFixed(1)}%`, color: '#ef4444', pct };
    const color = pct >= 30 ? '#10b981' : pct >= 15 ? '#f59e0b' : '#ef4444';
    return { label: `${pct.toFixed(1)}%`, color, pct };
  };

  // The markup this row ALREADY carries, shown as the box's placeholder.
  //
  // "Add profit" is a calculator, not a stored field, so the box is empty until somebody
  // types in it -- but an empty box next to a filled cost and a filled price looks like
  // missing data, not like an idle calculator. A row bought at 1800 and sold at 3600 now
  // shows a greyed-out 100, which is the answer to the question the merchant is actually
  // asking: how much am I adding? Typing still overwrites it; nothing is saved from it.
  //
  // Markup on cost, deliberately -- the same basis applyProfitPercent uses below, so typing
  // back the number shown reproduces the price that is already there. The margin-on-price
  // view of the same row is the "your share %" column.
  const currentMarkupOf = (v) => {
    const cost = effectiveCostOf(v).value;
    const price = effectivePriceOf(v);
    if (cost <= 0 || !Number.isFinite(price) || price <= 0) return '';
    const pct = ((price - cost) / cost) * 100;
    if (!Number.isFinite(pct)) return '';
    return pct % 1 === 0 ? String(pct) : pct.toFixed(1);
  };

  // Type a profit % -> fills the selling price as cost + that % OF COST (markup), the way
  // a shop owner means "I buy at 350, I add 40%, I sell at 490". Note this is markup, not
  // accounting margin: the same 40% expressed as margin-on-price would be ₹583, which is
  // why the resulting true margin is always displayed next to it.
  const applyProfitPercent = (variant, rawPct) => {
    setProfitInputs(prev => ({ ...prev, [variant.id]: rawPct }));
    const pct = Number(rawPct);
    const cost = effectiveCostOf(variant).value;
    if (rawPct === '' || !Number.isFinite(pct) || pct < 0 || cost <= 0) return;
    // Rounded to the paisa here, so the worked-out price is one the server will take.
    const price = Math.round(cost * (1 + pct / 100) * 100) / 100;
    setPriceDrafts(prev => ({ ...prev, [variant.id]: price.toFixed(2) }));
  };

  // A price is money -- it must never change from a stray click, a scroll over the field,
  // or tabbing away. So edits stay local until explicitly confirmed (Enter, or the tick
  // button); Escape or clicking away discards them. `priceDrafts` holds only the rows
  // currently being edited, keyed by variant id.
  const savedPriceOf = (variant) => (variant.sellingPrice ? String(shownMoney(variant.sellingPrice)) : '');

  const savedCostOf = (variant) => (variant.costPrice ? String(shownMoney(variant.costPrice)) : '');

  const isCostDirty = (variant) =>
    costDrafts[variant.id] !== undefined && costDrafts[variant.id] !== savedCostOf(variant);

  const discardCostDraft = (variantId) => {
    setCostDrafts(prev => {
      const next = { ...prev };
      delete next[variantId];
      return next;
    });
  };

  const commitCostPrice = (variant) => {
    const draft = costDrafts[variant.id];
    if (draft === undefined) return;
    const value = draft.trim();

    if (value === savedCostOf(variant)) { discardCostDraft(variant.id); return; }
    if (value === '') {
      updateVariantMutation.mutate({ id: variant.id, data: { costPrice: null } });
      discardCostDraft(variant.id);
      return;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error('What you pay has to be more than zero. Leave it empty if you do not know it.');
      discardCostDraft(variant.id);
      return;
    }
    if (parsed > 99999999.99) {
      toast.error('That price is too large. The most a piece can cost is ₹9,99,99,999.');
      discardCostDraft(variant.id);
      return;
    }
    // Kept in the box: the person can take the extra digit off rather than type it all again.
    if (hasPartPaise(value)) { toast.error(PAISA_MESSAGE); return; }
    if (measured && priceProblem(value, productSoldBy)) { toast.error(priceProblem(value, productSoldBy)); return; }
    updateVariantMutation.mutate({ id: variant.id, data: { costPrice: measured ? storedPrice(value, productSoldBy) : parsed } });
    discardCostDraft(variant.id);
  };

  const isPriceDirty = (variant) =>
    priceDrafts[variant.id] !== undefined && priceDrafts[variant.id] !== savedPriceOf(variant);

  const discardPriceDraft = (variantId) => {
    setPriceDrafts(prev => {
      const next = { ...prev };
      delete next[variantId];
      return next;
    });
  };

  const commitSellingPrice = (variant) => {
    const draft = priceDrafts[variant.id];
    if (draft === undefined) return;
    const value = draft.trim();

    if (value === savedPriceOf(variant)) {
      discardPriceDraft(variant.id);
      return;
    }

    if (value === '') {
      // Clearing is a real, supported action -- it removes this variant's price override
      // so the product's base price applies again.
      updateVariantMutation.mutate({ id: variant.id, data: { sellingPrice: null } });
      discardPriceDraft(variant.id);
      return;
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error('A selling price has to be more than zero. Leave it empty to use the product price.');
      discardPriceDraft(variant.id);
      return;
    }
    if (parsed > 99999999.99) {
      toast.error('That price is too large. The most a piece can cost is ₹9,99,99,999.');
      discardPriceDraft(variant.id);
      return;
    }
    // 1499.999 used to be saved as 1500, with a success toast. Kept in the box to correct.
    if (hasPartPaise(value)) { toast.error(PAISA_MESSAGE); return; }
    if (measured && priceProblem(value, productSoldBy)) { toast.error(priceProblem(value, productSoldBy)); return; }
    updateVariantMutation.mutate({ id: variant.id, data: { sellingPrice: measured ? storedPrice(value, productSoldBy) : parsed } });
    discardPriceDraft(variant.id);
  };

  const handleExport = () => {
    import('../utils/csvUtils').then(({ exportToCSV }) => {
      const exportData = variants.map(v => ({
        SKU: v.sku,
        Size: v.size || '-',
        Color: v.colorName || '-',
        Quantity: v.totalQuantity !== undefined ? v.totalQuantity : v.quantity,
        ReorderLevel: v.reorderLevel,
        ...(showCost ? { Cost: effectiveCostOf(v).value || '' } : {}),
        SellingPrice: v.sellingPrice ?? '',
        // `v.priceOverride` never existed on a variant -- overrides live on the location
        // profile -- so this column exported blank for every row, every time.
        LocationPriceOverride: locationPriceOf(v) ?? '',
        LocationName: currentLocation?.name || '',
        ...(showCost ? { Margin: getMarginInfo(v).label } : {}),
        Status: getStatus(v).label
      }));
      exportToCSV(exportData, `Variants_${productId}`);
    });
  };

  const toggleVariantSelection = (id) => {
    setSelectedVariants(prev => prev.includes(id) ? prev.filter(vId => vId !== id) : [...prev, id]);
  };

  const toggleAllVariants = () => {
    if (selectedVariants.length === variants.length) {
      setSelectedVariants([]);
    } else {
      setSelectedVariants(variants.map(v => v.id));
    }
  };

  /**
   * The shop's logo as a data url, or null if anything at all went wrong.
   *
   * Fetched HERE rather than handed to react-pdf as a URL, because react-pdf loads a remote image
   * during the render and a failure rejects the whole document. A logo that is offline, blocked
   * by CORS or deleted from storage would stop a shop printing labels -- and a shop that cannot
   * ticket its stock cannot put it on the shelf. Every failure path returns null, so the worst
   * outcome is a label without a logo.
   */
  const logoForPrint = async () => {
    const url = branding?.logoUrl;
    if (!url) return null;
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob.type.startsWith('image/')) return null;

      /*
       * Re-encoded through a canvas, not handed over as fetched, and the reason is a real logo.
       *
       * react-pdf renders JPEG and PNG only. A shop's logo in this storage came back as
       * Content-Type image/png with a filename ending .png, and its bytes began "RIFF....WEBP" --
       * a WebP wearing a PNG's name. react-pdf dropped it without a word and the label printed
       * with an empty space where the mark should be, which is the worst way to fail: it looks
       * like the feature was never built.
       *
       * Checking the type cannot catch that, because the server is the thing that is wrong. The
       * browser decodes whatever it actually is -- webp, avif, svg, png -- and the canvas hands
       * back a PNG, which react-pdf understands by definition.
       */
      const bitmapUrl = URL.createObjectURL(blob);
      try {
        const img = new window.Image();
        const loaded = await new Promise((resolve) => {
          img.onload = () => resolve(true);
          img.onerror = () => resolve(false);
          img.src = bitmapUrl;
        });
        if (!loaded || !img.naturalWidth) return null;

        // Capped: a label logo is 9pt tall, and a 2000px original would put a megabyte of
        // needless image into every PDF a shop prints.
        const scale = Math.min(1, 320 / img.naturalWidth);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/png');
      } finally {
        URL.revokeObjectURL(bitmapUrl);
      }
    } catch {
      return null;
    }
  };

  const handlePrintLabels = async (variantsToPrint) => {
    /*
     * A label with no barcode is a blank sticker.
     *
     * The whole purpose of this label is the thing a scanner reads. Without a barcode it prints
     * the name, the price, the SKU and then an empty rectangle -- a sticker somebody has to peel
     * off and throw away, and which looks like the printer failed rather than like the data is
     * missing. Barcodes are generated whenever a variant is created, so this only reaches
     * variants that predate that; saying which ones is more useful than printing them blank.
     */
    const printable = variantsToPrint.filter(v => v.barcode);
    const skipped = variantsToPrint.filter(v => !v.barcode);

    if (printable.length === 0) {
      toast.error(variantsToPrint.length === 1
        ? 'That variant has no barcode yet, so there is nothing to scan on a label.'
        : 'None of these variants have a barcode yet, so there is nothing to scan on a label.');
      return;
    }
    if (skipped.length > 0) {
      toast(`${skipped.length} left out for having no barcode: ${skipped.map(v => v.sku || v.variantCode).join(', ')}`);
    }

    setIsPrinting(true);
    try {
      const logoDataUrl = await logoForPrint();
      const blob = await pdf(
        <LabelDocument
          variants={printable}
          productName={productName}
          clientId={clientId}
          logoDataUrl={logoDataUrl}
          // Labels are physically applied at a location, so they must carry that
          // location's price when it overrides the variant's own.
          locationId={currentLocation?.id}
        />
      ).toBlob();
      const url = URL.createObjectURL(blob);
      
      // Create a temporary link to download the PDF
      const a = document.createElement('a');
      a.href = url;
      a.download = `Labels_${productName || 'Variants'}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Failed to generate labels", error);
      // Previously the whole failure was swallowed: the button just stopped spinning and
      // no file appeared, with nothing telling the user why.
      toast.error(error?.message || 'Could not generate the labels.');
    } finally {
      setIsPrinting(false);
    }
  };

  if (isLoading) return <PageLoader text="LOADING VARIANTS..." />;

  return (
    <>
    <div className="glass-panel" style={{ padding: '32px', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflowY: 'auto' }}>
      <div className="mobile-col" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexShrink: 0, gap: '16px' }}>
        <div>
          <h3 style={{ margin: 0 }}>Product Variants</h3>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>Manage sizes, colors, and stock levels.</p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button
            className="btn-secondary"
            onClick={() => askExport({ what: `the colours of ${productName || 'this product'}`, count: variants.length, holds: showCost ? 'stock, selling prices, costs and margins' : 'stock and selling prices' }, handleExport)}
            disabled={!variants.length || showGenerator}
            title={showGenerator ? 'Finish or cancel generating variants first' : undefined}
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <Download size={16} />
            Export
          </button>
          {exportWarning}

          {selectedVariants.length > 0 ? (
            <button
              className="btn-secondary"
              onClick={() => handlePrintLabels(variants.filter(v => selectedVariants.includes(v.id)))}
              disabled={isPrinting || showGenerator}
              title={showGenerator ? 'Finish or cancel generating variants first' : undefined}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)', borderColor: 'var(--text-primary)' }}
            >
              {isPrinting ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />}
              Print Labels ({selectedVariants.length})
            </button>
          ) : (
            <button
              className="btn-secondary"
              onClick={() => handlePrintLabels(variants)}
              disabled={isPrinting || variants.length === 0 || showGenerator}
              title={showGenerator ? 'Finish or cancel generating variants first' : undefined}
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              {isPrinting ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />}
              Print All Labels
            </button>
          )}

          {/* Without this button the generator, and its Confirm, never open. */}
          {can('product:create') && (
          <button
            className="btn-primary"
            onClick={() => {
              if (showGenerator) resetGenerator();
              // One-size products start with their one size already chosen: only colours to pick.
              else if (oneSize) setSelectedSizes([FREE_SIZE]);
              setShowGenerator(!showGenerator);
            }}
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            {showGenerator ? <X size={16} /> : <Plus size={16} />}
            {showGenerator ? 'Cancel' : 'Generate Variants'}
          </button>
          )}
        </div>
      </div>
      {!showGenerator && variants.length > 0 && <ProductLowStock productId={productId} soldBy={productSoldBy} variants={variants} />}

      {showGenerator && (
        <div style={{ padding: '28px', background: 'var(--bg-input)', borderRadius: '12px', marginBottom: '32px', border: '1px solid var(--accent-gold)', borderLeft: '4px solid var(--accent-gold)', flexShrink: 0 }}>
          <h4 style={{ marginBottom: '20px' }}>Generate Variant Combinations</h4>

          <div className="mobile-col" style={{ display: 'flex', gap: '48px', marginBottom: '20px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: '11px', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: '10px', textTransform: 'uppercase' }}>1. Select Sizes</p>
              {oneSize && (
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '-4px 0 10px' }}>
                  {String(productDressType ?? '').trim().toLowerCase() === 'saree'
                    ? 'Sarees come in one size. Pick the colours to add.'
                    : 'This product comes in one size. Pick the colours to add.'}
                </p>
              )}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {/* Keyed by position too: a shop's catalogue can hold the same size or shade twice
                    (added by hand under two names), and a repeated key made React warn and
                    could toggle the wrong button. */}
                {sizesOffered.map((size, i) => (
                  <button
                    key={`${size}-${i}`}
                    onClick={() => toggleSize(size)}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '4px',
                      background: selectedSizes.includes(size) ? 'var(--text-primary)' : 'transparent',
                      color: selectedSizes.includes(size) ? 'var(--bg-dark)' : 'var(--text-primary)',
                      border: `1px solid ${selectedSizes.includes(size) ? 'var(--text-primary)' : 'var(--border-light)'}`
                    }}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', marginBottom: '10px', flexWrap: 'wrap' }}>
                <p style={{ fontSize: '11px', letterSpacing: '0.05em', color: 'var(--text-secondary)', margin: 0, textTransform: 'uppercase' }}>2. Select Colors</p>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Press a colour to pick it, again to take it off. Its shades show underneath.</span>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {/* One press picks, as in Add product (17 Dec 2026, the whole-app walk). It was double-click for the
                    colour and one click for its shades: a keyboard (Enter is one click) could never add a colour,
                    a phone's double tap zooms instead, and Add product had gone the other way. */}
                {COLORS_PALETTE.map((color, i) => (
                  <button
                    key={`${color.code}-${i}`}
                    type="button"
                    onClick={() => { toggleColor(color); setActiveShadeColor(color); }}
                    aria-label={color.name}
                    aria-pressed={selectedColors.some(c => c.code === color.code)}
                    title={color.name}
                    style={{
                      width: '28px', height: '28px', borderRadius: '50%',
                      backgroundColor: color.value,
                      border: `2px solid ${activeShadeColor?.code === color.code ? 'var(--text-primary)' : selectedColors.some(c => c.code === color.code) ? 'var(--accent-gold)' : 'var(--border-light)'}`,
                      boxShadow: selectedColors.some(c => c.code === color.code) ? '0 0 0 2px var(--accent-gold)' : 'none',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Full-width so a long shade list or many selected colors can never overflow
              the narrower half-column above. */}
          {activeShadeColor && (
            <div style={{ marginBottom: '16px', padding: '10px 16px', background: 'var(--bg-card)', borderRadius: '6px', border: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500, flexShrink: 0 }}>{activeShadeColor.name} Shades:</span>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {shadesOf(activeShadeColor).map((shade, i) => {
                  const shadeCode = shadeCodeFor(activeShadeColor, shade.hex);
                  const selected = selectedColors.some(c => c.code === shadeCode);
                  return (
                    <button
                      key={`${shade.hex}-${i}`}
                      onClick={() => toggleShade(shade, activeShadeColor)}
                      title={shade.name}
                      style={{
                        width: '24px', height: '24px', borderRadius: '4px',
                        backgroundColor: shade.hex,
                        border: `2px solid ${selected ? 'var(--accent-gold)' : 'var(--border-light)'}`,
                        cursor: 'pointer',
                        flexShrink: 0
                      }}
                    />
                  );
                })}
              </div>
              {shadesOf(activeShadeColor).length === 0 && (
                // A colour the shop added itself has no shades until it is given some.
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  No shades yet — add them in Settings → Catalogue.
                </span>
              )}
            </div>
          )}

          {selectedColors.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
              {selectedColors.map(color => (
                <div key={color.code} style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--bg-card)', padding: '4px 10px', borderRadius: '16px', border: '1px solid var(--border-light)' }}>
                  <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: color.value, border: '1px solid var(--border-light)' }} />
                  <span style={{ fontSize: '12px' }}>{color.name}</span>
                  <button onClick={() => toggleColor(color)} style={{ color: 'var(--text-secondary)', marginLeft: '2px', cursor: 'pointer', background: 'transparent', border: 'none' }}>✕</button>
                </div>
              ))}
            </div>
          )}

          {selectedSizes.length > 0 && selectedColors.length > 0 && (
            <div style={{ marginBottom: '24px' }}>
              <p style={{ fontSize: '11px', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: '10px', textTransform: 'uppercase' }}>3. Initial Stock Quantity (optional -- defaults to 0)</p>
              <div className="table-container" style={{ overflowX: 'auto', border: '1px solid var(--border-light)', borderRadius: '6px', backgroundColor: 'var(--bg-card)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', minWidth: '400px' }}>
                  <thead style={{ background: 'var(--bg-input)' }}>
                    <tr>
                      <th style={{ padding: '10px', borderBottom: '1px solid var(--border-light)', borderRight: '1px solid var(--border-light)', textAlign: 'left', fontSize: '12px', color: 'var(--text-secondary)' }}>Variant</th>
                      {selectedSizes.map(size => (
                        <th key={size} style={{ padding: '10px', borderBottom: '1px solid var(--border-light)', fontSize: '13px', fontWeight: 600 }}>{size}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {selectedColors.map(color => (
                      <tr key={color.code} style={{ borderBottom: '1px solid var(--border-light)' }}>
                        <td style={{ padding: '10px', borderRight: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: '8px', textAlign: 'left' }}>
                          <div style={{ width: '14px', height: '14px', borderRadius: '50%', backgroundColor: color.value, border: '1px solid var(--border-light)', flexShrink: 0 }} />
                          <span style={{ fontSize: '13px' }}>{color.name}</span>
                        </td>
                        {selectedSizes.map(size => (
                          <td key={size} style={{ padding: '6px' }}>
                            <input
                              type="text"
                              className="input-field"
                              placeholder="0"
                              value={units[color.code]?.[size] || ''}
                              onChange={(e) => handleUnitChange(color.code, size, e.target.value)}
                              style={{ textAlign: 'center', width: '56px', padding: '6px', margin: '0 auto' }}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {selectedSizes.length > 0 && selectedColors.length > 0 && (
            <div style={{ marginBottom: '24px' }}>
              <p style={{ fontSize: '11px', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: '10px', textTransform: 'uppercase' }}>
                4. Cost and Supplier
              </p>
              <div className="mobile-col" style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    What you pay per piece
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input-field"
                    placeholder="0.00"
                    value={genCostPrice}
                    onChange={(e) => setGenCostPrice(e.target.value)}
                    style={{ width: '100%', padding: '8px' }}
                  />
                  <CellNote>
                    {Number(genCostPrice) > 0
                      ? 'Opening stock will be valued at this cost.'
                      : 'Leave empty only if these pieces genuinely cost nothing.'}
                  </CellNote>
                </div>
                <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Bought from (optional)
                  </label>
                  <Select
                    className="input-field"
                    value={genSupplierId}
                    onChange={(e) => setGenSupplierId(e.target.value)}
                    style={{ width: '100%', padding: '8px' }}
                  >
                    <option value="">No supplier</option>
                    {suppliers.map(sup => (
                      <option key={sup.id} value={sup.id}>{sup.name}</option>
                    ))}
                  </Select>
                  <CellNote>Links every variant below to this supplier.</CellNote>
                </div>
              </div>
            </div>
          )}

          {selectedSizes.length > 0 && selectedColors.length > 0 && (
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: '10px' }}>
                <input
                  type="checkbox"
                  checked={genPerVariantPricing}
                  onChange={(e) => setGenPerVariantPricing(e.target.checked)}
                />
                <span style={{ fontSize: '11px', letterSpacing: '0.05em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  5. Price each one differently (optional)
                </span>
              </label>
              {!genPerVariantPricing ? (
                <CellNote>
                  {`Every new variant sells at the product's base price` +
                    (Number(productBasePrice) > 0 ? ` of Rs ${Number(productBasePrice).toLocaleString('en-IN')}` : '') + '.'}
                </CellNote>
              ) : (
                <div className="table-container" style={{ overflowX: 'auto', border: '1px solid var(--border-light)', borderRadius: '6px', backgroundColor: 'var(--bg-card)' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', minWidth: '400px' }}>
                    <thead style={{ background: 'var(--bg-input)' }}>
                      <tr>
                        <th style={{ padding: '10px', borderBottom: '1px solid var(--border-light)', borderRight: '1px solid var(--border-light)', textAlign: 'left', fontSize: '12px', color: 'var(--text-secondary)' }}>Variant</th>
                        {selectedSizes.map(size => (
                          <th key={size} style={{ padding: '10px', borderBottom: '1px solid var(--border-light)', fontSize: '13px', fontWeight: 600 }}>{size}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedColors.map(color => (
                        <tr key={color.code} style={{ borderBottom: '1px solid var(--border-light)' }}>
                          <td style={{ padding: '10px', borderRight: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: '8px', textAlign: 'left' }}>
                            <div style={{ width: '14px', height: '14px', borderRadius: '50%', backgroundColor: color.value, border: '1px solid var(--border-light)', flexShrink: 0 }} />
                            <span style={{ fontSize: '13px' }}>{color.name}</span>
                          </td>
                          {selectedSizes.map(size => (
                            <td key={size} style={{ padding: '6px' }}>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className="input-field"
                                placeholder={Number(productBasePrice) > 0 ? String(productBasePrice) : '0'}
                                value={genPrices[color.code]?.[size] || ''}
                                onChange={(e) => setGenPrices(prev => ({
                                  ...prev,
                                  [color.code]: { ...(prev[color.code] || {}), [size]: e.target.value }
                                }))}
                                style={{ textAlign: 'center', width: '84px', padding: '6px', margin: '0 auto' }}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-light)', paddingTop: '16px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                Will generate <strong>{newCombinations}</strong> {newCombinations === 1 ? 'new combination' : 'new combinations'}.
              </span>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12px', color: 'var(--text-secondary)' }}>
                <input type="checkbox" checked={applyToAllLocations} onChange={(e) => setApplyToAllLocations(e.target.checked)} />
                {applyToAllLocations ? 'Stock at every location' : `Stock at ${currentLocation?.name || 'selected location'} only`}
              </label>
              <TickWarning show={applyToAllLocations}>The stock you type is added at every location, so the total is multiplied by the number of locations.</TickWarning>
            </div>
            <button
              className="btn-primary"
              onClick={handleGenerate}
              disabled={selectedSizes.length === 0 || selectedColors.length === 0 || bulkCreateMutation.isPending}
            >
              {/* Says what it will make (17 Dec 2026, the whole-app walk; it said "Confirm Generation"). */}
              {bulkCreateMutation.isPending ? 'Adding…' : `Add ${selectedSizes.length * selectedColors.length || ''} ${selectedSizes.length * selectedColors.length === 1 ? 'variant' : 'variants'}`.replace('  ', ' ')}
            </button>
          </div>
        </div>
      )}

      {showGenerator ? (
        variants.length > 0 && (
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', textAlign: 'center', padding: '8px' }}>
            {variants.length} existing variant{variants.length === 1 ? '' : 's'} hidden while generating -- cancel or confirm to see them again.
          </p>
        )
      ) : variants.length === 0 ? (
        <div style={{ padding: '48px', textAlign: 'center', border: '1px dashed var(--border-light)', borderRadius: '8px' }}>
          <p style={{ color: 'var(--text-muted)' }}>No variants generated yet.</p>
        </div>
      ) : (
        <div className="table-container" ref={scrollRef} style={{ overflowX: 'auto' }}>
          <motion.table initial="hidden" animate="show" variants={{ hidden: { opacity: 1 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } }} style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '600px' }}>
            <thead>
              <tr>
                <th style={{ width: '40px', paddingLeft: '16px' }}>
                  <input 
                    type="checkbox" 
                    aria-label="Select every variant"
                    checked={variants.length > 0 && selectedVariants.length === variants.length}
                    onChange={toggleAllVariants}
                    style={{ cursor: 'pointer' }}
                  />
                </th>
                <th>Identifiers (SKU / VAR)</th>
                <th>Barcode</th>
                <th>Size</th>
                <th>Color</th>
                <th>Total Stock</th>
                <th>Status</th>
                {showCost && <th>You pay</th>}
                {showCost && <th>Add profit</th>}
                <th>You sell at</th>
                {showCost && <th>Your share %</th>}
                <th style={{ textAlign: 'right' }}>Settings & Actions</th>
              </tr>
            </thead>
            <tbody>
              {variants.map(v => {
                const status = getStatus(v);
                const isSelected = selectedVariants.includes(v.id);
                // The row a barcode scan landed on -- tinted and scrolled into view so the
                // scanned size/colour is obvious among its siblings.
                const isScanned = !!highlightVariantId && v.id === highlightVariantId;
                return (
                  <React.Fragment key={v.id}>
                  <motion.tr
                    variants={{ hidden: { opacity: 1, y: 0 }, show: { opacity: 1, y: 0 } }}
                    ref={isScanned ? scannedRowRef : undefined}
                    data-highlighted={isScanned || undefined}
                    style={{
                      background: isScanned ? 'rgba(245, 158, 11, 0.14)' : (isSelected ? 'var(--bg-input)' : 'transparent'),
                      boxShadow: isScanned ? 'inset 3px 0 0 #f59e0b' : undefined
                    }}
                  >
                    <td style={{ paddingLeft: '16px' }}>
                      <input 
                        type="checkbox" 
                        aria-label={`Select ${v.sku}`}
                        checked={isSelected}
                        onChange={() => toggleVariantSelection(v.id)}
                        style={{ cursor: 'pointer' }}
                      />
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '600', fontSize: '14px', color: 'var(--text-primary)' }}>{v.sku}</span>
                          <button onClick={() => handleCopy(v.sku, `sku-${v.id}`)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px', color: 'var(--text-muted)' }} title="Copy SKU">
                            {copiedId === `sku-${v.id}` ? <CheckCircle2 size={14} color="#10b981" /> : <Copy size={14} />}
                          </button>
                          {can('shelf:view') && (
                            <a href={`/shelves?q=${encodeURIComponent(v.sku)}`} title="Where is it kept?" style={{ display: 'inline-flex', color: 'var(--text-muted)' }} aria-label={`Where is ${v.sku} kept?`}>
                              <MapPinned size={14} />
                            </a>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-secondary)' }}>{v.variantCode}</span>
                          <button onClick={() => handleCopy(v.variantCode, `var-${v.id}`)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px', color: 'var(--text-muted)' }} title="Copy Variant Code">
                            {copiedId === `var-${v.id}` ? <CheckCircle2 size={12} color="#10b981" /> : <Copy size={12} />}
                          </button>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#fff', padding: '4px', borderRadius: '4px', display: 'inline-block' }}>
                          <Barcode value={v.barcode} format="CODE128" width={1.2} height={30} displayValue={false} margin={0} background="transparent" />
                        </div>
                        <button onClick={() => handleCopy(v.barcode, `bar-${v.id}`)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px', color: 'var(--text-muted)' }} title="Copy Barcode Value">
                          {copiedId === `bar-${v.id}` ? <CheckCircle2 size={14} color="#10b981" /> : <Copy size={14} />}
                        </button>
                      </div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>{v.barcode}</div>
                    </td>
                    <td>{v.size}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {v.hexCode && <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: v.hexCode, flexShrink: 0 }} />}
                        {v.colorName}
                        {/*
                          Marked against the COLOUR, because that is what a photograph is of.
                          A row here is one size and colour of a saree, and if nobody ever
                          photographed this one, the customer who picks it is shown a different
                          colour. The product page counts these in its header; this says which.
                        */}
                        {v.imageCount === 0 && (
                          <span
                            title="No photo of this size and colour. Add one on the Images tab."
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0,
                              padding: '2px 6px', borderRadius: '4px',
                              fontSize: '10px', fontWeight: 600, textTransform: 'uppercase',
                              background: 'rgba(239, 68, 68, 0.1)', color: 'var(--accent-danger)',
                              border: '1px solid rgba(239, 68, 68, 0.35)'
                            }}
                          >
                            <ImageOff size={10} /> No photo
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontWeight: '500' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {measured ? formatQty(v.totalQuantity !== undefined ? v.totalQuantity : v.quantity, productSoldBy) : (v.totalQuantity !== undefined ? v.totalQuantity : v.quantity)}
                        <button
                          onClick={() => setStockBreakdownVariant(v)}
                          style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px', color: 'var(--text-muted)' }}
                          title="Where it is, and which orders it is held for"
                          aria-label={`Stock breakdown for ${v.sku}`}
                        >
                          <Info size={14} />
                        </button>
                      </div>
                      {/* On the shelf is not the same as free to sell: pieces promised to an order are
                          still here but sold. Shopify shows only the free figure, which is why the two
                          looked different (26 Oct). Said only when something is actually held. */}
                      {v.totalReserved > 0 && (
                        <button
                          type="button"
                          onClick={() => setStockBreakdownVariant(v)}
                          title={`${v.totalReserved} held for ${v.heldFor?.length === 1 ? `order ${v.heldFor[0].orderNumber}` : `${v.heldFor?.length || 'open'} orders`}; ${v.totalAvailable} free to sell`}
                          style={{ display: 'block', marginTop: '3px', padding: 0, background: 'none', border: 'none', cursor: 'pointer', fontSize: '11.5px', fontWeight: 500, color: 'var(--accent-warning, #b45309)', whiteSpace: 'nowrap', textAlign: 'left' }}
                        >
                          {v.totalReserved} held · {v.totalAvailable} free
                        </button>
                      )}
                    </td>
                    <td>
                      <span style={{
                        padding: '4px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: '600', textTransform: 'uppercase',
                        backgroundColor: status.bg, color: status.color
                      }}>
                        {status.label}
                      </span>
                    </td>
                    {showCost && <td style={{ verticalAlign: 'top' }}>
                      {(() => {
                        const cost = effectiveCostOf(v);
                        const costDirty = isCostDirty(v);
                        const shownCost = costDrafts[v.id] !== undefined ? costDrafts[v.id] : savedCostOf(v);
                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ color: 'var(--text-muted)', fontSize: '13px' }}>₹</span>
                              {canEditCost ? <>
                              <input
                                aria-label={`${[v.colorName, v.size].filter(Boolean).join(' ') || v.sku}: you pay`}
                                type="number"
                                className="input-field"
                                value={shownCost}
                                placeholder="—"
                                min="0"
                                step="0.01"
                                onChange={(e) => setCostDrafts(prev => ({ ...prev, [v.id]: e.target.value }))}
                                onWheel={(e) => e.target.blur()}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') { e.preventDefault(); commitCostPrice(v); e.target.blur(); }
                                  if (e.key === 'Escape') { discardCostDraft(v.id); e.target.blur(); }
                                }}
                                onBlur={() => { if (!costDirty) discardCostDraft(v.id); }}
                                style={{ width: '80px', padding: '6px 8px', fontSize: '13px', borderColor: costDirty ? 'var(--accent-gold)' : undefined }}
                                title="What you pay for this item. If this stock has never been costed, saving this also values the pieces you are holding. Enter to save, Esc to cancel."
                              />
                              {costDirty && (
                                <>
                                  <button onClick={() => commitCostPrice(v)} title="Save cost (Enter)" style={{ display: 'flex', padding: '2px', background: 'transparent', border: 'none', cursor: 'pointer', color: '#10b981' }}>
                                    <Check size={14} />
                                  </button>
                                  <button onClick={() => discardCostDraft(v.id)} title="Cancel (Esc)" style={{ display: 'flex', padding: '2px', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                                    <X size={14} />
                                  </button>
                                </>
                              )}
                              </> : <span style={{ fontSize: '13px' }}>{shownCost || '—'}</span>}
                            </div>
                            <CellNote>
                              {cost.value > 0 ? `based on ${formatINRExact(shownMoney(cost.value))}${measured ? ' per metre' : ''} — ${cost.source}` : ''}
                            </CellNote>
                          </div>
                        );
                      })()}
                    </td>}
                    {showCost && <td style={{ verticalAlign: 'top' }}>
                      {(() => {
                        const cost = effectiveCostOf(v);
                        const pctValue = profitInputs[v.id] ?? '';
                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                              {/* It only fills in the price box, so without that box it shows the markup instead. */}
                              {canEditPrice ? <input
                                aria-label={`${[v.colorName, v.size].filter(Boolean).join(' ') || v.sku}: profit %`}
                                type="number"
                                className="input-field"
                                value={pctValue}
                                placeholder={currentMarkupOf(v) || '—'}
                                min="0"
                                step="1"
                                disabled={cost.value <= 0}
                                onChange={(e) => applyProfitPercent(v, e.target.value)}
                                onWheel={(e) => e.target.blur()}
                                style={{ width: '64px', padding: '6px 8px', fontSize: '13px' }}
                                title={cost.value > 0
                                  ? (currentMarkupOf(v)
                                      ? `You are adding ${currentMarkupOf(v)}% on top of what you paid. Type a new number to work out a new selling price -- it still needs confirming.`
                                      : 'Profit on top of what you paid. Type 40 to sell at what you paid plus 40%. Fills in what you sell at -- still needs confirming.')
                                  : 'Enter a cost first (or receive stock through a Purchase Order) so profit can be calculated on it.'}
                              /> : <span style={{ fontSize: '13px' }}>{currentMarkupOf(v) || '—'}</span>}
                              <span style={{ color: 'var(--text-muted)', fontSize: '13px' }}>%</span>
                            </div>
                            <CellNote>{cost.value <= 0 ? 'needs what you paid' : ''}</CellNote>
                          </div>
                        );
                      })()}
                    </td>}
                    <td style={{ verticalAlign: 'top' }}>
                      {(() => {
                        const dirty = isPriceDirty(v);
                        const shownValue = priceDrafts[v.id] !== undefined ? priceDrafts[v.id] : savedPriceOf(v);
                        return (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: '13px' }}>₹</span>
                            {canEditPrice ? <>
                            <input
                              aria-label={`${[v.colorName, v.size].filter(Boolean).join(' ') || v.sku}: you sell at`}
                              type="number"
                              className="input-field"
                              value={shownValue}
                              placeholder="—"
                              min="0"
                              step="0.01"
                              onChange={(e) => setPriceDrafts(prev => ({ ...prev, [v.id]: e.target.value }))}
                              // A focused number input changes value on scroll in most
                              // browsers -- an easy way to silently alter a price just by
                              // scrolling the page. Drop focus instead of changing it.
                              onWheel={(e) => e.target.blur()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') { e.preventDefault(); commitSellingPrice(v); e.target.blur(); }
                                if (e.key === 'Escape') { discardPriceDraft(v.id); e.target.blur(); }
                              }}
                              // Deliberately NOT saving on blur -- clicking away is not
                              // consent to change a price. An unconfirmed edit is dropped.
                              onBlur={() => { if (!dirty) discardPriceDraft(v.id); }}
                              style={{
                                width: '90px', padding: '6px 8px', fontSize: '13px',
                                borderColor: dirty ? 'var(--accent-gold)' : undefined
                              }}
                              title="What this exact size/color sells for everywhere, unless a location overrides it. Press Enter to save, Esc to cancel. Leave blank to use the product's normal price."
                            />
                            {stitchedGst && gstPriceTrap(shownValue, true) && (
                              <span role="note" data-gst-trap title={gstPriceTrap(shownValue, true)}
                                style={{ fontSize: '11px', color: '#b7791f', maxWidth: '150px', lineHeight: 1.3 }}>
                                18% GST: you keep less than at ₹2,625
                              </span>
                            )}
                            {dirty && (
                              <>
                                <button
                                  onClick={() => commitSellingPrice(v)}
                                  title="Save price (Enter)"
                                  style={{ display: 'flex', padding: '4px', background: 'transparent', border: 'none', cursor: 'pointer', color: '#10b981' }}
                                >
                                  <Check size={15} />
                                </button>
                                <button
                                  onClick={() => discardPriceDraft(v.id)}
                                  title="Cancel (Esc)"
                                  style={{ display: 'flex', padding: '4px', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                                >
                                  <X size={15} />
                                </button>
                              </>
                            )}
                            </> : <span style={{ fontSize: '13px' }}>{shownValue || (productBasePrice ? Number(productBasePrice).toFixed(2) : '—')}</span>}
                          </div>
                        );
                      })()}
                      {(() => {
                        // Without these two lines the box above silently contradicts what the
                        // selected location actually does -- you would set a price here and the
                        // shop would keep charging its override, or not sell the item at all.
                        const override = locationPriceOf(v);
                        const setting = locationSettingFor(v);
                        const unavailable = setting && setting.isAvailable === false;
                        if (unavailable) {
                          return <CellNote color="var(--accent-danger, #ef4444)">
                            Not sold at {currentLocation?.name || 'this location'}
                          </CellNote>;
                        }
                        if (override !== null) {
                          return <CellNote color="var(--brand-ink)">
                            {currentLocation?.name || 'This location'} sells at {formatINRExact(shownMoney(override))}{measured ? ' per metre' : ''}
                          </CellNote>;
                        }
                        return <CellNote />;
                      })()}
                    </td>
                    {showCost && <td>
                      {(() => {
                        const margin = getMarginInfo(v);
                        const price = effectivePriceOf(v);
                        const cost = effectiveCostOf(v);
                        // A bare percentage invites the question "against what?", and the two
                        // numbers behind it can each come from three different places. Saying
                        // them is cheaper than making someone work it out.
                        const explain = margin.pct === null
                          ? (cost.value > 0
                              ? 'No price to compare against what you paid yet.'
                              : 'Tell us what you paid for this one.')
                          : `You sell at ${formatINRExact(shownMoney(price))}${measured ? ' per metre' : ''} and you paid ${formatINRExact(shownMoney(cost.value))}${measured ? ' per metre' : ''} (${cost.source}).`;
                        const keptEach = margin.pct === null ? null : Number(price) - cost.value;
                        return (
                          <span title={explain} style={{ display: 'inline-block', cursor: 'help' }}>
                            <span style={{ fontSize: '13px', fontWeight: 600, color: margin.color }}>
                              {margin.label}
                            </span>
                            {keptEach !== null && (
                              <span style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.35 }}>
                                {`${formatINR(shownMoney(keptEach))} of every ${formatINR(shownMoney(price))} you sell${measured ? ' per metre' : ''}`}
                              </span>
                            )}
                          </span>
                        );
                      })()}
                    </td>}
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                        <button 
                          onClick={() => handlePrintLabels([v])}
                          style={{ color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px' }}
                          title="Print Label"
                          disabled={isPrinting}
                        >
                          <Printer size={16} />
                        </button>
                        {can('supplier:view') && <button
                          onClick={() => setSuppliersOpenFor(suppliersOpenFor === v.id ? null : v.id)}
                          style={{ color: suppliersOpenFor === v.id ? 'var(--accent-gold)' : 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px' }}
                          title="Who supplies this item"
                        >
                          <Truck size={16} />
                        </button>}
                        {canEditPrice && <button
                          onClick={() => setLocationSettingsVariant(v)}
                          style={{ color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px' }}
                          title="Location Settings"
                        >
                          <Settings size={16} />
                        </button>}
                        {can('product:delete') && <button
                          onClick={() => setDeleteTarget({ id: v.id, sku: v.sku })}
                          style={{ color: 'var(--accent-danger)', background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px' }}
                          title="Delete Variant"
                        >
                          <Trash2 size={16} />
                        </button>}
                      </div>
                    </td>
                  </motion.tr>

                  {suppliersOpenFor === v.id && (
                    <tr>
                      {/* Spans the full table: the data columns plus the leading checkbox
                          column -- three fewer for someone who does not see cost. */}
                      <td colSpan={showCost ? 12 : 9} style={{ padding: 0, background: 'var(--bg-input)', borderBottom: '1px solid var(--border-light)' }}>
                        {/* Sized to the visible width rather than the table's, so the
                            supplier rows and their buttons stay where you are looking
                            instead of a thousand pixels to the right on a phone. */}
                        <div className="fullrow-content">
                        <div style={{ padding: '10px 20px 0', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
                          Suppliers for {v.sku}
                        </div>
                        <VariantSuppliersPanel
                          variantId={v.id}
                          sku={v.sku}
                          /* Enough to raise a purchase order line without a second
                             lookup: the panel is already inside the row that knows
                             all of this. */
                          variant={v}
                          productName={productName}
                          /* The price this variant actually sells for at the selected
                             location -- the same number the margin column in this row
                             shows. Carried across so the PO form can warn about ordering
                             at or above the selling price; without it that warning is
                             silent on exactly the screen where a supplier's own price is
                             being accepted sight-unseen. */
                          sellingPrice={effectivePriceOf(v)}
                        />
                        </div>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </motion.table>
        </div>
      )}
    </div>

    {/* Location Settings Modal */}
    {locationSettingsVariant && (
      <LocationSettingsModal 
        variant={locationSettingsVariant}
        onClose={() => setLocationSettingsVariant(null)}
        onSaveSuccess={() => {
          // If we want to refresh variant table data after saving:
          // We can let the parent query refetch, or we just close the modal.
          // Since useVariants is used, we can just invalidate it if we imported queryClient.
        }}
      />
    )}

    {/* Delete Confirmation Modal */}
    {deleteTarget && (
      createPortal(<>
        <div
          onClick={() => setDeleteTarget(null)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            zIndex: 1000, backdropFilter: 'blur(4px)'
          }}
        />
        <motion.div data-sheet data-sheet-fixed role="dialog" aria-modal="true" aria-label="Delete this variant"
          initial={{ opacity: 0, scale: 0.92, x: '-50%', y: '-50%' }}
          animate={{ opacity: 1, scale: 1, x: '-50%', y: '-50%' }}
          exit={{ opacity: 0, scale: 0.92, x: '-50%', y: '-50%' }}
          style={{
            position: 'fixed', top: '50%', left: '50%',
            width: '420px',
            maxWidth: 'calc(100vw - 32px)',
            maxHeight: 'calc(100vh - 32px)',
            overflowY: 'auto',
            backgroundColor: 'var(--bg-card)',
            border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: '12px',
            zIndex: 1000,
            // No `overflow: hidden` here: it is shorthand and resets the overflowY above,
            // so on a short screen this box could neither grow nor scroll.
          }}
        >
          {/* Header */}
          <div style={{ padding: '24px 24px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <div style={{
                width: '40px', height: '40px', borderRadius: '8px',
                background: 'rgba(239,68,68,0.1)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
              }}>
                <AlertTriangle size={20} color="#ef4444" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px' }}>Delete Variant</h3>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>This action cannot be undone.</p>
              </div>
            </div>
            <button onClick={() => setDeleteTarget(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px' }}>
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <div style={{ padding: '20px 24px' }}>
            <div style={{
              padding: '16px',
              background: 'rgba(239,68,68,0.06)',
              border: '1px solid rgba(239,68,68,0.2)',
              borderRadius: '8px',
              marginBottom: '20px'
            }}>
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>You are about to permanently delete:</p>
              <p style={{ margin: '8px 0 0', fontFamily: 'var(--font-mono)', fontSize: '15px', fontWeight: '600', color: '#ef4444' }}>
                {deleteTarget.sku}
              </p>
              <p style={{ margin: '8px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                All stock history and transaction records for this variant will also be removed.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                className="btn-secondary"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteMutation.isPending}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  deleteMutation.mutate(deleteTarget.id, {
                    onSuccess: () => setDeleteTarget(null)
                  });
                }}
                disabled={deleteMutation.isPending}
                style={{
                  display: 'flex', alignItems: 'center', gap: '8px',
                  padding: '10px 20px', borderRadius: '8px', border: 'none',
                  background: '#ef4444', color: '#fff',
                  cursor: deleteMutation.isPending ? 'not-allowed' : 'pointer',
                  opacity: deleteMutation.isPending ? 0.7 : 1,
                  fontWeight: '600', fontSize: '14px',
                  transition: 'opacity 0.2s'
                }}
              >
                {deleteMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                {deleteMutation.isPending ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </motion.div>
      </>, document.body)
    )}

    {/* Stock Breakdown Modal */}
    {stockBreakdownVariant && (
      createPortal(<>
        <div
          onClick={() => setStockBreakdownVariant(null)}
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1000, backdropFilter: 'blur(4px)' }}
        />
        {/* The centring lives in the motion props, not in a CSS transform. Framer Motion
            writes the element's transform itself to animate scale, so a translate(-50%,-50%)
            in style is overwritten the moment the animation runs -- which left this box
            pinned with its top-left corner at the centre of the screen instead of its
            middle. On a phone that put it at x=188 of 375, half of it off the edge; on a
            desktop it was simply always off-centre. */}
        <motion.div data-sheet data-sheet-fixed role="dialog" aria-modal="true" aria-label="Stock by location"
          initial={{ opacity: 0, scale: 0.95, x: '-50%', y: '-50%' }}
          animate={{ opacity: 1, scale: 1, x: '-50%', y: '-50%' }}
          exit={{ opacity: 0, scale: 0.95, x: '-50%', y: '-50%' }}
          style={{ position: 'fixed', top: '50%', left: '50%', width: '400px', maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '12px', zIndex: 1000 }}
        >
          <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '16px' }}>Stock Breakdown</h3>
            <button onClick={() => setStockBreakdownVariant(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
          </div>
          <div style={{ padding: '20px 24px' }}>
            <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Variant</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '600' }}>{stockBreakdownVariant.sku}</span>
            </div>
            
            <div style={{ background: 'var(--bg-input)', borderRadius: '8px', padding: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: GRID, gap: '6px', marginBottom: '12px', paddingBottom: '8px', borderBottom: '1px solid var(--border-light)' }}>
                <span style={HEAD}>Location</span>
                <span title="Pieces on the shelf" style={{ ...HEAD, textAlign: 'right' }}>On hand</span>
                <span title="Promised to an order, not yet sent" style={{ ...HEAD, textAlign: 'right' }}>Held</span>
                <span title="Free to sell, here and online" style={{ ...HEAD, textAlign: 'right' }}>Free</span>
              </div>

              {stockBreakdownVariant.stockByLocation?.length > 0 ? (
                stockBreakdownVariant.stockByLocation.map((loc, i) => (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: GRID, gap: '6px', padding: '8px 0', borderBottom: i < stockBreakdownVariant.stockByLocation.length - 1 ? '1px solid var(--border-light)' : 'none' }}>
                    <span style={{ fontSize: '14px', color: 'var(--text-primary)', minWidth: 0, overflowWrap: 'anywhere' }}>{loc.name}</span>
                    <span style={{ fontSize: '14px', fontWeight: 500, textAlign: 'right' }}>{loc.quantity}</span>
                    <span style={{ fontSize: '14px', fontWeight: 500, textAlign: 'right', color: loc.reserved > 0 ? HELD_COLOUR : 'var(--text-muted)' }}>{loc.reserved ?? 0}</span>
                    <span style={{ fontSize: '14px', fontWeight: 600, textAlign: 'right' }}>{loc.available ?? loc.quantity}</span>
                  </div>
                ))
              ) : (
                <div style={{ padding: '12px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                  No stock in any location
                </div>
              )}
            </div>
            
            <div style={{ marginTop: '16px', display: 'grid', gridTemplateColumns: GRID, gap: '6px', padding: '0 16px' }}>
              <span style={{ fontWeight: 600 }}>Total</span>
              <span style={{ fontWeight: 600, textAlign: 'right' }}>{stockBreakdownVariant.totalQuantity || 0}</span>
              <span style={{ fontWeight: 600, textAlign: 'right', color: stockBreakdownVariant.totalReserved > 0 ? HELD_COLOUR : 'var(--text-muted)' }}>{stockBreakdownVariant.totalReserved || 0}</span>
              <span style={{ fontWeight: 700, textAlign: 'right' }}>{stockBreakdownVariant.totalAvailable ?? stockBreakdownVariant.totalQuantity ?? 0}</span>
            </div>

            {/* Who the held pieces are for, so "why does Shopify show fewer?" answers itself. */}
            {stockBreakdownVariant.heldFor?.length > 0 && (
              <div style={{ marginTop: '18px' }}>
                <div style={{ ...HEAD, marginBottom: '8px' }}>Held for</div>
                <div style={{ display: 'grid', gap: '6px' }}>
                  {stockBreakdownVariant.heldFor.map(h => (
                    <Link key={h.orderId} to={`/orders/${h.orderId}`} onClick={() => setStockBreakdownVariant(null)}
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', textDecoration: 'none', color: 'var(--text-primary)' }}>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ fontWeight: 600, fontFamily: 'var(--font-mono)', fontSize: '13px' }}>{h.orderNumber}</span>
                        <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                          {h.customer ? ` · ${h.customer}` : ''}{h.source ? ` · ${sourceLabel(h.source)}` : ''}
                        </span>
                      </span>
                      <span style={{ fontWeight: 600, fontSize: '13px', whiteSpace: 'nowrap' }}>{h.quantity} pc{h.quantity === 1 ? '' : 's'}</span>
                    </Link>
                  ))}
                </div>
                <p style={{ margin: '10px 0 0', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Held pieces are still on the shelf but already sold. Online stores{onShopify ? ', Shopify included,' : ''} are told only the free number.
                </p>
              </div>
            )}
          </div>
        </motion.div>
      </>, document.body)
    )}
    </>
  );
}

