import { categoryWord } from '../lib/categoryWord';
import MoreDetails from './products/MoreDetails';
import Dropdown from './Dropdown';
import { useCatalogData } from '../hooks/useCatalogConfig';
import { useFabrics } from '../hooks/useFabrics';
import { detailsToForm, detailsToPayload, fieldsFor, lengthProblem } from './products/fabricFields';
import { gstPriceTrap } from './products/GstHelp';
import GstChoice from './products/GstChoice';
import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import TickWarning from './common/TickWarning';
import { api } from '../lib/api';
import Select from './common/Select';
import { fromBase, toBase, isMeasured } from '../lib/units';

/**
 * Editing what a product IS: its description, how it is described, and what it costs.
 *
 * In place on the overview rather than behind a separate screen, because everything here is
 * already on that panel and a shopkeeper correcting a typo in a description should not have to
 * find their way somewhere else and back.
 *
 * THE PRICE IS THE PART THAT NEEDS CARE. basePrice is only a fallback: what a customer pays comes
 * from the variant's own price. So changing the base alone changes nothing at the till on most
 * products. The server carries the variants that were FOLLOWING the base along with it, and leaves
 * the ones somebody priced on purpose alone -- and this screen says which, in words, BEFORE the
 * save, because "1 of 2 variants will change" is a sentence a shopkeeper can disagree with while
 * there is still time.
 */

const CATEGORIES = ['WOMEN', 'MEN', 'KIDS', 'UNISEX'];
const TYPES = ['READY_TO_WEAR', 'UNSTITCHED', 'ACCESSORY'];


export default function ProductOverviewEditor({ product, saving, onCancel, onSave }) {
  // The shop's own lists (Settings -> Catalogue), as on Add product (30 Nov 2026: one name, one list for each).
  const { materials, designTypes, fabricLabel, kindTypesFor } = useCatalogData();
  // Fabric details (16 Dec 2026): only for a shop that sells fabric, and only what fits this product.
  const { data: fabricSettings } = useFabrics();
  const sellsFabric = fabricSettings?.fabricsOn === true;
  const [form, setForm] = useState({
    fabricDetails: detailsToForm(product.fabricDetails, fabricLabel),
    kindType: product.kindType && typeof product.kindType === 'object' ? fabricLabel('KIND_TYPE', product.kindType, product.kind) : null,
    title: product.title ?? '',
    description: product.description ?? '',
    brand: product.brand ?? '',
    category: product.category ?? '',
    productType: product.productType ?? '',
    dressType: product.dressType ?? '',
    fabric: product.fabric ?? '',
    craft: product.craft ?? '',
    occasions: product.occasions ?? [],
    weave: product.weave ?? null,
    pattern: product.pattern ?? null,
    border: product.border ?? null,
    blouse: product.blouse ?? null,
    hsnCode: product.hsnCode ?? '',
    taxRateBps: product.taxRateBps == null ? '' : String(product.taxRateBps),
    taxSlabbed: Boolean(product.taxSlabbed),
    // How it is sold (owner, 17 Dec 2026): fabric settings can be changed after adding. Typed in metres, kept in cm.
    minCut: product.minCut == null ? '' : String(fromBase(product.minCut, 'METRE')),
    rollSize: product.rollSize == null ? '' : String(fromBase(product.rollSize, 'METRE')),
    widthCm: product.widthCm == null ? '' : String(product.widthCm),
    cutReturnable: Boolean(product.cutReturnable),
    basePrice: product.basePrice == null ? '' : String(product.basePrice)
  });
  const [impact, setImpact] = useState(null);
  const [nameProblem, setNameProblem] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const priceChanged = String(form.basePrice) !== String(product.basePrice ?? '');
  const measured = isMeasured(product.soldBy);
  const shopMinCut = fabricSettings?.fabricMinCut == null ? null : fromBase(fabricSettings.fabricMinCut, 'METRE');

  /*
   * What the new price would carry with it, asked while they are still typing.
   *
   * Debounced, because it fires on every keystroke otherwise and the answer for "2", "24" and
   * "245" on the way to "24500" is noise nobody asked for.
   */
  useEffect(() => {
    if (!priceChanged || form.basePrice === '') { setImpact(null); return; }
    const price = Number(form.basePrice);
    if (!Number.isFinite(price) || price < 0) { setImpact(null); return; }
    let alive = true;
    const t = setTimeout(async () => {
      try {
        // The api client's interceptor already unwraps to the body, so res IS { success, data }.
        const res = await api.get(`/products/${product.id}/price-impact`, { params: { basePrice: price } });
        if (alive) setImpact(res?.data ?? null);
      } catch { if (alive) setImpact(null); }
    }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [form.basePrice, priceChanged, product.id]);

  const submit = (e) => {
    e.preventDefault();
    // Said here, next to the box, rather than as a toast from the server after the round trip.
    const title = form.title.replace(/\s+/g, ' ').trim();
    if (!title) { setNameProblem('Give the product a name.'); return; }
    const isSaree = /^saree$/i.test(String(form.dressType ?? '').trim()), isFabric = !!product.soldBy && product.soldBy !== 'PIECE';
    const shownFabric = sellsFabric ? fieldsFor({ isSaree, isFabric }) : [];
    const badLength = shownFabric.map(f => lengthProblem(f, form.fabricDetails?.[f.key])).find(Boolean);
    if (badLength) { toast.error(badLength); return; }
    const out = {
      title,
      description: form.description.trim(),
      brand: form.brand.trim(),
      category: form.category,
      productType: form.productType,
      dressType: form.dressType.trim(),
      fabric: form.fabric.trim(),
      craft: form.craft.trim(),
      occasions: form.occasions,
      weave: form.weave || null,
      pattern: form.pattern || null,
      border: form.border || null,
      blouse: form.blouse || null,
      // An emptied box means "not set". The server turns '' into null for exactly this reason.
      hsnCode: form.hsnCode.trim(),
      taxSlabbed: form.taxSlabbed
    };
    // Fabric settings: sent only when changed, so a saree's save never touches them. The server checks each one.
    if (measured) {
      const cm = (t) => (String(t).trim() === '' ? null : toBase(String(t).trim(), 'METRE'));
      const width = String(form.widthCm).trim() === '' ? null : Number(form.widthCm);
      const minCut = cm(form.minCut), rollSize = cm(form.rollSize);
      if (String(form.minCut).trim() !== '' && minCut == null) { toast.error('Type the minimum cut in metres, like 0.5.'); return; }
      if (String(form.rollSize).trim() !== '' && rollSize == null) { toast.error('Type the roll length in metres, like 25.'); return; }
      if (width != null && !(Number.isInteger(width) && width > 0)) { toast.error('Type the width as whole centimetres, like 112.'); return; }
      if (minCut !== (product.minCut ?? null)) out.minCut = minCut;
      if (rollSize !== (product.rollSize ?? null)) out.rollSize = rollSize;
      if (width !== (product.widthCm ?? null)) out.widthCm = width;
      if (form.cutReturnable !== Boolean(product.cutReturnable)) out.cutReturnable = form.cutReturnable;
    }
    // "Not set" clears a rate the product had; a stitched garment keeps 5% as its base (its bills choose 5% or 18%).
    if (form.taxRateBps !== '') out.taxRateBps = Number(form.taxRateBps);
    else if (product.taxRateBps != null) out.taxRateBps = null;
    if (form.basePrice !== '') out.basePrice = Number(form.basePrice);
    if (shownFabric.length) out.fabricDetails = detailsToPayload(form.fabricDetails, shownFabric);
    if (sellsFabric && product.kind && kindTypesFor(product.kind).length) out.kindType = form.kindType || null;
    onSave(out);
  };

  const field = (label, key, extra = {}) => (
    <div>
      <label className="input-label">{label}</label>
      <input className="input-field" aria-label={label} value={form[key]} onChange={set(key)} {...extra} />
    </div>
  );

  return (
    <form onSubmit={submit}>
      {/* The name first: it is what a customer, the shop and every list see. Renaming changes the
          product's web address too (the server rebuilds it), but the product code stays, so old
          shop links keep working. */}
      <div style={{ marginBottom: '20px' }}>
        <label className="input-label" htmlFor="product-name">Product name</label>
        <input id="product-name" className="input-field" value={form.title} maxLength={200}
          onChange={(e) => { setNameProblem(null); set('title')(e); }}
          aria-invalid={nameProblem ? true : undefined} aria-describedby={nameProblem ? 'product-name-problem' : undefined} />
        {nameProblem ? <p id="product-name-problem" role="alert" style={{ color: 'var(--accent-danger)', fontSize: '12.5px', margin: '6px 0 0' }}>{nameProblem}</p> : null}
      </div>

      <div>
        <label className="input-label">Description</label>
        <textarea className="input-field" rows={4} value={form.description} onChange={set('description')}
          placeholder="How you would describe this piece to a customer." style={{ resize: 'vertical' }} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px', marginTop: '20px' }}>
        {field('Brand', 'brand')}
        <div>
          <label className="input-label">Category</label>
          <Select className="input-field" aria-label="Category" value={form.category} onChange={set('category')}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{categoryWord(c)}</option>)}
          </Select>
        </div>
        <div>
          <label className="input-label">Type</label>
          <Select className="input-field" aria-label="Type" value={form.productType} onChange={set('productType')}>
            {TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
          </Select>
        </div>
        {field('Dress style', 'dressType')}
        <div>
          <label className="input-label">Fabric</label>
          <Dropdown value={form.fabric} placeholder="e.g. Pure silk" options={materials} clearLabel="Not set" onChange={(v) => setForm((f) => ({ ...f, fabric: v }))} />
        </div>
        <div>
          <label className="input-label">Craft / work</label>
          <Dropdown value={form.craft} placeholder="e.g. Zari work" options={designTypes} clearLabel="Not set" onChange={(v) => setForm((f) => ({ ...f, craft: v }))} />
        </div>
        {sellsFabric && product.kind && kindTypesFor(product.kind).length > 0 && (
          <div data-kind-type>
            <label className="input-label">Type</label>
            <Dropdown value={form.kindType ?? ''} placeholder="e.g. Temple" options={kindTypesFor(product.kind)} clearLabel="Not set" onChange={(v) => setForm((f) => ({ ...f, kindType: v || null }))} />
          </div>
        )}
        <div style={{ gridColumn: '1 / -1' }}>
          <MoreDetails
            isSaree={/^saree$/i.test(String(form.dressType ?? '').trim())}
            isFabric={!!product.soldBy && product.soldBy !== 'PIECE'}
            value={form}
            onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
          />
        </div>
      </div>

      {measured && (
        <section aria-label="How it is sold">
          <h4 style={{ margin: '28px 0 4px', fontSize: '14px', color: 'var(--text-secondary)' }}>How it is sold</h4>
          <p style={{ margin: '0 0 12px', fontSize: '12.5px', color: 'var(--text-muted)' }}>Fabric, sold by the metre. Changing these never changes the stock you hold.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
            <label style={{ display: 'grid', gap: 6 }}>
              <span className="input-label" style={{ marginBottom: 0 }}>Minimum cut</span>
              <input className="input-field" inputMode="decimal" placeholder={shopMinCut == null ? 'e.g. 0.5' : String(shopMinCut)} value={form.minCut} onChange={set('minCut')} />
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>In metres.{shopMinCut == null ? '' : ` Empty uses your shop's ${shopMinCut} m.`}</span>
            </label>
            <label style={{ display: 'grid', gap: 6 }}>
              <span className="input-label" style={{ marginBottom: 0 }}>Bought in rolls of</span>
              <input className="input-field" inputMode="decimal" placeholder="e.g. 25" value={form.rollSize} onChange={set('rollSize')} />
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>In metres. "2 rolls" then adds that much.</span>
            </label>
            <label style={{ display: 'grid', gap: 6 }}>
              <span className="input-label" style={{ marginBottom: 0 }}>Width (optional)</span>
              <input className="input-field" inputMode="numeric" placeholder="e.g. 112" value={form.widthCm} onChange={set('widthCm')} />
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>In centimetres. 44 inches is 112 cm.</span>
            </label>
          </div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 32, marginTop: 12, fontSize: 13.5 }}>
            <input type="checkbox" checked={form.cutReturnable} onChange={(e) => setForm((f) => ({ ...f, cutReturnable: e.target.checked }))} />
            <span>Cut cloth can be returned</span>
          </label>
          <TickWarning show={form.cutReturnable}>Customers will be able to return cut lengths of this cloth. Most shops do not take cut cloth back.</TickWarning>
        </section>
      )}

      <h4 style={{ margin: '28px 0 12px', fontSize: '14px', color: 'var(--text-secondary)' }}>Tax</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
        {field('HSN code', 'hsnCode', { placeholder: '4, 6 or 8 digits', inputMode: 'numeric' })}
        <div style={{ gridColumn: '1 / -1' }}>
          <GstChoice
            name="gst-kind-edit"
            fabricLike={(product.soldBy && product.soldBy !== 'PIECE') || /^saree$/i.test(String(form.dressType ?? '').trim()) || /unstitched/i.test(String(form.productType ?? ''))}
            value={{ taxRateBps: form.taxRateBps, taxSlabbed: form.taxSlabbed }}
            onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
          />
        </div>
        {/* No service tick on Inventory's screens (owner, 17 Dec 2026): services are the boutique's, made through our
            server by CRM-B. One that exists says so, and saving leaves it a service. */}
        {product.isService && (
          <div>
            <span className="input-label" style={{ margin: 0 }}>Service</span>
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>A service from your boutique: it keeps no stock.</p>
          </div>
        )}
      </div>

      <h4 style={{ margin: '28px 0 12px', fontSize: '14px', color: 'var(--text-secondary)' }}>Price</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
        <div>
          {field('Global price (₹)', 'basePrice', { inputMode: 'decimal' })}
          <TickWarning show={!!gstPriceTrap(form.basePrice, form.taxSlabbed)}>{gstPriceTrap(form.basePrice, form.taxSlabbed)}</TickWarning>
        </div>
      </div>

      {/*
        Said before saving, not reported after. A shopkeeper who does not want the variants to
        move can still change their mind at this point, which is the only point where it helps.
      */}
      {priceChanged && impact && (
        <p style={{ marginTop: '10px', fontSize: '13px', color: 'var(--text-secondary)' }}>
          {impact.follow === 0
            ? `No variant is priced at the old ₹${Number(product.basePrice).toLocaleString('en-IN')}, so none will change. Set a variant's own price on the Variants tab.`
            : `${impact.follow} variant${impact.follow === 1 ? '' : 's'} priced at the old ₹${Number(product.basePrice).toLocaleString('en-IN')} will change to the new price.`}
          {impact.keepTheirOwn > 0 &&
            ` ${impact.keepTheirOwn} priced differently will keep ${impact.keepTheirOwn === 1 ? 'its' : 'their'} own.`}
        </p>
      )}

      <div style={{ display: 'flex', gap: '12px', marginTop: '28px' }}>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </form>
  );
}
