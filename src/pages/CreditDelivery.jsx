import React, { useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, CalendarClock, PackageX, Printer, Ban, IndianRupee, Loader2 } from 'lucide-react';
import PageLoader from '../components/PageLoader';
import PageHelp from '../components/common/PageHelp';
import NotHere from '../components/common/NotHere';
import CountUp from '../components/common/CountUp';
import Dropdown from '../components/Dropdown';
import DateField from '../components/common/DateField';
import SupplierReturnNotePDF from '../components/SupplierReturnNotePDF';
import { downloadPdf } from '../components/pdf/downloadPdf';
import { logoAsPng } from '../components/pdf/pdfLogo';
import { api } from '../lib/api';
import { usePermission } from '../hooks/usePermission';
import { useGoBack } from '../hooks/useGoBack';
import { hasPartPaise, PAISA_MESSAGE } from '../utils/money';
import { isMeasured } from '../lib/units';
import {
  useCreditDelivery, useCreditDeliverySales, fetchCreditStatement, useSettleDelivery, useExtendDelivery, useRecordLoss,
  useRecordCreditPayment, useCancelDelivery
} from '../hooks/useSupplierCredit';
import {
  StatusPill, PIECES_LEFT, qtyText, inr, longDate, relativeDay, todayKey, daysAheadKey, PAY_METHODS, methodWords, typedQty, CreditDialog, RadioRow
} from '../components/supplierCredit/shared';

/**
 * One credit delivery, CR-0000xx (approved mockup screen 3). Per item: came, sold, lost, left, and boxes to give
 * pieces back or buy them out; who bought; what is owed (updating as the boxes are typed in); payments; and the
 * actions -- extend, lost or damaged, record a payment, settle (and print the return note), cancel.
 */
const num = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const round2 = (n) => Math.round(n * 100) / 100;
/** A quantity box: digits, and a point only for cloth. */
const cleanQty = (v, unit) => (isMeasured(unit) ? v.replace(/[^\d.]/g, '') : v.replace(/[^\d]/g, ''));

export default function CreditDelivery() {
  const { id } = useParams();
  const navigate = useNavigate();
  const goBack = useGoBack('/inventory/credit-deliveries');
  const { can } = usePermission();
  const canEdit = can('supplier:update');
  const { data: d, isLoading, error, refetch } = useCreditDelivery(id);
  const { data: salesData } = useCreditDeliverySales(id);
  const settle = useSettleDelivery();
  const [give, setGive] = useState({});
  const [buy, setBuy] = useState({});
  const [dialog, setDialog] = useState(null);
  const [printing, setPrinting] = useState(false);

  const buyersBySku = useMemo(() => {
    const m = new Map();
    for (const s of salesData?.sales ?? []) {
      if (!(Number(s.stillSold) > 0)) continue;
      const k = s.sku ?? s.name;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(s);
    }
    return m;
  }, [salesData]);

  if (isLoading) return <PageLoader text="Loading credit delivery..." />;
  if (error || !d) return <NotHere what="credit delivery" back="/inventory/credit-deliveries" backLabel="Back to credit deliveries" error={error} onRetry={refetch} />;

  const supplierName = d.supplier?.name ?? 'the supplier';
  const piecesLeft = PIECES_LEFT.includes(d.status);
  const editable = piecesLeft && canEdit;
  const history = d.history ?? [];
  const canCancel = canEdit && piecesLeft && !(d.payments ?? []).length && history.every(h => h.kind === 'RECEIVED' || h.kind === 'EXTENDED');
  const gaveBackBefore = history.some(h => h.kind === 'GIVEN_BACK');
  const balance = Number(d.money?.balance) || 0;

  // What is typed in the Give back / Buy out boxes, and what it does to the money.
  const rows = d.lines.map(l => ({ l, g: typedQty(give[l.variantId]), b: typedQty(buy[l.variantId]) }));
  const typedBad = rows.some(r => Number.isNaN(r.g) || Number.isNaN(r.b));
  const giveN = rows.reduce((n, r) => n + (r.g > 0 ? r.g : 0), 0);
  const buyN = rows.reduce((n, r) => n + (r.b > 0 ? r.b : 0), 0);
  const buyMoney = rows.reduce((n, r) => n + (r.b > 0 ? Math.round(r.b * Number(r.l.agreedPrice) * 100) : 0), 0) / 100;
  const owe = round2((Number(d.money?.owed) || 0) + buyMoney);
  const soldN = d.lines.reduce((n, l) => n + Number(l.sold || 0), 0);
  const lostN = d.lines.reduce((n, l) => n + Number(l.lostOrDamaged || 0), 0);
  const boughtN = d.lines.reduce((n, l) => n + Number(l.boughtOut || 0), 0) + buyN;
  const parts = [soldN && `${num(soldN)} sold`, lostN && `${num(lostN)} lost`, boughtN && `${num(boughtN)} bought out`].filter(Boolean);
  const typedAny = giveN > 0 || buyN > 0;

  /** A box changed: never more than is left, counting what the other box already takes. */
  const typeInto = (which, l, raw) => {
    const set = which === 'give' ? setGive : setBuy;
    const other = typedQty((which === 'give' ? buy : give)[l.variantId]);
    const max = round2(Number(l.left) - (Number.isFinite(other) ? other : 0));
    const v = cleanQty(raw, l.unit);
    const n = typedQty(v);
    set(prev => ({ ...prev, [l.variantId]: Number.isFinite(n) && n > max ? String(Math.max(0, max)) : v }));
  };

  const printNote = async () => {
    if (printing) return;
    setPrinting(true);
    try {
      const st = await fetchCreditStatement(id);
      const shop = await api.get('/branding').then(r => r.data).catch(() => ({})) || {};
      const logo = await logoAsPng(shop.logoUrl);
      await downloadPdf(<SupplierReturnNotePDF st={st} shop={shop} logo={logo} />, `Return-note-${st.number}.pdf`);
    } catch {
      toast.error('Could not make the return note. Press Return note to try again.');
    } finally {
      setPrinting(false);
    }
  };

  const doSettle = async () => {
    const pick = (key) => rows.filter(r => r[key] > 0).map(r => ({ variantId: r.l.variantId, quantity: r[key] }));
    const body = { id, ...(giveN > 0 ? { giveBack: pick('g') } : {}), ...(buyN > 0 ? { buyOut: pick('b') } : {}) };
    const res = await settle.mutateAsync(body);
    const said = [giveN > 0 && `${num(giveN)} given back`, buyN > 0 && `${num(buyN)} bought out`].filter(Boolean).join(', ');
    toast.success(`${res.number}: ${said}.${res.status === 'SETTLED' ? ' Settled.' : ''}`);
    setGive({}); setBuy({});
    setDialog(null);
    if (giveN > 0) printNote();
  };

  return (
    <div className="page-scroll mobile-no-scroll" style={{ display: 'flex', flexDirection: 'column', gap: '24px', minHeight: '100%', paddingBottom: '48px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
        <button onClick={() => navigate('/inventory/credit-deliveries')} className="hover-underline"
          style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-secondary)', cursor: 'pointer', fontWeight: 500 }}>
          Credit deliveries
        </button>
        <span style={{ color: 'var(--text-muted)' }}>/</span>
        <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{d.number}</span>
      </div>

      {/* Header */}
      <div className="glass-panel" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0 }}>
          <button className="btn-icon" onClick={goBack} title="Back" aria-label="Back"
            style={{ backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-light)', width: '40px', height: '40px', flexShrink: 0 }}>
            <ArrowLeft size={18} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div className="page-title-row">
              <h1 style={{ fontSize: '22px', fontWeight: 700, margin: 0, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{d.number}</h1>
              <StatusPill status={d.status} />
              <PageHelp id="credit-delivery" />
            </div>
            <div style={{ marginTop: '6px', fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
              <span>From {d.supplier?.id ? <Link to={`/inventory/suppliers/${d.supplier.id}`} className="hover-underline" style={{ color: 'var(--text-primary)', fontWeight: 600, textDecoration: 'none' }}>{supplierName}</Link> : supplierName}</span>
              <span>Came {longDate(d.receivedAt)}</span>
              <span>Due {longDate(d.dueAt)}{piecesLeft ? ` (${relativeDay(d.dueAt)})` : ''}</span>
              {d.store?.name && <span>At {d.store.name}</span>}
              {d.challanNo && <span>Challan {d.challanNo}</span>}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {gaveBackBefore && (
            <button type="button" className="btn-secondary cr-return-note" onClick={printNote} disabled={printing}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '13px' }}>
              {printing ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />} Return note
            </button>
          )}
          {editable && (
            <button type="button" className="btn-secondary cr-lost" onClick={() => setDialog('lost')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '13px' }}>
              <PackageX size={15} /> Record lost/damaged
            </button>
          )}
          {canCancel && (
            <button type="button" className="btn-secondary cr-cancel" onClick={() => setDialog('cancel')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '13px', color: 'var(--accent-danger)' }}>
              <Ban size={15} /> Cancel delivery
            </button>
          )}
        </div>
      </div>

      {d.status === 'DUE' && (
        <div className="cr-banner cr-warning" role="status">
          The due date has passed. {d.holdOnDue ? 'These pieces are kept off sale until you give them back, buy them out or extend the date.' : 'Give the pieces back, buy them out or extend the date.'}
        </div>
      )}
      {d.status === 'OPEN' && d.dueSoon && (
        <div className="cr-banner cr-neutral" role="status">Due {relativeDay(d.dueAt)}. After that, the pieces left are kept off sale until you give them back or buy them out.</div>
      )}
      {d.gst?.warning && <div className="cr-banner cr-warning" role="status">{d.gst.warning}</div>}
      {d.status === 'CANCELLED' && <div className="cr-banner cr-muted" role="status">Cancelled. Its pieces left your stock and nothing is owed.</div>}

      {/* The items */}
      <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-container mobile-no-scroll" style={{ border: 'none', borderRadius: 0, background: 'transparent' }}>
          <table className="phone-cards cr-lines">
            <thead>
              <tr>
                <th>Item</th>
                <th className="cr-num">Came</th>
                <th className="cr-num">Sold</th>
                <th className="cr-num">Lost</th>
                <th className="cr-num">Left</th>
                <th className="cr-num">{editable ? 'Give back' : 'Given back'}</th>
                <th className="cr-num">{editable ? 'Buy out' : 'Bought out'}</th>
              </tr>
            </thead>
            <tbody>
              {d.lines.map(l => {
                const buyers = buyersBySku.get(l.sku ?? l.name) ?? [];
                const shown = buyers.slice(0, 2).map(s => `${s.customer?.name || 'Walk-in'}${s.customer?.phone ? ` ${s.customer.phone}` : ''}${s.orderNumber ? ` (${s.orderNumber})` : ''}`);
                const more = buyers.length - shown.length;
                return (
                  <tr key={l.variantId}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>{l.name ?? 'Item'}</div>
                      <div className="cr-sub">
                        {[l.colour, l.size].filter(Boolean).join(' · ')}{(l.colour || l.size) ? ' · ' : ''}{inr(l.agreedPrice)} agreed{isMeasured(l.unit) ? ' per m' : ''}
                      </div>
                      {l.lossEach != null && (
                        <div className="cr-sub" style={{ color: 'var(--accent-warning)' }}>Its selling price is {inr(l.sellingPrice)}: {inr(l.lossEach)} less than you pay for each.</div>
                      )}
                      {shown.length > 0 && (
                        <div className="cr-sub cr-buyers">Who bought: {shown.join(', ')}{more > 0 ? ` and ${more} more` : ''}</div>
                      )}
                    </td>
                    <td data-label="Came" className="cr-num">{qtyText(l.in, l.unit)}</td>
                    <td data-label="Sold" className="cr-num">{qtyText(l.sold, l.unit)}</td>
                    <td data-label="Lost" className="cr-num">{qtyText(l.lostOrDamaged, l.unit)}</td>
                    <td data-label="Left" className="cr-num" style={{ fontWeight: 600 }}>{qtyText(l.left, l.unit)}</td>
                    {editable ? (
                      <>
                        <td data-label="Give back" className="cr-num">
                          <input className="input-field cr-qty cr-give" inputMode={isMeasured(l.unit) ? 'decimal' : 'numeric'} placeholder="0"
                            aria-label={`Give back: ${l.name}`} disabled={!(Number(l.left) > 0)}
                            value={give[l.variantId] ?? ''} onChange={(e) => typeInto('give', l, e.target.value)} />
                        </td>
                        <td data-label="Buy out" className="cr-num">
                          <input className="input-field cr-qty cr-buy" inputMode={isMeasured(l.unit) ? 'decimal' : 'numeric'} placeholder="0"
                            aria-label={`Buy out: ${l.name}`} disabled={!(Number(l.left) > 0)}
                            value={buy[l.variantId] ?? ''} onChange={(e) => typeInto('buy', l, e.target.value)} />
                        </td>
                      </>
                    ) : (
                      <>
                        <td data-label="Given back" className="cr-num">{qtyText(l.givenBack, l.unit)}</td>
                        <td data-label="Bought out" className="cr-num">{qtyText(l.boughtOut, l.unit)}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {d.status !== 'CANCELLED' && (
          <div className="cr-owe">
            <div style={{ fontSize: '14px', color: 'var(--text-primary)', minWidth: 0 }}>
              Owe {supplierName} <b className="cr-owe-total" style={{ fontWeight: 700 }}><CountUp value={owe} format={inr} duration={350} /></b>{' '}
              <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>({parts.length ? parts.join(' + ') : 'nothing sold yet'})</span>
              {Number(d.money?.paid) > 0 && (
                <div className="cr-sub">Paid {inr(d.money.paid)} · still to pay {inr(round2(owe - Number(d.money.paid)))}</div>
              )}
            </div>
            {editable && (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" className="btn-secondary cr-extend" onClick={() => setDialog('extend')}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                  <CalendarClock size={15} /> Extend
                </button>
                <button type="button" className="btn-primary cr-settle" disabled={!typedAny || typedBad || settle.isPending}
                  title={typedAny ? undefined : 'Type how many go back or are bought out'}
                  onClick={() => setDialog('settle')}>
                  {giveN > 0 || !typedAny ? 'Settle and print return note' : 'Settle'}
                </button>
              </div>
            )}
          </div>
        )}
        {editable && !typedAny && (
          <div style={{ padding: '0 20px 14px', fontSize: '12.5px', color: 'var(--text-muted)' }}>
            Type how many of the pieces left go back to {supplierName}, and how many you keep (buy out at the agreed price).
          </div>
        )}
      </div>

      {/* Payments */}
      {d.status !== 'CANCELLED' && (
        <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>Payments</h3>
              <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                Owed {inr(d.money?.owed)} · paid {inr(d.money?.paid)} · <b style={{ color: balance > 0 ? 'var(--accent-danger)' : 'var(--accent-success)' }}>still to pay {inr(balance)}</b>
              </p>
            </div>
            {canEdit && balance > 0 && (
              <button type="button" className="btn-secondary cr-pay" onClick={() => setDialog('pay')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '13px' }}>
                <IndianRupee size={15} /> Record payment
              </button>
            )}
          </div>
          {(d.payments ?? []).length === 0 ? (
            <div style={{ padding: '20px', fontSize: '13px', color: 'var(--text-muted)' }}>
              No payments yet. You owe only for pieces sold, lost or bought out; pay in parts whenever you like.
            </div>
          ) : (
            <div className="table-container mobile-no-scroll" style={{ border: 'none', borderRadius: 0, background: 'transparent' }}>
              <table className="phone-cards cr-payments">
                <thead><tr><th>Date</th><th className="cr-num">Amount</th><th>How</th><th>Supplier's bill</th></tr></thead>
                <tbody>
                  {d.payments.map(p => (
                    <tr key={p.id}>
                      <td>{longDate(p.paidAt)}</td>
                      <td data-label="Amount" className="cr-num" style={{ fontWeight: 600 }}>{inr(p.amount)}</td>
                      <td data-label="How">{[methodWords(p.method), p.reference].filter(Boolean).join(' · ') || '—'}{p.note ? <div className="cr-sub">{p.note}</div> : null}</td>
                      <td data-label="Supplier's bill">{p.supplierInvoiceNo || '—'}{p.gst != null ? <div className="cr-sub">GST {inr(p.gst)}</div> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <SettleDialog open={dialog === 'settle'} onClose={() => setDialog(null)} busy={settle.isPending} onConfirm={doSettle}
        supplierName={supplierName} giveN={giveN} buyN={buyN} buyMoney={buyMoney} owe={owe} paid={Number(d.money?.paid) || 0} />
      <ExtendDialog open={dialog === 'extend'} onClose={() => setDialog(null)} d={d} />
      <LostDialog open={dialog === 'lost'} onClose={() => setDialog(null)} d={d} />
      <PayDialog open={dialog === 'pay'} onClose={() => setDialog(null)} d={d} balance={balance} />
      <CancelDialog open={dialog === 'cancel'} onClose={() => setDialog(null)} d={d} />
    </div>
  );
}

function SettleDialog({ open, onClose, busy, onConfirm, supplierName, giveN, buyN, buyMoney, owe, paid }) {
  const go = async () => { try { await onConfirm(); } catch { /* the hook said what went wrong */ } };
  return (
    <CreditDialog open={open} onClose={onClose} busy={busy} title="Settle these pieces?"
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Back</button>
        <button type="button" className="btn-primary cr-settle-confirm" onClick={go} disabled={busy}>
          {busy ? 'Saving…' : giveN > 0 ? 'Settle and print return note' : 'Settle'}
        </button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '14px', color: 'var(--text-primary)', lineHeight: 1.5 }}>
        {giveN > 0 && <div>Give back <b>{num(giveN)}</b> to {supplierName}. They leave your stock now, and a return note is downloaded for the supplier to sign.</div>}
        {buyN > 0 && <div>Buy out <b>{num(buyN)}</b>: they become your own stock, and you owe <b>{inr(buyMoney)}</b> more at the agreed price.</div>}
        <div style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
          After this you owe {supplierName} {inr(owe)}{paid > 0 ? `, of which ${inr(paid)} is paid` : ''}. This cannot be undone.
        </div>
      </div>
    </CreditDialog>
  );
}

function ExtendDialog({ open, onClose, d }) {
  const extend = useExtendDelivery();
  /*
   * Ready to press (18 Dec 2026): it opened on an empty "Pick a date". Now it starts 7 days on -- from today when the due
   * date has passed, from the due date when it has not -- with +7 / +15 / +30 days one tap away.
   */
  const daysOnFrom = (n) => {
    const due = d.dueAt ? new Date(d.dueAt) : null;
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    if (!due || due < todayStart) return daysAheadKey(n);
    const t = new Date(due.getFullYear(), due.getMonth(), due.getDate() + n);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  };
  const [dueDate, setDueDate] = useState(() => daysOnFrom(7));
  const [reason, setReason] = useState('');
  React.useEffect(() => { if (open) { setDueDate(daysOnFrom(7)); setReason(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!dueDate) { toast.error('Choose the new due date.'); return; }
    if (!reason.trim()) { toast.error('Say why the supplier gave more time (for example "agreed on the phone").'); return; }
    try { await extend.mutateAsync({ id: d.id, dueDate, reason: reason.trim() }); onClose(); } catch { /* said by the hook */ }
  };
  return (
    <CreditDialog open={open} onClose={onClose} busy={extend.isPending} title="Extend the due date"
      sub={`Now due ${longDate(d.dueAt)}. Do this only when ${d.supplier?.name ?? 'the supplier'} has agreed to more time.`}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={extend.isPending}>Cancel</button>
        <button type="button" className="btn-primary cr-extend-save" onClick={save} disabled={extend.isPending}>{extend.isPending ? 'Saving…' : 'Extend'}</button>
      </>}>
      <div>
        <label className="input-label">New due date</label>
        <DateField aria-label="New due date" value={dueDate} onChange={setDueDate} min={todayKey()} clearable={false} />
        <div role="group" aria-label="Quick choices" style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {[7, 15, 30].map(n => {
            const k = daysOnFrom(n);
            return <button key={n} type="button" className={`btn-secondary${dueDate === k ? ' on' : ''}`} aria-pressed={dueDate === k} onClick={() => setDueDate(k)}
              style={{ padding: '5px 12px', fontSize: 13, ...(dueDate === k ? { borderColor: 'var(--text-primary)', fontWeight: 600 } : {}) }}>+{n} days</button>;
          })}
        </div>
      </div>
      <div>
        <label className="input-label" htmlFor="cr-extend-reason">Why</label>
        <input id="cr-extend-reason" className="input-field" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. agreed on the phone with Ravi" />
      </div>
    </CreditDialog>
  );
}

function LostDialog({ open, onClose, d }) {
  const lost = useRecordLoss();
  const withLeft = d.lines.filter(l => Number(l.left) > 0);
  const [variantId, setVariantId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [kind, setKind] = useState('LOST');
  const [note, setNote] = useState('');
  React.useEffect(() => { if (open) { setVariantId(withLeft.length === 1 ? withLeft[0].variantId : ''); setQuantity(''); setKind('LOST'); setNote(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const line = withLeft.find(l => l.variantId === variantId);
  const q = typedQty(quantity);
  const cost = line && q > 0 ? Math.round(q * Number(line.agreedPrice) * 100) / 100 : 0;
  const save = async () => {
    if (!line) { toast.error('Choose the item.'); return; }
    if (!(q > 0)) { toast.error('Enter how many, more than 0.'); return; }
    if (q > Number(line.left)) { toast.error(`Only ${qtyText(line.left, line.unit)} of ${line.name} are left.`); return; }
    try { await lost.mutateAsync({ id: d.id, variantId, quantity: q, kind, ...(note.trim() ? { note: note.trim() } : {}) }); onClose(); } catch { /* said by the hook */ }
  };
  return (
    <CreditDialog open={open} onClose={onClose} busy={lost.isPending} title="Record lost or damaged"
      sub="Lost or damaged pieces are yours to pay for at the agreed price. They come out of your stock now."
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={lost.isPending}>Cancel</button>
        <button type="button" className="btn-primary cr-lost-save" onClick={save} disabled={lost.isPending}>{lost.isPending ? 'Saving…' : 'Record'}</button>
      </>}>
      <div>
        <label className="input-label">Item</label>
        <Dropdown className="cr-lost-item" value={variantId} onChange={setVariantId} placeholder="Choose the item" emptyText="No pieces left on this delivery."
          options={withLeft.map(l => ({ value: l.variantId, label: `${l.name} (${qtyText(l.left, l.unit)} left)` }))} />
      </div>
      <div role="radiogroup" aria-label="Lost or damaged" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: '8px' }}>
        <RadioRow name="cr-loss-kind" checked={kind === 'LOST'} onChange={() => setKind('LOST')} label="Lost" hint="Cannot be found." />
        <RadioRow name="cr-loss-kind" checked={kind === 'DAMAGED'} onChange={() => setKind('DAMAGED')} label="Damaged" hint="Torn, stained, cannot be sold." />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(160px, 100%), 1fr))', gap: '12px' }}>
        <div>
          <label className="input-label" htmlFor="cr-lost-qty">How many</label>
          <input id="cr-lost-qty" className="input-field" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(cleanQty(e.target.value, line?.unit))} placeholder="0" />
        </div>
        <div>
          <label className="input-label" htmlFor="cr-lost-note">Note (optional)</label>
          <input id="cr-lost-note" className="input-field" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. stain on the pallu" />
        </div>
      </div>
      {cost > 0 && <div className="cr-sub" style={{ fontSize: '13px' }}>You will owe {inr(cost)} for these.</div>}
    </CreditDialog>
  );
}

function PayDialog({ open, onClose, d, balance }) {
  const pay = useRecordCreditPayment();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [paidOn, setPaidOn] = useState('');
  const [reference, setReference] = useState('');
  const [invoice, setInvoice] = useState('');
  const [note, setNote] = useState('');
  React.useEffect(() => {
    if (open) { setAmount(balance > 0 ? String(balance) : ''); setMethod('CASH'); setPaidOn(todayKey()); setReference(''); setInvoice(''); setNote(''); }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    const n = Number(amount);
    if (!amount.trim() || !Number.isFinite(n) || n <= 0) { toast.error('Enter the amount paid, more than ₹0.'); return; }
    if (hasPartPaise(amount)) { toast.error(PAISA_MESSAGE); return; }
    if (n > balance + 0.001) { toast.error(`Only ${inr(balance)} is owed now. You cannot pay more than is owed.`); return; }
    try {
      await pay.mutateAsync({
        id: d.id, amount: n, method, ...(paidOn ? { paidOn } : {}),
        ...(reference.trim() ? { reference: reference.trim() } : {}), ...(invoice.trim() ? { supplierInvoiceNo: invoice.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {})
      });
      onClose();
    } catch { /* said by the hook */ }
  };
  return (
    <CreditDialog open={open} onClose={onClose} busy={pay.isPending} title="Record payment"
      sub={`Still to pay ${d.supplier?.name ?? 'the supplier'}: ${inr(balance)}. Part payments are fine.`}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={pay.isPending}>Cancel</button>
        <button type="button" className="btn-primary cr-pay-save" onClick={save} disabled={pay.isPending}>{pay.isPending ? 'Saving…' : 'Record payment'}</button>
      </>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: '12px' }}>
        <div>
          <label className="input-label" htmlFor="cr-pay-amount">Amount ₹</label>
          <input id="cr-pay-amount" className="input-field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
        </div>
        <div>
          <label className="input-label">Paid on</label>
          <DateField aria-label="Paid on" value={paidOn} onChange={setPaidOn} max={todayKey()} clearable={false} />
        </div>
        <div>
          <label className="input-label">How</label>
          <Dropdown className="cr-pay-method" value={method} onChange={setMethod} options={PAY_METHODS} placeholder="Choose" />
        </div>
        <div>
          <label className="input-label" htmlFor="cr-pay-ref">Reference (optional)</label>
          <input id="cr-pay-ref" className="input-field" value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} placeholder="UTR or cheque no." />
        </div>
        <div>
          <label className="input-label" htmlFor="cr-pay-inv">Supplier's bill no. (optional)</label>
          <input id="cr-pay-inv" className="input-field" value={invoice} maxLength={60} onChange={(e) => setInvoice(e.target.value)} />
        </div>
        <div>
          <label className="input-label" htmlFor="cr-pay-note">Note (optional)</label>
          <input id="cr-pay-note" className="input-field" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
    </CreditDialog>
  );
}

function CancelDialog({ open, onClose, d }) {
  const cancel = useCancelDelivery();
  const [reason, setReason] = useState('');
  React.useEffect(() => { if (open) setReason(''); }, [open]);
  const save = async () => {
    if (!reason.trim()) { toast.error('Say why it is cancelled (for example "entered twice").'); return; }
    try { await cancel.mutateAsync({ id: d.id, reason: reason.trim() }); onClose(); } catch { /* said by the hook */ }
  };
  return (
    <CreditDialog open={open} onClose={onClose} busy={cancel.isPending} title={`Cancel ${d.number}?`}
      sub="For a delivery entered by mistake. Its pieces come out of your stock and nothing is owed. This cannot be undone."
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={cancel.isPending}>Keep it</button>
        <button type="button" className="btn-danger cr-cancel-save" onClick={save} disabled={cancel.isPending}>{cancel.isPending ? 'Saving…' : 'Cancel delivery'}</button>
      </>}>
      <div>
        <label className="input-label" htmlFor="cr-cancel-reason">Why</label>
        <input id="cr-cancel-reason" className="input-field" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. entered twice" />
      </div>
    </CreditDialog>
  );
}
