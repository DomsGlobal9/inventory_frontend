import React, { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import Dropdown from '../Dropdown';
import { useCatalogData } from '../../hooks/useCatalogConfig';

/**
 * "More about it" on Add product and Edit details (30 Nov 2026, owner: "occasion, wedding-type saree and those things,
 * while adding a product and in settings"). What saree and ethnic-wear shops tag: occasion (several), weave / style,
 * pattern, border and blouse -- each list kept by the shop in Settings -> Catalogue. All optional.
 * Saree type (stored as weave: Kanchipuram, Banarasi...), border and blouse are about sarees only. Saree type is NOT
 * Craft / work (what was done to the cloth: zari, embroidery, print) nor Fabric (what it is made of).
 *
 * Folded into one row until opened (owner: "it's prolonged too much"): the form stays short, and the row says what is
 * already chosen. Opens by itself when the product already has something set.
 *
 * value: { occasions: string[], weave, pattern, border, blouse }; onChange(patch).
 */
export default function MoreDetails({ value, onChange, isSaree, isFabric }) {
  const { occasions, weaves, patterns, borders, blouses } = useCatalogData();
  const chosen = new Set(value.occasions ?? []);
  const shown = [
    ...(isSaree ? [['weave', 'Saree type', weaves, 'e.g. Kanchipuram']] : []),
    ['pattern', 'Pattern', patterns, 'e.g. Floral'],
    ...(isSaree ? [['border', 'Border', borders, 'e.g. Zari border'], ['blouse', 'Blouse', blouses, 'e.g. Blouse piece']] : [])
  ];
  const summary = [(value.occasions ?? []).join(', '), ...shown.map(([k]) => value[k]).filter(Boolean)].filter(Boolean).join(' · ');
  const [open, setOpen] = useState(() => !!summary);

  const toggle = (o) => {
    const next = chosen.has(o) ? (value.occasions ?? []).filter(x => x !== o) : [...(value.occasions ?? []), o];
    onChange({ occasions: next });
  };
  const hint = ['Occasion', ...shown.map(([, l]) => l.toLowerCase())].join(', ');

  return (
    <div data-more-details data-open={open ? 'true' : 'false'} style={{ border: '1px solid var(--border-light)', borderRadius: '10px' }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', minHeight: '48px', padding: '8px 14px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--text-primary)' }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: '14px', fontWeight: 600 }}>More about it <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span></span>
          <span data-more-summary style={{ display: 'block', fontSize: '12.5px', color: summary ? 'var(--text-secondary)' : 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {summary || hint}
          </span>
        </span>
        <ChevronDown size={18} aria-hidden="true" style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease-out', color: 'var(--text-secondary)' }} />
      </button>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '4px 14px 14px' }}>
          <div>
            <label className="input-label">Occasion <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(choose all that fit)</span></label>
            {occasions.length === 0
              ? <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-muted)' }}>None yet. Add them in Settings → Catalogue → Occasions.</p>
              : (
                <div role="group" aria-label="Occasion" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {occasions.map(o => {
                    const on = chosen.has(o);
                    return (
                      <button key={o} type="button" aria-pressed={on} onClick={() => toggle(o)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', minHeight: '32px', padding: '0 12px', borderRadius: '999px', cursor: 'pointer', fontSize: '12.5px', fontWeight: 600,
                          border: `1px solid ${on ? 'var(--accent-primary)' : 'var(--border-light)'}`, background: on ? 'var(--bg-hover)' : 'transparent', color: 'var(--text-primary)' }}>
                        {on && <Check size={13} aria-hidden="true" />}{o}
                      </button>
                    );
                  })}
                </div>
              )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '12px' }}>
            {shown.map(([key, label, options, placeholder]) => (
              <div key={key} style={{ minWidth: 0 }}>
                <label className="input-label">{label}</label>
                <Dropdown value={value[key] ?? ''} placeholder={placeholder} options={value[key] ? [{ value: '', label: 'Not set' }, ...options] : options}
                  onChange={(v) => onChange({ [key]: v || null })} />
              </div>
            ))}
          </div>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>To add to these lists, go to Settings → Catalogue.</p>
        </div>
      )}
    </div>
  );
}

/** For the product page: the details that are set, as label/value pairs. */
export function moreDetailsOf(p) {
  return [
    ['Occasion', (p.occasions ?? []).join(', ')],
    ['Saree type', p.weave], ['Pattern', p.pattern], ['Border', p.border], ['Blouse', p.blouse]
  ].filter(([, v]) => v);
}
