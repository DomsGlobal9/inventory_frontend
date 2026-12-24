import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Handshake, Plus, X } from 'lucide-react';
import PageHelp from '../components/common/PageHelp';
import PageLoader from '../components/PageLoader';
import { rowLink } from '../components/common/rowLink';
import { usePermission } from '../hooks/usePermission';
import { useSuppliers } from '../hooks/useSuppliers';
import { useCreditDeliveries, plainError } from '../hooks/useSupplierCredit';
import ReceiveOnCredit from '../components/supplierCredit/ReceiveOnCredit';
import { StatusPill, sumByUnit, dueWords, PIECES_LEFT } from '../components/supplierCredit/shared';

/**
 * Credit deliveries (approved mockup screen 2): pieces suppliers gave the shop unpaid, sale or return. A tab beside
 * Orders, Suppliers and Reorder. "Open" is everything not finished yet: with you, due, or still to pay.
 */
const FILTERS = [
  { key: 'open', status: 'LIVE', label: 'Open' },
  { key: 'due', status: 'DUE', label: 'Due' },
  { key: 'to-pay', status: 'TO_PAY', label: 'To pay' },
  { key: 'settled', status: 'SETTLED', label: 'Settled' }
];
const EMPTY = {
  open: 'Nothing on credit right now. When a supplier gives you pieces unpaid, press Receive on credit.',
  due: 'Nothing is past its due date.',
  'to-pay': 'Nothing is waiting to be paid.',
  settled: 'No settled deliveries yet.'
};

export default function CreditDeliveries() {
  const navigate = useNavigate();
  const location = useLocation();
  const { can } = usePermission();
  const canEdit = can('supplier:update');
  const [params, setParams] = useSearchParams();
  const filter = FILTERS.find(f => f.key === params.get('show')) ?? FILTERS[0];
  const supplierId = params.get('supplier') || '';
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch, isFetching } = useCreditDeliveries({ status: filter.status, supplierId, page });
  const { data: suppliers = [] } = useSuppliers();
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveFor, setReceiveFor] = useState(null);

  // From a supplier's page: "Receive on credit" opens the form with that supplier chosen.
  useEffect(() => {
    if (location.state?.receiveFor && canEdit) {
      setReceiveFor(location.state.receiveFor);
      setReceiveOpen(true);
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location.state]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setPage(1); }, [filter.key, supplierId]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  const rows = data?.deliveries ?? [];
  const supplierName = supplierId ? ((Array.isArray(suppliers) ? suppliers : []).find(s => s.id === supplierId)?.name ?? rows[0]?.supplier?.name ?? 'this supplier') : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <div className="page-title-row">
            <h1 style={{ fontSize: '24px', margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Handshake size={24} style={{ color: 'var(--text-secondary)' }} />
              Credit deliveries
            </h1>
            <PageHelp id="credit-deliveries" />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: '4px 0 0' }}>
            Pieces suppliers gave you unpaid. Pay for what sells, give back the rest.
          </p>
        </div>
        {canEdit && (
          <button className="btn-primary cr-receive" onClick={() => { setReceiveFor(supplierId || null); setReceiveOpen(true); }}
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Plus size={16} /> Receive on credit
          </button>
        )}
      </div>

      <div className="cr-chips" role="group" aria-label="Show">
        {FILTERS.map(f => (
          <button key={f.key} type="button" className={`cr-chip${filter.key === f.key ? ' on' : ''}`} aria-pressed={filter.key === f.key}
            onClick={() => setParam('show', f.key === 'open' ? '' : f.key)}>
            {f.label}
          </button>
        ))}
        {supplierId && (
          <button type="button" className="cr-chip on" onClick={() => setParam('supplier', '')} aria-label={`Showing only ${supplierName}. Show every supplier`}>
            Only {supplierName} <X size={13} />
          </button>
        )}
      </div>

      {isLoading ? <PageLoader text="Loading credit deliveries..." /> : isError ? (
        <div className="glass-panel" style={{ padding: '24px', fontSize: '14px', color: 'var(--text-secondary)' }}>
          {plainError(error, 'Could not load the credit deliveries just now.')}{' '}
          <button type="button" className="btn-secondary" style={{ marginLeft: 8, padding: '4px 10px' }} onClick={() => refetch()}>Try again</button>
        </div>
      ) : (
        <div className="table-container mobile-no-scroll" style={{ flex: 'none', opacity: isFetching && !isLoading ? 0.7 : 1 }}>
          <table className="phone-cards cards-tight cr-list">
            <thead>
              <tr>
                <th>Delivery</th>
                <th>Supplier</th>
                <th>Status</th>
                <th className="cr-num">Left</th>
                <th className="cr-num">Due</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan="5" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>{supplierId ? `Nothing here for ${supplierName}.` : EMPTY[filter.key]}</td></tr>
              ) : rows.map(d => (
                  <tr key={d.id} {...rowLink(() => navigate(`/inventory/credit-deliveries/${d.id}`), { label: `Open ${d.number}` })}>
                    <td><span style={{ fontWeight: 600, fontFamily: 'var(--font-mono)', fontSize: '13px' }}>{d.number}</span></td>
                    <td><span style={{ fontWeight: 500 }}>{d.supplier?.name ?? '—'}</span></td>
                    <td className="card-state" data-label="Status"><StatusPill status={d.status} /></td>
                    <td data-label="Left" className="cr-num">{PIECES_LEFT.includes(d.status) ? sumByUnit(d.lines, 'left') : '0'}</td>
                    <td data-label="Due" className="cr-num" style={{ color: d.status === 'DUE' ? 'var(--accent-warning)' : d.status === 'TO_PAY' ? 'var(--accent-danger)' : d.dueSoon ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: d.status === 'DUE' || d.status === 'TO_PAY' ? 600 : 400 }}>
                      {dueWords(d)}
                    </td>
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data?.totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', fontSize: '13px', color: 'var(--text-secondary)' }}>
          <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage(p => p - 1)} style={{ padding: '6px 12px' }}>Previous</button>
          Page {page} of {data.totalPages}
          <button type="button" className="btn-secondary" disabled={page >= data.totalPages} onClick={() => setPage(p => p + 1)} style={{ padding: '6px 12px' }}>Next</button>
        </div>
      )}

      {canEdit && <ReceiveOnCredit open={receiveOpen} onClose={() => setReceiveOpen(false)} initialSupplierId={receiveFor} />}
    </div>
  );
}
