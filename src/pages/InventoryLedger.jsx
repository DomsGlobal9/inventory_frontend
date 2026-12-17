import React, { useState, useEffect } from 'react';
import LoadFailed from '../components/LoadFailed';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, History, Search } from 'lucide-react';
import { motion } from 'framer-motion';
import { useInventoryTransactions } from '../hooks/useInventory';
import PageLoader from '../components/PageLoader';
import dayjs from 'dayjs';
import { useGoBack } from '../hooks/useGoBack';
import { qtyShown } from '../lib/units';
import PageHelp from '../components/common/PageHelp';
import { reasonWords } from '../lib/stockReasons';

export default function InventoryLedger() {
  const navigate = useNavigate();
  const goBack = useGoBack('/inventory');
  const [searchParams] = useSearchParams();
  const initialVariantId = searchParams.get('variantId') || '';

  const [filters, setFilters] = useState({
    variantId: initialVariantId,
    page: 1,
    limit: 50
  });

  const { data, isLoading, isError, error, refetch } = useInventoryTransactions(filters);
  // useInventoryTransactions already unwraps to the backend's `data` array directly
  // (GET /inventory/transactions returns { success, total, data: [...], page, limit }
  // — a flat array, unlike /inventory/variants' { items, pagination } shape). Reading
  // `data?.data` here was unwrapping twice; arrays have no `.data` property, so this
  // was always undefined and the ledger showed "No transactions found" regardless of
  // how much real history existed.
  const transactions = data || [];

  const container = {
    hidden: { opacity: 1 },   // no entrance of its own: the page fades in once, as one (1 Dec)
    show: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const item = {
    hidden: { opacity: 1, y: 0 },
    show: { opacity: 1, y: 0 }
  };

  const getReasonBadge = (reason) => {
    return <span style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: '600', backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-secondary)' }}>{reasonWords(reason)}</span>;
  };

  const getTypeBadge = (type) => {
    switch (type) {
      case 'IN': return <span style={{ color: 'var(--accent-success)', fontWeight: '600' }}>IN</span>;
      case 'OUT': return <span style={{ color: 'var(--accent-danger)', fontWeight: '600' }}>OUT</span>;
      case 'ADJUSTMENT': return <span style={{ color: '#F59E0B', fontWeight: '600' }}>ADJ</span>;
      default: return <span>{type}</span>;
    }
  };

  return (
    // One scroll for the whole page (.page-scroll); the table is plain content in it. It used to scroll in
    // its own box under the header and filters, which on a laptop showed about a third of the screen of rows.
    <div className="mobile-no-scroll page-scroll" style={{ display: 'flex', flexDirection: 'column', gap: '24px', height: '100%' }}>
      <div className="mobile-col" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexShrink: 0, gap: '16px' }}>
        <div>
          <button 
            className="btn-secondary" 
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 8px', marginBottom: '16px', background: 'transparent', border: 'none', color: 'var(--text-secondary)' }}
            onClick={goBack}
          >
            <ArrowLeft size={16} />
            Back
          </button>
          <div className="page-title-row" style={{ marginBottom: '4px' }}>
            <h1 style={{ fontSize: '28px', color: 'var(--text-primary)', margin: 0 }}>Inventory Ledger</h1>
            <PageHelp id="stock-history" />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Immutable history of all stock movements.</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
        {initialVariantId && (
          <div style={{ padding: '8px 12px', background: 'rgba(16, 185, 129, 0.1)', color: 'var(--accent-success)', borderRadius: '8px', fontSize: '14px', fontWeight: '500' }}>
            Viewing history for specific variant.
            <button 
              onClick={() => {
                navigate('/inventory/ledger', { replace: true });
                setFilters(prev => ({ ...prev, variantId: '' }));
              }}
              style={{ marginLeft: '12px', background: 'transparent', border: 'none', color: 'var(--accent-success)', cursor: 'pointer', textDecoration: 'none', fontWeight: 600 }}
            >
              Clear Filter
            </button>
          </div>
        )}
      </div>

      <div className="table-container" style={{ overflowX: 'auto' }}>
        {isLoading ? (
          <PageLoader text="Loading ledger..." />
        ) : isError ? (<LoadFailed what="stock movements" error={error} onRetry={refetch} />) : transactions.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No transactions found.
          </div>
        ) : (
          <motion.table variants={container} initial="hidden" animate="show" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Product & SKU</th>
                <th>Type</th>
                <th>Reason</th>
                <th style={{ textAlign: 'right' }}>Qty Change</th>
                <th style={{ textAlign: 'right' }}>Balance After</th>
                <th>Reference</th>
                <th>User / System</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map(tx => (
                <motion.tr variants={item} key={tx.id}>
                  <td>{dayjs(tx.createdAt).format('MMM D, YYYY HH:mm')}</td>
                  <td>
                    <div>
                      <p style={{ margin: 0, fontWeight: '500', fontSize: '14px', color: 'var(--text-primary)' }}>{tx.variant?.product?.title}</p>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{tx.variant?.sku}</span>
                    </div>
                  </td>
                  <td>{getTypeBadge(tx.type)}</td>
                  {/* The note typed with the movement ("torn at the pallu") was saved and never shown anywhere
                      (17 Dec 2026, the whole-app walk). It is the one line that says why, so it sits under the reason. */}
                  <td>
                    {getReasonBadge(tx.reason)}
                    {tx.notes && <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-secondary)', maxWidth: 260, overflowWrap: 'anywhere' }}>{tx.notes}</p>}
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: '600', color: tx.quantity > 0 ? 'var(--accent-success)' : tx.quantity < 0 ? 'var(--accent-danger)' : 'inherit' }}>
                    {qtyShown(tx.quantity, tx.variant?.product?.soldBy, { signed: true })}
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: '500' }}>
                    {qtyShown(tx.balanceAfter, tx.variant?.product?.soldBy)}
                  </td>
                  <td>
                    {tx.referenceType && tx.referenceId ? (
                      <div>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{reasonWords(tx.referenceType)}</span>
                        <p style={{ margin: 0, fontSize: '14px' }}>{tx.referenceId}</p>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>-</span>
                    )}
                  </td>
                  <td>
                    {tx.createdBy ? <span style={{ fontSize: '14px' }}>{tx.createdBy}</span> : <span style={{ color: 'var(--text-muted)' }}>System</span>}
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </motion.table>
        )}
      </div>

      {/* GET /inventory/transactions returns flat { total, page, limit } fields, not a
          nested `pagination` object like /inventory/variants does — `data?.pagination`
          was always undefined here, so these controls never appeared even with more
          than one page of results. `data` is unwrapped to the array itself above, so
          the flat fields aren't reachable from the query result at all right now;
          computing `pages` from `total`/`limit` client-side, using filters.page as the
          current page since that's the value we actually control. */}
      {transactions.length > 0 && transactions.length >= filters.limit && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', padding: '16px 0', borderTop: '1px solid var(--border-light)' }}>
          <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
            Page {filters.page}
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              className="btn-secondary"
              disabled={filters.page <= 1}
              onClick={() => setFilters(prev => ({ ...prev, page: prev.page - 1 }))}
            >
              Previous
            </button>
            <button
              className="btn-secondary"
              onClick={() => setFilters(prev => ({ ...prev, page: prev.page + 1 }))}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
