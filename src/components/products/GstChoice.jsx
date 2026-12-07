import React, { useState } from 'react';
import Select from '../common/Select';
import GstHelp from './GstHelp';

/**
 * A product's GST, asked as "what is it?" (30 Nov 2026, owner: "do the GST correct thing, fix all scenarios").
 *
 *   Saree or fabric                5% at any price (a ₹40,000 kanchipuram is still 5%)
 *   Stitched garment               5% when ONE piece is ₹2,500 or less before GST, 18% above -- worked out on every
 *                                  bill after discounts (stored as taxSlabbed; the bill decides, pricing/tax.ts)
 *   Other                          the rate the shop picks (imitation jewellery 3%, a service 5% or 18%, ...)
 *
 * Replaces a rate list plus a "Priced by the piece" tick that only WARNED: a ₹4,000 lehenga left at 5% was billed 5%.
 * Prices always include GST. Shown to every shop; it only reaches a bill once the shop is GST registered.
 *
 * value: { taxRateBps: '' | '500' ..., taxSlabbed: boolean }; onChange(patch) gets the fields to change.
 */
const RATES = [
  { label: 'Not set', value: '' },
  { label: 'Exempt (0%)', value: '0' },
  { label: '3% (jewellery)', value: '300' },
  { label: '5%', value: '500' },
  { label: '18%', value: '1800' }
];
/** Rates that existed before 22 Sep 2025: still shown for a product that has one, so saving never changes it silently. */
const OLD = { '1200': '12% (old rate, no longer used)', '2800': '28% (old rate, no longer used)' };

export function gstKindOf(value, fabricLike) {
  if (value.taxSlabbed) return 'STITCHED';
  const rate = value.taxRateBps === null || value.taxRateBps === undefined ? '' : String(value.taxRateBps);
  if (fabricLike && rate === '500') return 'FABRIC';
  return rate === '' ? null : 'OTHER';
}

/** In words, for the product page: what this product's bills charge. */
export function gstWords(product) {
  if (product.taxSlabbed) return '5% or 18% by the piece (₹2,500 a piece is the line), worked out on each bill';
  if (product.taxRateBps == null) return 'Not set';
  return `${product.taxRateBps / 100}%`;
}

export default function GstChoice({ value, onChange, fabricLike, name = 'gst-kind' }) {
  // "Other" is remembered as a choice: a rate of 5% on a saree, or no rate yet, would otherwise read back as
  // "Saree or fabric" / nothing chosen and hide the rate list the person just asked for.
  const [other, setOther] = useState(() => gstKindOf(value, fabricLike) === 'OTHER');
  const kind = value.taxSlabbed ? 'STITCHED' : other ? 'OTHER' : gstKindOf(value, fabricLike);
  const rate = value.taxRateBps === null || value.taxRateBps === undefined ? '' : String(value.taxRateBps);
  const rates = OLD[rate] ? [...RATES, { label: OLD[rate], value: rate }] : RATES;
  const options = [
    ...(fabricLike ? [{ key: 'FABRIC', label: 'Saree or fabric', hint: '5% at any price.' }] : []),
    ...(!fabricLike ? [{ key: 'STITCHED', label: 'Stitched garment', hint: '5% when one piece is ₹2,500 or less, 18% above. Worked out on every bill, after discounts.' }] : []),
    { key: 'OTHER', label: 'Other', hint: 'You choose the rate (jewellery, a service, anything else).' }
  ];
  const pick = (k) => {
    setOther(k === 'OTHER');
    if (k === 'FABRIC') onChange({ taxSlabbed: false, taxRateBps: '500' });
    else if (k === 'STITCHED') onChange({ taxSlabbed: true, taxRateBps: '500' });
    else onChange({ taxSlabbed: false, taxRateBps: rate });
  };
  const clear = () => { setOther(false); onChange({ taxSlabbed: false, taxRateBps: '' }); };
  return (
    <div data-gst-choice>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
        <label className="input-label" style={{ margin: 0 }}>GST</label>
        <span style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Undo a choice (7 Dec 2026, owner: "there is no option to unselect"): back to Not set, as if never picked. */}
          {kind && (
            <button type="button" onClick={clear} data-gst-clear
              style={{ background: 'none', border: 0, padding: '4px 0', cursor: 'pointer', fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
              Clear
            </button>
          )}
          <GstHelp />
        </span>
      </div>
      <div role="radiogroup" aria-label="GST for this product" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
        {options.map(o => {
          const on = kind === o.key;
          return (
            <label key={o.key} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', padding: '10px', borderRadius: '10px', cursor: 'pointer', border: `1px solid ${on ? 'var(--accent-primary)' : 'var(--border-light)'}`, background: on ? 'var(--bg-hover)' : 'transparent' }}>
              <input type="radio" name={name} value={o.key} checked={on} style={{ marginTop: '3px' }} onChange={() => pick(o.key)} />
              <span>
                <span style={{ fontWeight: 600, display: 'block', fontSize: '14px' }}>{o.label}</span>
                <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>{o.hint}</span>
              </span>
            </label>
          );
        })}
      </div>
      {kind === 'OTHER' && (
        <div style={{ marginTop: '10px', maxWidth: '260px' }}>
          <Select aria-label="GST rate" className="input-field" value={rate} onChange={(e) => onChange({ taxSlabbed: false, taxRateBps: e.target.value })}>
            {rates.map(r => <option key={r.label} value={r.value}>{r.label}</option>)}
          </Select>
        </div>
      )}
      <p style={{ margin: '8px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
        The price you type includes GST: the customer pays the price on the tag. GST shows on bills only once your shop is GST registered (Settings, Your shop).
      </p>
    </div>
  );
}
