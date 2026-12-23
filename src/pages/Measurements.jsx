import { gstPriceTrap, stitchedRate, splitOf } from '../components/products/GstHelp';
import { useBranding } from '../hooks/useBranding';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, ArrowLeft, Check, Plus, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import { hasPartPaise, PAISA_MESSAGE } from '../utils/money';
import { useProduct } from '../context/ProductContext';
import { useCatalogData } from '../hooks/useCatalogConfig';
import { useSuppliers } from '../hooks/useSuppliers';
import Select from '../components/common/Select';
import BottomSheet from '../components/common/BottomSheet';
import { shadesOf, shadeCodeFor, colorInfoFor } from '../utils/colorOptions';
import HowItIsSold from '../components/products/HowItIsSold';
import { whatOf } from '../components/products/WhatAreYouAdding';
import { useFabrics } from '../hooks/useFabrics';
import { isMeasured, priceProblem, unitOf } from '../lib/units';

const FREE_SIZE = 'Free Size';

/** Is this colour light enough to need a dark tick on it? */
const isPale = (hex) => {
  const h = String(hex || '').replace('#', ''); const full = h.length === 3 ? [...h].map(c => c + c).join('') : h;
  const n = parseInt(full, 16); if (full.length !== 6 || Number.isNaN(n)) return false;
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 165;
};

/** A colour's shades, without the one that is the colour itself ("Green" was offered twice). */
const shadesFor = (c) => shadesOf(c).filter(s => s.hex !== String(c.value || '').toLowerCase());

/** A colour to tap: its name is always under it, and one tap picks it (it took a double-click, which a phone has not got). */
function Swatch({ name, value, on, onTap }) {
  return (
    <button type="button" className={`ms-sw${on ? ' on' : ''}${isPale(value) ? ' pale' : ''}`} aria-pressed={on} onClick={onTap}>
      <i style={{ background: value }} aria-hidden="true">{on && <Check size={20} strokeWidth={3} />}</i><span title={name}>{name}</span>
    </button>
  );
}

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
  const [sheet, setSheet] = useState(null);       // 'chart' | 'shades' | 'fill' | 'gst'
  const [fill, setFill] = useState('');
  const [lastColour, setLastColour] = useState(null); // the colour tapped last: its shades show under the colours
  const [gstKept, setGstKept] = useState(null);   // the price the shop said to keep when asked about GST
  // Whether this shop's bills carry GST: registered (Regular) with a GSTIN, as the server decides (registrationInForce).
  const { data: branding } = useBranding();
  const chargesGst = branding?.gstRegistration === 'REGULAR' && !!String(branding?.gstNumber ?? '').trim();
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
  // A service (fall and pico, stitching) has no sizes either: "Pick at least one size" stopped it being added at all
  // (17 Dec 2026, the whole-app walk).
  const oneSize = isSaree || measured || isFabric || !!productData.isService;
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
      : [...current, size].sort((a, b) => SIZES.indexOf(a) - SIZES.indexOf(b));   // S M L XL, whatever was tapped first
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

  const picked = productData.selectedColors, sizes = productData.selectedSizes;
  // Chosen shades stand beside the plain colours, so everything picked is seen in one place.
  const shadesPicked = picked.filter(code => !COLORS_PALETTE.some(c => c.code === code));
  const price = Number(productData.price), cost = Number(productData.costPrice);
  /*
   * What the shop keeps is the price WITHOUT the GST inside it, less what it paid (17 Dec 2026, the whole-app walk: a
   * registered shop's ₹10,500 saree said "You keep ₹2,500" -- ₹500 of it is the government's; the Day Book already
   * counts profit without GST). Only for a shop that charges GST, and only once the product's GST is chosen.
   */
  const gstRate = !chargesGst || !(price > 0) ? null
    : productData.taxSlabbed ? stitchedRate(price)
    : (productData.taxRateBps === '' || productData.taxRateBps == null) ? null : Number(productData.taxRateBps) / 100;
  const gstInside = gstRate ? splitOf(price, gstRate).gst : 0;
  const keepEach = Math.round((price - gstInside - cost) * 100) / 100;
  const priceWrong = (measured && productData.price !== '' && productData.price != null && priceProblem(productData.price, selling.soldBy))
    || (hasPartPaise(productData.price) ? PAISA_MESSAGE : null);
  const amount = (v) => (measured ? Number(String(v || 0).replace(',', '.')) || 0 : parseInt(v || 0, 10) || 0);
  const total = Math.round(picked.reduce((t, c) => t + sizes.reduce((s, z) => s + amount(productData.units[c]?.[z]), 0), 0) * 100) / 100;
  const pieces = (n) => (isFabric || measured ? `${n} ${(stockWord ?? 'Metres').toLowerCase()}` : `${n} piece${n === 1 ? '' : 's'}`);
  const gstTrap = gstPriceTrap(productData.price, productData.taxSlabbed);

  /** How many there are of one colour in one size, and its own price where prices differ. */
  const stockBox = (code, size, info, label = null) => (
    <>
      <label>{label && <span>{label}</span>}
        <input type="text" inputMode={measured ? 'decimal' : 'numeric'} className="input-field" placeholder="0" aria-label={`${info.name}${oneSize ? '' : ` ${size}`}: how many`}
          value={productData.units[code]?.[size] || ''} onChange={(e) => handleUnitChange(size, code, e.target.value)} />
      </label>
      {productData.perVariantPricing && (
        <input type="text" inputMode="decimal" className="input-field ms-price" placeholder={price > 0 ? `₹${productData.price}` : '₹'} aria-label={`${info.name}${oneSize ? '' : ` ${size}`}: price`}
          value={productData.variantPrices?.[code]?.[size] || ''} onChange={(e) => handleVariantPriceChange(size, code, e.target.value)} />
      )}
    </>
  );

  /** The same number in every box: in the empty ones only, or in all of them. */
  const fillAll = (over) => {
    const units = { ...productData.units };
    for (const c of picked) { units[c] = { ...(units[c] || {}) }; for (const z of sizes) if (over || !units[c][z]) units[c][z] = fill; }
    updateProductData('units', units); setSheet(null); setFill('');
  };

  const goOn = () => {
    // Said here rather than two steps later: publishing is blocked without these anyway.
    if (!sizes.length) return toast.error(isFabric ? 'Something went wrong with this fabric. Go back to step 1 and choose it again.' : 'Pick at least one size.');
    if (!picked.length) return toast.error('Pick at least one colour.');
    if (!(price > 0)) return toast.error('Set the price you sell at.');
    // The database would round 12.345 to 12.35 without a word; say so here instead.
    if (hasPartPaise(productData.price) || hasPartPaise(productData.costPrice)) return toast.error(PAISA_MESSAGE);
    // A stitched piece priced where 18% leaves the shop less than a lower price would (30 Nov 2026): asked once per price.
    if (gstTrap && gstKept !== productData.price) return setSheet('gst');
    return navigate('/add/upload');
  };

  /*
   * 10 Dec 2026, from the owner's mockup ("the colour swatches and size boxes, everything is messy"). What is chosen on the
   * left and the stock it makes on the right; on a phone, one after the other. Laid out for the room the page has. The stock
   * of a colour is one block of small boxes, its sizes side by side: three colours in four sizes were twelve long rows.
   */
  return (
    <div className="animate-fade-in ms">
      <HowItIsSold value={selling} onChange={(v) => updateProductData('selling', v)} />

      <div className="ms-grid">
        <div className="ms-col">
          <section>
            <h2>Price</h2>
            <div className="ms-prices">
              <label><span>You sell at (₹{perUnit})</span>
                <input type="number" inputMode="decimal" className="input-field" placeholder="e.g. 1250" value={productData.price}
                  onChange={(e) => updateProductData('price', e.target.value)} aria-invalid={!!priceWrong || undefined} />
              </label>
              {/* Asked because not asking produced stock the system believed was free. */}
              <label><span>You pay (₹{perUnit})</span>
                <input type="number" inputMode="decimal" className="input-field" placeholder="what you paid" value={productData.costPrice}
                  onChange={(e) => updateProductData('costPrice', e.target.value)} aria-invalid={hasPartPaise(productData.costPrice) || undefined} />
              </label>
            </div>
            {priceWrong || hasPartPaise(productData.costPrice)
              ? <p role="alert" className="ms-bad">{priceWrong || PAISA_MESSAGE}</p>
              : <p className="ms-hint">{cost > 0 && price > 0
                ? (keepEach > 0 ? <>You keep <b>₹{keepEach.toLocaleString('en-IN')}</b> on each{measured ? ` ${unit.one}` : ''}{gstInside > 0 ? <>, after ₹{gstInside.toLocaleString('en-IN')} GST ({gstRate}%)</> : null}</> : gstInside > 0 && price > cost ? `After the ₹${gstInside.toLocaleString('en-IN')} GST inside the price, you keep nothing on it` : 'You sell it for no more than you paid')
                : 'What you pay is optional. It shows your profit.'}</p>}
            <div className="ms-supplier"><span id="ms-supplier">Supplier <small>Optional</small></span>
              {/* This Select builds its list from <option> CHILDREN and hands onChange a mock event, not a bare value. */}
              <Select aria-labelledby="ms-supplier" value={productData.supplierId} onChange={(e) => updateProductData('supplierId', e.target.value)}>
                <option value="">Not from a supplier</option>
                {suppliers.map(sup => <option key={sup.id} value={sup.id}>{sup.name}</option>)}
              </Select>
            </div>
          </section>

          {/* Fabric has no sizes: left out (the size is Free Size behind the scenes). */}
          {!isFabric && (
            <section>
              <div className="ms-h"><h2>Sizes</h2>{!oneSize && <button type="button" className="ms-link" onClick={() => setSheet('chart')}>Size chart</button>}</div>
              {oneSize
                ? <p className="ms-one"><b>{FREE_SIZE}</b> {measured ? 'Cloth has no sizes' : productData.isService ? 'A service has no sizes' : 'A saree is one size'}</p>
                : (
                  <div className="ms-sizes" role="group" aria-label="Sizes">
                    {SIZES.map(size => {
                      const on = sizes.includes(size);
                      return <button key={size} type="button" aria-pressed={on} className={on ? 'on' : ''} onClick={() => toggleSize(size)}>{size}</button>;
                    })}
                  </div>
                )}
            </section>
          )}

          <section>
            <div className="ms-h"><h2>Colours</h2>{picked.length > 0 && <span className="ms-count">{picked.length} picked</span>}</div>
            <div className="ms-swatches" role="group" aria-label="Colours">
              {COLORS_PALETTE.map(c => <Swatch key={c.code} name={c.name} value={c.value} on={isColorSelected(c.code)} onTap={() => { toggleBaseColor(c); setLastColour(c); }} />)}
              {shadesPicked.map(code => { const info = getColorInfo(code); return <Swatch key={code} name={info.name} value={info.value} on onTap={() => updateProductData('selectedColors', picked.filter(x => x !== code))} />; })}
              <button type="button" className="ms-sw more" onClick={() => setSheet('shades')}><i aria-hidden="true"><Plus size={20} /></i>All shades</button>
            </div>
            {/* The shades of the colour just tapped, by name: maroon is found under red without opening anything. */}
            {lastColour && shadesFor(lastColour).length > 0 && (
              <div className="ms-near">
                <p>Shades of {lastColour.name}</p>
                <div role="group" aria-label={`${lastColour.name} shades`}>
                  {shadesFor(lastColour).map(s => <Swatch key={s.hex} name={s.name} value={s.hex} on={isColorSelected(shadeCodeFor(lastColour, s.hex))} onTap={() => toggleShade(s.hex, lastColour)} />)}
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="ms-col ms-stock">
          <section>
            <div className="ms-h"><h2>{isFabric ? `Stock in ${stockWord.toLowerCase()}` : 'Stock'}{!oneSize && sizes.length === 1 && picked.length > 0 && <small>Size {sizes[0]}</small>}</h2>
              {!productData.isService && sizes.length * picked.length > 1 && <button type="button" className="ms-link" onClick={() => setSheet('fill')}>Fill all</button>}</div>
            {productData.isService ? (
              <p className="ms-empty">This is a service, so it keeps no stock.<button type="button" className="ms-link" onClick={() => navigate('/add/general')}>Change that</button></p>
            ) : !sizes.length || !picked.length ? (
              <p className="ms-empty"><Package size={22} aria-hidden="true" />{isFabric || oneSize ? 'Pick a colour' : !sizes.length && !picked.length ? 'Pick sizes and colours' : !sizes.length ? 'Pick a size' : 'Pick a colour'}, then type how many you have.</p>
            ) : (
              <>
                {/* One size (every saree): the colours side by side, not a list to scroll (owner, 10 Dec 2026). */}
                {sizes.length === 1 ? (
                  <div className="ms-cells">
                    {picked.map(code => {
                      const info = getColorInfo(code);
                      return (
                        <div key={code} role="group" aria-label={`Stock of ${info.name}`}>
                          <span className="ms-name"><i style={{ background: info.value }} aria-hidden="true" /><span>{info.name}</span></span>
                          {stockBox(code, sizes[0], info)}
                        </div>
                      );
                    })}
                  </div>
                ) : picked.map(code => {
                  const info = getColorInfo(code);
                  return (
                    <div key={code} className="ms-row" role="group" aria-label={`Stock of ${info.name}`}>
                      <span className="ms-name"><i style={{ background: info.value }} aria-hidden="true" />{info.name}</span>
                      <div className={`ms-boxes${sizes.length <= 6 ? ' flat' : ''}`}>
                        {sizes.map(size => <div key={size}>{stockBox(code, size, info, size)}</div>)}
                      </div>
                    </div>
                  );
                })}
                <p className="ms-total"><span>In all</span><b>{pieces(total)}</b></p>
              </>
            )}
            {/* Off by default: most shops sell every size of one piece at one price. */}
            {sizes.length * picked.length > 1 && (
              <label className="ms-tick">
                <input type="checkbox" checked={!!productData.perVariantPricing} onChange={(e) => updateProductData('perVariantPricing', e.target.checked)} />
                <span>{isFabric || oneSize ? 'Some colours sell at a different price' : 'Some sizes or colours sell at a different price'}
                  {productData.perVariantPricing && <small>Type it under the stock. Empty ones sell at {price > 0 ? `₹${productData.price}` : 'the price above'}.</small>}</span>
              </label>
            )}
          </section>
        </div>
      </div>

      <div className="mobile-sticky-footer up-foot">
        <span className="up-foot-say">{picked.length > 0 && sizes.length > 0 && !productData.isService ? <><Package size={15} aria-hidden="true" /> {oneSize ? '' : `${sizes.length} size${sizes.length === 1 ? '' : 's'}, `}{picked.length} colour{picked.length === 1 ? '' : 's'}, {pieces(total)}</> : null}</span>
        <div className="up-foot-go">
          <button type="button" className="btn-secondary" onClick={() => navigate('/add/general')}><ArrowLeft size={16} aria-hidden="true" /> Back</button>
          <button type="button" className="btn-primary" onClick={goOn}>Continue to photos <ChevronRight size={16} aria-hidden="true" /></button>
        </div>
      </div>

      {sheet === 'chart' && (
        <BottomSheet title={`${sizeChart.title}, in inches`} onClose={() => setSheet(null)}>
          <table className="ms-chart">
            <thead><tr>{sizeChart.columns.map(col => <th key={col}>{col}</th>)}</tr></thead>
            <tbody>{sizeChart.rows.map(row => <tr key={row[0]}>{row.map((cell, i) => <td key={i}>{cell}</td>)}</tr>)}</tbody>
          </table>
          <p>A guide only. Change your own sizes in Settings, Catalog Configuration.</p>
        </BottomSheet>
      )}
      {sheet === 'shades' && (
        <BottomSheet title="All shades" onClose={() => setSheet(null)} foot={<button type="button" className="btn-primary" onClick={() => setSheet(null)}>{shadesPicked.length ? `Done, ${shadesPicked.length} picked` : 'Done'}</button>}>
          {/* Each shade once (20 Dec 2026): one grey was listed under Black and again under White. */}
          {(() => { const seen = new Set(); return COLORS_PALETTE.map(c => ({ c, list: shadesFor(c).filter(s => !seen.has(s.hex) && seen.add(s.hex)) })); })().filter(x => x.list.length > 0).map(({ c, list }) => (
            <section key={c.code} className="ms-shades"><h4>{c.name}</h4>
              <div className="ms-swatches" role="group" aria-label={`${c.name} shades`}>
                {list.map(s => <Swatch key={s.hex} name={s.name} value={s.hex} on={isColorSelected(shadeCodeFor(c, s.hex))} onTap={() => toggleShade(s.hex, c)} />)}
              </div>
            </section>
          ))}
          <p>Need another colour? Add it in Settings, Catalog Configuration.</p>
        </BottomSheet>
      )}
      {sheet === 'fill' && (
        <BottomSheet title="Fill all boxes" onClose={() => setSheet(null)} foot={<>
          <button type="button" className="btn-primary" disabled={fill === ''} onClick={() => fillAll(false)}>Fill the empty ones</button>
          <button type="button" className="btn-secondary" disabled={fill === ''} onClick={() => fillAll(true)}>Change every box</button>
        </>}>
          <label className="ms-fill"><span>{stockWord ?? 'Pieces'} in each</span>
            <input type="text" inputMode={measured ? 'decimal' : 'numeric'} className="input-field" placeholder="0" autoFocus value={fill}
              onChange={(e) => { if ((measured ? /^[0-9]*([.,][0-9]{0,2})?$/ : /^[0-9]*$/).test(e.target.value)) setFill(e.target.value); }} />
          </label>
        </BottomSheet>
      )}
      {sheet === 'gst' && (
        <BottomSheet title="You would keep more at ₹2,625" onClose={() => setSheet(null)} foot={<>
          <button type="button" className="btn-primary" onClick={() => { updateProductData('price', '2625'); setSheet(null); }}>Change it to ₹2,625</button>
          <button type="button" className="btn-secondary" onClick={() => { setGstKept(productData.price); setSheet(null); navigate('/add/upload'); }}>Keep ₹{price.toLocaleString('en-IN')}</button>
        </>}><p>{gstTrap}</p></BottomSheet>
      )}
    </div>
  );
}
