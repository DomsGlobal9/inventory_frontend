import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Dropdown from './Dropdown';
import { CreditDialog } from './supplierCredit/shared';
import { hasPartPaise, PAISA_MESSAGE } from '../utils/money';

/**
 * "New item" (22 Dec 2026): a piece the shop has never stocked, typed in where it is being bought -- Receive on credit
 * and purchase orders -- instead of leaving to Add product first. Name, colour, size, selling price, who it is for.
 * Nothing is saved here: the item joins the list, and becomes a product (a draft until it has a photo) when the
 * delivery or order is saved. `isOnList(draft)` refuses the same name + colour + size twice.
 */
const blank = () => ({ title: '', color: '', size: '', sellingPrice: '', category: 'WOMEN' });
export const FOR_OPTIONS = [{ value: 'WOMEN', label: 'Women' }, { value: 'MEN', label: 'Men' }, { value: 'KIDS', label: 'Kids' }, { value: 'UNISEX', label: 'Everyone' }];
export const sameNewItem = (a, b) => ['title', 'color', 'size'].every(k => String(a?.[k] ?? '').trim().toLowerCase() === String(b?.[k] ?? '').trim().toLowerCase());

export default function NewItemDialog({ open, onClose, onAdd, isOnList = () => false, sub, addText = 'Add to list' }) {
  const [draft, setDraft] = useState(blank);
  useEffect(() => { if (open) setDraft(blank()); }, [open]);
  const set = (k, v) => setDraft(d => ({ ...d, [k]: v }));

  const add = () => {
    const d = { ...draft, title: draft.title.trim().replace(/\s+/g, ' '), color: draft.color.trim(), size: draft.size.trim() };
    if (d.title.length < 2) { toast.error('Give the new item a name, for example "Kanchi silk saree".'); return; }
    const p = Number(d.sellingPrice);
    if (String(d.sellingPrice).trim() === '' || !Number.isFinite(p) || p <= 0) { toast.error('Enter the selling price: what a customer pays.'); return; }
    if (hasPartPaise(d.sellingPrice)) { toast.error(PAISA_MESSAGE); return; }
    if (isOnList(d)) { toast.error(`${d.title} is already on the list. Change its quantity there.`); return; }
    onAdd({ ...d, sellingPrice: p });
  };

  return (
    <CreditDialog
      open={open}
      onClose={onClose}
      width={520}
      title="New item"
      sub={sub ?? 'A piece you have never stocked. It is added to your products when you save, as a draft until it has a photo. The till can sell it straight away.'}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose}>Back</button>
        <button type="button" className="btn-primary cr-new-item-add" onClick={add}>{addText}</button>
      </>}
    >
      <div>
        <label className="input-label" htmlFor="cr-new-title">Name</label>
        <input id="cr-new-title" className="input-field" value={draft.title} maxLength={120} autoFocus
          onChange={(e) => set('title', e.target.value)} placeholder="e.g. Kanchi silk saree" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '12px' }}>
        <div>
          <label className="input-label" htmlFor="cr-new-colour">Colour (optional)</label>
          <input id="cr-new-colour" className="input-field" value={draft.color} maxLength={40}
            onChange={(e) => set('color', e.target.value)} placeholder="e.g. Maroon" />
        </div>
        <div>
          <label className="input-label" htmlFor="cr-new-size">Size (optional)</label>
          <input id="cr-new-size" className="input-field" value={draft.size} maxLength={20}
            onChange={(e) => set('size', e.target.value)} placeholder="Free Size" />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '12px' }}>
        <div>
          <label className="input-label" htmlFor="cr-new-price">Selling price ₹</label>
          <input id="cr-new-price" className="input-field" inputMode="decimal" value={draft.sellingPrice}
            onChange={(e) => set('sellingPrice', e.target.value.replace(/[^\d.]/g, ''))} placeholder="What a customer pays" />
        </div>
        <div>
          <label className="input-label">For</label>
          <Dropdown className="cr-new-category" value={draft.category} onChange={(v) => set('category', v)} options={FOR_OPTIONS} />
        </div>
      </div>
      <div className="cr-sub">
        By the piece. Cloth sold by the metre needs its width and cut: add it on Add product first, then use Add item.
        Photos, GST and more details can be added later on the product's page.
      </div>
    </CreditDialog>
  );
}
