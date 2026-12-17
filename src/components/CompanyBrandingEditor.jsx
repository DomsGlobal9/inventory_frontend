import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { shrinkForUpload } from '../services/image.service';
import { Loader2, Upload, Trash2, Save, Building2, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { useBranding, useSetBusinessName, useUploadLogo, useRemoveLogo, useSetBrandingDetails } from '../hooks/useBranding';
import { isImageFile } from '../utils/imageFile';
import ConfirmModal from './ConfirmModal';
import Select from './common/Select';
import PageHelp from './common/PageHelp';
import { GST_STATES, stateFromGstin } from '../utils/gstStates';
import HsnGapsModal from './products/HsnGapsModal';
import { usePermission } from '../hooks/usePermission';
import { api } from '../lib/api';

const MAX_BYTES = 2 * 1024 * 1024;

const FIELDS = [
  { key: 'businessAddress', label: 'Address', placeholder: 'e.g. 12-4-56, Main Bazaar, Vijayawada, Andhra Pradesh 520001', multiline: true },
  { key: 'businessPhone', label: 'Phone', placeholder: 'e.g. +91 98765 43210', type: 'tel', autoComplete: 'tel' },
  { key: 'businessEmail', label: 'Email', placeholder: 'e.g. orders@yourshop.in', type: 'email', autoComplete: 'email' },
  { key: 'gstNumber', label: 'GSTIN', placeholder: 'e.g. 37ABCDE1234F1Z5' },
  { key: 'receiptFooter', label: 'Receipt footer', placeholder: 'e.g. Exchange within 7 days. No returns on sale items.', multiline: true, max: 160 }
];

/**
 * How the shop is registered for GST. Not decoration: it decides whether a bill carries GST at all
 * and what kind of document the customer gets (pricing/tax.ts). Until 6 Oct 2026 this could only
 * be set behind the scenes, so a shop that typed a GSTIN was still "not registered".
 */
const REGISTRATIONS = [
  { value: 'REGULAR', label: 'GST registered (Regular)', hint: 'Bills are tax invoices with GST on them.' },
  { value: 'COMPOSITION', label: 'Composition scheme', hint: 'Bill of Supply, no GST charged to the customer.' },
  { value: 'UNREGISTERED', label: 'Not registered', hint: 'A plain receipt, no GST.' }
];

/**
 * The shop's name, logo and letterhead, for the account owner. Laid out by GeneralInfoPanel's
 * stylesheet (the gi-* classes).
 *
 * Rendered only for the owner -- the backend enforces that independently, so this is about not
 * showing somebody a control that would refuse them, not about security.
 *
 * The name and the letterhead details are one form with one Save, and a preview beside them draws
 * the unsaved values: a letterhead is read as one block, and before this the only way to see it was
 * to print a purchase order. The logo is the exception and saves the moment a file is chosen,
 * because an upload cannot sensibly wait in a draft.
 */
/**
 * `embedded`: inside "Set up your shop" (components/onboarding/ShopSetup.jsx). The same fields and the same checks
 * as Settings, without the card's heading and Save button: the setup's Next saves it, through `ref.current.save()`,
 * which says whether it saved.
 */
const CompanyBrandingEditor = forwardRef(function CompanyBrandingEditor({ embedded = false }, ref) {
  const { data: branding } = useBranding();
  const setName = useSetBusinessName();
  const saveDetails = useSetBrandingDetails();
  const uploadLogo = useUploadLogo();
  const removeLogo = useRemoveLogo();

  const fileRef = useRef(null);
  // null means "not edited yet", so each follows the saved value until somebody types.
  const [nameDraft, setNameDraft] = useState(null);
  const [draft, setDraft] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  // Products with no HSN code (17 Dec 2026): asked right after the shop registers for GST, and kept as a line under the
  // GST choice while any are left. Only for people who may change products.
  const { can } = usePermission();
  const mayFix = can('product:update');
  const [gaps, setGaps] = useState(0);
  const [showGaps, setShowGaps] = useState(false);
  const registered = branding?.gstRegistration === 'REGULAR';
  const countGaps = async () => {
    try { const res = await api.get('/products/hsn-gaps'); const n = res?.data?.count ?? 0; setGaps(n); return n; } catch { return 0; }
  };
  useEffect(() => { if (registered && mayFix && !embedded) countGaps(); }, [registered, mayFix, embedded]); // eslint-disable-line react-hooks/exhaustive-deps

  const savedName = branding?.businessName || '';
  const nameValue = nameDraft ?? savedName;
  const nameChanged = nameValue.trim() !== savedName;

  const saved = {
    ...Object.fromEntries(FIELDS.map(f => [f.key, branding?.[f.key] || ''])),
    gstRegistration: branding?.gstRegistration || 'UNREGISTERED',
    gstStateCode: branding?.gstStateCode || ''
  };
  const values = draft ?? saved;
  // The GSTIN's first two digits ARE the state, so the state follows it while one is typed.
  const stateFromNumber = stateFromGstin(values.gstNumber);
  const stateValue = stateFromNumber ?? values.gstStateCode;
  const detailsChanged = FIELDS.some(f => (values[f.key] || '').trim() !== saved[f.key])
    || values.gstRegistration !== saved.gstRegistration || stateValue !== saved.gstStateCode;

  const dirty = nameChanged || detailsChanged;
  const saving = setName.isPending || saveDetails.isPending;
  const logoBusy = uploadLogo.isPending || removeLogo.isPending;

  const accept = async (file) => {
    if (!file) return;
    // isImageFile rather than file.type: a picture chosen on a phone can arrive with no type
    // at all, and rejecting it here is the bug that helper exists to avoid.
    if (!isImageFile(file)) {
      toast.error('That file is not an image. Choose a PNG, JPG or SVG.');
      return;
    }
    // A big picture is made smaller first instead of being refused (owner 9 Dec); SVGs go as they are.
    const small = await shrinkForUpload(file);
    if (small.size > MAX_BYTES) {
      toast.error('That image is still larger than 2MB after making it smaller. Use a smaller one.');
      return;
    }
    uploadLogo.mutate(small);
  };

  // Each part is cleared only once its own save succeeds, so a refused GSTIN leaves the typed
  // details on screen to correct rather than throwing them away along with a name that did save.
  const saveAll = async () => {
    if (!dirty) return true;
    if (saving) return false;
    try {
      if (nameChanged) {
        await setName.mutateAsync(nameValue.trim());
        setNameDraft(null);
      }
      if (detailsChanged) {
        const nowRegistered = values.gstRegistration === 'REGULAR' && saved.gstRegistration !== 'REGULAR';
        await saveDetails.mutateAsync({
          ...Object.fromEntries(FIELDS.map(f => [f.key, (values[f.key] || '').trim() || null])),
          gstRegistration: values.gstRegistration,
          gstStateCode: stateValue || null
        });
        setDraft(null);
        if (nowRegistered && mayFix && !embedded && (await countGaps()) > 0) setShowGaps(true);
      }
      return true;
    } catch {
      // Toasted by the hooks.
      return false;
    }
  };
  const submit = async (e) => { e.preventDefault(); await saveAll(); };
  useImperativeHandle(ref, () => ({ save: saveAll, dirty }), [saveAll, dirty]);

  const discard = () => { setNameDraft(null); setDraft(null); };

  const field = (f) => {
    const id = `letterhead-${f.key}`;
    return (
      <div key={f.key} style={{ minWidth: 0 }}>
        <label className="gi-label" htmlFor={id}>{f.label}</label>
        {f.multiline ? (
          <textarea
            id={id}
            className="input-field"
            rows={2}
            maxLength={f.max || 300}
            autoComplete={f.key === 'businessAddress' ? 'street-address' : 'off'}
            placeholder={f.placeholder}
            value={values[f.key]}
            onChange={(e) => setDraft({ ...values, [f.key]: e.target.value })}
            style={{ width: '100%', resize: 'vertical' }}
          />
        ) : (
          <input
            id={id}
            className="input-field"
            type={f.type || 'text'}
            autoComplete={f.autoComplete || 'off'}
            maxLength={f.key === 'gstNumber' ? 15 : 120}
            placeholder={f.placeholder}
            value={values[f.key]}
            onChange={(e) => setDraft({ ...values, [f.key]: f.key === 'gstNumber' ? e.target.value.toUpperCase() : e.target.value })}
            style={{ width: '100%' }}
          />
        )}
      </div>
    );
  };

  const byKey = Object.fromEntries(FIELDS.map(f => [f.key, f]));

  return (
    <section className={embedded ? '' : 'gi-card'} aria-labelledby={embedded ? undefined : 'gi-shop-title'}>
      {!embedded && <div className="gi-head">
        <div className="gi-head-icon"><Building2 size={18} /></div>
        <div>
          <div className="page-title-row">
            <h2 id="gi-shop-title">Shop details</h2>
            <PageHelp id="settings-shop-details" />
          </div>
          <p>Your shop's name, logo and letterhead. Your team sees them; only you can change them.</p>
        </div>
      </div>}

      <form className="gi-brand" onSubmit={submit}>
        <div className="gi-brand-form">
          <div>
            <label className="gi-label" htmlFor="letterhead-businessName">Shop name</label>
            <input
              id="letterhead-businessName"
              type="text"
              className="input-field"
              autoComplete="organization"
              maxLength={120}
              placeholder="e.g. Sri Parvathi Handlooms"
              value={nameValue}
              onChange={(e) => setNameDraft(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <span className="gi-label">Logo</span>
            <div
              className={`gi-drop${dragOver ? ' over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); accept(e.dataTransfer.files?.[0]); }}
            >
              <div className="gi-logo">
                {uploadLogo.isPending
                  ? <Loader2 size={20} className="animate-spin" color="var(--text-muted)" />
                  : branding?.logoUrl
                    ? <img src={branding.logoUrl} alt="Shop logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    : <Building2 size={24} color="var(--text-muted)" />}
              </div>
              <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div className="gi-drop-buttons">
                  <button type="button" className="btn-secondary gi-btn" disabled={logoBusy} onClick={() => fileRef.current?.click()}>
                    <Upload size={14} /> {branding?.logoUrl ? 'Change' : 'Add logo'}
                  </button>
                  {branding?.logoUrl && (
                    <button type="button" className="btn-secondary gi-btn" disabled={logoBusy} onClick={() => setConfirmRemove(true)} style={{ color: 'var(--accent-danger)' }}>
                      <Trash2 size={14} /> Remove
                    </button>
                  )}
                </div>
                <p className="gi-hint" style={{ margin: 0 }}>Square works best. PNG, JPG or SVG up to 2MB, or drop a file here. Saved as soon as you choose it.</p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ''; }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <div className="gi-eyebrow" style={{ marginBottom: '2px' }}>Letterhead</div>
              <p className="gi-hint" style={{ margin: 0 }}>Printed under your name on purchase orders and goods receipts. Leave any empty to leave it off.</p>
            </div>
            {field(byKey.businessAddress)}
            <div className="gi-pair">
              {field(byKey.businessPhone)}
              {field(byKey.businessEmail)}
            </div>
            <div style={{ border: '1px solid var(--border-light)', borderRadius: '12px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <div className="gi-eyebrow" style={{ marginBottom: '2px' }}>GST</div>
                <p className="gi-hint" style={{ margin: 0 }}>This decides whether your bills carry GST and what kind of bill the customer gets.</p>
              </div>
              <div role="radiogroup" aria-label="Your shop is" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px' }}>
                {REGISTRATIONS.map(r => {
                  const on = values.gstRegistration === r.value;
                  return (
                    <label key={r.value} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', padding: '10px', borderRadius: '10px', cursor: 'pointer', border: `1px solid ${on ? 'var(--accent-primary)' : 'var(--border-light)'}`, background: on ? 'var(--bg-hover)' : 'transparent' }}>
                      {/* Choosing "not registered" clears the GSTIN too: a shop without one cannot hold one, and the box is hidden. */}
                      <input type="radio" name="gst-registration" value={r.value} checked={on} style={{ marginTop: '3px' }}
                        onChange={() => setDraft({ ...values, gstRegistration: r.value, ...(r.value === 'UNREGISTERED' ? { gstNumber: '', gstStateCode: '' } : {}) })} />
                      <span><span style={{ fontWeight: 600, display: 'block' }}>{r.label}</span><span className="gi-hint">{r.hint}</span></span>
                    </label>
                  );
                })}
              </div>
              {values.gstRegistration !== 'UNREGISTERED' && (
                <div className="gi-pair">
                  {field(byKey.gstNumber)}
                  <div style={{ minWidth: 0 }}>
                    <label className="gi-label" htmlFor="letterhead-gstStateCode">State</label>
                    <Select id="letterhead-gstStateCode" className="input-field" value={stateValue} disabled={!!stateFromNumber}
                      onChange={(e) => setDraft({ ...values, gstStateCode: e.target.value })} style={{ width: '100%' }}>
                      <option value="" hidden>Choose the state</option>
                      {GST_STATES.map(([code, name]) => <option key={code} value={code}>{code} — {name}</option>)}
                    </Select>
                    <p className="gi-hint" style={{ margin: '4px 0 0' }}>{stateFromNumber ? 'Filled in from the GSTIN.' : 'Decides CGST+SGST or IGST on a bill.'}</p>
                  </div>
                </div>
              )}
              {values.gstRegistration === 'REGULAR' && !(values.gstNumber || '').trim() && (
                <p className="gi-hint" style={{ margin: 0 }}>Registered with no GSTIN saved: bills cannot be printed as tax invoices until it is filled in.</p>
              )}
              {registered && values.gstRegistration === 'REGULAR' && gaps > 0 && mayFix && !embedded && (
                <p className="gi-hint" style={{ margin: 0 }}>
                  {gaps} product{gaps === 1 ? ' has' : 's have'} no HSN code, so {gaps === 1 ? 'its' : 'their'} bills show no tax.
                  <button type="button" className="ms-link" onClick={() => setShowGaps(true)}>Fill them in</button>
                </p>
              )}
              <HsnGapsModal isOpen={showGaps} onClose={() => setShowGaps(false)} onSaved={(left) => setGaps(left)} />
            </div>
            {/* Only on the counter receipt; the letterhead preview does not show it. */}
            {field(byKey.receiptFooter)}
          </div>
        </div>

        <div className="gi-brand-preview">
          <LetterheadPreview
            shop={{ businessName: nameValue.trim(), ...Object.fromEntries(FIELDS.map(f => [f.key, (values[f.key] || '').trim()])) }}
            logoUrl={branding?.logoUrl}
          />
        </div>

        {!embedded && <div className="gi-brand-actions">
          {dirty && (
            <button type="button" className="btn-secondary gi-btn" onClick={discard} disabled={saving}>
              <RotateCcw size={14} /> Discard
            </button>
          )}
          {/* Outline while there is nothing to save, so a filled button only ever means "press me". */}
          <button type="submit" className={`${dirty ? 'btn-primary' : 'btn-secondary'} gi-btn`} disabled={!dirty || saving} style={{ opacity: dirty ? 1 : 0.6 }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
          </button>
        </div>}
      </form>

      <ConfirmModal
        isOpen={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        onConfirm={async () => { await removeLogo.mutateAsync(); }}
        title="Remove the logo?"
        message="Your team will see the shop's initial instead. You can add a logo again at any time."
        confirmText="Remove"
        confirmStyle="danger"
      />
    </section>
  );
});

export default CompanyBrandingEditor;

// The PDF letterhead's own colours (components/pdf/Letterhead.jsx), repeated rather than imported:
// importing that file would pull the PDF renderer into the Settings screen. White in both themes,
// because it is a picture of paper.
const INK = '#1f2328';
const MUTED = '#6b7280';
const ACCENT = '#b8860b';

/** A small drawing of the top of a purchase order, from the values being typed. */
function LetterheadPreview({ shop, logoUrl }) {
  const contact = [shop.businessPhone, shop.businessEmail].filter(Boolean).join('  ·  ');
  const line = { fontSize: '10.5px', color: MUTED, lineHeight: 1.45, overflowWrap: 'anywhere' };
  const bar = (width) => <div style={{ height: '6px', width, borderRadius: '3px', background: '#eceef1' }} />;

  return (
    <div>
      <div className="gi-eyebrow" style={{ marginBottom: '8px' }}>Preview</div>
      <div
        aria-label="Letterhead preview"
        style={{ background: '#ffffff', color: INK, borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', boxShadow: '0 6px 24px -8px rgba(0,0,0,0.18)', padding: '18px 18px 14px', fontFamily: 'Helvetica, Arial, sans-serif' }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px', paddingBottom: '12px', borderBottom: `2px solid ${ACCENT}` }}>
          <div style={{ display: 'flex', gap: '10px', minWidth: 0, flex: '1 1 180px' }}>
            {logoUrl && <img src={logoUrl} alt="" style={{ width: '44px', height: '44px', objectFit: 'contain', flexShrink: 0 }} />}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '2px', overflowWrap: 'anywhere', color: shop.businessName ? INK : MUTED }}>
                {shop.businessName || 'Your shop'}
              </div>
              {shop.businessAddress && <div style={line}>{shop.businessAddress}</div>}
              {contact && <div style={line}>{contact}</div>}
              {shop.gstNumber && <div style={line}>GSTIN: {shop.gstNumber}</div>}
            </div>
          </div>
          <div style={{ textAlign: 'right', flex: '0 0 auto', marginLeft: 'auto' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em' }}>PURCHASE ORDER</div>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: ACCENT }}>PO-000123</div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', margin: '14px 0' }}>
          <div style={{ flex: 1, background: '#f8f8f6', borderRadius: '4px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '5px' }}>{bar('40%')}{bar('75%')}{bar('60%')}</div>
          <div style={{ flex: 1, background: '#f8f8f6', borderRadius: '4px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '5px' }}>{bar('35%')}{bar('70%')}{bar('55%')}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', paddingTop: '8px', borderTop: `1px solid ${INK}` }}>
          {bar('92%')}{bar('84%')}{bar('88%')}
        </div>

        <div style={{ marginTop: '16px', paddingTop: '6px', borderTop: '1px solid #e5e7eb', fontSize: '8.5px', color: MUTED, textAlign: 'center' }}>
          Generated with <strong style={{ color: ACCENT }}>ScaleEzy</strong>
        </div>
      </div>
      <p className="gi-hint">How the top of your purchase orders and goods receipts will look. Blank lines are left off.</p>
    </div>
  );
}
