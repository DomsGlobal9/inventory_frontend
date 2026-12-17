import React, { useState } from 'react';
import { GST_STATES } from '../../utils/gstStates';
import { firstMissingField, missingFieldMessage } from '../../lib/formGuard';
import toast from 'react-hot-toast';
import { Check, Loader2, UserPlus, Mail, Copy, CheckCircle2, Building2, User, KeyRound, AlertTriangle } from 'lucide-react';
import { useAdminClients, useOnboardClient } from '../../hooks/admin/useAdminConsole';
import PageGuide from '../../components/admin/PageGuide';
import Select from '../../components/common/Select';

const STEPS = [
  { key: 'NOT_STARTED', label: 'Not Started', hint: 'No products created yet', color: 'var(--text-secondary)' },
  { key: 'IN_PROGRESS', label: 'In Progress', hint: 'Products exist, none published yet', color: 'var(--accent-gold)' },
  { key: 'ACTIVE', label: 'Active', hint: 'At least one product published', color: 'var(--accent-success)' },
];


const EMPTY_FORM = { companyName: '', adminName: '', adminEmail: '', ownerPhone: '', shopPhone: '', address: '', city: '', stateCode: '', pin: '', storeName: '', gstin: '', sells: '', modules: ['inventory'], boutiqueTenant: '' };
// One-switch onboarding (26 Nov 2026): the modules the client bought. Each connects to the others by itself.
const MODULE_CHOICES = [
  { value: 'inventory', label: 'Inventory', hint: 'Products, stock, orders, online shop' },
  { value: 'pos', label: 'POS', hint: 'Billing at the counter' },
  { value: 'crm', label: 'CRM', hint: 'Customers, follow-ups, offers' },
  { value: 'logistics', label: 'Logistics', hint: 'Couriers for online orders (needs Inventory)' }
];
// What the shop sells: ScaleEzy's choice, required here for a client with Inventory (27 Nov 2026); the owner cannot change it.
const SELLS = [
  { value: 'READY_MADE', label: 'Ready-made only', hint: 'Sarees, blouses, kurtis by the piece' },
  { value: 'FABRICS', label: 'Fabrics only', hint: 'Cloth by the metre, buttons by the packet' },
  { value: 'BOTH', label: 'Both', hint: 'Garments and fabric side by side' }
];
const INPUT = { width: '100%', padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '14px' };
function Field({ label, hint, children }) {
  // The label names its box (screen readers, and a click on the label focuses the box).
  const id = React.useId();
  return (
    <div>
      <label htmlFor={id} style={{ display: 'block', fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }}>{label}</label>
      {React.cloneElement(children, { id })}
      {hint && <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>{hint}</p>}
    </div>
  );
}

function buildOnboardingMailto({ clientId, adminName, adminEmail, tempPassword }) {
  const loginUrl = `${window.location.origin}/login`;
  const subject = 'Welcome to Scaleezy — your Inventory login';
  const body =
`Hi ${adminName},

Your Scaleezy Inventory workspace is ready.

Workspace ID: ${clientId}
Email: ${adminEmail}
Temporary Password: ${tempPassword}

Sign in here: ${loginUrl}

Please sign in and change your password as soon as possible.

— Scaleezy Team`;

  return `mailto:${encodeURIComponent(adminEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export default function OnboardingPage() {
  const { data, isLoading } = useAdminClients();
  const onboardMutation = useOnboardClient();

  const [form, setForm] = useState(EMPTY_FORM);
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);

  const byStatus = (status) => (data || []).filter(c => c.onboardingStatus === status);

  const handleCreate = async (e) => {
    e.preventDefault();
    // The browser no longer draws this warning (the form carries noValidate) -- see
    // lib/formGuard. Same `required` fields, same rule, said in the app's own voice.
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    // ScaleEzy decides what the shop sells here; the owner cannot change it later (27 Nov 2026).
    if (form.modules.includes('inventory') && !form.sells) { toast.error('Choose what the shop sells: ready-made, fabrics, or both.'); return; }
    try {
      const { boutiqueTenant, modules, ...rest } = form;
      const created = await onboardMutation.mutateAsync({ ...rest, modules, ...(modules.includes('boutique') ? { boutiqueTenant } : {}) });
      setResult(created);
      setForm(EMPTY_FORM);
    } catch (error) {
      // handled by hook's onError toast
    }
  };

  const handleSendEmail = () => {
    window.location.href = buildOnboardingMailto(result);
  };

  // Only the password, to paste straight into a password box. "Copy Details" copies all three lines.
  const handleCopyPassword = async () => {
    try {
      await navigator.clipboard.writeText(result.tempPassword);
      setCopiedPassword(true);
      setTimeout(() => setCopiedPassword(false), 2000);
    } catch (error) {
      toast.error('Could not copy to clipboard — your browser may have blocked it.');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        `Workspace ID: ${result.clientId}\nEmail: ${result.adminEmail}\nTemporary Password: ${result.tempPassword}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast.error('Could not copy to clipboard — your browser may have blocked it.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px', maxWidth: '1200px', margin: '0 auto', width: '100%' }}>
      <div>
        <h1 style={{ fontSize: '24px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ background: 'var(--bg-input)', padding: '8px', borderRadius: '8px', display: 'flex', color: 'var(--accent-gold)' }}>
            <UserPlus size={20} />
          </div>
          Onboarding
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px', maxWidth: '600px' }}>
          Create a new client workspace and seamlessly hand off login credentials to their primary administrator.
        </p>
      </div>

      {/* 24 Nov: the form takes the room and the credentials box beside it only what it needs (it used to stretch to
          the form's full height around "Awaiting Creation"); on a narrow screen the box goes under the form. */}
      <div className="onb-grid">
        <style>{`
          .onb-grid { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 24px; align-items: start; }
          .onb-side { position: sticky; top: 16px; }
          .onb-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
          .onb-three { display: grid; grid-template-columns: 1.2fr 1fr 0.8fr; gap: 16px; }
          @media (max-width: 1100px) { .onb-grid { grid-template-columns: minmax(0, 1fr); } .onb-side { position: static; } }
          @media (max-width: 640px) { .onb-two, .onb-three { grid-template-columns: minmax(0, 1fr); } }
        `}</style>
        {/* Create new client */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '14px', boxShadow: '0 4px 20px -2px rgba(0, 0, 0, 0.05)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-light)', background: 'var(--bg-input)', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Building2 size={18} color="var(--accent-gold)" />
            <h3 style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '15px', margin: 0 }}>Register New Client</h3>
          </div>
          
          <div style={{ padding: '24px' }}>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }} noValidate>
              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>SHOP</div>
              <div className="onb-two">
                <Field label="Shop name *" hint="Makes the permanent Workspace ID, e.g. lakshmi-silks.">
                  <input type="text" required value={form.companyName} onChange={set('companyName')} placeholder="e.g. Lakshmi Silks" className="input-field" style={INPUT} />
                </Field>
                <Field label="Shop phone" hint="On bills and purchase orders. Blank = owner's mobile.">
                  <input type="tel" value={form.shopPhone} onChange={set('shopPhone')} placeholder="040 2345 6789" className="input-field" style={INPUT} />
                </Field>
              </div>
              <Field label="Address">
                <input type="text" value={form.address} onChange={set('address')} placeholder="12-4-56, Main Bazaar" className="input-field" style={INPUT} />
              </Field>
              <div className="onb-three">
                <Field label="City"><input type="text" value={form.city} onChange={set('city')} placeholder="Vijayawada" className="input-field" style={INPUT} /></Field>
                <Field label="State">
                  <Select value={form.stateCode} onChange={set('stateCode')} aria-label="State">
                    <option value="" hidden>Choose…</option>
                    {GST_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                  </Select>
                </Field>
                <Field label="PIN"><input type="text" inputMode="numeric" maxLength={6} value={form.pin} onChange={set('pin')} placeholder="520001" className="input-field" style={INPUT} /></Field>
              </div>
              <div className="onb-two">
                <Field label="First store name" hint="Blank = Main Store. More in Settings.">
                  <input type="text" value={form.storeName} onChange={set('storeName')} placeholder="Main Store" className="input-field" style={INPUT} />
                </Field>
                <Field label="GSTIN (optional)" hint="Blank if the shop is not GST registered.">
                  <input type="text" value={form.gstin} onChange={set('gstin')} placeholder="37ABCDE1234F1Z5" maxLength={15} className="input-field" style={{ ...INPUT, textTransform: 'uppercase' }} />
                </Field>
              </div>

              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.06em', marginTop: '4px' }}>MODULES</div>
              <div role="group" aria-label="The client's modules" data-testid="onboarding-modules" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
                {MODULE_CHOICES.map(o => {
                  const on = form.modules.includes(o.value);
                  const blocked = o.value === 'logistics' && !form.modules.includes('inventory');
                  return (
                    <button key={o.value} type="button" role="checkbox" aria-checked={on} disabled={blocked && !on}
                      onClick={() => setForm(f => {
                        let next = on ? f.modules.filter(m => m !== o.value) : [...f.modules, o.value];
                        if (o.value === 'inventory' && on) next = next.filter(m => m !== 'logistics'); // Logistics goes with Inventory
                        return { ...f, modules: next, ...(o.value === 'boutique' && on ? { boutiqueTenant: '' } : {}) };
                      })}
                      style={{ textAlign: 'left', padding: '10px 12px', borderRadius: '10px', cursor: blocked && !on ? 'default' : 'pointer', opacity: blocked && !on ? 0.55 : 1, color: 'var(--text-primary)', background: on ? 'var(--bg-hover)' : 'transparent', border: `1px solid ${on ? 'var(--accent-gold)' : 'var(--border-light)'}`, display: 'grid', gridTemplateColumns: '18px minmax(0, 1fr)', gap: '8px', alignItems: 'start' }}>
                      <span aria-hidden="true" style={{ width: 16, height: 16, marginTop: 1, borderRadius: 4, border: `1.5px solid ${on ? 'var(--accent-gold)' : 'var(--border-light)'}`, background: on ? 'var(--accent-gold)' : 'transparent', display: 'grid', placeItems: 'center' }}>{on && <Check size={11} color="#fff" strokeWidth={3} />}</span>
                      <span><span style={{ display: 'block', fontWeight: 600, fontSize: '13px' }}>{o.label}</span>
                      <span style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)' }}>{o.hint}</span></span>
                    </button>
                  );
                })}
              </div>
              {!form.modules.length && <p role="status" style={{ margin: 0, fontSize: '12px', color: 'var(--accent-danger)' }}>Choose at least one module.</p>}
              {!form.modules.includes('inventory') && form.modules.length > 0 && (
                <p data-testid="no-inventory-note" style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>Without Inventory, the owner's ScaleEzy login opens {form.modules.filter(m => m !== 'boutique').map(m => MODULE_CHOICES.find(c => c.value === m)?.label).join(' and ') || 'their apps'}; Inventory's own screens stay closed.</p>
              )}
              {form.modules.includes('boutique') && (
                <Field label="Boutique app account *" hint="The account in the Boutique app, e.g. lakshmi-boutique (letters, numbers and hyphens).">
                  <input type="text" required autoCapitalize="none" spellCheck={false} value={form.boutiqueTenant} onChange={set('boutiqueTenant')} placeholder="lakshmi-boutique" className="input-field" style={INPUT} />
                </Field>
              )}

              {form.modules.includes('inventory') && (<>
                            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.06em', marginTop: '4px' }}>WHAT THE SHOP SELLS *</div>
              <div role="radiogroup" aria-label="What the shop sells" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
                {SELLS.map(o => {
                  const on = form.sells === o.value;
                  return (
                    <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => setForm(f => ({ ...f, sells: o.value }))}
                      style={{ textAlign: 'left', padding: '10px 12px', borderRadius: '10px', cursor: 'pointer', color: 'var(--text-primary)', background: on ? 'var(--bg-hover)' : 'transparent', border: `1px solid ${on ? 'var(--accent-gold)' : 'var(--border-light)'}` }}>
                      <span style={{ display: 'block', fontWeight: 600, fontSize: '13px' }}>{o.label}</span>
                      <span style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)' }}>{o.hint}</span>
                    </button>
                  );
                })}
              </div>
              {form.modules.includes('boutique') && form.sells === 'READY_MADE' && (
                <p data-testid="boutique-sells-note" style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>The boutique adds fabrics and materials, so this shop will be set to sell both garments and fabrics.</p>
              )}
              </>)}

              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.06em', marginTop: '4px' }}>OWNER (LOGS IN FIRST)</div>
              <div className="onb-three">
                <Field label="Name *"><input type="text" required value={form.adminName} onChange={set('adminName')} placeholder="Lakshmi Narayanan" className="input-field" style={INPUT} /></Field>
                <Field label="Email *"><input type="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={form.adminEmail} onChange={set('adminEmail')} placeholder="owner@lakshmisilks.in" className="input-field" style={INPUT} /></Field>
                <Field label="Mobile (WhatsApp) *" hint="Login help and the Day Book.">
                  <input type="tel" required value={form.ownerPhone} onChange={set('ownerPhone')} placeholder="98480 22338" className="input-field" style={INPUT} />
                </Field>
              </div>
              
              <button
                type="submit" disabled={onboardMutation.isPending}
                style={{ 
                  marginTop: '12px', padding: '14px', 
                  background: 'var(--accent-gold)', color: '#000', 
                  fontWeight: 600, border: 'none', borderRadius: '8px', 
                  cursor: onboardMutation.isPending ? 'not-allowed' : 'pointer', 
                  fontSize: '14px', transition: 'all 0.2s',
                  boxShadow: '0 4px 12px rgba(226, 193, 113, 0.3)',
                  opacity: onboardMutation.isPending ? 0.7 : 1
                }}
                onMouseOver={(e) => { if(!onboardMutation.isPending) { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 6px 16px rgba(226, 193, 113, 0.4)'; } }}
                onMouseOut={(e) => { if(!onboardMutation.isPending) { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(226, 193, 113, 0.3)'; } }}
              >
                {onboardMutation.isPending ? 'Creating workspace...' : 'Create Client & Generate Credentials'}
              </button>
            </form>
          </div>
        </div>

        {/* Result / send credentials */}
        <div className="onb-side" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '14px', boxShadow: '0 4px 20px -2px rgba(0, 0, 0, 0.05)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-light)', background: 'var(--bg-input)', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <KeyRound size={18} color="var(--accent-gold)" />
            <h3 style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '15px', margin: 0 }}>Generated Credentials</h3>
          </div>

          <div style={{ padding: '20px' }}>
            {!result ? (
              <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.5, color: 'var(--text-muted)' }}>
                The owner's login appears here once you create the client: the Workspace ID, their email and a temporary password to share.
              </p>
            ) : (
              <div style={{ animation: 'fadeIn 0.3s ease-out' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '24px', color: 'var(--accent-success)', background: 'rgba(16, 185, 129, 0.1)', padding: '12px 16px', borderRadius: '8px' }}>
                  <CheckCircle2 size={18} />
                  <span style={{ fontWeight: 600, fontSize: '14px' }}>Workspace successfully created!</span>
                </div>
                
                <div style={{ border: '1px solid var(--border-light)', borderRadius: '10px', overflow: 'hidden', marginBottom: '20px' }}>
                  <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 500 }}>Workspace ID</div>
                    <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-gold)', fontWeight: 600, fontSize: '14px' }}>{result.clientId}</div>
                  </div>
                  <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 500 }}>Admin Email</div>
                    <div style={{ color: 'var(--text-primary)', fontSize: '14px', fontWeight: 500 }}>{result.adminEmail}</div>
                  </div>
                  <div style={{ padding: '14px 16px', background: 'var(--bg-input)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 500 }}>Temp Password</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <div data-testid="temp-password" style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)', fontSize: '15px', fontWeight: 600, letterSpacing: '1px', userSelect: 'all', overflowWrap: 'anywhere' }}>{result.tempPassword}</div>
                      <button type="button" onClick={handleCopyPassword} aria-label="Copy password" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minHeight: '36px', padding: '6px 10px', background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                        {copiedPassword ? <CheckCircle2 size={14} color="var(--accent-success)" /> : <Copy size={14} />}
                        {copiedPassword ? 'Copied' : 'Copy password'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* What actually reached the owner: the login, then the welcome (owner only). */}
                {(result.emailed !== undefined || result.welcomed !== undefined) && (
                  <div style={{ display: 'grid', gap: '6px', marginBottom: '16px', fontSize: '13px' }}>
                    {[['Login email', result.emailed, result.emailReason], ['Welcome email', result.welcomed, result.welcomeReason]].map(([what, sent, reason]) => (
                      <div key={what} style={{ display: 'flex', alignItems: 'center', gap: '8px', color: sent ? 'var(--accent-success)' : 'var(--accent-gold)' }}>
                        {sent ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                        <span>{sent ? `${what} sent to ${result.adminEmail}.` : `${what} not sent${reason ? `: ${reason}` : '.'}`}</span>
                      </div>
                    ))}
                  </div>
                )}

                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={12} color="var(--accent-gold)" />
                  {/* This used to read "shown once -- it won't be retrievable again", which was
                      simply untrue: onboardClient stores an encrypted copy (passwordEncrypted)
                      precisely so it can be re-shared, and the console's Clients > view password
                      decrypts it. Telling an admin the credential is gone forever when the system
                      deliberately keeps it recoverable is both misleading and understates where
                      the credential still lives. */}
                  Share this with the client. You can view it again later from Clients &rarr; this client &rarr; view password.
                </p>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <button
                    onClick={handleSendEmail}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px', background: 'rgba(226,193,113,0.1)', border: '1px solid rgba(226,193,113,0.3)', borderRadius: '8px', color: 'var(--accent-gold)', cursor: 'pointer', fontSize: '13px', fontWeight: 600, transition: 'all 0.2s' }}
                    onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(226,193,113,0.2)'; }}
                    onMouseOut={(e) => { e.currentTarget.style.background = 'rgba(226,193,113,0.1)'; }}
                  >
                    <Mail size={16} /> Send Email
                  </button>
                  <button
                    onClick={handleCopy}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px', background: 'var(--bg-input)', border: '1px solid var(--border-light)', borderRadius: '8px', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '13px', fontWeight: 600, transition: 'all 0.2s' }}
                    onMouseOver={(e) => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
                    onMouseOut={(e) => { e.currentTarget.style.background = 'var(--bg-input)'; }}
                  >
                    {copied ? <CheckCircle2 size={16} color="var(--accent-success)" /> : <Copy size={16} />} 
                    {copied ? 'Copied!' : 'Copy Details'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Existing clients' setup status */}
      <div style={{ marginTop: '16px' }}>
        <h2 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>Catalog Setup Board</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '24px' }}>Track client progression through the initial catalog setup phase.</p>

        {isLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 20px', color: 'var(--text-muted)' }}>
          <Loader2 size={32} className="animate-spin" style={{ marginBottom: '16px', color: 'var(--accent-gold)' }} />
          <div style={{ fontSize: '14px', fontWeight: 500 }}>Loading data...</div>
        </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '24px', alignItems: 'start' }}>
            {STEPS.map(step => (
              <div key={step.key} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '12px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-light)', background: 'var(--bg-input)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: step.color, boxShadow: `0 0 8px ${step.color}60` }} />
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '15px' }}>{step.label}</span>
                  </div>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', background: 'var(--bg-card)', padding: '2px 8px', borderRadius: '12px', border: '1px solid var(--border-light)' }}>
                    {byStatus(step.key).length}
                  </span>
                </div>
                
                <div style={{ padding: '12px 20px', background: 'rgba(0,0,0,0.02)', borderBottom: '1px solid var(--border-light)', fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
                  {step.hint}
                </div>
                
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', minHeight: '120px', maxHeight: '400px', overflowY: 'auto' }}>
                  {byStatus(step.key).map(c => (
                    <div key={c.clientId} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-light)', borderRadius: '10px', padding: '14px', transition: 'all 0.2s', cursor: 'default' }} onMouseOver={e => e.currentTarget.style.borderColor = step.color} onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border-light)'}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                        <Building2 size={14} color={step.color} />
                        <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)', fontWeight: 600, fontSize: '14px', letterSpacing: '-0.02em' }}>{c.clientId}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--text-secondary)', fontSize: '12px' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{c.productCount}</span> products
                        </span>
                        <span style={{ color: 'var(--border-light)' }}>|</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{c.userCount}</span> users
                        </span>
                      </div>
                    </div>
                  ))}
                  {byStatus(step.key).length === 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 0', color: 'var(--text-muted)', textAlign: 'center' }}>
                      <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--bg-input)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
                        <CheckCircle2 size={16} style={{ opacity: 0.3 }} />
                      </div>
                      <span style={{ fontSize: '13px', fontWeight: 500 }}>No clients in this stage</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      <PageGuide title="About Onboarding">
        <p>This tab allows you to provision new boutique clients on the platform.</p>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', margin: 0 }}>
          <li><strong>Register Client:</strong> Create a new tenant. This generates a unique workspace ID and an initial set of credentials for the client's admin.</li>
          <li><strong>Credentials:</strong> Copy or email the auto-generated temporary password securely to the client so they can log in.</li>
          <li><strong>Setup Board:</strong> Track the progression of all clients as they add their first products to their catalog.</li>
        </ul>
      </PageGuide>
    </div>
  );
}
