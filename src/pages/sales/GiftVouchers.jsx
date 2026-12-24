import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Gift, Search, ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import { useGiftVouchers, useGiftVoucher, useExtendGiftVoucher, useBlockGiftVoucher, useUnblockGiftVoucher } from '../../hooks/useGiftVouchers';
import { usePermission } from '../../hooks/usePermission';
import LoadFailed from '../../components/LoadFailed';
import Select from '../../components/common/Select';
import { useGoBack } from '../../hooks/useGoBack';
import PageHelp from '../../components/common/PageHelp';
import CountUp from '../../components/common/CountUp';
import ConfirmModal from '../../components/ConfirmModal';
import { formatPhone } from '../../utils/phone';

/**
 * Gift vouchers sold at the till: what the shop still owes, each voucher's balance and history.
 * Selling and spending happen at the POS; here staff look up, extend and block.
 */

const rupees = (p) => `₹${(p / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
/** For a <CountUp> to rupees(p): whole rupees all the way when the end figure is whole, so no paise flicker. */
const countRupees = (p) => (v) => rupees(p % 100 === 0 ? Math.round(v / 100) * 100 : Number.isInteger(p) ? Math.round(v) : v);
const day = (at) => at ? new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const STATES = { OPEN: 'Open', USED_UP: 'Used up', EXPIRED: 'Expired', BLOCKED: 'Blocked' };
const STATE_COLOUR = { OPEN: 'var(--accent-success)', USED_UP: 'var(--text-secondary)', EXPIRED: 'var(--accent-warning)', BLOCKED: 'var(--accent-danger)' };
const KIND = { SOLD: 'Sold', USED: 'Used on a bill', REFUNDED: 'Returned onto the voucher', EXTENDED: 'Extended', BLOCKED: 'Blocked', UNBLOCKED: 'Unblocked' };
const METHOD = { CASH: 'cash', UPI: 'UPI', CARD: 'card' };
const box = { background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '14px', padding: '16px' };

export default function GiftVouchers() {
  const navigate = useNavigate();
  const goBack = useGoBack('/customers');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [openId, setOpenId] = useState(null);
  const q = useGiftVouchers({ search: search || undefined, status: status || undefined });

  return (
    <div className="animate-fade-in" style={{ width: '100%' }}>
      <button type="button" onClick={goBack} className="btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginBottom: '16px' }}>
        <ArrowLeft size={14} /> Customers
      </button>
      <div className="page-title-row" style={{ marginBottom: '6px' }}>
        <h1 style={{ fontSize: '28px', display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}><Gift size={24} /> Gift vouchers</h1>
        <PageHelp id="gift-vouchers" />
      </div>
      <p style={{ color: 'var(--text-secondary)', margin: '0 0 20px' }}>
        Sold and used at the POS till. Rules are in <Link to="/settings?section=GIFT_VOUCHERS">Settings → Gift vouchers</Link>.
      </p>

      {q.isError ? <LoadFailed onRetry={q.refetch} /> : (
        <>
          <div className="tiles-odd" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '20px' }}>
            <Metric label="Still owed to customers" value={q.data ? <CountUp value={Number(q.data.summary.owedPaise)} format={countRupees(Number(q.data.summary.owedPaise))} /> : '…'} sub={q.data ? `${q.data.summary.openVouchers} open vouchers` : ''} />
            <Metric label="Sold this month" value={q.data ? <CountUp value={Number(q.data.summary.soldThisMonthPaise)} format={countRupees(Number(q.data.summary.soldThisMonthPaise))} /> : '…'} sub={q.data ? `${q.data.summary.soldThisMonth} ${q.data.summary.soldThisMonth === 1 ? 'voucher' : 'vouchers'}` : ''} />
            <Metric label="Expiring in 30 days" value={q.data ? <CountUp value={q.data.summary.expiringIn30Days} format={(v) => String(Math.round(v))} /> : '…'} sub="still have money on them" />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); if (!typed.trim() && !search) { toast('Type a voucher code, a phone number or a name, then press Find.'); return; } setSearch(typed.trim()); }} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
            <label htmlFor="gv-search" className="sr-only">Code, phone or name</label>
            <input id="gv-search" className="input-field" style={{ flex: '1 1 220px' }} placeholder="Code, phone or name" value={typed} onChange={e => setTyped(e.target.value)} />
            <button type="submit" className="btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}><Search size={14} /> Find</button>
            <label htmlFor="gv-status" className="sr-only">Show</label>
            <Select id="gv-status" className="input-field" style={{ flex: '0 0 160px' }} value={status} onChange={e => setStatus(e.target.value)}>
              <option value="">All vouchers</option>
              {Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </form>

          {q.isLoading ? <p style={{ color: 'var(--text-secondary)' }}><Loader2 size={14} className="animate-spin" /> Loading…</p>
            : q.data.vouchers.length === 0 ? (
              <div style={{ ...box, textAlign: 'center', color: 'var(--text-secondary)' }}>
                {search || status ? 'No voucher matches that.' : 'No gift vouchers sold yet. They are sold at the POS till once switched on in Settings.'}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '8px' }}>
                {q.data.vouchers.length === 200 && <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>Showing the newest 200. Search to find an older one.</p>}
                {q.data.vouchers.map(v => (
                  <div key={v.id} style={box}>
                    <button type="button" className="gv-open" aria-expanded={openId === v.id} onClick={() => setOpenId(openId === v.id ? null : v.id)}
                      style={{ all: 'unset', position: 'relative', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px', width: '100%', flexWrap: 'wrap' }}>
                      {openId === v.id ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      <span style={{ fontFamily: 'monospace', fontWeight: 600, minWidth: '130px' }}>{v.code}</span>
                      <span style={{ flex: '1 1 140px', color: 'var(--text-secondary)', fontSize: '14px' }}>{v.buyerName || 'No name'}{v.buyerPhone ? ` · ${formatPhone(v.buyerPhone)}` : ''}</span>
                      <span style={{ fontWeight: 600 }}>{rupees(v.balancePaise)} <span style={{ fontWeight: 400, color: 'var(--text-secondary)', fontSize: '13px' }}>of {rupees(v.initialPaise)}</span></span>
                      <span style={{ fontSize: '13px', color: 'var(--text-secondary)', minWidth: '120px' }}>Until {day(v.expiresAt)}</span>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: STATE_COLOUR[v.state] }}>{STATES[v.state]}</span>
                    </button>
                    {openId === v.id && <VoucherDetail id={v.id} />}
                  </div>
                ))}
              </div>
            )}
        </>
      )}
    </div>
  );
}

function Metric({ label, value, sub }) {
  return (
    <div style={box}>
      <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{label}</div>
      <div style={{ fontSize: '24px', fontWeight: 700, margin: '4px 0' }}>{value}</div>
      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{sub}</div>
    </div>
  );
}

function VoucherDetail({ id }) {
  const { can } = usePermission();
  const d = useGiftVoucher(id);
  const extend = useExtendGiftVoucher();
  const block = useBlockGiftVoucher();
  const unblock = useUnblockGiftVoucher();
  const [months, setMonths] = useState('3');
  const [reason, setReason] = useState('');
  // Block, Unblock and Extend each ask first, in a pop-up that says what happens (owner rule: warnings are pop-ups).
  const [asking, setAsking] = useState(null); // 'BLOCK' | 'UNBLOCK' | 'EXTEND'
  if (d.isError) return <div style={{ marginTop: '12px' }}><LoadFailed onRetry={d.refetch} /></div>;
  if (d.isLoading) return <p style={{ margin: '12px 0 0', color: 'var(--text-secondary)' }}>Loading…</p>;
  const v = d.data;
  const expired = new Date(v.expiresAt).getTime() < Date.now();
  const busy = extend.isPending || block.isPending || unblock.isPending;
  // A refusal pops up and the window stays open, so the person can change it and press again.
  const run = async (m, body, done) => {
    try { await m.mutateAsync({ id, ...body }); toast.success(done); setReason(''); setAsking(null); }
    catch (e) { toast.error(e?.message || 'That did not work. Please try again.'); throw e; }
  };
  const until = (() => { const d = new Date(v.expiresAt); d.setMonth(d.getMonth() + Number(months)); return day(d); })();
  const confirmBlock = async () => {
    if (!reason.trim()) { toast.error('Write why you are blocking it first.'); throw new Error('no reason'); }
    await run(block, { reason: reason.trim() }, 'Voucher blocked');
  };

  return (
    <div style={{ marginTop: '14px', borderTop: '1px solid var(--border-light)', paddingTop: '12px', display: 'grid', gap: '14px' }}>
      <ol style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '14px' }}>
        {v.entries.map(e => (
          <li key={e.id}>
            <strong>{KIND[e.kind] || e.kind}</strong>
            {e.amountPaise ? ` ${e.kind === 'USED' ? '−' : '+'}${rupees(Math.abs(e.amountPaise))}` : ''}
            {e.kind === 'SOLD' && Array.isArray(e.payments) && e.payments.length ? ` (paid by ${e.payments.map(p => METHOD[p.method] || p.method).join(' + ')})` : ''}
            <span style={{ color: 'var(--text-secondary)' }}>
              {' · '}{day(e.at)}{e.store ? ` · ${e.store}` : ''}
              {e.order ? <> · bill <Link to={`/orders/${e.order.id}`}>{e.invoiceNo || e.order.number}</Link></> : ''}
              {' · left '}{rupees(e.balancePaise)}
            </span>
            {e.note && e.kind !== 'SOLD' && <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{e.note}</div>}
          </li>
        ))}
      </ol>
      {v.buyerCustomerId && <div style={{ fontSize: '13px' }}><Link to={`/customers/${v.buyerCustomerId}`}>Open the buyer's customer record</Link></div>}

      {can('voucher:manage') && (
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          {!expired && v.status === 'ACTIVE' && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
              <div>
                <label htmlFor={`gv-m-${id}`} style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>Extend by (months)</label>
                <Select id={`gv-m-${id}`} className="input-field" value={months} onChange={e => setMonths(e.target.value)}>
                  {[1, 3, 6, 12].map(n => <option key={n} value={n}>{n}</option>)}
                </Select>
              </div>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setAsking('EXTEND')}>Extend</button>
            </div>
          )}
          {v.status === 'ACTIVE' ? (
            <button type="button" className="btn-secondary" style={{ color: 'var(--accent-danger)' }} disabled={busy} onClick={() => setAsking('BLOCK')}>Block</button>
          ) : (
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setAsking('UNBLOCK')}>Unblock</button>
          )}
          {expired && v.status === 'ACTIVE' && <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>Expired vouchers cannot be extended. The unused money stays with the shop.</p>}
        </div>
      )}
      <ConfirmModal isOpen={asking === 'EXTEND'} onClose={() => setAsking(null)} onConfirm={() => run(extend, { months: Number(months) }, 'Voucher extended')}
        title={`Extend ${v.code}?`} confirmText={`Extend by ${months} month${months === '1' ? '' : 's'}`}
        message={<>It will be valid until <strong>{until}</strong> instead of {day(v.expiresAt)}. The {rupees(v.balancePaise)} on it stays the same.</>} />
      <ConfirmModal isOpen={asking === 'BLOCK'} onClose={() => { setAsking(null); setReason(''); }} onConfirm={confirmBlock}
        title={`Block ${v.code}?`} confirmText="Block voucher" confirmStyle="danger"
        message={<div style={{ display: 'grid', gap: '10px' }}>
          <span>No till can take it until it is unblocked. The {rupees(v.balancePaise)} on it is kept, not lost.</span>
          <span>
            <label htmlFor={`gv-r-${id}`} style={{ display: 'block', fontSize: '13px', fontWeight: 500, marginBottom: '4px' }}>Why block it?</label>
            <input id={`gv-r-${id}`} className="input-field" maxLength={200} autoFocus placeholder="For example: customer lost it" value={reason} onChange={e => setReason(e.target.value)} />
          </span>
        </div>} />
      <ConfirmModal isOpen={asking === 'UNBLOCK'} onClose={() => setAsking(null)} onConfirm={() => run(unblock, {}, 'Voucher unblocked')}
        title={`Unblock ${v.code}?`} confirmText="Unblock voucher"
        message={<>Any till can take it again, for the {rupees(v.balancePaise)} left on it{expired ? ', though it has expired' : `, until ${day(v.expiresAt)}`}.</>} />
    </div>
  );
}
