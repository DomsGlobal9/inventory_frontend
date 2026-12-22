import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Trash2, Sparkles } from 'lucide-react';
import Dropdown from '../Dropdown';
import DateField from '../common/DateField';
import VariantSearchModal from '../VariantSearchModal';
import { useSuppliers } from '../../hooks/useSuppliers';
import { useReceiveOnCredit, useSetBuyingTerms } from '../../hooks/useSupplierCredit';
import ConfirmModal from '../ConfirmModal';
import { useLocationContext } from '../../contexts/LocationContext';
import { hasPartPaise, PAISA_MESSAGE } from '../../utils/money';
import { CreditDialog, daysAheadKey, todayKey, typedQty, inr } from './shared';

/**
 * "Receive on credit" (approved mockup screen 2): a supplier on credit hands pieces over unpaid. Supplier (only
 * those set to On credit), due date (from their usual credit period), and the items: how many, and the agreed
 * price each -- what the shop pays for each one it sells.
 */
const newRequestId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `cr-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export default function ReceiveOnCredit({ open, onClose, initialSupplierId = null }) {
  const navigate = useNavigate();
  const { data: suppliers = [] } = useSuppliers();
  const { locations = [], currentLocation } = useLocationContext();
  const receive = useReceiveOnCredit();

  const onCredit = useMemo(() => (Array.isArray(suppliers) ? suppliers : []).filter(s => s.buyingTerms === 'ON_CREDIT' && s.isActive !== false), [suppliers]);
  // Every working supplier is listed (20 Dec 2026, owner's sphl test: a new supplier was simply missing, with no hint
  // why). One who is paid first is asked to be switched to On credit when picked.
  const active = useMemo(() => (Array.isArray(suppliers) ? suppliers : []).filter(s => s.isActive !== false)
    .sort((a, b) => (a.buyingTerms === 'ON_CREDIT' ? 0 : 1) - (b.buyingTerms === 'ON_CREDIT' ? 0 : 1)), [suppliers]);
  const setTerms = useSetBuyingTerms();
  const [switchAsk, setSwitchAsk] = useState(null);
  const choose = (id) => {
    const s = active.find(x => x.id === id);
    if (s && s.buyingTerms !== 'ON_CREDIT') { setSwitchAsk(s); return; }
    setSupplierId(id); setDueTouched(false);
  };
  const stores = locations.filter(l => l.active !== false);

  const [supplierId, setSupplierId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTouched, setDueTouched] = useState(false);
  const [storeId, setStoreId] = useState('');
  const [challanNo, setChallanNo] = useState('');
  const [lines, setLines] = useState([]);
  const [picking, setPicking] = useState(false);
  // A brand-new piece from the supplier (22 Dec 2026): made as a product with the delivery, no leaving this screen.
  const [making, setMaking] = useState(false);
  const [draft, setDraft] = useState(null);
  const [cheapAsk, setCheapAsk] = useState(null);
  const requestId = useRef(newRequestId());

  useEffect(() => {
    if (!open) return;
    // The supplier you came from, never another one in their place (it opened with xyz handlooms chosen).
    setSupplierId(initialSupplierId ? (onCredit.some(s => s.id === initialSupplierId) ? initialSupplierId : '') : (onCredit.length === 1 ? onCredit[0].id : ''));
    if (initialSupplierId) { const s = active.find(x => x.id === initialSupplierId); if (s && s.buyingTerms !== 'ON_CREDIT') setSwitchAsk(s); }
    setDueDate(''); setDueTouched(false); setChallanNo(''); setLines([]); setMaking(false); setCheapAsk(null);
    setStoreId(currentLocation?.id ?? stores[0]?.id ?? '');
    requestId.current = newRequestId();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from a supplier's page before the supplier list had loaded: choose them once it arrives.
  useEffect(() => {
    if (open && !supplierId && initialSupplierId && onCredit.some(s => s.id === initialSupplierId)) setSupplierId(initialSupplierId);
  }, [open, onCredit]); // eslint-disable-line react-hooks/exhaustive-deps

  const supplier = onCredit.find(s => s.id === supplierId) ?? null;
  // The due date follows the supplier's usual credit period until the owner picks one.
  useEffect(() => {
    if (supplier && !dueTouched) setDueDate(daysAheadKey(Number(supplier.creditDays) || 30));
  }, [supplier?.id, supplier?.creditDays]); // eslint-disable-line react-hooks/exhaustive-deps

  const addItem = (v) => {
    setPicking(false);
    if (lines.some(l => l.key === v.id)) { toast.error(`${v.productTitle} is already on the list. Change its quantity there.`); return; }
    setLines(prev => [...prev, {
      key: v.id, variantId: v.id, name: v.productTitle || v.sku, sku: v.sku,
      detail: [v.color, v.size].filter(Boolean).join(' · '), quantity: '', agreedPrice: ''
    }]);
  };
  const blankDraft = () => ({ title: '', color: '', size: '', sellingPrice: '', category: 'WOMEN' });
  const openNew = () => { setDraft(blankDraft()); setMaking(true); };
  const draftProblem = (d) => {
    if (String(d.title).trim().length < 2) return 'Give the new item a name, for example "Kanchi silk saree".';
    const p = Number(d.sellingPrice);
    if (String(d.sellingPrice).trim() === '' || !Number.isFinite(p) || p <= 0) return 'Enter the selling price: what a customer pays.';
    if (hasPartPaise(d.sellingPrice)) return PAISA_MESSAGE;
    const same = lines.some(l => l.newItem && l.newItem.title.trim().toLowerCase() === d.title.trim().toLowerCase()
      && l.newItem.color.trim().toLowerCase() === d.color.trim().toLowerCase() && l.newItem.size.trim().toLowerCase() === d.size.trim().toLowerCase());
    if (same) return `${d.title.trim()} is already on the list. Change its quantity there.`;
    return null;
  };
  const addNew = () => {
    const p = draftProblem(draft);
    if (p) { toast.error(p); return; }
    const d = { ...draft, title: draft.title.trim(), color: draft.color.trim(), size: draft.size.trim() };
    setLines(prev => [...prev, {
      key: `new-${Date.now()}-${prev.length}`, newItem: d, name: d.title,
      detail: ['New item', d.color, d.size || 'Free Size', `sells for ${inr(Number(d.sellingPrice))}`].filter(Boolean).join(' · '),
      quantity: '', agreedPrice: ''
    }]);
    setMaking(false);
  };
  const setLine = (i, patch) => setLines(prev => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const removeLine = (i) => setLines(prev => prev.filter((_, j) => j !== i));

  const total = lines.reduce((n, l) => {
    const q = typedQty(l.quantity), p = Number(l.agreedPrice);
    return Number.isFinite(q) && Number.isFinite(p) ? n + Math.round(q * p * 100) / 100 : n;
  }, 0);

  const problem = () => {
    if (!supplier) return 'Choose the supplier the pieces came from.';
    if (!dueDate) return 'Choose the due date.';
    if (!lines.length) return 'Add at least one item: what came, how many, and the agreed price each.';
    for (const l of lines) {
      const q = typedQty(l.quantity);
      if (!Number.isFinite(q) || q <= 0) return `How many of ${l.name} came? Enter more than 0.`;
      const p = Number(l.agreedPrice);
      if (String(l.agreedPrice).trim() === '' || !Number.isFinite(p) || p <= 0) return `Enter the agreed price for ${l.name}: what you pay the supplier for each one you sell.`;
      if (hasPartPaise(l.agreedPrice)) return PAISA_MESSAGE;
      if (l.newItem && !Number.isInteger(q)) return `${l.name} is a new item sold by the piece: enter whole pieces.`;
    }
    return null;
  };

  const submit = async (sure = false) => {
    const p = problem();
    if (p) { toast.error(p); return; }
    // A new item that would sell for less than the shop pays: asked once, in a pop-up (owner's rule: warnings are pop-ups).
    const cheap = lines.filter(l => l.newItem && Number(l.newItem.sellingPrice) < Number(l.agreedPrice));
    if (cheap.length && !sure) { setCheapAsk(cheap); return; }
    setCheapAsk(null);
    try {
      const d = await receive.mutateAsync({
        supplierId, dueDate, requestId: requestId.current,
        ...(storeId ? { storeId } : {}),
        ...(challanNo.trim() ? { challanNo: challanNo.trim() } : {}),
        lines: lines.map(l => (l.newItem
          ? { newItem: { ...l.newItem, sellingPrice: Number(l.newItem.sellingPrice) }, quantity: typedQty(l.quantity), agreedPrice: Number(l.agreedPrice) }
          : { variantId: l.variantId, quantity: typedQty(l.quantity), agreedPrice: Number(l.agreedPrice) }))
      });
      onClose();
      navigate(`/inventory/credit-deliveries/${d.id}`);
    } catch {
      // The hook said what went wrong; the form stays as typed.
    }
  };

  const busy = receive.isPending;

  return (
    <>
      <CreditDialog
        open={open && !picking && !switchAsk && !making && !cheapAsk}
        onClose={onClose}
        busy={busy}
        width={640}
        title="Receive on credit"
        sub="Pieces a supplier gives you unpaid. You pay only for what sells and give back the rest."
        footer={<>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn-primary cr-receive-save" onClick={() => submit(false)} disabled={busy || !onCredit.length}>
            {busy ? 'Saving…' : 'Receive on credit'}
          </button>
        </>}
      >
        {active.length === 0 ? (
          <div className="cr-banner cr-neutral">
            No suppliers yet. Add the supplier on the Suppliers page, then come back here.
          </div>
        ) : (
          <>
            <div>
              <label className="input-label">Supplier</label>
              <Dropdown
                className="cr-supplier"
                value={supplierId}
                onChange={choose}
                placeholder="Choose the supplier"
                options={active.map(s => ({ value: s.id, label: s.buyingTerms === 'ON_CREDIT' ? s.name : `${s.name} (paid first)` }))}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: '12px' }}>
              <div>
                <label className="input-label">Due date</label>
                <DateField aria-label="Due date" value={dueDate} min={todayKey()} clearable={false}
                  onChange={(v) => { setDueDate(v); setDueTouched(true); }} />
                {supplier && <div className="cr-sub">Their usual credit period is {supplier.creditDays} days.</div>}
              </div>
              {stores.length > 1 && (
                <div>
                  <label className="input-label">Store they came to</label>
                  <Dropdown className="cr-store" value={storeId} onChange={setStoreId} placeholder="Choose the store"
                    options={stores.map(l => ({ value: l.id, label: l.name }))} />
                </div>
              )}
              <div>
                <label className="input-label" htmlFor="cr-challan">Supplier's challan no. (optional)</label>
                <input id="cr-challan" className="input-field" value={challanNo} maxLength={60} onChange={(e) => setChallanNo(e.target.value)} placeholder="e.g. DC-101" />
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span className="input-label" style={{ margin: 0 }}>Items</span>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-secondary cr-new-item" onClick={openNew} disabled={busy}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '13px' }}>
                    <Sparkles size={14} /> New item
                  </button>
                  <button type="button" className="btn-secondary cr-add-item" onClick={() => setPicking(true)} disabled={busy}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '13px' }}>
                    <Plus size={14} /> Add item
                  </button>
                </div>
              </div>
              {lines.length === 0 ? (
                <div style={{ padding: '16px 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                  No items yet. Something you have never stocked? Press New item: it becomes a product when you save. Already in your shop? Press Add item and search by name, SKU or barcode. Each supplier's credit pieces need their own item, not one that holds your own stock.
                </div>
              ) : (
                <div>
                  <div className="cr-line" style={{ fontSize: '12px', color: 'var(--text-muted)', paddingBottom: '4px' }} aria-hidden="true">
                    <span className="cr-line-name">Item</span><span>Quantity</span><span>Agreed price ₹</span><span />
                  </div>
                  {lines.map((l, i) => (
                    <div className="cr-line" key={l.key}>
                      <div className="cr-line-name" style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>{l.name}</div>
                        <div className="cr-sub">{[l.detail, l.sku].filter(Boolean).join(' · ')}</div>
                      </div>
                      <input className="input-field" inputMode="decimal" aria-label={`Quantity of ${l.name}`} placeholder="Pieces or m"
                        value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value.replace(/[^\d.]/g, '') })} />
                      <input className="input-field" inputMode="decimal" aria-label={`Agreed price for ${l.name}`} placeholder="Each"
                        value={l.agreedPrice} onChange={(e) => setLine(i, { agreedPrice: e.target.value.replace(/[^\d.]/g, '') })} />
                      <button type="button" className="btn-icon" aria-label={`Remove ${l.name}`} title="Remove" onClick={() => removeLine(i)}><Trash2 size={16} /></button>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', paddingTop: '10px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                    <span>Nothing is owed until pieces sell.</span>
                    <span>Worth <b style={{ color: 'var(--text-primary)' }}>{inr(total)}</b> at the agreed price</span>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </CreditDialog>
      <CreditDialog
        open={open && making}
        onClose={() => setMaking(false)}
        width={520}
        title="New item"
        sub="A piece you have never stocked. It is added to your products when you save this delivery, as a draft until it has a photo. The till can sell it straight away."
        footer={<>
          <button type="button" className="btn-secondary" onClick={() => setMaking(false)}>Back</button>
          <button type="button" className="btn-primary cr-new-item-add" onClick={addNew}>Add to delivery</button>
        </>}
      >
        {draft && (
          <>
            <div>
              <label className="input-label" htmlFor="cr-new-title">Name</label>
              <input id="cr-new-title" className="input-field" value={draft.title} maxLength={120} autoFocus
                onChange={(e) => setDraft(d => ({ ...d, title: e.target.value }))} placeholder="e.g. Kanchi silk saree" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '12px' }}>
              <div>
                <label className="input-label" htmlFor="cr-new-colour">Colour (optional)</label>
                <input id="cr-new-colour" className="input-field" value={draft.color} maxLength={40}
                  onChange={(e) => setDraft(d => ({ ...d, color: e.target.value }))} placeholder="e.g. Maroon" />
              </div>
              <div>
                <label className="input-label" htmlFor="cr-new-size">Size (optional)</label>
                <input id="cr-new-size" className="input-field" value={draft.size} maxLength={20}
                  onChange={(e) => setDraft(d => ({ ...d, size: e.target.value }))} placeholder="Free Size" />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '12px' }}>
              <div>
                <label className="input-label" htmlFor="cr-new-price">Selling price ₹</label>
                <input id="cr-new-price" className="input-field" inputMode="decimal" value={draft.sellingPrice}
                  onChange={(e) => setDraft(d => ({ ...d, sellingPrice: e.target.value.replace(/[^\d.]/g, '') }))} placeholder="What a customer pays" />
              </div>
              <div>
                <label className="input-label">For</label>
                <Dropdown className="cr-new-category" value={draft.category} onChange={(v) => setDraft(d => ({ ...d, category: v }))}
                  options={[{ value: 'WOMEN', label: 'Women' }, { value: 'MEN', label: 'Men' }, { value: 'KIDS', label: 'Kids' }, { value: 'UNISEX', label: 'Everyone' }]} />
              </div>
            </div>
            <div className="cr-sub">
              By the piece. Cloth sold by the metre needs its width and cut: add it on Add product first, then use Add item.
              Photos, GST and more details can be added later on the product's page.
            </div>
          </>
        )}
      </CreditDialog>
      <ConfirmModal
        isOpen={open && !!cheapAsk}
        onClose={() => setCheapAsk(null)}
        title="Selling for less than you pay?"
        message={`${(cheapAsk ?? []).map(l => `${l.name}: sells for ${inr(Number(l.newItem.sellingPrice))}, you pay ${inr(Number(l.agreedPrice))}`).join('. ')}. Each sale would lose money. Save anyway?`}
        confirmText="Save anyway"
        cancelText="Change prices"
        onConfirm={() => submit(true)}
      />
      <VariantSearchModal isOpen={open && picking} onClose={() => setPicking(false)} onSelect={addItem} title="Add an item on credit" />
      <ConfirmModal
        isOpen={open && !!switchAsk}
        onClose={() => setSwitchAsk(null)}
        title={`Switch ${switchAsk?.name ?? 'this supplier'} to On credit?`}
        message={`${switchAsk?.name ?? 'This supplier'} is set to be paid first. Pieces received on credit are paid for only when they sell, and the rest go back. Switch them to On credit (sale or return)? You can change it back on their page.`}
        confirmText="Switch to On credit"
        cancelText="Not now"
        onConfirm={async () => {
          const s = switchAsk;
          await setTerms.mutateAsync({ supplierId: s.id, buyingTerms: 'ON_CREDIT' });
          setSupplierId(s.id); setDueTouched(false); setSwitchAsk(null);
        }}
      />
    </>
  );
}
