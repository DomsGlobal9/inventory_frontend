import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import { GST_STATES } from '../../utils/gstStates';
import { firstMissingField, missingFieldMessage } from '../../lib/formGuard';
import Select from '../../components/common/Select';
import { useOnboardClient } from '../../hooks/admin/useAdminConsole';
import { ConsolePage, CopyButton, Tag } from '../../components/admin/ConsoleKit';

const EMPTY = { companyName: '', adminName: '', adminEmail: '', ownerPhone: '', shopPhone: '', address: '', city: '', stateCode: '', pin: '', storeName: '', gstin: '', sells: '', modules: ['inventory'] };
const STEPS = ['Shop', 'Owner', 'Apps', 'Check'];
// One-switch onboarding (26 Nov 2026): the apps the client bought. Each connects to the others by itself.
const APPS = [
  { value: 'inventory', label: 'Inventory', hint: 'Products, stock, orders, online shop' },
  { value: 'pos', label: 'POS', hint: 'Billing at the counter' },
  { value: 'crm', label: 'CRM', hint: 'Customers, follow-ups, offers' },
  { value: 'logistics', label: 'Logistics', hint: 'Couriers for online orders. Needs Inventory.' }
];
// What the shop sells: ScaleEzy's choice, required here for a client with Inventory (27 Nov 2026); the owner cannot change it.
const SELLS = [
  { value: 'READY_MADE', label: 'Ready-made only', hint: 'Sarees, blouses, kurtis by the piece' },
  { value: 'FABRICS', label: 'Fabrics only', hint: 'Cloth by the metre, buttons by the packet' },
  { value: 'BOTH', label: 'Both', hint: 'Garments and fabric side by side' }
];
const labels = (list, values) => list.filter(o => values.includes(o.value)).map(o => o.label).join(', ');
const GUIDE = <><p>Makes a new shop and its owner's login in one go. Every app you choose is connected to the others by itself, and the owner gets an email with the login.</p><p>Shops still adding their first products are under <b>Clients, Setting up</b>.</p></>;

function Field({ label, hint, wide, children }) {
  const id = React.useId();
  return <div className={`cx-field${wide ? ' w' : ''}`}><label htmlFor={id}>{label}</label>{React.cloneElement(children, { id })}{hint && <small>{hint}</small>}</div>;
}

function mailto({ clientId, adminName, adminEmail, tempPassword }) {
  const body = `Hi ${adminName},\n\nYour ScaleEzy workspace is ready.\n\nWorkspace ID: ${clientId}\nEmail: ${adminEmail}\nTemporary password: ${tempPassword}\n\nSign in here: ${window.location.origin}/login\n\nPlease sign in and change your password as soon as possible.\n\nScaleEzy Team`;
  return `mailto:${encodeURIComponent(adminEmail)}?subject=${encodeURIComponent('Welcome to ScaleEzy: your login')}&body=${encodeURIComponent(body)}`;
}

export default function OnboardingPage() {
  const onboard = useOnboardClient();
  const [form, setForm] = useState(EMPTY);
  const [step, setStep] = useState(0);
  const [made, setMade] = useState(null);
  const text = (k, props = {}) => <input type="text" className="input-field" value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} {...props} />;
  const inventory = form.modules.includes('inventory');
  const toggle = (m) => setForm(f => {
    let next = f.modules.includes(m) ? f.modules.filter(x => x !== m) : [...f.modules, m];
    if (!next.includes('inventory')) next = next.filter(x => x !== 'logistics'); // Logistics goes with Inventory
    return { ...f, modules: next };
  });

  const next = async (e) => {
    e.preventDefault();
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    if (step === 2 && !form.modules.length) { toast.error('Choose at least one app.'); return; }
    if (step === 2 && inventory && !form.sells) { toast.error('Choose what the shop sells: ready-made, fabrics, or both.'); return; }
    if (step < 3) { setStep(step + 1); return; }
    try { setMade(await onboard.mutateAsync(form)); setForm(EMPTY); setStep(0); } catch { /* said by the hook; what was typed stays */ }
  };

  if (made) return (
    <ConsolePage title="Add a client" guide={GUIDE}>
      <div className="cx-stack one">
        <section className="cx-box">
          <h2>The shop is ready</h2>
          <p>Send this login to the owner. You can see the password again on the shop's Team tab.</p>
          <dl className="cx-kv" style={{ margin: '16px 0 12px' }}><dt>Shop id</dt><dd>{made.clientId}</dd><dt>Email</dt><dd>{made.adminEmail}</dd><dt>Password</dt><dd /></dl>
          <div className="cx-secret" data-testid="temp-password">{made.tempPassword}</div>
          <div className="cx-btns">
            <CopyButton className="btn-primary" text={made.tempPassword}>Copy password</CopyButton>
            <CopyButton text={`Workspace ID: ${made.clientId}\nEmail: ${made.adminEmail}\nTemporary password: ${made.tempPassword}`}>Copy all</CopyButton>
            <a className="btn-secondary" href={mailto(made)}><Mail size={16} /> Email it</a>
          </div>
          {[['Login email', made.emailed, made.emailReason], ['Welcome email', made.welcomed, made.welcomeReason]].filter(([, sent]) => sent !== undefined).map(([what, sent, why]) => (
            <div key={what} className="cx-line"><div>{what}{!sent && why && <span className="cx-s cx-wrap">{why}</span>}</div><Tag tone={sent ? 'ok' : 'amb'}>{sent ? 'Sent' : 'Not sent'}</Tag></div>
          ))}
        </section>
        <div className="cx-btns" style={{ marginTop: 0 }}>
          <Link className="btn-secondary" to={`/platformconsole/clients/${made.clientId}`}>Open this shop</Link>
          <button type="button" className="btn-secondary" onClick={() => setMade(null)}>Add another client</button>
        </div>
      </div>
    </ConsolePage>
  );

  const pick = (o, on, props) => <button key={o.value} type="button" aria-checked={on} {...props}><b>{o.label}</b><span>{o.hint}</span></button>;
  return (
    <ConsolePage title="Add a client" guide={GUIDE}>
      <ol className="cx-steps">
        {STEPS.map((s, i) => <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}><b>{i < step ? <Check size={14} /> : i + 1}</b><span>{s}</span></li>)}
      </ol>
      <form className="cx-stack one" onSubmit={next} noValidate>
        <section className="cx-box" key={step}>
          {step === 0 && <div className="cx-form">
            <Field label="Shop name" hint="Also makes the shop's permanent id, such as lakshmi-silks.">{text('companyName', { required: true, autoFocus: true })}</Field>
            <Field label="Shop phone (optional)" hint="Printed on bills. Blank means the owner's mobile.">{text('shopPhone', { type: 'tel' })}</Field>
            <Field label="Address (optional)" wide>{text('address')}</Field>
            <Field label="City (optional)">{text('city')}</Field>
            <Field label="State (optional)">
              <Select value={form.stateCode} onChange={e => setForm(f => ({ ...f, stateCode: e.target.value }))} aria-label="State">
                <option value="" hidden>Choose a state</option>
                {GST_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </Select>
            </Field>
            <Field label="PIN (optional)">{text('pin', { inputMode: 'numeric', maxLength: 6 })}</Field>
            <Field label="GSTIN (optional)" hint="Blank if the shop is not registered.">{text('gstin', { maxLength: 15, style: { textTransform: 'uppercase' } })}</Field>
            <Field label="First store's name (optional)" hint="Blank means Main Store.">{text('storeName')}</Field>
          </div>}
          {step === 1 && <div className="cx-form">
            <Field label="Owner's name">{text('adminName', { required: true, autoFocus: true })}</Field>
            <Field label="Email" hint="They sign in with this.">{text('adminEmail', { type: 'email', required: true, autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false })}</Field>
            <Field label="Mobile (WhatsApp)" hint="For login help and the Day Book.">{text('ownerPhone', { type: 'tel', required: true })}</Field>
          </div>}
          {step === 2 && <>
            <h2 style={{ marginBottom: 12 }}>Which apps did they buy?</h2>
            <div className="cx-pick" role="group" aria-label="The client's apps" data-testid="onboarding-modules">
              {APPS.map(o => pick(o, form.modules.includes(o.value), { role: 'checkbox', disabled: o.value === 'logistics' && !inventory, onClick: () => toggle(o.value) }))}
            </div>
            {!inventory && form.modules.length > 0 && <p data-testid="no-inventory-note">Without Inventory, the owner's login opens {labels(APPS, form.modules)} only.</p>}
            {inventory && <>
              <h2 style={{ margin: '22px 0 12px' }}>What does the shop sell?</h2>
              <div className="cx-pick" role="radiogroup" aria-label="What the shop sells">
                {SELLS.map(o => pick(o, form.sells === o.value, { role: 'radio', onClick: () => setForm(f => ({ ...f, sells: o.value })) }))}
              </div>
            </>}
          </>}
          {step === 3 && <>
            <h2>Is this right?</h2>
            <dl className="cx-kv" style={{ marginTop: 14 }}>
              <dt>Shop</dt><dd>{[form.companyName, form.shopPhone].filter(Boolean).join(', ')}</dd>
              {(form.address || form.city || form.stateCode || form.pin) && <><dt>Address</dt><dd>{[form.address, form.city, GST_STATES.find(([c]) => c === form.stateCode)?.[1], form.pin].filter(Boolean).join(', ')}</dd></>}
              {form.gstin && <><dt>GSTIN</dt><dd>{form.gstin.toUpperCase()}</dd></>}
              <dt>First store</dt><dd>{form.storeName || 'Main Store'}</dd>
              <dt>Owner</dt><dd>{form.adminName}<br />{form.adminEmail}<br />{form.ownerPhone}</dd>
              <dt>Apps</dt><dd>{labels(APPS, form.modules)}</dd>
              {inventory && <><dt>Sells</dt><dd>{labels(SELLS, [form.sells])}</dd></>}
            </dl>
            <p>The owner gets an email with the login as soon as the shop is made.</p>
          </>}
        </section>
        <div className="cx-btns" style={{ marginTop: 0 }}>
          {step > 0 && <button type="button" className="btn-secondary" disabled={onboard.isPending} onClick={() => setStep(step - 1)}>Back</button>}
          <button type="submit" className="btn-primary" disabled={onboard.isPending}>{onboard.isPending && <Loader2 size={16} className="animate-spin" />}{step < 3 ? 'Next' : onboard.isPending ? 'Making the shop…' : 'Make the shop'}</button>
        </div>
      </form>
    </ConsolePage>
  );
}
