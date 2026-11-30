import CountUp from '../common/CountUp';
import React, { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Gift, MessageCircle, Cake, Heart, Plus, Minus, Ban } from 'lucide-react';
import { useCustomerPoints, useAdjustPoints, useOffersConsent, useSetOffersConsent } from '../../hooks/useLoyalty';
import { useUpdateCustomer } from '../../hooks/useCustomers';
import { usePermission } from '../../hooks/usePermission';
import { useCrm } from '../../hooks/useCrm';
import Select from '../common/Select';
import TickWarning from '../common/TickWarning';

/**
 * Two cards on a customer's page: whether they hear about offers on WhatsApp (and their birthday
 * and anniversary, for the automatic wishes), and their loyalty points with every change.
 */

const card = { padding: '24px' };
const h3 = { margin: '0 0 12px', fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' };
const dateOf = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayWords = (md) => (md ? `${Number(md.slice(3))} ${MONTHS[Number(md.slice(0, 2)) - 1]}` : null);

/** A month-and-day picker: a year would mean asking a customer their age. */
function DayPicker({ id, label, value, onChange, disabled }) {
  const [m, d] = value ? [Number(value.slice(0, 2)), Number(value.slice(3))] : ['', ''];
  const days = m ? [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] : 31;
  const emit = (mm, dd) => onChange(mm && dd ? `${String(mm).padStart(2, '0')}-${String(Math.min(dd, [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mm - 1])).padStart(2, '0')}` : null);
  return (
    <div style={{ display: 'flex', gap: '6px' }}>
      <Select id={id} className="input-field" aria-label={`${label} day`} value={d} disabled={disabled} onChange={(e) => emit(m || 1, Number(e.target.value))} style={{ width: '72px' }}>
        <option value="">Day</option>
        {Array.from({ length: days }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
      </Select>
      <Select className="input-field" aria-label={`${label} month`} value={m} disabled={disabled} onChange={(e) => emit(Number(e.target.value), d || 1)} style={{ width: '90px' }}>
        <option value="">Month</option>
        {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
      </Select>
    </div>
  );
}

export function CustomerOffersCard({ customer }) {
  const { can } = usePermission();
  const crm = useCrm();
  // Changed in CRM once the shop moved them there: shown here, read only, with the way to CRM.
  const edit = can('customer:update') && !crm.profileMoved;
  const { data } = useOffersConsent(customer.id);
  const setConsent = useSetOffersConsent(customer.id);
  const update = useUpdateCustomer();
  const qc = useQueryClient();
  const [days, setDays] = useState(null);   // { birthday, anniversary } while being changed
  // The answer the box was changed to, waiting for the owner's "yes" (28 Nov 2026): a tick used to save at once, so a
  // stray tap signed a customer up for offer messages before any warning could be read. Nothing is saved until confirmed.
  const [asking, setAsking] = useState(null);   // true = asking to agree, false = asking to stop, null = not asking
  // Set the instant "Yes" is pressed: the button only greys out after the next render, and a quick second press
  // landed before it and saved twice (found by check-offers-consent.mjs, 28 Nov 2026).
  const saving = useRef(false);

  if (!data) return null;
  const saveDays = async () => {
    try {
      await update.mutateAsync({ id: customer.id, data: { birthday: days.birthday, anniversary: days.anniversary } });
      // The dates are read back with the offers answer, so that is what must be asked again.
      await qc.invalidateQueries({ queryKey: ['offers-consent', customer.id] });
      setDays(null);
      toast.success('Saved.');
    } catch (e) { toast.error(e?.message || 'Could not save the dates.'); }
  };

  return (
    <div className="card" style={card}>
      <h3 style={h3}><MessageCircle size={16} /> Offers on WhatsApp</h3>
      {data.stoppedAt ? (
        <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)', display: 'flex', gap: '8px' }}>
          <Ban size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>Replied STOP on {dateOf(data.stoppedAt)}. ScaleEzy sends them nothing more from your WhatsApp number, not even a bill. Use Share on WhatsApp from your own phone if they ask for one.</span>
        </p>
      ) : (
        <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', cursor: edit ? 'pointer' : 'default' }}>
          <input type="checkbox" aria-label="Agrees to offers on WhatsApp" checked={asking === null ? !!data.agreed : asking}
            disabled={!edit || setConsent.isPending || !customer.phone}
            // Only asks: the answer is saved by "Yes" below, never by the tick itself.
            onChange={(e) => setAsking(e.target.checked === !!data.agreed ? null : e.target.checked)}
            style={{ width: '18px', height: '18px', marginTop: '2px' }} />
          <span style={{ fontSize: '14px' }}>
            Agrees to offers on WhatsApp
            <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {!customer.phone ? 'Add a phone number first.'
                : data.changedAt ? `${data.agreed ? 'Agreed' : 'Said no'} on ${dateOf(data.changedAt)}${data.changedBy ? `, recorded by ${data.changedBy}` : ''}.`
                : crm.profileMoved ? 'Changed in CRM.'
                : 'Tick only if the customer said yes.'}
            </span>
          </span>
        </label>
      )}
      {!data.stoppedAt && asking !== null && (
        <div role="alertdialog" aria-label={asking ? 'Confirm the customer agreed to offers' : 'Confirm stopping offers'} data-consent-ask
          onKeyDown={(e) => { if (e.key === 'Escape' && !setConsent.isPending) setAsking(null); }}>
          <TickWarning show style={{ marginBottom: '0' }}>
            {asking
              ? <><b>Did {customer.name || 'the customer'} say yes?</b> They will get offers and birthday wishes on WhatsApp from your shop's number. Only confirm if they agreed.</>
              : <><b>Stop offers for {customer.name || 'this customer'}?</b> They will no longer get offers or birthday wishes on WhatsApp. Their bills still reach them.</>}
          </TickWarning>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
            <button type="button" className="btn-primary" autoFocus disabled={setConsent.isPending} style={{ padding: '6px 14px' }}
              onClick={async () => {
                if (saving.current) return;
                saving.current = true;
                try {
                  await setConsent.mutateAsync(asking);
                  toast.success(asking ? 'Saved: agrees to offers on WhatsApp.' : 'Saved: no offers on WhatsApp.');
                  setAsking(null);
                } catch (err) { toast.error(err?.message || 'Could not save. Please try again.'); }
                finally { saving.current = false; }
              }}>
              {setConsent.isPending ? 'Saving…' : asking ? 'Yes, they agreed' : 'Yes, stop offers'}
            </button>
            <button type="button" className="btn-secondary" disabled={setConsent.isPending} style={{ padding: '6px 14px' }} onClick={() => setAsking(null)}>
              {asking ? 'Cancel' : 'Keep offers'}
            </button>
          </div>
        </div>
      )}

      <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '14px' }}>
        {days ? (
          <>
            <div><div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}><Cake size={13} style={{ verticalAlign: '-2px' }} /> Birthday</div>
              <DayPicker id="c-bday" label="Birthday" value={days.birthday} onChange={(v) => setDays(p => ({ ...p, birthday: v }))} /></div>
            <div><div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}><Heart size={13} style={{ verticalAlign: '-2px' }} /> Anniversary</div>
              <DayPicker id="c-anniv" label="Anniversary" value={days.anniversary} onChange={(v) => setDays(p => ({ ...p, anniversary: v }))} /></div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn-primary" onClick={saveDays} disabled={update.isPending} style={{ padding: '6px 14px' }}>Save</button>
              <button className="btn-secondary" onClick={() => setDays(null)} style={{ padding: '6px 14px' }}>Cancel</button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}><Cake size={15} /> {dayWords(data.birthday) ?? 'No birthday'}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}><Heart size={15} /> {dayWords(data.anniversary) ?? 'No anniversary'}</div>
            {edit && <button className="btn-secondary" style={{ alignSelf: 'flex-start', padding: '4px 12px', fontSize: '13px' }}
              onClick={() => setDays({ birthday: data.birthday, anniversary: data.anniversary })}>Change dates</button>}
            {crm.profileMoved && (
              <a href={crm.customerUrl(customer.id)} target="_blank" rel="noopener noreferrer"
                style={{ alignSelf: 'flex-start', fontSize: '13px', fontWeight: 600, color: 'var(--brand-deep, #164B1E)' }}>
                Change offers and dates in CRM
              </a>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function CustomerPointsCard({ customerId }) {
  const { can } = usePermission();
  const { data } = useCustomerPoints(customerId);
  const adjust = useAdjustPoints(customerId);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ sign: 1, points: '', reason: '', nonce: '' });
  const [all, setAll] = useState(false);
  const [problem, setProblem] = useState(null);

  if (!data) return null;
  if (!data.enabled && data.points === 0 && data.entries.length === 0) return null;

  const submit = async (e) => {
    e.preventDefault();
    // Said in words: a Save that only switched itself off looked broken (same rules as the server).
    if (!(Number(f.points) > 0)) { setProblem('Type how many points, 1 or more.'); return; }
    if (f.reason.trim().length < 3) { setProblem('Say why the points are changing.'); return; }
    try {
      await adjust.mutateAsync({ points: f.sign * Number(f.points), reason: f.reason, nonce: f.nonce });
      setOpen(false);
      toast.success('Points changed.');
    } catch (err) { toast.error(err?.message || 'Could not change the points.'); }
  };
  const shown = all ? data.entries : data.entries.slice(0, 5);

  return (
    <div className="card" style={card}>
      <h3 style={h3}><Gift size={16} /> Loyalty points</h3>
      <div style={{ fontSize: '28px', fontWeight: 600, color: data.points < 0 ? 'rgb(185,28,28)' : 'var(--text-primary)' }}><CountUp value={data.points} format={(v) => Math.round(v).toLocaleString('en-IN')} /></div>
      <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
        points, worth ₹{data.value.toLocaleString('en-IN')}{data.lapsesOn ? ` · lapse ${dateOf(data.lapsesOn)} unless they visit` : ''}
      </div>
      {!data.enabled && <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '8px 0 0' }}>Loyalty points are switched off for the shop.</p>}

      {shown.length > 0 && (
        <ul style={{ listStyle: 'none', margin: '14px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {shown.map(e => (
            <li key={e.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '13px' }}>
              <span style={{ minWidth: 0 }}>
                {e.label}
                {e.orderNumber && <> · <Link to={`/orders/${e.orderId}`}>{e.orderNumber}</Link></>}
                <span style={{ display: 'block', color: 'var(--text-secondary)', fontSize: '12px' }}>{dateOf(e.at)}{e.note ? ` · ${e.note}` : ''}</span>
              </span>
              <span style={{ fontWeight: 600, whiteSpace: 'nowrap', color: e.points < 0 ? 'rgb(185,28,28)' : 'rgb(21,128,61)' }}>{e.points > 0 ? '+' : ''}{e.points.toLocaleString('en-IN')}</span>
            </li>
          ))}
        </ul>
      )}
      {data.entries.length > 5 && <button className="btn-secondary" style={{ marginTop: '10px', padding: '4px 12px', fontSize: '13px' }} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${data.entries.length}`}</button>}

      {can('loyalty:manage') && !open && (
        <button className="btn-secondary" style={{ marginTop: '12px', padding: '4px 12px', fontSize: '13px', display: 'block' }}
          onClick={() => { setF({ sign: 1, points: '', reason: '', nonce: crypto.randomUUID() }); setProblem(null); setOpen(true); }}>Change points</button>
      )}
      {open && (
        <form onSubmit={submit} noValidate style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" aria-pressed={f.sign === 1} className={f.sign === 1 ? 'btn-primary' : 'btn-secondary'} onClick={() => setF(p => ({ ...p, sign: 1 }))} style={{ padding: '6px 10px' }} aria-label="Add points"><Plus size={14} /></button>
            <button type="button" aria-pressed={f.sign === -1} className={f.sign === -1 ? 'btn-primary' : 'btn-secondary'} onClick={() => setF(p => ({ ...p, sign: -1 }))} style={{ padding: '6px 10px' }} aria-label="Take points away"><Minus size={14} /></button>
            <input className="input-field" type="number" min="1" inputMode="numeric" placeholder="Points" aria-label="Points" value={f.points} onChange={(e) => { setF(p => ({ ...p, points: e.target.value })); setProblem(null); }} style={{ width: '100px' }} />
          </div>
          <input className="input-field" placeholder="Why (the customer sees nothing; the shop does)" aria-label="Reason" maxLength={200} value={f.reason} onChange={(e) => { setF(p => ({ ...p, reason: e.target.value })); setProblem(null); }} />
          {problem && <p role="alert" style={{ margin: 0, fontSize: '12.5px', color: 'var(--accent-danger)' }}>{problem}</p>}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="submit" className="btn-primary" disabled={adjust.isPending} style={{ padding: '6px 14px' }}>{adjust.isPending ? 'Saving…' : 'Save'}</button>
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)} style={{ padding: '6px 14px' }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
