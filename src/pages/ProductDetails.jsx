import { categoryWord } from '../lib/categoryWord';
import { moreDetailsOf } from '../components/products/MoreDetails';
import { gstWords } from '../components/products/GstChoice';
import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { formatRupees, countable } from '../utils/money';
import CountUp from '../components/common/CountUp';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Package, Box, History, Image as ImageIcon, ImageOff, Copy, CheckCircle2, Shirt, Pencil, Printer, Archive, Trash2 } from 'lucide-react';
import MoreActions from '../components/common/MoreActions';
import { bulkDeleteProductsForever } from '../services/product.service';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import ProductOverviewEditor from '../components/ProductOverviewEditor';
import TryOnTagSheet from '../components/TryOnTagSheet';
import {
  useProduct as useProductHook,
  useArchiveProduct,
  useRestoreProduct,
  useTrashProduct,
  useHardDeleteProduct,
  useUpdateProduct
} from '../hooks/useProducts';
import VariantTable from '../components/VariantTable';
import ImageGallery from '../components/ImageGallery';
import TransactionHistory from '../components/TransactionHistory';
import StockMovementModal from '../components/StockMovementModal';
import PageLoader from '../components/PageLoader';
import ConfirmModal from '../components/ConfirmModal';
import CounterTryOn from '../components/CounterTryOn';
import ProductShopifyCard from '../components/ProductShopifyCard';
import ProductSellOnlineCard from '../components/ProductSellOnlineCard';
import ProductTryOnsCard from '../components/ProductTryOnsCard';
import { usePermission } from '../hooks/usePermission';
import { useGoBack } from '../hooks/useGoBack';
import { isMeasured, formatQty, formatPrice } from '../lib/units';
import NotHere from '../components/common/NotHere';
import PageHelp from '../components/common/PageHelp';
import GoogleBox from '../components/products/GoogleBox';
import { useCatalogData } from '../hooks/useCatalogConfig';
import { dateShown } from '../lib/dates.js';

/** A count shown as the plain number it always was (no grouping), whole while it counts up. */
const whole = (v) => String(Math.round(v));

/** The status in words, not capitals (9 Dec). */
const STATUS_WORDS = { ACTIVE: 'Live', DRAFT: 'Draft', ARCHIVED: 'Archived', TRASHED: 'In the Trash' };

export default function ProductDetails() {
  // Fabric details (16 Dec 2026) are kept as keys; the shop's lists give their words.
  const { fabricLabel } = useCatalogData();
  const { id } = useParams();
  const navigate = useNavigate();
  const goBack = useGoBack('/products');
  const { can, isOwner } = usePermission();
  const canEdit = can('product:update');
  const canRemove = can('product:delete');
  const canSeeStock = can('inventory:view');
  // A barcode scan deep-links here as /products/:id?tab=variants&variant=<id>, so the tab
  // opens on the scanned variant instead of dumping the user on Overview to hunt for it.
  const [searchParams] = useSearchParams();
  const scannedVariantId = searchParams.get('variant');
  const [activeTab, setActiveTab] = useState(() => searchParams.get('tab') || 'overview');
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [tryingOn, setTryingOn] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [editing, setEditing] = useState(false);
  const [taggingUp, setTaggingUp] = useState(false);
  
  const [confirmState, setConfirmState] = useState({ isOpen: false });
  const archiveMutation = useArchiveProduct();
  const restoreMutation = useRestoreProduct();
  const trashMutation = useTrashProduct();
  const hardDeleteMutation = useHardDeleteProduct();
  const updateMutation = useUpdateProduct();

  /*
   * The Images tab flows with the page; the editor lives on Overview. Switching to it on Edit
   * means the button never opens a form the reader cannot see.
   */
  const startEditing = () => { setActiveTab('overview'); setEditing(true); };

  /**
   * Save, and say what actually happened -- including the part nobody asked about out loud.
   *
   * A shopkeeper changing the global price cares whether the variants moved with it, and the
   * server is the only thing that knows how many did. Reporting it in the confirmation is the
   * difference between trusting the screen and going to check.
   */
  const saveDetails = async (patch) => {
    try {
      const res = await updateMutation.mutateAsync({ id: product.id, data: patch });
      // api unwraps to the body, so res is { success, data }.
      const moved = res?.data?.variantsRepriced ?? 0;
      toast.success(moved > 0
        ? `Saved. ${moved} variant${moved === 1 ? '' : 's'} took the new price.`
        : 'Saved.');
      setEditing(false);
    } catch {
      // useUpdateProduct already shows the reason; leaving the form open keeps their typing.
    }
  };

  const handleCopy = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const { data, isLoading, isError, error, refetch } = useProductHook(id);
  const product = data?.data;

  const trashedAt = product?.trashedAt ? new Date(product.trashedAt) : null;
  const deletableFrom = product?.status === 'TRASHED' && !product?.canHardDelete && trashedAt
    && /7 days/.test(product?.hardDeleteReason || '')
    ? new Date(trashedAt.getTime() + 7 * 86400000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  if (isLoading) return <PageLoader text="Loading product details..." />;
  if (isError || !product) return <NotHere what="product" back="/products" backLabel="Back to products" error={isError ? error : null} onRetry={refetch} />;

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Package },
    { id: 'variants', label: 'Variants', icon: Box },
    { id: 'images', label: 'Images', icon: ImageIcon },
    canSeeStock && { id: 'inventory', label: 'Inventory History', short: 'History', icon: History }
  ].filter(Boolean);

  const handleAction = (type) => {
    switch (type) {
      case 'publish': {
        // Said plainly when the product has nothing to show. Not refused -- a shop that
        // sells over the counter has no use for photographs, and the storefront is optional.
        // But publishing a saree with no picture is nearly always an oversight, and this is
        // the last moment anyone would notice.
        const variantCount = product.variantSummary?.variantCount || 0;
        const unphotographed = product.variantSummary?.variantsWithoutImages || 0;
        const noPhotos = !(product.imageCount > 0);
        const noVariants = variantCount === 0;
        const doPublish = () => updateMutation.mutate(
          { id, data: { status: 'ACTIVE' } },
          { onSuccess: () => toast.success(`${product.title} is live`) }
        );

        // "This product has photographs" was too coarse a question. A saree with three photos
        // of the red one and none of the blue passed it, and the customer who picks blue is
        // shown red. What matters is how many sizes and colours have nothing of their own.
        const missing = [
          noVariants && 'no sizes or colours',
          noPhotos
            ? 'no photographs at all'
            : unphotographed > 0 &&
              `${unphotographed} of its ${variantCount} sizes and colours with no photograph`
        ].filter(Boolean);

        if (missing.length) {
          setConfirmState({
            isOpen: true,
            title: `Publish ${product.title}?`,
            message: `This product has ${missing.join(', and ')}. It will go live as it is — customers and the try-on code will find it. You can add what is missing first and publish afterwards.`,
            confirmText: 'Publish anyway',
            confirmStyle: 'warning',
            onConfirm: () => { doPublish(); setConfirmState({ isOpen: false }); }
          });
        } else {
          doPublish();
        }
        break;
      }
      case 'unpublish': {
        // Asked first (20 Dec 2026): a draft is off the till AND the online shop at once, and one tap took a kurti with
        // 13 pieces off the counter. "Till only" (Where it is sold) is the gentler choice, and the pop-up says so.
        const units = product.variantSummary?.totalUnits || 0;
        setConfirmState({
          isOpen: true,
          title: `Stop selling ${product.title} everywhere?`,
          message: `As a draft it cannot be sold at the till or online${units > 0 ? `, though ${units} ${units === 1 ? 'piece is' : 'pieces are'} in stock` : ''}. To keep selling it at the counter and only hide it online, choose "Till only" under Where it is sold instead.`,
          confirmText: 'Make it a draft',
          confirmStyle: 'danger',
          onConfirm: () => {
            updateMutation.mutate(
              { id, data: { status: 'DRAFT' } },
              { onSuccess: () => toast.success(`${product.title} is back to a draft`) }
            );
            setConfirmState({ isOpen: false });
          }
        });
        break;
      }
      case 'archive':
        archiveMutation.mutate(id);
        break;
      case 'restore':
        restoreMutation.mutate(id);
        break;
      case 'trash': {
        // Say what it means for THIS product, not in the abstract. "Hidden from operations"
        // is not a sentence anybody running a shop would say, and it does not mention that
        // this particular product is holding stock -- 23 pieces, in the case that prompted
        // this. Whether stock is involved is the thing that decides if trashing is a tidy-up
        // or a mistake.
        const units = product.variantSummary?.totalUnits || 0;
        const stockLine = units > 0
          ? ` It still has ${units} ${units === 1 ? 'piece' : 'pieces'} in stock, and those stay where they are — trashing does not write them off.`
          : '';
        setConfirmState({
          isOpen: true,
          title: 'Move to Trash',
          message:
            `"${product.title}" will stop appearing when you take stock in or out, raise a purchase order, or sell.` +
            stockLine +
            ' You can put it back from the Trash tab at any time.',
          confirmText: 'Move to Trash',
          confirmStyle: 'danger',
          // mutate, not mutateAsync. The page behind this modal now changes the moment the
          // action is taken, so holding the modal open for the round trip put a "Working..."
          // button on top of a page that already said TRASHED -- measured at about ten
          // seconds of the two contradicting each other. A failure rolls the page back and
          // says so, which is the honest signal; the modal has done its job once the
          // question is answered.
          onConfirm: () => { trashMutation.mutate(id); }
        });
        break;
      }
      case 'forever': {
        setConfirmState({
          isOpen: true,
          title: `Delete ${product.title} forever?`,
          message: 'Its photos, stock and stock history go too, for good. This cannot be undone. If it is on a bill or a purchase order it is kept, for your records.',
          confirmText: 'Delete forever',
          confirmStyle: 'danger',
          requireTypeToConfirm: 'DELETE',
          onConfirm: async () => {
            const r = await bulkDeleteProductsForever([id]).catch((e) => { toast.error(e?.message || 'It could not be deleted just now.'); return null; });
            if (!r) return;
            if (r.deleted) { toast.success(`${product.title} deleted forever.`); navigate('/products?status=TRASHED'); }
            else { toast.error(r.kept?.[0]?.why || 'It could not be deleted.'); setConfirmState({ isOpen: false }); }
          }
        });
        break;
      }
      case 'hardDelete': {
        const variants = product.variantSummary?.variantCount || 0;
        setConfirmState({
          isOpen: true,
          title: 'Permanently Delete',
          message:
            `"${product.title}" (${product.productCode}) will be erased for good, along with ` +
            `${variants} ${variants === 1 ? 'size/colour' : 'sizes and colours'} and every photograph of it. ` +
            'There is no undo and no copy kept anywhere. If you only want it out of the way, cancel this and leave it in the Trash instead.',
          confirmText: 'Delete Permanently',
          confirmStyle: 'danger',
          requireTypeToConfirm: 'CONFIRM',
          // This one keeps waiting on purpose: it is irreversible, and it navigates away.
          // Leaving the page before knowing it actually happened is how you end up unsure
          // whether a thing still exists.
          onConfirm: () => hardDeleteMutation.mutateAsync(id).then(() => navigate('/products'))
        });
        break;
      }
    }
  };

  const container = {
    hidden: { opacity: 1 },   // no entrance of its own: the page fades in once, as one (1 Dec)
    show: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const item = {
    hidden: { opacity: 1, y: 0 },
    show: { opacity: 1, y: 0 }
  };

  /*
   * Which tab is taller than a screen by its nature.
   *
   * The others are a form, a table and a list: they fit, and scrolling them inside a page of
   * fixed height is the right shape. The Images tab is a section per colour and is taller than
   * any screen the moment a product has three of them, so it flows with the page instead.
   *
   * Decided here because this page is what hands out the height.
   *
   * "Flows with the page" needs something to scroll, and on a desktop nothing did: the shell
   * gives .main-content overflow hidden on purpose, and only below 768px does it scroll instead.
   * So on a laptop the Images tab grew past the bottom of the window and was clipped, with no
   * scrollbar and no way to reach the photographs below the first row. Reported on a Kanchi silk
   * with four views per colour. .page-scroll (the Reports and Day Book fix) makes this page its
   * own scroller on wide screens and switches itself off on phones, where .main-content already
   * scrolls. The other tabs fit the height exactly, so nothing changes for them.
   */
  // Every tab flows now (23 Oct): "the other tabs fit the height exactly" stopped being true -- on a
  // 1366x700 laptop the Overview panel scrolled in a 279px box. One scroll for the whole page instead.
  const flowingTab = true;

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="page-scroll"
      style={{ display: 'flex', flexDirection: 'column', gap: '24px', minHeight: '100%' }}>
      
      {/*
        The header, one layout per device (owner 9 Dec: "redesign this", "according to device"). It had a back arrow
        floating apart from the name, three badge styles (ACTIVE, a red capitals "1 VARIANT HAS NO IMAGE", How it works)
        and three buttons that wrapped unevenly with Move to Trash as loud as the safe ones.
          phone    back + name on one line; status . code . kind . help; the photo warning; [main action][More]
          tablet / computer  the same on the left, the actions on one row on the right; Trash a quiet red word
        The owner deletes forever from here with the same rule as the Products list (in the Trash, never anything on a
        bill or purchase order); everyone else keeps the old rule and its reason.
      */}
      <motion.div variants={item} className="pd-head">
        <div className="pd-head-main">
          <div className="pd-head-top">
            <button type="button" className="pd-back" onClick={goBack} aria-label="Back"><ArrowLeft size={18} /></button>
            <h1 className="pd-title">{product.title}</h1>
          </div>
          <div className="pd-meta">
            <span className={`pd-status s-${String(product.status).toLowerCase()}`}>{STATUS_WORDS[product.status] ?? product.status}</span>
            <span>{product.productCode}</span>
            {product.category && <span>{String(product.category).charAt(0) + String(product.category).slice(1).toLowerCase()}</span>}
          {/*
              How many sizes and colours have no photograph of their own -- the thing to know BEFORE Publish, not after a
              customer picks blue and is shown the red saree. A line that takes you to the Images tab, which lists them.
            */}
            {product.variantSummary?.variantsWithoutImages > 0 && (
              <button type="button" className="pd-missing" onClick={() => setActiveTab('images')} title="See which sizes and colours have no photo">
                <ImageOff size={15} />
                <span className="pd-miss-long">{product.variantSummary.variantsWithoutImages} {product.variantSummary.variantsWithoutImages === 1 ? 'size or colour has' : 'sizes or colours have'} no photo</span>
              <span className="pd-miss-short">{product.variantSummary.variantsWithoutImages} without photo</span>
                {/* Only to someone who may add one (16 Dec 2026): the line still shows which colours lack a photo. */}
                {canEdit && <b>Add photo</b>}
              </button>
            )}
            <PageHelp id="product" />
          </div>
        </div>

        <div className="pd-actions">
          {/* Publish for a draft (a bulk import arrives as drafts and had no way to go live); Unpublish for a live one;
              Restore for one archived or in the Trash. The one main action; the rest under More on a phone. */}
          {canEdit && product.status === 'DRAFT' && (
            <button className="btn-primary" disabled={updateMutation.isPending} onClick={() => handleAction('publish')}>
              {updateMutation.isPending ? 'Publishing…' : 'Publish'}
            </button>
          )}
          {canEdit && product.status === 'ACTIVE' && (
            <button className="btn-secondary" disabled={updateMutation.isPending} onClick={() => handleAction('unpublish')}
              title="Take it off the storefront, keeping the product and its stock">
              {updateMutation.isPending ? 'Working…' : 'Unpublish'}
            </button>
          )}
          {canRemove && (product.status === 'ARCHIVED' || product.status === 'TRASHED') && (
            <button className="btn-secondary" onClick={() => handleAction('restore')}>Restore</button>
          )}
          <MoreActions title={product.title} label="More" items={[
            canRemove && (product.status === 'ACTIVE' || product.status === 'DRAFT') && { key: 'archive', label: 'Archive', icon: Archive, onClick: () => handleAction('archive'), hint: 'Out of the way, kept as it is' },
            canRemove && product.status !== 'TRASHED' && { key: 'trash', label: 'Move to Trash', icon: Trash2, onClick: () => handleAction('trash'), hint: 'Can be restored', danger: true, className: 'pd-quiet-danger' },
            canRemove && product.status === 'TRASHED' && (isOwner || product.canHardDelete) && { key: 'forever', label: 'Delete forever', icon: Trash2, onClick: () => handleAction(isOwner ? 'forever' : 'hardDelete'), hint: 'Cannot be undone', danger: true }
          ]} />
          {canRemove && product.status === 'TRASHED' && !isOwner && !product.canHardDelete && (
            // Not pressable, with the reason under it -- and, while it is only the days in the Trash, the date it can go.
            <span id="hard-delete-reason" className="pd-why">
              Only the shop owner can delete it forever{product.hardDeleteReason ? `: ${product.hardDeleteReason}` : '.'}
              {deletableFrom && <>{' '}From <strong>{deletableFrom}</strong>.</>}
            </span>
          )}
        </div>
      </motion.div>

      {/* Stats Summary */}
      <motion.div variants={item} className="mobile-2-col-grid mobile-stat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', flexShrink: 0 }}>
        <div className="glass-panel" style={{ padding: '20px' }}>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>{isMeasured(product.soldBy) ? 'Price per metre' : 'Base Price'}</p>
          <h2 style={{ fontSize: '24px', margin: '8px 0 0' }}>{isMeasured(product.soldBy)
            ? <CountUp value={Number(product.basePrice ?? 0)} format={(v) => formatPrice(v, product.soldBy)} />
            : <CountUp value={countable(product.basePrice)} format={formatRupees} />}</h2>
          {product.sellInShop === false && (
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>A material: counted and used, not sold in your shops.</p>
          )}
        </div>
        <div className="glass-panel" style={{ padding: '20px' }}>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Total Variants</p>
          <h2 style={{ fontSize: '24px', margin: '8px 0 0' }}><CountUp value={product.variantSummary?.variantCount || 0} format={whole} /></h2>
        </div>
        <div className="glass-panel" style={{ padding: '20px' }}>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>{isMeasured(product.soldBy) ? 'Total stock' : 'Total Stock Units'}</p>
          <h2 style={{ fontSize: '24px', margin: '8px 0 0' }}>{isMeasured(product.soldBy)
            ? <CountUp value={product.variantSummary?.totalUnits || 0} format={(v) => formatQty(v, product.soldBy)} />
            : <CountUp value={product.variantSummary?.totalUnits || 0} format={whole} />}</h2>
        </div>
        <div className="glass-panel" style={{ padding: '20px', border: product.variantSummary?.lowStockVariants > 0 ? '1px solid var(--accent-danger)' : '' }}>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Low Stock Variants</p>
          <h2 style={{ fontSize: '24px', margin: '8px 0 0', color: product.variantSummary?.lowStockVariants > 0 ? 'var(--accent-danger)' : 'inherit' }}>
            <CountUp value={product.variantSummary?.lowStockVariants || 0} format={whole} />
          </h2>
        </div>
      </motion.div>

      <motion.div variants={item} style={{ flexShrink: 0 }}>
        <ProductSellOnlineCard product={product} canEdit={canEdit} />
      </motion.div>

      {/* Only with a Shopify store connected; its wrapper goes too, so a shop without one sees no gap (10 Dec 2026). */}
      <motion.div variants={item} className="pd-maybe" style={{ flexShrink: 0 }}>
        <ProductShopifyCard productId={product.id} canEdit={canEdit} isService={!!product.isService} />
      </motion.div>

      <motion.div variants={item} style={{ flexShrink: 0 }}>
        <ProductTryOnsCard productId={product.id} />
      </motion.div>

      {/* Tabs */}
      {/* On a phone the four fit one row (they scrolled sideways, and "Inventory History" broke onto two lines; 9 Dec). */}
      <motion.div variants={item} className="pd-tabs" style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-light)', flexShrink: 0, overflowX: 'auto' }}>
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                padding: '12px 24px',
                background: 'transparent',
                borderBottom: `2px solid ${isActive ? 'var(--text-primary)' : 'transparent'}`,
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontWeight: isActive ? '600' : '400',
                transition: 'all 0.2s',
                position: 'relative'
              }}
            >
              <Icon size={16} />
              {tab.short ? <><span className="pd-tab-long">{tab.label}</span><span className="pd-tab-short">{tab.short}</span></> : tab.label}
              {isActive && (
                <motion.div layoutId="activeTab" style={{ position: 'absolute', bottom: -2, left: 0, right: 0, height: 2, background: 'var(--text-primary)' }} />
              )}
            </button>
          );
        })}
      </motion.div>

      {/* Tab Content. A flowing tab grows; the rest keep the height they were built for. */}
      <motion.div variants={item} className="mobile-no-scroll"
        style={flowingTab
          ? { display: 'flex', flexDirection: 'column' }
          : { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                  <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15 }}
            className="mobile-no-scroll"
            style={flowingTab
              ? { display: 'flex', flexDirection: 'column' }
              : { flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}
          >
            {activeTab === 'overview' && (
              <div className="glass-panel mobile-no-scroll pd-panel" style={{ padding: '32px' }}>
                {/*
                  * Stacks on a phone. The Identifiers panel beside this is a fixed 280px and does
                  * not shrink, so on a 390px screen it took 280 of the 326 available and left the
                  * overview itself about fourteen pixels wide -- a column of single letters, with
                  * the panel and its QR code running off the right-hand edge where nothing could
                  * scroll to reach them.
                  */}
                <div className="mobile-col" style={{ display: 'flex', gap: '32px', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '16px' }}>
                      <h3 style={{ margin: 0 }}>Product Overview</h3>
                      {canEdit && !editing && (
                        <button className="btn-secondary" onClick={startEditing} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Pencil size={14} /> Edit details
                        </button>
                      )}
                    </div>
                    {/* A boutique item is changed here or in the boutique app (27 Nov 2026): both stay the same. */}
                    {product.priceOwner === 'BOUTIQUE' && (
                      <p data-testid="boutique-managed" style={{ margin: '-8px 0 16px', fontSize: '13px', color: 'var(--text-muted)' }}>
                        Also in your boutique app. Changes you make here show there too.
                      </p>
                    )}

                    {editing ? <ProductOverviewEditor
                        product={product}
                        saving={updateMutation.isPending}
                        onCancel={() => setEditing(false)}
                        onSave={saveDetails}
                      /> : <>
                    <p style={{ color: 'var(--text-secondary)', lineHeight: '1.6' }}>{product.description || 'No description provided.'}</p>

                    <div className="pd-facts" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '24px', marginTop: '32px' }}>
                      {product.brand && (
                        <div>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Brand</p>
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{product.brand}</p>
                        </div>
                      )}
                      {product.category && (
                        <div>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Category</p>
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{categoryWord(product.category)}</p>
                        </div>
                      )}
                      {product.productType && (
                        <div>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Type</p>
                          {/* Plain words (20 Dec 2026), not the stored code READY_TO_WEAR. */}
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{({ READY_TO_WEAR: 'Ready to wear', UNSTITCHED: 'Unstitched', STITCHED: 'Stitched' })[product.productType] ?? String(product.productType).replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}</p>
                        </div>
                      )}
                      {product.dressType && (
                        <div>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Dress Style</p>
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{product.dressType}</p>
                        </div>
                      )}
                      {/*
                        Tax, shown whether it is set or not.

                        Every other row here hides when empty, which is right for a brand or a
                        craft -- an absent one says nothing. An absent HSN is the opposite: it is
                        the reason a tax invoice cannot be issued for this product, and hiding it
                        would leave a shopkeeper looking for a setting that is not on the screen.
                      */}
                      <div>
                        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>HSN code</p>
                        <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{product.hsnCode || 'Not set'}</p>
                      </div>
                      <div>
                        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>GST rate</p>
                        <p style={{ fontWeight: '500', margin: '4px 0 0' }}>
                          {gstWords(product)}
                        </p>
                      </div>
                      {product.fabric && (
                        <div>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Fabric</p>
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{product.fabric}</p>
                        </div>
                      )}
                      {product.craft && (
                        <div>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Craft / work</p>
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{product.craft}</p>
                        </div>
                      )}
                      {/* More about it (30 Nov 2026): occasion, weave, pattern, border, blouse -- only those set. */}
                      {moreDetailsOf(product, fabricLabel).map(([label, v]) => (
                        <div key={label} data-more-detail>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>{label}</p>
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{v}</p>
                        </div>
                      ))}
                      {product.gender && (
                        <div>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Target Gender</p>
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{product.gender}</p>
                        </div>
                      )}
                      {product.ageGroup && (
                        <div>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Age Group</p>
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{product.ageGroup}</p>
                        </div>
                      )}
                      {product.weight && (
                        <div>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Weight</p>
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{product.weight}</p>
                        </div>
                      )}
                      {product.dimensions && (
                        <div>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Dimensions</p>
                          <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{product.dimensions}</p>
                        </div>
                      )}
                      <div>
                        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Status</p>
                        <span style={{ 
                          display: 'inline-block',
                          marginTop: '4px',
                          padding: '4px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: '600', textTransform: 'uppercase',
                          backgroundColor: product.status === 'ACTIVE' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(255, 255, 255, 0.05)',
                          color: product.status === 'ACTIVE' ? 'var(--accent-success)' : 'var(--text-secondary)'
                        }}>
                          {product.status}
                        </span>
                      </div>
                      <div>
                        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Created At</p>
                        <p style={{ fontWeight: '500', margin: '4px 0 0' }}>{dateShown(product.createdAt)}</p>
                      </div>
                    </div>
                    </>}
                  </div>
                  <div style={{ flexShrink: 0, width: '280px', padding: '16px', background: 'var(--bg-input)', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
                    <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', color: 'var(--text-secondary)' }}>Identifiers</h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div>
                        <span style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Product Code</span>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '600', color: 'var(--text-primary)' }}>{product.productCode}</span>
                          <button onClick={() => handleCopy(product.productCode, 'prd-code')} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px', color: 'var(--text-muted)' }} title="Copy Product Code">
                            {copiedId === 'prd-code' ? <CheckCircle2 size={16} color="#10b981" /> : <Copy size={16} />}
                          </button>
                        </div>
                      </div>
                      {/* The internal id (a long UUID) is no longer shown to the shop (20 Dec 2026): the product code is the one they use. */}
                      
                      {/* The try-on code, for printing on the garment's tag.
                          The address comes from the server (`tryOnScanUrl`), not from this
                          screen: the code gets printed and a printed tag outlives every
                          deploy, so where it points is one decision in one place. It used to
                          be assembled here as scaleezy.com/tryon/<code>, which nothing has
                          ever served -- every code printed from this screen led nowhere. */}
                      <div style={{ marginTop: '12px', paddingTop: '16px', borderTop: '1px solid var(--border-light)' }}>
                        <span style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', display: 'block', marginBottom: '8px' }}>
                          Try-On QR Code
                        </span>

                        {product.tryOnScanUrl ? (
                          <>
                            {/* The customer is often standing right here. The QR below is for the
                                one browsing alone; this is for the one at the counter. */}
                            <button className="btn-secondary" onClick={() => setTryingOn(true)}
                              disabled={!(product.imageCount > 0)}
                              title={product.imageCount > 0 ? '' : 'This product has no photograph yet, so there is nothing to try on.'}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', marginBottom: '12px', width: '100%', justifyContent: 'center' }}>
                              <Shirt size={15} /> See it on the customer
                            </button>

                            <div style={{ background: '#fff', padding: '8px', borderRadius: '8px', display: 'inline-flex' }}>
                              <QRCodeSVG value={product.tryOnScanUrl} size={120} />
                            </div>
                            {/*
                              The code on this screen is the PRODUCT's. A tag hangs on one saree,
                              so the tags carry each colour's own -- which is a different thing
                              and worth its own button rather than a print of what is shown here.
                            */}
                            <button className="btn-secondary" onClick={() => setTaggingUp(true)}
                              style={{ marginTop: '10px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <Printer size={14} /> Print tags for each colour
                            </button>
                            <p style={{ margin: '8px 0 0', fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '240px' }}>
                              {product.status === 'ACTIVE'
                                ? 'A customer scans this and sees themselves wearing it.'
                                // Worth saying here rather than letting someone print a tag
                                // and discover it in the shop: the scan resolves published
                                // products only.
                                : 'This works once the product is published — a scan finds nothing while it is a draft.'}
                            </p>
                          </>
                        ) : (
                          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)', maxWidth: '240px' }}>
                            Try-On is not switched on for your shop yet, so there is no code to print.
                          </p>
                        )}
                      </div>

                    </div>
                  </div>
                </div>
                {/* On Google (PLAN-seo.md part 2): last and quiet -- most shops never need it. */}
                <GoogleBox productId={product.id} canEdit={canEdit} />
              </div>
            )}
            
            {activeTab === 'variants' && (
              <VariantTable productId={product.id} productName={product.title} productCode={product.productCode} productCategory={product.category} productDressType={product.dressType} productBasePrice={product.basePrice} highlightVariantId={scannedVariantId} productSoldBy={product.soldBy ?? 'PIECE'} priceFromBoutique={product.priceOwner === 'BOUTIQUE'} stitchedGst={!!product.taxSlabbed} />
            )}

            {activeTab === 'images' && (
              <ImageGallery productId={product.id} dressType={product.dressType} onAddDressType={canEdit ? startEditing : undefined} />
            )}

            {activeTab === 'inventory' && canSeeStock && (
              <TransactionHistory productId={product.id} onNewTransaction={can('inventory:adjust') ? () => setIsStockModalOpen(true) : undefined} />
            )}
          </motion.div>
      </motion.div>
      
      {tryingOn && <CounterTryOn product={product} onClose={() => setTryingOn(false)} />}
      {taggingUp && <TryOnTagSheet product={product} onClose={() => setTaggingUp(false)} />}

      <StockMovementModal 
        isOpen={isStockModalOpen} 
        onClose={() => setIsStockModalOpen(false)} 
        productId={product.id} 
      />
      <ConfirmModal 
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ isOpen: false })}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
        confirmStyle={confirmState.confirmStyle}
        requireTypeToConfirm={confirmState.requireTypeToConfirm}
      />
    </motion.div>
  );
}
