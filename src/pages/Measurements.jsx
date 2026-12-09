import { gstPriceTrap } from '../components/products/GstHelp';
import React, { useState, useEffect } from 'react';
import TickWarning from '../components/common/TickWarning';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { hasPartPaise, PAISA_MESSAGE } from '../utils/money';
import { useProduct } from '../context/ProductContext';
import { useCatalogData } from '../hooks/useCatalogConfig';
import { useSuppliers } from '../hooks/useSuppliers';
import Select from '../components/common/Select';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { shadesOf, shadeCodeFor, colorInfoFor } from '../utils/colorOptions';
import HowItIsSold from '../components/products/HowItIsSold';
import { whatOf } from '../components/products/WhatAreYouAdding';
import { useFabrics } from '../hooks/useFabrics';
import { isMeasured, priceProblem, unitOf } from '../lib/units';

const FREE_SIZE = 'Free Size';

/**
 * What each category is measured by, and the figures for each size.
 *
 * The chart used to be one hardcoded table: XS to XL against Bust, Waist and Hips. That is a
 * women's chart, and it was shown for menswear and for childrenswear too -- so a shop adding
 * a boy's kurta was told to measure his bust, and the sizes on offer were XS to XXL when
 * children's clothes are sold by age.
 *
 * Inches, and Indian ready-to-wear conventions. These are a starting point, not a standard:
 * every shop cuts differently, which is why the sizes themselves live in the client's own
 * catalogue (Settings -> Catalog Configuration) where they can be renamed, removed or added
 * to per category.
 */
const SIZE_CHARTS = {
  WOMEN: {
    title: "Women's Size Chart",
    columns: ['Size', 'Bust', 'Waist', 'Hips'],
    rows: [
      ['XS', '32"', '24"', '34"'],
      ['S', '34"', '26"', '36"'],
      ['M', '36"', '28"', '38"'],
      ['L', '38"', '30"', '40"'],
      ['XL', '40"', '32"', '42"'],
      ['XXL', '42"', '34"', '44"']
    ]
  },
  MEN: {
    title: "Men's Size Chart",
    columns: ['Size', 'Chest', 'Waist', 'Shoulder'],
    rows: [
      ['S', '36"', '30"', '16.5"'],
      ['M', '38"', '32"', '17"'],
      ['L', '40"', '34"', '17.5"'],
      ['XL', '42"', '36"', '18"'],
      ['XXL', '44"', '38"', '18.5"'],
      ['3XL', '46"', '40"', '19"']
    ]
  },
  KIDS: {
    title: "Kids' Size Chart",
    // Age first, because that is what a parent buys by. Height and chest are how you check.
    columns: ['Age', 'Height', 'Chest'],
    rows: [
      ['0-6M', '24"', '18"'],
      ['6-12M', '28"', '19"'],
      ['1-2Y', '33"', '20"'],
      ['2-3Y', '37"', '21"'],
      ['3-4Y', '40"', '22"'],
      ['4-5Y', '43"', '23"'],
      ['5-6Y', '45"', '24"'],
      ['6-7Y', '47"', '25"'],
      ['7-8Y', '50"', '26"'],
      ['8-10Y', '54"', '28"'],
      ['10-12Y', '58"', '30"'],
      ['12-14Y', '62"', '32"']
    ]
  }
};

export default function Measurements() {
  const navigate = useNavigate();
  const { productData, updateProductData } = useProduct();
  // How it is sold (PLAN-fabrics.md): PIECE unless the shop sells by the metre and the owner chose otherwise.
  const selling = productData.selling ?? { soldBy: 'PIECE' };
  const measured = isMeasured(selling.soldBy);
  // Fabric or material (chosen on step 1): no sizes, stock per colour, in its own unit (16 Nov).
  const { data: fabrics } = useFabrics();
  const isFabric = whatOf(selling, fabrics) === 'FABRIC';
  const unit = unitOf(selling.soldBy);
  const perUnit = isFabric && selling.soldBy && selling.soldBy !== 'PIECE' ? ` per ${unit.one}` : '';
  const stockWord = isFabric ? unit.many[0].toUpperCase() + unit.many.slice(1) : null;
  // Phones get a stacked version of the units matrix; everything wider keeps the table.
  const isNarrowScreen = useMediaQuery('(max-width: 768px)');
  const [activeColor, setActiveColor] = useState(null);
  const [showSizeChart, setShowSizeChart] = useState(false);
  const { sizesFor, colors: COLORS_PALETTE } = useCatalogData();

  // Which chart and which sizes this product should be offered, from the category chosen on
  // the previous step. Falls back to women's, which is what this catalogue was built around.
  const category = (productData.category || 'WOMEN').toUpperCase();
  const SIZES = sizesFor(category);
  const sizeChart = SIZE_CHARTS[category] || SIZE_CHARTS.WOMEN;
  const { data: suppliers = [] } = useSuppliers();

  // Sarees drape rather than fit to a size chart -- they're sold as one size.
  // Force the selection to Free Size while this product is a saree, and clear it
  // back out if the user backs up and switches to a sized dress type.
  const isSaree = productData.dressType?.toLowerCase() === 'saree';
  // Cloth sold by the metre has no sizes either: each colour is one fabric, its stock in metres (PLAN-onboarding-setup.md).
  const oneSize = isSaree || measured || isFabric;
  useEffect(() => {
    if (oneSize && productData.selectedSizes.join() !== FREE_SIZE) {
      updateProductData('selectedSizes', [FREE_SIZE]);
    } else if (!oneSize && productData.selectedSizes.join() === FREE_SIZE) {
      updateProductData('selectedSizes', []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oneSize]);

  /**
   * Drop any chosen size that the current category does not offer.
   *
   * Without this, picking L and XL for a women's kurta and then going back and switching the
   * product to Kids left L and XL selected -- sizes that are not on the kids chart, that the
   * shopper cannot see to unpick, and that would have gone through to the variant matrix and
   * been created as real stock-keeping units.
   *
   * Free Size is left alone: the saree rule below owns it, and it is valid for any category.
   */
  useEffect(() => {
    if (isSaree) return;
    const allowed = new Set([...SIZES, FREE_SIZE]);
    const kept = productData.selectedSizes.filter(sz => allowed.has(sz));
    if (kept.length !== productData.selectedSizes.length) {
      updateProductData('selectedSizes', kept);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, SIZES.join('|')]);

  // Handlers for Sizes
  const toggleSize = (size) => {
    const current = productData.selectedSizes;
    const updated = current.includes(size)
      ? current.filter(s => s !== size)
      : [...current, size];
    updateProductData('selectedSizes', updated);
  };
  
  // Handlers for Colors
  const toggleBaseColor = (color) => {
    const current = productData.selectedColors;
    const updated = current.includes(color.code)
      ? current.filter(c => c !== color.code)
      : [...current, color.code];
    updateProductData('selectedColors', updated);
  };

  const toggleShade = (shadeHex, color) => {
    const shadeCode = shadeCodeFor(color, shadeHex);
    const current = productData.selectedColors;
    const updated = current.includes(shadeCode)
      ? current.filter(c => c !== shadeCode)
      : [...current, shadeCode];
    updateProductData('selectedColors', updated);
  };

  const removeColor = (colorCode) => {
    const updated = productData.selectedColors.filter(c => c !== colorCode);
    updateProductData('selectedColors', updated);
  };

  const isColorSelected = (code) => productData.selectedColors.includes(code);

  const getColorInfo = (code) => colorInfoFor(code, COLORS_PALETTE);

  // Handlers for Units
  const handleUnitChange = (size, colorCode, value) => {
    // Cloth by the metre takes a length (12.5 = 12 m 50 cm, at most two decimals); pieces stay whole numbers.
    if (value === '' || (measured ? /^[0-9]*([.,][0-9]{0,2})?$/ : /^[0-9]*$/).test(value)) {
      const currentUnits = productData.units;
      const updated = {
        ...currentUnits,
        [colorCode]: {
          ...(currentUnits[colorCode] || {}),
          [size]: value
        }
      };
      updateProductData('units', updated);
    }
  };

  // Per-variant price. Decimals allowed, unlike units -- a saree can cost 1250.50, it
  // cannot be half a saree.
  const handleVariantPriceChange = (size, colorCode, value) => {
    if (value !== '' && !/^[0-9]*[.]?[0-9]*$/.test(value)) return;
    const current = productData.variantPrices || {};
    updateProductData('variantPrices', {
      ...current,
      [colorCode]: { ...(current[colorCode] || {}), [size]: value }
    });
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px', position: 'relative' }}>
      
      {/* Top Navigation */}
      <div style={{ display: 'flex', justifyContent: 'flex-start', flexShrink: 0 }}>
        <button 
          className="btn-secondary" 
          style={{ display: 'flex', alignItems: 'center', gap: '8px', border: 'none', paddingLeft: 0 }}
          onClick={() => navigate('/add/general')}
        >
          <ArrowLeft size={16} />
          BACK
        </button>
      </div>
      
      {/* Size Chart Modal */}
      {showSizeChart && (
        createPortal(<div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }} onClick={(e) => { if (e.target === e.currentTarget) setShowSizeChart(false); }}>
          <div className="glass-panel" data-sheet role="dialog" aria-modal="true" aria-label="Size chart" style={{ width: '600px', maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', padding: '32px', backgroundColor: 'var(--bg-card)' }}>
            <h2 style={{ fontSize: '24px', marginBottom: '4px' }}>{sizeChart.title} (Inches)</h2>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: 0, marginBottom: '16px' }}>
              A starting point, not a standard. Your own sizes live in Settings under Catalog
              Configuration, where you can rename them or add your own per category.
            </p>
            <div style={{ maxHeight: '46vh', overflowY: 'auto' }}>
              <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-light)' }}>
                    {sizeChart.columns.map(col => (
                      <th key={col} style={{ padding: '8px', position: 'sticky', top: 0, background: 'var(--bg-card)' }}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sizeChart.rows.map(row => (
                    <tr key={row[0]} style={{ borderBottom: '1px solid var(--border-light)' }}>
                      {row.map((cell, i) => (
                        <td key={i} style={{ padding: '8px' }}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
              <button className="btn-primary" onClick={() => setShowSizeChart(false)}>CLOSE</button>
            </div>
          </div>
        </div>, document.body)
      )}

      {/* Main Content Area */}
      <div className="glass-panel add-measure-panel" style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        <style>{'@media (max-width: 720px) { .add-measure-panel { padding: 16px !important; gap: 20px !important; } .how-sold { padding: 14px !important; } }'}</style>
        
        {/* How it is sold: only while the shop sells by the metre (PLAN-fabrics.md). */}
        <HowItIsSold value={selling} onChange={(v) => updateProductData('selling', v)} />

        {/* ROW 1: Price and Sizes */}
        <div className="mobile-col" style={{ display: 'flex', gap: '32px' }}>
          <div style={{ width: '170px' }}>
            <label className="input-label">You sell at (₹{perUnit})</label>
            <input 
              type="number" 
              className="input-field" 
              placeholder="e.g. 1250"
              value={productData.price}
              onChange={(e) => updateProductData('price', e.target.value)} 
              aria-invalid={hasPartPaise(productData.price) || undefined}
            />
            {/* A stitched piece priced where 18% leaves the shop less than a lower price would (30 Nov 2026). */}
            <TickWarning show={!!gstPriceTrap(productData.price, productData.taxSlabbed)} style={{ width: 'min(420px, 80vw)' }}>{gstPriceTrap(productData.price, productData.taxSlabbed)}</TickWarning>
            {measured && productData.price !== '' && productData.price != null && priceProblem(productData.price, selling.soldBy) ? (
              <div role="alert" style={{ fontSize: '11px', color: 'var(--accent-danger)', marginTop: '4px' }}>{priceProblem(productData.price, selling.soldBy)}</div>
            ) : hasPartPaise(productData.price) && (
              <div role="alert" style={{ fontSize: '11px', color: 'var(--accent-danger)', marginTop: '4px' }}>{PAISA_MESSAGE}</div>
            )}
          </div>

          {/* Asked for here because not asking is what produced stock the system believed was
              free. A shop holding 50 sarees at no cost that received one more at 4,999 had the
              saree valued at 98 rupees -- the 4,999 was averaged across 51 pieces, 50 of which
              were recorded as costing nothing. Optional, and the hint says what it is for
              rather than nagging. */}
          <div style={{ width: '170px' }}>
            <label className="input-label">You pay (₹{perUnit})</label>
            <input
              type="number"
              className="input-field"
              placeholder="what you paid"
              value={productData.costPrice}
              onChange={(e) => updateProductData('costPrice', e.target.value)}
              aria-invalid={hasPartPaise(productData.costPrice) || undefined}
            />
            {hasPartPaise(productData.costPrice) && (
              <div role="alert" style={{ fontSize: '11px', color: 'var(--accent-danger)', marginTop: '4px' }}>{PAISA_MESSAGE}</div>
            )}
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
              {Number(productData.costPrice) > 0 && Number(productData.price) > 0
                ? `you keep ${(((Number(productData.price) - Number(productData.costPrice)) / Number(productData.price)) * 100).toFixed(0)}% of what you sell it for`
                : 'Optional. Used for profit and stock value.'}
            </div>
          </div>

          {/* The supplier link was created only when a purchase order was raised, so every
              supplier's item list stayed empty until you had already ordered from them, and
              reordering could not suggest who to buy from. */}
          <div style={{ width: '200px' }}>
            <label className="input-label">Supplier</label>
            {/* This Select builds its list from <option> CHILDREN and hands onChange a mock
                event, not a bare value -- passing it an options array rendered an empty
                dropdown that still looked correct on the page. */}
            <Select
              value={productData.supplierId}
              onChange={(e) => updateProductData('supplierId', e.target.value)}
            >
              <option value="">Not from a supplier</option>
              {suppliers.map(sup => (
                <option key={sup.id} value={sup.id}>{sup.name}</option>
              ))}
            </Select>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Optional. Lets you reorder without retyping.
            </div>
          </div>
          
          {/* Fabric has no sizes: the column is left out (the size is Free Size behind the scenes). */}
          <div style={{ flex: 1, ...(isFabric ? { display: 'none' } : {}) }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="input-label" style={{ marginBottom: 0 }}>Available Sizes</label>
              {!oneSize && (
                <button
                  onClick={() => setShowSizeChart(true)}
                  style={{ fontSize: '12px', color: 'var(--accent-gold)', borderBottom: '1px solid var(--accent-gold)' }}
                >
                  Size chart ?
                </button>
              )}
            </div>
            {oneSize ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
                <div style={{
                  padding: '10px 20px',
                  border: '1px solid var(--text-primary)',
                  borderRadius: '4px',
                  background: 'var(--text-primary)',
                  color: 'var(--bg-dark)',
                  fontSize: '13px',
                  fontWeight: '500'
                }}>
                  {FREE_SIZE}
                </div>
                <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{measured ? 'Fabrics have no sizes. Each colour is recorded as one fabric, with stock in metres.' : 'Sarees are sold as one size'}</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                {SIZES.map(size => {
                  const selected = productData.selectedSizes.includes(size);
                  return (
                    <button
                      key={size}
                      onClick={() => toggleSize(size)}
                      style={{
                        width: '40px', height: '40px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        border: `1px solid ${selected ? 'var(--text-primary)' : 'var(--border-light)'}`,
                        borderRadius: '4px',
                        background: selected ? 'var(--text-primary)' : 'transparent',
                        color: selected ? 'var(--bg-dark)' : 'var(--text-primary)',
                        fontSize: '13px',
                        fontWeight: '500',
                        transition: 'all 0.2s'
                      }}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ROW 2: Compact Colors */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '8px', flexWrap: 'wrap' }}>
            <label className="input-label" style={{ margin: 0 }}>Colours</label>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Click a colour to see its shades. Double-click to pick the colour itself.</span>
          </div>
          
          {/*
            Wraps, and the swatches refuse to be squeezed.
            On a phone these two sat side by side with nowhere to go: the shades drawer was
            pushed off the right edge, and the swatch grid -- a flex item with nothing
            stopping it shrinking -- was crushed to one circle wide, so ten colours became a
            tall vertical column down the left of the screen. flexWrap moves the drawer
            underneath; flexShrink: 0 keeps the palette its natural width instead of
            collapsing to make room for a sibling that has already moved away.
          */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
            {/* Color Swatches */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', maxWidth: '300px', flexShrink: 0 }}>
              {COLORS_PALETTE.map(color => (
                <button
                  key={color.code}
                  onClick={() => setActiveColor(color)}
                  onDoubleClick={() => toggleBaseColor(color)}
                  title={color.name}
                  style={{
                    width: '28px', height: '28px', borderRadius: '50%',
                    backgroundColor: color.value,
                    border: `2px solid ${activeColor?.code === color.code ? 'var(--text-primary)' : isColorSelected(color.code) ? 'var(--accent-gold)' : 'var(--border-light)'}`,
                    boxShadow: isColorSelected(color.code) ? '0 0 0 2px var(--accent-gold)' : 'none',
                    cursor: 'pointer',
                    transition: 'transform 0.1s'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                />
              ))}
            </div>

            {/* Inline Shades Drawer */}
            {activeColor && (
              <div className="animate-fade-in" style={{ padding: '8px 16px', background: 'var(--bg-input)', borderRadius: '6px', border: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', maxWidth: '100%' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '500' }}>{activeColor.name} Shades:</span>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {shadesOf(activeColor).map((shade) => {
                    const shadeCode = shadeCodeFor(activeColor, shade.hex);
                    const selected = isColorSelected(shadeCode);
                    return (
                      <button
                        key={shade.hex}
                        onClick={() => toggleShade(shade.hex, activeColor)}
                        // The name, so the shade can be chosen on purpose rather than by
                        // guessing which square is which.
                        title={shade.name}
                        style={{
                          width: '24px', height: '24px', borderRadius: '4px',
                          backgroundColor: shade.hex,
                          border: `2px solid ${selected ? 'var(--accent-gold)' : 'var(--border-light)'}`,
                          cursor: 'pointer'
                        }}
                      />
                    );
                  })}
                </div>
                {shadesOf(activeColor).length === 0 && (
                  // A colour the shop added itself starts with no shades. The drawer used to
                  // open empty, which reads as broken rather than as "there are none".
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    No shades yet. Add them in Settings, Catalogue.
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Selected Color Chips */}
          {productData.selectedColors.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px' }}>
              {productData.selectedColors.map(code => {
                const info = getColorInfo(code);
                return (
                  <div key={code} className="animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--bg-input)', padding: '4px 10px', borderRadius: '16px', border: '1px solid var(--border-light)' }}>
                    <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: info.value, border: '1px solid var(--border-light)' }} />
                    <span style={{ fontSize: '12px' }}>{info.name}</span>
                    <button onClick={() => removeColor(code)} style={{ color: 'var(--text-secondary)', marginLeft: '4px', cursor: 'pointer' }}>✕</button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ROW 3: Inventory Matrix Table */}
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: '8px' }}>
          {/* A service keeps no stock: said here, where the stock would be typed (27 Nov 2026). */}
          <TickWarning show={!!productData.isService} style={{ margin: '0 0 12px' }}>
            This product is marked <b>a service (no stock)</b> on step 1, so stock typed below is <b>not recorded</b>. If you keep it on a shelf, go back to step 1 and untick "This is a service".
          </TickWarning>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
            <label className="input-label" style={{ marginBottom: 0 }}>
              {isFabric ? 'Stock by colour' : 'Stock by size and colour'} <span style={{color: 'var(--accent-gold)'}}>*</span>
            </label>
            {/* Off by default. Most shops sell every size of one saree at one price, and a grid
                of price boxes nobody needs is a grid of boxes somebody mistypes. But when it is
                real -- a plus size, a heavier zari border -- there was no way to say so, and
                the only alternative was editing every variant afterwards, one at a time. */}
            {productData.selectedSizes.length > 0 && productData.selectedColors.length > 0 && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={!!productData.perVariantPricing}
                  onChange={(e) => updateProductData('perVariantPricing', e.target.checked)}
                  style={{ cursor: 'pointer' }}
                />
                {isFabric ? 'Different price per colour' : 'Different price per size or colour'}
              </label>
            )}
            <TickWarning show={!!productData.perVariantPricing} style={{ flexBasis: '100%' }}>
              Type a price for each {isFabric ? 'colour' : 'size and colour'} in the table below. Any left empty sells at the price above.
            </TickWarning>
          </div>
          
          {(productData.selectedSizes.length === 0 || productData.selectedColors.length === 0) ? (
            <div style={{ padding: '32px', background: 'var(--bg-input)', borderRadius: '6px', border: '1px dashed var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{isFabric ? 'Pick at least one colour above, then type its stock here.' : 'Pick at least one size and one colour above, then type the stock here.'}</span>
            </div>
          ) : isNarrowScreen ? (
            /*
              The same grid, stacked, for phones only -- the table above is untouched and is
              still what a desktop gets.
              A matrix wants two axes and a phone has room for one. At 375px the table was
              500px wide inside a 270px window, with a sticky 200px label column pinned over
              it, so the quantity box you were aiming for slid underneath the colour name as
              soon as you scrolled sideways to reach it. Nothing was broken; it was simply
              unusable with a thumb.
              One card per colour, one line per size, no sideways scrolling anywhere.
            */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {productData.selectedColors.map(colorCode => {
                const info = getColorInfo(colorCode);
                return (
                  <div key={colorCode} style={{ border: '1px solid var(--border-light)', borderRadius: '8px', background: 'var(--bg-card)', overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', background: 'var(--bg-input)', borderBottom: '1px solid var(--border-light)' }}>
                      <div style={{ width: '16px', height: '16px', borderRadius: '50%', background: info.value, border: '1px solid var(--border-light)', flexShrink: 0 }} />
                      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>{info.name}</span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {productData.selectedSizes.map(size => (
                        <div
                          key={size}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap',
                            padding: '10px 14px', borderTop: '1px solid var(--border-light)'
                          }}
                        >
                          {!isFabric && <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', minWidth: '38px', flexShrink: 0 }}>
                            {size}
                          </span>}

                          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 0', minWidth: 0 }}>
                            <span style={{ fontSize: '12px', color: 'var(--text-muted)', flexShrink: 0 }}>{stockWord ?? 'Pieces'}</span>
                            <input
                              type="text"
                              inputMode={measured ? "decimal" : "numeric"}
                              className="input-field"
                              placeholder="0"
                              title={measured ? "How many metres (12.5 = 12 m 50 cm)" : "How many pieces"}
                              value={productData.units[colorCode]?.[size] || ''}
                              onChange={(e) => handleUnitChange(size, colorCode, e.target.value)}
                              style={{ textAlign: 'center', width: '100%', minWidth: 0, padding: '8px' }}
                            />
                          </label>

                          {productData.perVariantPricing && (
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 0', minWidth: 0 }}>
                              <span style={{ fontSize: '12px', color: 'var(--text-muted)', flexShrink: 0 }}>Price</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                className="input-field"
                                placeholder="Base"
                                title="What this exact size and colour sells for. Leave blank to use the base price."
                                value={productData.variantPrices?.[colorCode]?.[size] || ''}
                                onChange={(e) => handleVariantPriceChange(size, colorCode, e.target.value)}
                                style={{ textAlign: 'center', width: '100%', minWidth: 0, padding: '8px', fontSize: '13px' }}
                              />
                            </label>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="table-container" style={{ overflowX: 'auto', border: '1px solid var(--border-light)', borderRadius: '6px', backgroundColor: 'var(--bg-card)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', minWidth: '500px' }}>
                <thead style={{ background: 'var(--bg-input)', position: 'sticky', top: 0, zIndex: 10 }}>
                  <tr>
                    <th style={{ padding: '12px', borderBottom: '1px solid var(--border-light)', borderRight: '1px solid var(--border-light)', width: '200px', minWidth: '200px', textAlign: 'left', fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '500' }}>
                      {isFabric ? 'Colour' : 'Variant'}
                    </th>
                    {productData.selectedSizes.map(size => (
                      <th key={size} style={{ padding: '12px', borderBottom: '1px solid var(--border-light)', minWidth: '80px', fontSize: '13px', fontWeight: '600' }}>
                        {isFabric ? `${stockWord} in stock` : size}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {productData.selectedColors.map(colorCode => {
                    const info = getColorInfo(colorCode);
                    return (
                      <tr key={colorCode} style={{ borderBottom: '1px solid var(--border-light)', transition: 'background-color 0.2s' }} onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-hover)'} onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}>
                        <td style={{ padding: '12px', borderRight: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: '12px', textAlign: 'left' }}>
                          <div style={{ width: '16px', height: '16px', borderRadius: '50%', background: info.value, border: '1px solid var(--border-light)', flexShrink: 0 }} />
                          <span style={{ fontSize: '13px', fontWeight: '500', whiteSpace: 'nowrap' }}>{info.name}</span>
                        </td>
                        {productData.selectedSizes.map(size => (
                          <td key={size} style={{ padding: '8px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
                              <input
                                type="text"
                                className="input-field"
                                placeholder="0"
                                title={measured ? "How many metres (12.5 = 12 m 50 cm)" : "How many pieces"}
                                value={productData.units[colorCode]?.[size] || ''}
                                onChange={(e) => handleUnitChange(size, colorCode, e.target.value)}
                                style={{ textAlign: 'center', width: '70px', padding: '6px', margin: '0 auto' }}
                              />
                              {productData.perVariantPricing && (
                                <input
                                  type="text"
                                  className="input-field"
                                  placeholder={productData.price ? `₹${productData.price}` : '₹ price'}
                                  title="What this exact size and colour sells for. Leave blank to use the base price."
                                  value={productData.variantPrices?.[colorCode]?.[size] || ''}
                                  onChange={(e) => handleVariantPriceChange(size, colorCode, e.target.value)}
                                  style={{ textAlign: 'center', width: '70px', padding: '4px', margin: '0 auto', fontSize: '12px' }}
                                />
                              )}
                            </div>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        
      </div>
      
      {/* Footer Actions */}
      <div className="mobile-sticky-footer" style={{ 
        display: 'flex', 
        justifyContent: 'flex-end',
        paddingTop: '16px',
        borderTop: '1px solid var(--border-light)',
        flexShrink: 0
      }}>
        <button 
          className="btn-primary" 
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          onClick={() => {
            // Same gap as step 1: this advanced with no sizes, no colours and an empty
            // stock matrix, despite the matrix being labelled required. Publishing is
            // blocked at the preview either way, so the only thing the silence bought was
            // a wasted trip through the photo step.
            if (!productData.selectedSizes?.length) {
              toast.error(isFabric ? 'Something went wrong with this fabric. Go back to step 1 and choose it again.' : 'Select at least one size before continuing.');
              return;
            }
            if (!productData.selectedColors?.length) {
              toast.error(isFabric ? 'Pick at least one colour of this fabric before continuing.' : 'Select at least one colour before continuing.');
              return;
            }
            if (!(Number(productData.price) > 0)) {
              toast.error('Set a base price before continuing.');
              return;
            }
            // The database would round 12.345 to 12.35 without a word; say so here instead.
            if (hasPartPaise(productData.price) || hasPartPaise(productData.costPrice)) {
              toast.error(PAISA_MESSAGE);
              return;
            }
            navigate('/add/upload');
          }}
        >
          CONTINUE TO UPLOAD
          <ChevronRight size={16} />
        </button>
      </div>
      
    </div>
  );
}
