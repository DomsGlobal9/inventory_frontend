import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import { useSupplierCredit, useSetBuyingTerms } from '../../hooks/useSupplierCredit';
import { usePermission } from '../../hooks/usePermission';
import CountUp from '../common/CountUp';
import { RadioRow, inr, shortDate } from './shared';

/**
 * A supplier's Buying terms (30 Nov 2026, approved mockup screen 1): Prepaid, or On credit (sale or return) with
 * the usual credit period, and four figures -- with you, sold, still to pay, next due.
 */
const whole = (v) => Math.round(v).toLocaleString('en-IN');
const upTo2 = (v) => (Math.round(v * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export default function BuyingTerms({ supplierId, supplierName, supplierIsActive = true }) {
  const navigate = useNavigate();
  const { can } = usePermission();
  const canEdit = can('supplier:update');
  const { data, isLoading, isError } = useSupplierCredit(supplierId);
  const setTerms = useSetBuyingTerms();
  const [days, setDays] = useState('');

  useEffect(() => { if (data) setDays(data.creditDays != null ? String(data.creditDays) : ''); }, [data?.creditDays]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading) return <div style={{ padding: '8px 0', color: 'var(--text-muted)', fontSize: '13px' }}>Loading buying terms…</div>;
  if (isError || !data) return <div style={{ padding: '8px 0', color: 'var(--text-muted)', fontSize: '13px' }}>Could not load the buying terms just now.</div>;

  const onCredit = data.buyingTerms === 'ON_CREDIT';
  const daysNum = Number(days);
  const daysOk = /^\d+$/.test(days.trim()) && daysNum >= 1 && daysNum <= 730;
  const daysDirty = days.trim() !== String(data.creditDays ?? '');
  const busy = setTerms.isPending;

  const choose = (terms) => {
    if (!canEdit || busy || terms === data.buyingTerms) return;
    setTerms.mutate({ supplierId, buyingTerms: terms });
  };
  const saveDays = () => {
    if (!daysOk || !daysDirty || busy) return;
    setTerms.mutate({ supplierId, creditDays: daysNum });
  };

  const showFigures = onCredit || Number(data.received) > 0;
  const next = data.nextDue;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div role="radiogroup" aria-label={`Buying terms for ${supplierName}`} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <RadioRow
          name={`terms-${supplierId}`}
          checked={!onCredit}
          onChange={() => choose('PREPAID')}
          disabled={!canEdit || busy}
          label="Prepaid"
          hint="You pay first. Buy with purchase orders."
        />
        <RadioRow
          name={`terms-${supplierId}`}
          checked={onCredit}
          onChange={() => choose('ON_CREDIT')}
          disabled={!canEdit || busy}
          label="On credit (sale or return)"
          hint="They give pieces unpaid. You pay only for what sells and give back the rest."
        >
          {onCredit && (
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '10px', fontSize: '13px', color: 'var(--text-primary)' }}>
              Usual credit period
              <input
                className="input-field cr-credit-days"
                aria-label="Usual credit period in days"
                inputMode="numeric"
                value={days}
                disabled={!canEdit || busy}
                onChange={(e) => setDays(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveDays(); } }}
                aria-invalid={days !== '' && !daysOk}
                style={{ width: '72px', padding: '6px 8px', textAlign: 'right' }}
              />
              days
              {canEdit && daysDirty && (
                <button type="button" className="btn-primary" disabled={!daysOk || busy} onClick={saveDays} style={{ padding: '6px 12px', fontSize: '13px' }}>
                  {busy ? 'Saving…' : 'Save'}
                </button>
              )}
              {days !== '' && !daysOk && <span style={{ width: '100%', fontSize: '12px', color: 'var(--accent-danger)' }}>Type 1 to 730 days.</span>}
            </span>
          )}
        </RadioRow>
      </div>

      {showFigures && (
        <div className="cr-figures">
          <div className="cr-figure">
            <div className="cr-figure-label">With you</div>
            <div className="cr-figure-value"><SplitQty split={data.withUsSplit} total={data.withUs} /></div>
          </div>
          <div className="cr-figure">
            <div className="cr-figure-label">Sold</div>
            <div className="cr-figure-value">
              <SplitQty split={data.soldSplit} total={data.sold} />
              {data.sellThroughPercent != null && <> · <CountUp value={data.sellThroughPercent} format={(v) => `${whole(v)}%`} /></>}
            </div>
          </div>
          <div className="cr-figure">
            <div className="cr-figure-label">Still to pay</div>
            <div className="cr-figure-value"><CountUp value={Number(data.money?.balance) || 0} format={inr} /></div>
          </div>
          <div className="cr-figure">
            <div className="cr-figure-label">Next due</div>
            <div className="cr-figure-value">
              {next
                ? <button type="button" className="hover-underline" onClick={() => navigate(`/inventory/credit-deliveries/${next.id}`)}
                    aria-label={`Open ${next.number}, due ${shortDate(next.dueAt)}`}
                    style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer' }}>
                    {shortDate(next.dueAt)}
                  </button>
                : 'None'}
            </div>
          </div>
        </div>
      )}

      {showFigures && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" onClick={() => navigate(`/inventory/credit-deliveries?supplier=${supplierId}`)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '13px' }}>
            See credit deliveries <ChevronRight size={14} />
          </button>
          {onCredit && canEdit && supplierIsActive && (
            <button type="button" className="btn-secondary" onClick={() => navigate('/inventory/credit-deliveries', { state: { receiveFor: supplierId } })}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '13px' }}>
              <Plus size={14} /> Receive on credit
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Pieces and metres apart (30 Nov 2026): "14" when all pieces (as the mockup), "6.5 m" when all cloth,
 * "10 pcs · 4 m" when a supplier sent both. Adding them into one number told the owner nothing.
 */
function SplitQty({ split, total }) {
  const pcs = Number(split?.pieces) || 0, m = Number(split?.metres) || 0;
  if (!split) return <CountUp value={Number(total) || 0} format={upTo2} />;
  if (m && pcs) return <><CountUp value={pcs} format={upTo2} /> pcs · <CountUp value={m} format={upTo2} /> m</>;
  if (m) return <><CountUp value={m} format={upTo2} /> m</>;
  return <CountUp value={pcs} format={upTo2} />;
}
