import HowItWorks from '../common/HowItWorks';
import React, { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import Dropdown from '../Dropdown';
import { useCatalogData } from '../../hooks/useCatalogConfig';
import { useFabrics } from '../../hooks/useFabrics';
import { fieldsFor, detailsSummary, lengthProblem } from './fabricFields';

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
 * value: { occasions: string[], weave, pattern, border, blouse, fabricDetails? }; onChange(patch).
 *
 * A shop that sells fabric (16 Dec 2026) also fills in the fabric's details here: weaving, zari, zari colour, Silk Mark
 * and Handloom numbers on a saree or fabric; pallu, border width and the lengths on a saree (fabricFields.js).
 */
export default function MoreDetails({ value, onChange, isSaree, isFabric }) {
  const catalog = useCatalogData();
  const { occasions, weaves, patterns, borders, blouses } = catalog;
  const { data: fabricSettings } = useFabrics();
  const extra = fabricSettings?.fabricsOn ? fieldsFor({ isSaree, isFabric }) : [];
  const fd = value.fabricDetails ?? {};
  const setFd = (k, v) => onChange({ fabricDetails: { ...fd, [k]: v } });
  const chosen = new Set(value.occasions ?? []);
  const shown = [
    ...(isSaree ? [['weave', 'Saree type', weaves, 'e.g. Kanchipuram']] : []),
    ['pattern', 'Pattern', patterns, 'e.g. Floral'],
    ...(isSaree ? [['border', 'Border', borders, 'e.g. Zari border'], ['blouse', 'Blouse', blouses, 'e.g. Blouse piece']] : [])
  ];
  const summary = [(value.occasions ?? []).join(', '), ...shown.map(([k]) => value[k]).filter(Boolean), ...detailsSummary(fd, extra)].filter(Boolean).join(' · ');
  const [open, setOpen] = useState(() => !!summary);

  const toggle = (o) => {
    const next = chosen.has(o) ? (value.occasions ?? []).filter(x => x !== o) : [...(value.occasions ?? []), o];
    onChange({ occasions: next });
  };
  const hint = ['Occasion', ...shown.map(([, l]) => l.toLowerCase()), ...(extra.some(f => f.key === 'zari') ? ['zari'] : []), ...(extra.some(f => f.key === 'pallu') ? ['pallu'] : [])].join(', ');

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
                <Dropdown value={value[key] ?? ''} placeholder={placeholder} options={options} clearLabel="Not set"
                  onChange={(v) => onChange({ [key]: v || null })} />
              </div>
            ))}
          </div>
          {extra.length > 0 && (
            <div data-fabric-details>
              <p style={{ margin: '2px 0 8px', fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>Fabric details</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '12px' }}>
                {extra.map(f => {
                  const bad = lengthProblem(f, fd[f.key]);
                  return (
                    <div key={f.key} style={{ minWidth: 0 }}>
                      <label className="input-label" htmlFor={f.type ? undefined : `fd-${f.key}`}>{f.label}</label>
                      {f.type ? (
                        <Dropdown value={fd[f.key] ?? ''} placeholder={f.placeholder} options={catalog[f.list] ?? []} clearLabel="Not set"
                          onChange={(v) => setFd(f.key, v || null)} />
                      ) : (
                        <input id={`fd-${f.key}`} className="input-field" value={fd[f.key] ?? ''} placeholder={f.placeholder}
                          inputMode={f.number ? 'decimal' : 'text'} maxLength={f.text ?? 6} aria-invalid={bad ? 'true' : undefined}
                          onChange={(e) => setFd(f.key, f.number ? e.target.value.replace(/[^\d.]/g, '') : e.target.value)} />
                      )}
                      {bad && <p role="alert" style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--accent-danger)' }}>{bad}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>To add to these lists, go to Settings → Catalogue.</p>
            {/* Words in help/popups (every language); the fabric part only when fabrics are on. */}
            <HowItWorks id="more-details" popup="more-details" flags={{ fabrics: extra.length > 0 }} />
          </div>
        </div>
      )}
    </div>
  );
}

/** For the product page: the details that are set, as label/value pairs. */
export function moreDetailsOf(p, fabricLabel) {
  const fd = p.fabricDetails && typeof p.fabricDetails === 'object' ? p.fabricDetails : {};
  const kt = p.kindType && typeof p.kindType === 'object' && fabricLabel ? fabricLabel('KIND_TYPE', p.kindType, p.kind) : null;
  const word = (type, k) => (fd[k] && fabricLabel ? fabricLabel(type, fd[k]) : null);
  return [
    [p.kind ? `${String(p.kind).replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase())} type` : 'Type', kt],
    ['Occasion', (p.occasions ?? []).join(', ')],
    ['Saree type', p.weave], ['Pattern', p.pattern], ['Border', p.border], ['Blouse', p.blouse],
    ['Weaving', word('WEAVING', 'weaving')], ['Zari', word('ZARI', 'zari')], ['Zari colour', word('ZARI_COLOUR', 'zariColour')],
    ['Pallu', word('PALLU', 'pallu')], ['Border width', word('BORDER_WIDTH', 'borderWidth')],
    ['Saree length', fd.sareeLengthM != null ? `${fd.sareeLengthM} m` : null], ['Blouse piece', fd.blouseLengthM != null ? `${fd.blouseLengthM} m` : null],
    ['Silk Mark', fd.silkMarkNo], ['Handloom Mark', fd.handloomMarkNo], ['India Handloom Brand', fd.indiaHandloomBrandNo]
  ].filter(([, v]) => v);
}
