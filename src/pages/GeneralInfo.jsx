import MoreDetails from '../components/products/MoreDetails';
import ServiceHelp from '../components/products/ServiceHelp';
import GstChoice from '../components/products/GstChoice';
import React from 'react';
import ConfirmModal from '../components/ConfirmModal';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useProduct } from '../context/ProductContext';
import { useCatalogData } from '../hooks/useCatalogConfig';
import Dropdown from '../components/Dropdown';
import { useSameNameProducts } from '../hooks/useProducts';
import { useBranding } from '../hooks/useBranding';
import Select from '../components/common/Select';
import WhatAreYouAdding, { whatOf, asksWhat } from '../components/products/WhatAreYouAdding';
import { useFabrics } from '../hooks/useFabrics';


export default function GeneralInfo() {
  const [askService, setAskService] = React.useState(false);
  const navigate = useNavigate();
  const { productData, updateProductData } = useProduct();
  const { dressByCategory, designTypes, materials, productTypes, categories } = useCatalogData();
  const { data: branding } = useBranding();
  const chargesGst = branding?.gstRegistration === 'REGULAR' && !!String(branding?.gstNumber ?? '').trim();

  const PRODUCT_TYPES_LABELS = productTypes.map(p => p.label ?? p);
  const unstitchedLabel = PRODUCT_TYPES_LABELS.find(t => /unstitched/i.test(t)) ?? null;
  const DRESS_TYPES = dressByCategory[productData.category] || [];
  const sameName = useSameNameProducts(productData.title, productData.id);

  // Garment or fabric (16 Nov): asked first, by a pop-up, in a shop that sells both; the fields below fit the answer.
  const { data: fabrics } = useFabrics();
  const selling = productData.selling ?? { soldBy: 'PIECE' };
  const what = whatOf(selling, fabrics);
  const isFabric = what === 'FABRIC';
  // A saree is fabric for GST (5% at any price), whatever it is called in the shop: the piece rule never applies to it.
  const gstFabricLike = isFabric || /^saree$/i.test(String(productData.dressType ?? '').trim()) || /unstitched/i.test(String(productData.productType ?? ''));
  React.useEffect(() => {
    if (gstFabricLike && productData.taxSlabbed) { updateProductData('taxSlabbed', false); updateProductData('taxRateBps', '500'); }
  }, [gstFabricLike]); // eslint-disable-line react-hooks/exhaustive-deps
  // Fabric is not a garment: no dress type, no stitching choice, no clothing tax slab, not a service.
  React.useEffect(() => {
    if (!isFabric) return;
    // Fabric by the metre is 5% (as a saree is), chosen when nothing is.
    if ((productData.taxRateBps === '' || productData.taxRateBps == null) && !productData.taxSlabbed) updateProductData('taxRateBps', '500');
    if (productData.dressType) updateProductData('dressType', '');
    if (productData.taxSlabbed) updateProductData('taxSlabbed', false);
    if (productData.isService) updateProductData('isService', false);
    if (unstitchedLabel && productData.productType !== unstitchedLabel) updateProductData('productType', unstitchedLabel);
  }, [isFabric]); // eslint-disable-line react-hooks/exhaustive-deps

  /*
   * A saree is fabric, so it is unstitched unless somebody says otherwise.
   *
   * Matched exactly rather than by "contains saree", so a stitched piece added to the catalogue
   * later -- a saree blouse, a pre-pleated saree -- is not quietly reclassified as fabric. It
   * decides the GST treatment as well as the label: unstitched fabric is 5% flat, stitched
   * apparel is 5% or 18% depending on what one piece sells for.
   *
   * Applied when the dress type is CHOSEN, never on load, and never again afterwards -- so a
   * shopkeeper who then presses READY TO WEAR keeps it.
   */
  const chooseDressType = (val) => {
    updateProductData('dressType', val);
    if (unstitchedLabel && /^saree$/i.test(String(val).trim())) {
      updateProductData('productType', unstitchedLabel);
    }
    /*
     * A saree's GST is not a choice: fabric, 5% at any price. Chosen with the dress type when nothing is chosen yet
     * (17 Dec 2026, the whole-app walk): it used to show "Saree or fabric" without choosing it, so every saree was saved
     * "GST: Not set" and, once the shop registered, billed with no tax at all. Still changeable; harmless for a shop not
     * registered, whose bills carry no GST.
     */
    if (/^saree$/i.test(String(val).trim()) && (productData.taxRateBps === '' || productData.taxRateBps == null) && !productData.taxSlabbed) updateProductData('taxRateBps', '500');
  };

  /*
   * The brand starts as the shop's own name, which is what it is for all but a few products.
   *
   * Once only, and only on a product being added: filling it in on an EDIT would silently rewrite
   * a saved product's brand the moment somebody opened it. It also waits for the name to load
   * rather than reading it on the first render, which is the mistake that left the try-on picker
   * defaulting to nothing.
   */
  const storeName = branding?.businessName ?? '';
  const brandFilled = React.useRef(false);
  React.useEffect(() => {
    if (brandFilled.current) return;
    if (productData.id || productData.brand) { brandFilled.current = true; return; }
    if (!storeName) return;
    updateProductData('brand', storeName);
    brandFilled.current = true;
  }, [storeName, productData.id, productData.brand, updateProductData]);

  return (
    <div className="animate-fade-in mobile-no-scroll" style={{ display: 'flex', flexDirection: 'column', gap: '24px', flex: 1, minHeight: 0 }}>
      <div className="glass-panel mobile-col" style={{ padding: '32px', display: 'flex', gap: '48px', flex: 1 }}>
        {/* Left Column */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <WhatAreYouAdding
            part="top"
            selling={selling}
            onChange={(v) => updateProductData('selling', v)}
            isNew={!productData.id}
            onCancel={() => navigate('/products')}
          />
          <div>
            <label className="input-label" htmlFor="gi-name">Product Name</label>
            <input
              id="gi-name"
              type="text"
              className="input-field" 
              placeholder={isFabric ? 'e.g. Kanchi silk, maroon' : 'e.g. Emerald Satin Evening Gown'}
              value={productData.title}
              maxLength={120}
              onChange={(e) => updateProductData('title', e.target.value)}
            />
            {sameName.length > 0 && (
              <p role="status" style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--accent-gold)' }}>You already have this name.</p>
            )}
          </div>

          {/* For fabric: what kind it is (fabric, lining, lace, buttons...), right after its name. */}
          <WhatAreYouAdding part="kinds" selling={selling} onChange={(v) => updateProductData('selling', v)} isNew={!productData.id} />

          <div className="mobile-col" style={{ display: 'flex', gap: '24px' }}>
            <div style={{ flex: 1 }}>
              <label className="input-label">Product Category</label>
              <Dropdown 
                value={productData.category}
                placeholder="Select Category"
                options={categories}
                onChange={(val) => {
                  updateProductData('category', val);
                  updateProductData('dressType', ''); // Reset dress type
                }}
              />
            </div>
            
            {!isFabric && <div style={{ flex: 1 }}>
              <label className="input-label">Dress Type</label>
              <Dropdown 
                value={productData.dressType}
                placeholder="Select Dress Type"
                options={DRESS_TYPES}
                clearLabel="Not set"
                emptyText={productData.category ? undefined : 'Choose a Product Category first.'}
                onChange={chooseDressType}
              />
            </div>}
          </div>

          <div className="mobile-col" style={{ display: 'flex', gap: '24px' }}>
            <div style={{ flex: 1 }}>
              <label className="input-label">Craft / work</label>
              <Dropdown 
                value={productData.craft}
                placeholder="e.g. Zari work"
                options={designTypes}
                clearLabel="Not set"
                onChange={(val) => updateProductData('craft', val)}
              />
            </div>

            <div style={{ flex: 1 }}>
              <label className="input-label">Fabric</label>
              <Dropdown
                value={productData.fabric}
                placeholder="e.g. Pure silk"
                options={materials}
                clearLabel="Not set"
                onChange={(val) => updateProductData('fabric', val)}
              />
            </div>
          </div>

          {/* More about it (30 Nov 2026): occasion, weave, pattern, border, blouse -- optional. */}
          <MoreDetails
            isSaree={/^saree$/i.test(String(productData.dressType ?? '').trim())}
            isFabric={isFabric}
            value={{ occasions: productData.occasions ?? [], weave: productData.weave, pattern: productData.pattern, border: productData.border, blouse: productData.blouse, fabricDetails: productData.fabricDetails ?? {} }}
            onChange={(patch) => Object.entries(patch).forEach(([k, v]) => updateProductData(k, v))}
          />

          {/*
            * Under the craft and the fabric, which is what it is describing.
            *
            * It sat at the top of the other column, opposite the product's name, where it was the
            * tallest thing on the form and pushed the tax fields down past everything else. The
            * description is written last, after the shop has said what the garment IS, so it
            * belongs at the end of that thought rather than at the top of a second one.
            *
            * flex: 1 so it takes the height the left column has left over -- the same trick it
            * used in the other column, which is what made it a comfortable box to write in.
            */}
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: '120px' }}>
            <label className="input-label">Product Description</label>
            <textarea
              className="input-field"
              placeholder="Describe your product..."
              value={productData.description}
              onChange={(e) => updateProductData('description', e.target.value)}
              style={{ resize: 'none', flex: 1, minHeight: '96px' }}
            />
          </div>
        </div>

        {/* Right Column */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {!isFabric && <div>
            {/* "Stitching", not "Product type": garment or fabric is asked first (the pop-up), and this only says whether
                the garment is stitched -- which also decides its GST (unstitched cloth is 5% flat). */}
            <label className="input-label">Stitching</label>
            <div style={{ display: 'flex', gap: '8px', background: 'var(--bg-input)', padding: '4px', borderRadius: '4px', border: '1px solid var(--border-light)' }}>
              {PRODUCT_TYPES_LABELS.map(type => (
                <button 
                  key={type}
                  onClick={() => updateProductData('productType', type)}
                  style={{ 
                    flex: 1, 
                    padding: '8px', 
                    background: productData.productType === type ? 'var(--text-primary)' : 'transparent', 
                    color: productData.productType === type ? 'var(--bg-dark)' : 'var(--text-secondary)', 
                    borderRadius: '2px', 
                    fontSize: '12px', 
                    fontWeight: '500' 
                  }}
                >
                  {type.toUpperCase()}
                </button>
              ))}
            </div>
          </div>}
          
          <div>
            <label className="input-label" htmlFor="gi-brand">Brand / Collection</label>
            <input
              id="gi-brand"
              type="text"
              className="input-field" 
              placeholder="e.g. Heritage 2024"
              value={productData.brand}
              onChange={(e) => updateProductData('brand', e.target.value)}
            />
          </div>

          {/*
            * GST, asked here rather than only on the edit screen.
            *
            * These fields existed only once a product had been created, so every product added
            * through this wizard began with no HSN code and no rate -- and a product with no rate
            * cannot go on a tax invoice. The shop found out at the counter, one product at a
            * time. Optional, because a shop that is not registered never needs any of it and a
            * draft is a save-point for something unfinished.
            */}
          <div className="mobile-col" style={{ display: 'flex', gap: '24px' }}>
            <div style={{ flex: 1 }}>
              <label className="input-label" htmlFor="gi-hsn">HSN code</label>
              <input
                id="gi-hsn"
                type="text"
                className="input-field"
                placeholder="4, 6 or 8 digits"
                inputMode="numeric"
                value={productData.hsnCode}
                onChange={(e) => updateProductData('hsnCode', e.target.value)}
              />
            </div>
          </div>
          {/* GST as "what is it?" (30 Nov 2026): saree or fabric 5%; stitched garment 5% or 18% by the piece, on every bill. */}
          <GstChoice
            name="gst-kind-add"
            fabricLike={gstFabricLike}
            value={{ taxRateBps: productData.taxRateBps, taxSlabbed: productData.taxSlabbed }}
            onChange={(patch) => Object.entries(patch).forEach(([k, v]) => updateProductData(k, v))}
          />

          {isFabric ? (
            <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)' }}>Fabric is usually 5% GST. Cotton and silk fabric HSN codes start with 52 and 50.</p>
          ) : <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-secondary)' }}>
            <input
                type="checkbox"
                checked={productData.isService}
                onChange={(e) => (e.target.checked ? setAskService(true) : updateProductData('isService', false))}
              />
              This is a service (no stock)
            </label>
            <ServiceHelp />
            </div>
            {/* Asked in a popup (owner, 10 Dec): a saree once became a service by an accidental tick, and its stock was dropped. */}
            <ConfirmModal isOpen={askService} onClose={() => setAskService(false)} onConfirm={() => { updateProductData('isService', true); setAskService(false); }}
              title="Is this a service?" confirmText="Yes, a service"
              message={`${productData.dressType ? `${productData.dressType} is usually sold from stock. ` : ''}A service keeps no stock and does not show in Inventory. Use it for work you charge for, like fall and pico or stitching, with its SAC code in the HSN box.`} />
          </div>}
        </div>
      </div>
      
      {/* Footer Actions */}
      <div className="mobile-sticky-footer" style={{ 
        display: 'flex', 
        justifyContent: 'flex-end',
        paddingTop: '24px',
        borderTop: '1px solid var(--border-light)',
        flexShrink: 0
      }}>
        <button 
          className="btn-primary" 
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          onClick={() => {
            // Step 1 used to advance unconditionally. Title and category are both required
            // by the backend's createProductSchema, so an empty name meant the user filled
            // in sizes, colours, stock and photos across two more steps before the publish
            // call came back 400 -- all of that work discarded for something knowable here.
            // Only a new product is asked: one saved before this question existed is simply what it was.
            if (asksWhat(fabrics) && !what && !productData.id) {
              toast.error('Choose a garment or fabric first.');
              return;
            }
            if (!productData.title?.trim()) {
              toast.error('Give the product a name before continuing.');
              return;
            }
            if (!productData.category) {
              toast.error('Choose a product category before continuing.');
              return;
            }
            // A garment needs its dress type: it decides the GST and the photos on a model, which cannot be made
            // without one. A live saree went through with none, and its views never started (owner, 17 Dec 2026).
            // Fabric and services have none; a product saved before is left as it was.
            if (!isFabric && !productData.isService && !productData.id && !String(productData.dressType ?? '').trim()) {
              toast.error('Choose the dress type, like Saree or Kurti, before continuing.');
              return;
            }
            // A shop whose bills carry GST needs each product's GST: without it the bill says no tax.
            if (chargesGst && !productData.id && (productData.taxRateBps === '' || productData.taxRateBps == null) && !productData.taxSlabbed) {
              toast.error('Choose its GST before continuing, like Saree or fabric. Your bills carry GST.');
              return;
            }
            // And its HSN code: a line with no HSN carries no GST on the bill at all (pricing/freezeTax.ts), so a
            // registered shop's ₹11,250 saree went down as ₹0 tax (17 Dec 2026, the whole-app walk).
            if (chargesGst && !productData.id && !String(productData.hsnCode ?? '').trim()) {
              toast.error('Add its HSN code before continuing: silk sarees are usually 5007, cotton 5208. Without it the bill carries no GST.', { duration: 8000 });
              document.getElementById('gi-hsn')?.focus();
              return;
            }
            navigate('/add/measurements');
          }}
        >
          Continue
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
