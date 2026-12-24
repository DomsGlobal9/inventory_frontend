import { categoryWord } from '../lib/categoryWord';
import React from 'react';
import { limitToast } from '../components/PhotoLimitWarning';
import { usePhotoLimit } from '../hooks/usePhotoJobs';
import MoreActions from '../components/common/MoreActions';
import { isMeasured, formatQty, formatPrice } from '../lib/units';
import LoadFailed from '../components/LoadFailed';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Package, FileOutput, FileInput, FileSpreadsheet, LayoutGrid, List, Search, Images, Clapperboard, Camera, Globe, EyeOff, Trash2, RotateCcw } from 'lucide-react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { useProductSearch, useBulkSetProductStatus, useBulkSetSellOnline, useBulkTrashProducts, useBulkRestoreProducts, useBulkDeleteProductsForever } from '../hooks/useProducts';
import { startProductShots } from '../services/photoJobs.service';
import ProductFilters, { ActiveFilters, SortMenu, LIST_KEYS } from '../components/products/ProductFilters';
import { useProduct } from '../context/ProductContext';
import { rowLink } from '../components/common/rowLink';
import BulkUpdateModal from '../components/BulkUpdateModal';
import ProductImportModal from '../components/ProductImportModal';
import BulkPhotosModal from '../components/BulkPhotosModal';
import AddToReelDialog from '../components/reel-links/AddToReelDialog';
import PageLoader from '../components/PageLoader';
import Select from '../components/common/Select';
import ConfirmModal from '../components/ConfirmModal';
import { formatRupees } from '../utils/money';
import ProductGrid from '../components/ProductGrid';
import { usePermission } from '../hooks/usePermission';
import PageHelp from '../components/common/PageHelp';
import { useExportWarning } from '../hooks/useExportWarning';


export default function Products() {
  const [askExport, exportWarning] = useExportWarning();
  const navigate = useNavigate();
  const { resumePath } = useProduct();
  const { can, isOwner } = usePermission();
  const canEdit = can('product:update');

  /*
   * Search, filters and sort live in the page address: Back returns to the same list, a refresh
   * keeps it, and a link to "blue sarees under ₹5,000" can be sent to whoever is restocking.
   * Lists travel joined with "|" (services/product-filters splits them).
   */
  const [params, setParams] = useSearchParams();
  const statusFilter = params.get('status') ?? ''; // Empty means default (ACTIVE, DRAFT)
  const sort = params.get('sort') ?? 'new';
  const num = (k) => (params.get(k) === null || params.get(k) === '' ? undefined : Number(params.get(k)));
  const filters = {
    ...Object.fromEntries(LIST_KEYS.map(k => [k, params.get(k) ? params.get(k).split('|') : []])),
    min: num('min'), max: num('max'), q: params.get('q') ?? ''
  };
  const setParam = (changes) => setParams(prev => {
    const next = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(changes)) {
      const s = Array.isArray(v) ? v.join('|') : v === undefined || v === null ? '' : String(v);
      s ? next.set(k, s) : next.delete(k);
    }
    return next;
  }, { replace: true });
  const setStatusFilter = (s) => setParam({ status: s });
  const setFilters = (f) => setParam({ ...Object.fromEntries(LIST_KEYS.map(k => [k, f[k] ?? []])), min: f.min, max: f.max });
  const clearAll = () => { setSearchText(''); setParam({ ...Object.fromEntries(LIST_KEYS.map(k => [k, []])), min: undefined, max: undefined, q: '' }); };

  // Typing searches after a short pause, not on every key.
  const [searchText, setSearchText] = React.useState(filters.q);
  React.useEffect(() => {
    if (searchText.trim() === filters.q) return undefined;
    const t = setTimeout(() => setParam({ q: searchText.trim() }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);
  // Back or Forward changed the search in the address: the box follows.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (filters.q !== searchText.trim()) setSearchText(filters.q); }, [filters.q]);

  /*
   * Table or photographs, remembered per person.
   *
   * Kept in localStorage rather than on the account: two people share a shop but not a habit,
   * and the one who works from the stockroom on a tablet wants pictures while the one doing the
   * books on a laptop wants columns. Neither should change the other's screen.
   *
   * Read inside the initialiser so the first paint is already the view they chose -- setting it
   * in an effect shows the table for a frame and then swaps, which reads as a glitch.
   */
  const [view, setView] = React.useState(() => {
    try {
      return localStorage.getItem('products.view') === 'grid' ? 'grid' : 'table';
    } catch {
      // Private browsing, or storage switched off. A preference is not worth an exception.
      return 'table';
    }
  });
  const chooseView = (next) => {
    setView(next);
    try { localStorage.setItem('products.view', next); } catch { /* as above */ }
  };
  /*
   * Fifty at a time, "Show more" for the next fifty. This page used to ask for the first fifty and
   * stop: a shop with 59 products could not reach nine of them from here.
   */
  const { data, isLoading, isError, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetching } = useProductSearch({
    status: statusFilter || undefined, sort, q: filters.q || undefined,
    ...Object.fromEntries(LIST_KEYS.map(k => [k, filters[k].join('|') || undefined])),
    min: filters.min !== undefined ? String(filters.min) : undefined, max: filters.max !== undefined ? String(filters.max) : undefined
  });
  const firstPage = data?.pages?.[0];
  const meta = firstPage?.meta;
  const filtering = filters.q || LIST_KEYS.some(k => filters[k].length) || filters.min !== undefined || filters.max !== undefined;

  const [isBulkUpdateModalOpen, setIsBulkUpdateModalOpen] = React.useState(false);
  const [isImportOpen, setIsImportOpen] = React.useState(false);
  // null: closed. An array: open, with the sheet's photo links (empty when opened from the button).
  const [photosFor, setPhotosFor] = React.useState(null);
  // The photos dropped in with an imported sheet, named in its Photos column (2 Dec 2026).
  const [sheetFiles, setSheetFiles] = React.useState(null);
  // Photos dropped on the import with no sheet: matched to products by SKU or product code (2 Dec 2026).
  const [startFiles, setStartFiles] = React.useState(null);
  const [selected, setSelected] = React.useState(() => new Set());
  const [reelOpen, setReelOpen] = React.useState(false);
  const [confirmState, setConfirmState] = React.useState({ isOpen: false });
  const bulkStatus = useBulkSetProductStatus();
  const bulkOnline = useBulkSetSellOnline();
  const bulkTrash = useBulkTrashProducts();
  const bulkRestore = useBulkRestoreProducts();
  const bulkForever = useBulkDeleteProductsForever();
  // This month's photo limit (9 Dec): the Make product photos action says up front that they will wait.
  const { data: photoLimit } = usePhotoLimit();

  // With a colour, price or stock filter on, each product carries only the colours that matched, so
  // the photo view shows the blue ones when Blue was picked rather than whichever colour comes first.
  // A colour typed in the search (20 Dec 2026, owner's sphl test: "maroon" showed the saree's Dark Red photo) puts
  // that colour first, so the photo shown is the one searched for.
  const typed = (filters.q ?? '').trim().toLowerCase();
  const products = React.useMemo(() => (data?.pages ?? []).flatMap(p => p?.data ?? []).map(p => {
    const one = Array.isArray(p.matches) ? { ...p, colours: (p.colours ?? []).filter(c => p.matches.includes(c.id)) } : p;
    if (typed.length < 3 || !Array.isArray(one.colours)) return one;
    const hit = (c) => String(c?.colorName ?? '').toLowerCase().includes(typed) || typed.split(/\s+/).some(w => w.length > 2 && String(c?.colorName ?? '').toLowerCase().includes(w));
    const first = one.colours.filter(hit);
    return first.length ? { ...one, colours: [...first, ...one.colours.filter(c => !hit(c))], searchedColour: first[0] } : one;
  }), [data, typed]);

  // A selection belongs to the list it was made from. Changing the filter shows different
  // products, and acting on ids the merchant can no longer see is how somebody publishes
  // something they never chose.
  React.useEffect(() => { setSelected(new Set()); }, [params]);

  const selectedProducts = products.filter(p => selected.has(p.id));
  const draftsSelected = selectedProducts.filter(p => p.status === 'DRAFT');
  const liveSelected = selectedProducts.filter(p => p.status === 'ACTIVE');
  // Many at once (owner 9 Dec, "we can't delete bulk products"): to the Trash, then Restore or Delete forever there.
  const binnedSelected = selectedProducts.filter(p => p.status === 'TRASHED');
  const binnableSelected = selectedProducts.filter(p => p.status !== 'TRASHED');
  const nProducts = (n) => `${n} ${n === 1 ? 'product' : 'products'}`;
  // Said once: how many went, and the first one that could not with its reason (and how many more).
  const sayResult = (r, word) => {
    const n = r?.deleted ?? r?.done ?? 0;
    const kept = r?.kept ?? [];
    if (!kept.length) toast.success(`${nProducts(n)} ${word}.`);
    else toast.error(`${nProducts(n)} ${word}. ${kept.length} kept: ${kept[0].title ? `"${kept[0].title}": ` : ''}${kept[0].why}${kept.length > 1 ? ` (and ${kept.length - 1} more)` : ''}`, { duration: 9000 });
    setSelected(new Set());
    setConfirmState({ isOpen: false });
  };
  const runTrash = () => {
    const ids = binnableSelected.map(p => p.id);
    setConfirmState({
      isOpen: true, title: `Move ${nProducts(ids.length)} to the Trash?`,
      message: 'They come off the shop, the till and any website straight away. You can restore them from the Trash (Show: Trash) at any time.',
      confirmText: `Move ${ids.length} to Trash`, confirmStyle: 'warning',
      onConfirm: () => bulkTrash.mutate(ids, { onSuccess: (r) => sayResult(r, 'moved to the Trash') })
    });
  };
  const runRestore = () => bulkRestore.mutate(binnedSelected.map(p => p.id), { onSuccess: (r) => sayResult(r, 'restored') });
  const runForever = () => {
    const ids = binnedSelected.map(p => p.id);
    setConfirmState({
      isOpen: true, title: `Delete ${nProducts(ids.length)} forever?`,
      message: 'Their photos, stock and stock history go too, for good. This cannot be undone. Any that are on a bill or a purchase order are kept, for your records.',
      confirmText: `Delete ${ids.length} forever`, confirmStyle: 'danger', requireTypeToConfirm: 'DELETE',
      onConfirm: () => bulkForever.mutate(ids, { onSuccess: (r) => sayResult(r, 'deleted forever') })
    });
  };
  // Sell online (PLAN-sell-online.md): only published products have a choice; the server skips what cannot go online.
  const onlineSelected = liveSelected.filter(p => p.sellOnline !== false && p.sellInShop !== false);
  const tillOnlySelected = liveSelected.filter(p => p.sellOnline === false && p.sellInShop !== false);
  // Sarees ticked: their 3 product photos can be made in one go (old sarees keep their views; 26 Nov 2026).
  const sareesSelected = selectedProducts.filter(p => /saree/i.test(p.dressType || ''));
  const [shotsBusy, setShotsBusy] = React.useState(false);
  const runShots = async () => {
    if (!sareesSelected.length || shotsBusy) return;
    setShotsBusy(true);
    try {
      const r = await startProductShots(sareesSelected.map(p => p.id));
      // A limit reached stops the whole press: said once, in its own words.
      if (r?.stopped) {
        toast.error(r.made ? `Started ${r.made}. ${r.stopped}` : r.stopped, { id: 'product-shots', duration: 8000 });
        if (r.made) setSelected(new Set());
        return;
      }
      // A limit reached (30 Nov 2026): queued and waiting -- made by themselves once it is raised.
      if (r?.waiting && r?.made) {
        limitToast(`Product photos for ${r.made} ${r.made === 1 ? 'colour are' : 'colours are'} waiting. ${r.waiting}`, 'product-shots');
        setSelected(new Set());
        return;
      }
      const notMade = (r?.results ?? []).filter(x => x.made === 0);
      // One message for the whole press, never one per saree.
      const made = r?.made ?? 0;
      const head = made ? `Making product photos for ${made} ${made === 1 ? 'colour' : 'colours'}. We will tell you when they are ready.` : 'No product photos were started.';
      const tail = notMade.length ? ` ${notMade.length} skipped: "${notMade[0].title ?? 'a product'}" -- ${notMade[0].refused?.[0]?.why ?? 'it could not be started.'}` : '';
      (made ? toast.success : toast.error)(head + tail, { id: 'product-shots', duration: notMade.length ? 8000 : 5000 });
      if (made) setSelected(new Set());
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'The product photos could not be started.', { id: 'product-shots' });
    } finally {
      setShotsBusy(false);
    }
  };

  const runOnline = (on) => {
    const targets = on ? tillOnlySelected : onlineSelected;
    if (!targets.length) return;
    const n = targets.length, word = n === 1 ? 'product' : 'products';
    const apply = () => bulkOnline.mutate({ ids: targets.map(p => p.id), on }, {
      onSuccess: (res) => {
        const r = res?.data ?? res;
        const done = on ? `${r.changed} ${r.changed === 1 ? 'product now sells' : 'products now sell'} online.` : `${r.changed} ${r.changed === 1 ? 'product is' : 'products are'} now till only.`;
        if (r?.skipped?.length) toast.error(`${done} ${r.skipped.length} skipped: "${r.skipped[0].title ?? 'a product'}". ${r.skipped[0].reason}`, { duration: 7000 });
        else toast.success(done);
        setSelected(new Set());
        setConfirmState({ isOpen: false });
      }
    });
    if (on) return apply();
    setConfirmState({
      isOpen: true,
      title: `Stop selling ${n} ${word} online?`,
      message: 'They leave your online shop, reel links and other websites now, and are archived on Shopify. They still sell at the till. You can switch them back on at any time.',
      confirmText: 'Stop selling online',
      confirmStyle: 'warning',
      onConfirm: apply
    });
  };

  const toggleOne = (id) => setSelected(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const allOnPageSelected = products.length > 0 && products.every(p => selected.has(p.id));
  const toggleAll = () => setSelected(allOnPageSelected ? new Set() : new Set(products.map(p => p.id)));

  /**
   * Publishing a selection, with the one warning the single-product button also gives.
   *
   * Bulk must not become the way round the "this has no photographs" check -- a website full
   * of blank cards is exactly what that check exists to prevent. It cannot ask once per
   * product either, so it counts them and asks once.
   */
  const runBulk = (status) => {
    const targets = status === 'ACTIVE' ? draftsSelected : liveSelected;
    if (targets.length === 0) return;

    // Counted per SIZE AND COLOUR, not per product. "This product has photographs" passes a
    // saree with three shots of the red one and none of the blue, and the customer who picks
    // blue is shown red -- so the number worth warning about is how many products are going
    // live with a colour nobody photographed.
    const unphotographed = targets.filter(p => (p.variantSummary?.variantsWithoutImages || 0) > 0).length;
    const noVariants = targets.filter(p => !(p.variantSummary?.variantCount > 0)).length;
    const verb = status === 'ACTIVE' ? 'Publish' : 'Unpublish';

    const concerns = [
      unphotographed > 0 && `${unphotographed} ${unphotographed === 1 ? 'has a size or colour' : 'have sizes or colours'} with no photograph`,
      noVariants > 0 && `${noVariants} ${noVariants === 1 ? 'has' : 'have'} no sizes or colours at all`
    ].filter(Boolean);

    const apply = () => bulkStatus.mutate(
      { ids: targets.map(p => p.id), status },
      {
        onSuccess: (res) => {
          const r = res?.data ?? res;
          const word = status === 'ACTIVE' ? 'published' : 'moved back to draft';
          if (r?.failed?.length) {
            toast.error(`${r.changed} ${word}. ${r.failed.length} could not be: ${r.failed[0]?.reason}`);
          } else {
            toast.success(`${r.changed} ${r.changed === 1 ? 'product' : 'products'} ${word}.`);
          }
          setSelected(new Set());
          setConfirmState({ isOpen: false });
        }
      }
    );

    if (status === 'ACTIVE' && concerns.length) {
      setConfirmState({
        isOpen: true,
        title: `Publish ${targets.length} ${targets.length === 1 ? 'product' : 'products'}?`,
        message: `Of these, ${concerns.join(' and ')}. They will go live as they are — customers and the try-on codes will find them. You can add what is missing first and publish afterwards.`,
        confirmText: `Publish ${targets.length} anyway`,
        confirmStyle: 'warning',
        onConfirm: apply
      });
    } else {
      setConfirmState({
        isOpen: true,
        title: `${verb} ${targets.length} ${targets.length === 1 ? 'product' : 'products'}?`,
        message: status === 'ACTIVE'
          ? 'They go on sale immediately, and any connected website is told about them.'
          : 'They come off the storefront straight away. Their stock and history are untouched, and you can publish them again at any time.',
        confirmText: `${verb} ${targets.length}`,
        confirmStyle: status === 'ACTIVE' ? 'primary' : 'warning',
        onConfirm: apply
      });
    }
  };

  const handleExport = () => {
    import('../utils/csvUtils').then(({ exportToCSV }) => {
      const exportData = products.map(p => ({
        ID: p.id,
        Title: p.title,
        Code: p.productCode,
        Category: p.category,
        BasePrice: p.basePrice,
        Status: p.status,
        SellOnline: p.status !== 'ACTIVE' || p.sellInShop === false ? '' : p.sellOnline === false ? 'Till only' : 'Yes',
        VariantCount: p.variantSummary?.variantCount || 0,
        TotalUnits: p.variantSummary?.totalUnits || 0
      }));
      exportToCSV(exportData, 'Products');
    });
  };

  const container = {
    hidden: { opacity: 1 },   // no entrance of its own: the page fades in once, as one (1 Dec)
    show: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const item = {
    hidden: { opacity: 1, y: 0 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <>
    {exportWarning}
    {/* The whole page scrolls, with search, filters and the count pinned at the top (.pf-sticky). Only the
        list used to scroll, inside a box that got shorter as the filters were added: one row of cards showed. */}
    <div className="mobile-no-scroll products-page" style={{ display: 'flex', flexDirection: 'column', gap: '24px', flex: 1, minHeight: 0 }}>
      {/* Seven controls in one row that could not wrap: on a laptop the buttons squeezed and their words broke
          onto two lines ("Import / Updates"). Now the words stay on one line and the row wraps under the title
          when there is no room; on a phone the buttons sit two to a row (.pp-actions, 2 Dec 2026). */}
      <div className="mobile-col" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', flexShrink: 0, gap: '16px' }}>
        <div className="pp-title">
          <div className="page-title-row" style={{ marginBottom: '4px' }}>
            <h1 style={{ fontSize: '28px', color: 'var(--text-primary)', margin: 0 }}>Products</h1>
            <PageHelp id="products" />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Everything you sell, with its colours, sizes and prices.</p>
        </div>
        {/* The main action stays beside the title; the tools sit in their own row under it. */}
        {can('product:create') && (
          <button
            className="btn-primary"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', whiteSpace: 'nowrap' }}
            onClick={() => navigate(resumePath())}
          >
            <Plus size={16} />
            Add Product
          </button>
        )}
      </div>

      <div className="pp-actions">
          <Select
            className="input-field"
            style={{ width: '150px' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {/* Drafts had no filter of their own, which mattered more than it looks: a
                bulk import creates drafts by design -- a spreadsheet carries no
                photographs -- and this shop has 123 of them against 4 published. There was
                no way to list the ones still waiting to go live, and therefore no way to
                work through them. The API already accepted any status; only the options
                were missing. */}
            <option value="">Active & Drafts</option>
            <option value="DRAFT">Drafts only</option>
            <option value="ACTIVE">Published only</option>
            <option value="ARCHIVED">Archived</option>
            <option value="TRASHED">Trash</option>
          </Select>
          {/* On a phone these three are one "More" button (tiles in a sheet): stacked, they pushed the list off the
              first screen (9 Dec). Two imports, deliberately separate: "Import Updates" edits stock and prices on
              variants that already exist, matched on SKU; "Import Products" creates and updates whole products. */}
          <MoreActions title="Products: more" items={[
            { key: 'export', label: 'Export', icon: FileOutput, onClick: () => askExport({ what: 'the product list', count: products.length, holds: 'prices and stock' }, handleExport), disabled: !products.length, hint: 'Download the list for Excel' },
            can('inventory:adjust') && { key: 'updates', label: 'Import Updates', icon: FileInput, onClick: () => setIsBulkUpdateModalOpen(true), hint: 'New stock or reorder levels from a file' },
            (can('product:create') || canEdit) && { key: 'import', label: 'Import Products & Photos', icon: FileSpreadsheet, onClick: () => setIsImportOpen(true), hint: 'Many products from a sheet', data: { 'data-import-products': '' } }
          ]} />
          {/* "Add photos" was a second button for the same job (2 Dec 2026, owner: "add photos also should be in
              import products, all one functionality -- separate is confusing for the client"). Photos dropped on
              the import alone go on the products you already have, matched by SKU or product code. */}
      </div>

      <div className="pf-sticky">
      <div className="pf-top">
        <label className="pf-search" htmlFor="product-search">
          <Search size={16} aria-hidden="true" />
          <input id="product-search" type="search" value={searchText} onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search name, code, SKU, barcode or colour" autoComplete="off" />
        </label>
      </div>
      <ProductFilters facets={firstPage?.facets} value={filters} onChange={setFilters} />
      <ActiveFilters value={filters} onChange={setFilters} onClearAll={clearAll} />

      {/* Appears only when something is chosen, and says what it will do to what. A bar that
          is always there with "0 selected" is a bar that is always in the way. */}
      {/* The tick bar (redone 9 Dec, owner: "not in good layout"): what is ticked and Clear on one line, then the
          actions -- on a phone one "Actions" button opening them as tiles, with Publish beside it, and the bar
          pinned to the bottom of the screen so it stays in reach while ticking further down the list. */}
      {canEdit && selected.size > 0 && (
        <div className="bulk-bar" role="region" aria-label="Ticked products">
          <div className="bulk-head">
            <strong>{selected.size} selected</strong>
            <span>
              {[draftsSelected.length > 0 && `${draftsSelected.length} draft${draftsSelected.length === 1 ? '' : 's'}`,
                liveSelected.length > 0 && `${liveSelected.length} published`,
                binnedSelected.length > 0 && `${binnedSelected.length} in Trash`].filter(Boolean).join(' · ')}
            </span>
            {/* On a phone the list has no heading row, so its "tick all" box lives here. */}
            {!allOnPageSelected && <button type="button" className="bulk-clear bulk-all" onClick={toggleAll}>Select all {products.length}</button>}
            <button type="button" className="bulk-clear" onClick={() => setSelected(new Set())}>Clear</button>
          </div>
          <div className="bulk-actions">
            <MoreActions title={`${selected.size} selected`} label="Actions" items={[
              /* Only published pieces: a shopper could not see a draft. */
              can('reel_link:manage') && onlineSelected.length > 0 && { key: 'reel', label: `Add ${onlineSelected.length} to reel link`, icon: Clapperboard, onClick: () => setReelOpen(true), hint: 'One link to these pieces' },
              can('tryon:generate') && sareesSelected.length > 0 && { key: 'shots', label: shotsBusy ? 'Starting…' : `Make product photos (${sareesSelected.length})`, icon: Camera, onClick: runShots, disabled: shotsBusy, hint: photoLimit?.shots ? 'Limit reached: they will wait' : 'The 3 saree views' },
              onlineSelected.length > 0 && { key: 'off', label: `Stop selling ${onlineSelected.length} online`, icon: Globe, onClick: () => runOnline(false), disabled: bulkOnline.isPending, hint: 'Till only' },
              tillOnlySelected.length > 0 && { key: 'on', label: bulkOnline.isPending ? 'Saving…' : `Sell ${tillOnlySelected.length} online`, icon: Globe, onClick: () => runOnline(true), disabled: bulkOnline.isPending, hint: 'Till and online' },
              liveSelected.length > 0 && { key: 'draft', label: `Unpublish ${liveSelected.length}`, icon: EyeOff, onClick: () => runBulk('DRAFT'), disabled: bulkStatus.isPending, hint: 'Back to draft' },
              can('product:delete') && binnableSelected.length > 0 && { key: 'trash', label: bulkTrash.isPending ? 'Moving…' : `Move ${binnableSelected.length} to Trash`, icon: Trash2, onClick: runTrash, disabled: bulkTrash.isPending, hint: 'Can be restored' },
              can('product:delete') && binnedSelected.length > 0 && { key: 'restore', label: bulkRestore.isPending ? 'Restoring…' : `Restore ${binnedSelected.length}`, icon: RotateCcw, onClick: runRestore, disabled: bulkRestore.isPending, hint: 'Back as they were' },
              isOwner && binnedSelected.length > 0 && { key: 'forever', label: bulkForever.isPending ? 'Deleting…' : `Delete ${binnedSelected.length} forever`, icon: Trash2, onClick: runForever, disabled: bulkForever.isPending, danger: true, hint: 'Cannot be undone' }
            ]} />
            {draftsSelected.length > 0 && (
              <button className="btn-primary" onClick={() => runBulk('ACTIVE')} disabled={bulkStatus.isPending}>
                {bulkStatus.isPending ? 'Publishing…' : `Publish ${draftsSelected.length}`}
              </button>
            )}
          </div>
        </div>
      )}

      {/*
        The switch. Two buttons rather than a dropdown: there are two choices, both are one
        word, and a menu to pick between two things is a menu nobody opens twice.
      */}
      {!isLoading && !isError && meta && (
        <div className="pf-count-line">
          <span aria-live="polite" style={{ opacity: isFetching && !isFetchingNextPage ? 0.6 : 1 }}>
            {meta.total === meta.everything ? `${meta.total} ${meta.total === 1 ? 'product' : 'products'}` : `${meta.total} of ${meta.everything} products`}
            {' · '}{meta.colours} {meta.colours === 1 ? 'colour' : 'colours'}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <SortMenu sort={sort} onChange={(s) => setParam({ sort: s === 'new' ? '' : s })} />
            {products.length > 0 && <span style={{ display: 'flex', gap: '6px' }}>
          {[
            { id: 'table', label: 'List', Icon: List },
            { id: 'grid', label: 'Photos', Icon: LayoutGrid }
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => chooseView(id)}
              aria-pressed={view === id}
              title={id === 'grid' ? 'See the photographs' : 'See the details'}
              className={view === id ? 'btn-primary' : 'btn-secondary'}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '13px' }}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
            </span>}
          </span>
        </div>
      )}

      </div>

      {view === 'grid' && !isLoading && !isError && products.length > 0 ? (
        <div className="grid-container">
          <ProductGrid
            products={products}
            selected={selected}
            onToggle={canEdit ? toggleOne : undefined}
            onOpen={(id) => navigate(`/products/${id}`)}
          />
        </div>
      ) : (
      <div className="table-container" style={{ overflowX: 'auto' }}>
        {isLoading ? (
          <PageLoader text="Loading products..." />
        ) : isError ? (<LoadFailed what="products" error={error} onRetry={refetch} />) : products.length === 0 ? (
          filtering ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', display: 'grid', gap: '10px', justifyItems: 'center' }}>
              <p style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)' }}>Nothing matches all of these.</p>
              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>Take off a filter above, or start again.</p>
              <button type="button" className="btn-secondary" onClick={clearAll}>Clear all filters</button>
            </div>
          ) : (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No products added yet.
          </div>
          )
        ) : (
          <motion.table className="phone-cards cards-tight" variants={container} initial="hidden" animate="show" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr>
                {/* Selecting is only for publishing in bulk, so it goes when publishing does. */}
                {canEdit && <th style={{ width: '44px' }}>
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleAll}
                    aria-label="Select every product on this page"
                    title="Select every product on this page"
                    style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                  />
                </th>}
                <th>Product</th>
                <th>Type</th>
                <th>Variants</th>
                <th>Stock Units</th>
                <th>Base Price</th>
                <th>Status</th>
                <th>Online</th>
              </tr>
            </thead>
            <tbody>
              {products.map(product => (
                /* The selected background is inline and so beats the shared hover rule, which is
                   right: a ticked row should stay marked while the pointer moves over it. */
                <motion.tr
                  variants={item}
                  key={product.id}
                  {...rowLink(() => navigate(`/products/${product.id}`), { label: `Open ${product.title}` })}
                  style={{ background: selected.has(product.id) ? 'var(--bg-input)' : undefined }}
                >
                  {/* stopPropagation: the whole row opens the product, and a tick that also
                      navigated away would make selecting more than one impossible. */}
                  {canEdit && <td className="card-tick" onClick={(e) => e.stopPropagation()} style={{ width: '44px' }}>
                    <label>
                      <input
                        type="checkbox"
                        checked={selected.has(product.id)}
                        onChange={() => toggleOne(product.id)}
                        aria-label={`Select ${product.title}`}
                        style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                      />
                    </label>
                  </td>}
                  <td className="card-main">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {/* Its photo (20 Dec 2026): every row was the same grey box, so the list could not be scanned by eye. */}
                      <div style={{ width: '40px', height: '40px', background: 'var(--bg-input)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                        {(product.searchedColour?.photoUrl || product.coverImageUrl || product.colours?.find?.(c => c?.photoUrl)?.photoUrl)
                          ? <img src={product.searchedColour?.photoUrl || product.coverImageUrl || product.colours.find(c => c?.photoUrl).photoUrl} alt="" loading="lazy" width="40" height="40" style={{ width: '40px', height: '40px', objectFit: 'cover' }} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                          : <Package size={20} color="var(--text-secondary)" />}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        {/* A very long name used to stretch the table until CATEGORY, STOCK and
                            STATUS were off the screen for every row. */}
                        <p style={{ margin: 0, fontWeight: '500', fontSize: '14px', maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={product.title}>{product.title}</p>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{product.productCode}</span>
                      </div>
                    </div>
                  </td>
                  {/* What the shop calls it (Saree, Lehenga); the old category column said WOMEN on every row. */}
                  <td>{product.dressType || categoryWord(product.category)}</td>
                  <td data-label="Variants">{product.variantSummary?.variantCount || 0}</td>
                  <td data-label="Stock" style={{ color: product.variantSummary?.lowStockVariants > 0 ? 'var(--accent-danger)' : 'inherit', fontWeight: '500' }}>
                    {/* A service keeps no stock: "Service", not a 0 that reads as sold out (17 Dec 2026, the walk). */}
                    {product.isService ? <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>Service</span>
                      : isMeasured(product.soldBy) ? formatQty(product.variantSummary?.totalUnits || 0, product.soldBy) : (product.variantSummary?.totalUnits || 0)}
                  </td>
                  <td style={{ fontWeight: '500', whiteSpace: 'nowrap' }}>{isMeasured(product.soldBy) ? formatPrice(product.basePrice, product.soldBy) : formatRupees(product.basePrice)}</td>
                  <td className="card-state">
                    <span style={{ 
                      padding: '4px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: '600', textTransform: 'uppercase',
                      backgroundColor: product.status === 'ACTIVE' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(255, 255, 255, 0.05)',
                      color: product.status === 'ACTIVE' ? 'var(--accent-success)' : 'var(--text-secondary)'
                    }}>
                      {product.status}
                    </span>
                  </td>
                  {/* Sell online (PLAN-sell-online.md): only a published product for sale has a choice. */}
                  <td className={product.status !== 'ACTIVE' || product.sellInShop === false ? 'card-open' : undefined} data-label="Online" style={{ whiteSpace: 'nowrap', fontSize: '13px' }}>
                    {product.status !== 'ACTIVE' || product.sellInShop === false
                      ? <span style={{ color: 'var(--text-muted)' }}>—</span>
                      : product.sellOnline === false
                        ? <span style={{ color: 'var(--text-secondary)' }}>Till only</span>
                        : <span style={{ color: 'var(--accent-success)', fontWeight: 500 }}>On</span>}
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </motion.table>
        )}
      </div>
      )}

      {hasNextPage && meta && (
        <div className="pf-more">
          <button type="button" className="btn-secondary" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? 'Loading…' : `Show ${Math.min(meta.limit, meta.total - products.length)} more · ${products.length} of ${meta.total} shown`}
          </button>
        </div>
      )}

      {/* Room at the END of the page for the tick bar pinned over the bottom on a phone (above the list it left a gap). */}
      {canEdit && selected.size > 0 && <div className="bulk-spacer" aria-hidden="true" />}

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ isOpen: false })}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
        confirmStyle={confirmState.confirmStyle}
        requireTypeToConfirm={confirmState.requireTypeToConfirm ?? null}
      />

      <BulkUpdateModal 
        isOpen={isBulkUpdateModalOpen} 
        onClose={() => setIsBulkUpdateModalOpen(false)} 
      />

      <ProductImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImported={() => refetch?.()}
        onAddPhotos={canEdit ? (links, files) => { setIsImportOpen(false); setSheetFiles(files || null); setPhotosFor(links || []); } : undefined}
        onPhotosOnly={canEdit ? (files) => { setIsImportOpen(false); setStartFiles(files); setPhotosFor([]); } : undefined}
        onAddMany={can('product:create') ? () => navigate('/products/add-many') : undefined}
      />

      <AddToReelDialog
        isOpen={reelOpen}
        onClose={() => setReelOpen(false)}
        productIds={onlineSelected.map(p => p.id)}
        onDone={() => setSelected(new Set())}
      />

      <BulkPhotosModal
        isOpen={photosFor !== null}
        photoLinks={photosFor || []}
        sheetFiles={sheetFiles}
        startFiles={startFiles}
        onClose={() => { setPhotosFor(null); setSheetFiles(null); setStartFiles(null); refetch?.(); }}
        onDone={() => refetch?.()}
      />
    </div>
    </>
  );
}
