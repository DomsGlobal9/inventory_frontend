import { categoryWord } from '../lib/categoryWord';
import React, { useState } from 'react';
import usePhone from '../hooks/usePhone';
import MoreActions from '../components/common/MoreActions';
import LoadFailed from '../components/LoadFailed';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Minus, Settings2, History, Search, BellRing, ClipboardCheck, ArrowLeftRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { useInventoryVariants } from '../hooks/useInventory';
import PageLoader from '../components/PageLoader';
import StockInModal from '../components/inventory/StockInModal';
import StockOutModal from '../components/inventory/StockOutModal';
import AdjustModal from '../components/inventory/AdjustModal';
import { isMeasured, formatQty, pricePerUnit, unitOf } from '../lib/units';
import MoveStockModal from '../components/inventory/MoveStockModal';
import { usePermission } from '../hooks/usePermission';
import Select from '../components/common/Select';
import { formatRupees } from '../utils/money';
import PageHelp from '../components/common/PageHelp';

/** A small, quiet mark. The figure beside it is a selling price standing in for a cost. */
const Est = () => (
  <span style={{ marginLeft: '4px', fontSize: '10px', color: 'var(--text-muted)', fontStyle: 'italic' }}>est.</span>
);

/*
 * Said in full on hover, because "est." on its own invites the wrong guess -- a shopkeeper
 * reading an estimated figure as a real cost will price against it.
 */
const COST_NOTE = {
  AVERAGE: 'The weighted average actually paid for the stock on hand.',
  LAST_PURCHASE: 'No average cost yet — this is what the most recent purchase order paid.',
  COST_PRICE: 'No purchase history yet — this is the cost price entered on the product.',
  SELLING: 'No cost has ever been recorded. Estimated from the selling price, so it is higher than the stock really cost.',
  COMPARE_AT: 'No cost has ever been recorded. Estimated from the compare-at price, so it is higher than the stock really cost.',
  BASE: 'No cost has ever been recorded. Estimated from the product price, so it is higher than the stock really cost. Enter a cost price to value it properly.',
  NONE: 'Nothing is known about what this stock cost, and no price to estimate from.'
};
const costNote = (v) => COST_NOTE[v.costBasis] ?? '';

/* A product in the Trash keeps its pieces, so its row stays here, but its stock cannot be changed until it is restored
   (26 Dec 2026): the Trash pop-up promises that, while this page called it "Archived" and left the buttons on. */
const inTrash = (v) => v.status === 'TRASHED';
const TRASH_NOTE = 'In the Trash. Restore the product to change its stock.';

export default function InventoryOverview() {
  const phone = usePhone();
  const navigate = useNavigate();
  const { can } = usePermission();
  // Cost and stock value are for people who may see what was paid; the server leaves them out for anyone else.
  const showCost = can('cost:view');
  const [searchParams] = useSearchParams();

  /*
   * Where the dashboard sent you.
   *
   * The Low Stock tile has always linked to /inventory?filter=low_stock, and this page never read
   * it -- so pressing "195 low stock" opened the whole unfiltered inventory, and the number on the
   * tile could not be found on the page it led to.
   */
  const FILTER_FROM_LINK = { low_stock: 'LOW_STOCK', out_of_stock: 'OUT_OF_STOCK', healthy: 'HEALTHY', archived: 'ARCHIVED' };

  const [filters, setFilters] = useState({
    search: '',
    status: FILTER_FROM_LINK[searchParams.get('filter')] || '',
    lowStock: '',
    outOfStock: '',
    sortBy: 'updatedAt',
    order: 'desc',
    page: 1,
    limit: 50
  });

  const { data, isLoading, isError, error, refetch } = useInventoryVariants(filters);
  // One row per item, whatever the page brought back: a row repeated in the answer gave React the
  // same key twice and it warned (and could draw the wrong row after an update).
  const variants = React.useMemo(() => {
    const seen = new Set();
    return (data?.items || []).filter(v => (seen.has(v.variantId) ? false : seen.add(v.variantId)));
  }, [data]);
  
  // type: 'IN', 'OUT', 'ADJUST', or 'MOVE' (between locations; ?transfer=1 opens it, as the old Transfers address does).
  const [modalState, setModalState] = useState(() => ({ type: searchParams.get('transfer') === '1' && can('inventory:transfer') ? 'MOVE' : null, variant: null }));
  // ?receive=1 (the Dashboard's + Stock In): stock is received item by item, so the search box is ready and
  // a line says what to do next.
  const receiving = searchParams.get('receive') === '1';

  const container = {
    hidden: { opacity: 1 },   // no entrance of its own: the page fades in once, as one (1 Dec)
    show: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const item = {
    hidden: { opacity: 1, y: 0 },
    show: { opacity: 1, y: 0 }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'HEALTHY': return <span style={{ display: 'inline-block', whiteSpace: 'nowrap', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', backgroundColor: 'rgba(16, 185, 129, 0.1)', color: 'var(--accent-success)' }}>Healthy</span>;
      case 'LOW_STOCK': return <span style={{ display: 'inline-block', whiteSpace: 'nowrap', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#F59E0B' }}>Low Stock</span>;
      case 'OUT_OF_STOCK': return <span style={{ display: 'inline-block', whiteSpace: 'nowrap', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: 'var(--accent-danger)' }}>Out of Stock</span>;
      case 'ARCHIVED': return <span style={{ display: 'inline-block', whiteSpace: 'nowrap', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', backgroundColor: 'var(--bg-input)', color: 'var(--text-secondary)' }}>Archived</span>;
      case 'TRASHED': return <span title={TRASH_NOTE} style={{ display: 'inline-block', whiteSpace: 'nowrap', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: 'var(--accent-danger)' }}>In the Trash</span>;
      default: return null;
    }
  };

  const updateFilter = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value, page: 1 }));
  };

  return (
    // One scroll for the whole page (.page-scroll); the table is plain content in it. It used to scroll in
    // its own box under the header and filters, which on a laptop showed about a third of the screen of rows.
    <div className="mobile-no-scroll page-scroll" style={{ display: 'flex', flexDirection: 'column', gap: '24px', height: '100%' }}>
      <div className="mobile-col head-stack" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexShrink: 0, gap: '16px' }}>
        <div>
          <div className="page-title-row" style={{ marginBottom: '8px' }}>
            <h1 style={{ fontSize: '32px', fontWeight: '600', letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0 }}>Inventory Overview</h1>
            <PageHelp id="inventory" />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>How many you have, what they cost you, and every change.</p>
        </div>
        {/* Alerts were only reachable from the bell, and stock counts from nowhere at all. On a phone the three
            look-up pages are one "More" button beside Move stock: four stacked buttons pushed the stock off the
            first screen (9 Dec). */}
        <div className="inv-actions">
          <MoreActions title="Inventory: more" items={[
            { key: 'alerts', label: 'Stock alerts', icon: BellRing, onClick: () => navigate('/inventory/alerts'), hint: 'Running low and out of stock' },
            can('stock_count:view') && { key: 'counts', label: 'Stock counts', icon: ClipboardCheck, onClick: () => navigate('/inventory/audits'), hint: 'Count everything, fix the differences' },
            { key: 'ledger', label: 'View Ledger', icon: History, onClick: () => navigate('/inventory/ledger'), hint: 'Every piece in and out' }
          ]} />
          {can('inventory:transfer') && (
            <button
              className="btn-primary"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', whiteSpace: 'nowrap' }}
              onClick={() => setModalState({ type: 'MOVE', variant: null })}
            >
              <ArrowLeftRight size={16} />
              Move stock
            </button>
          )}
        </div>
      </div>

      {receiving && (
        <div role="status" style={{ flexShrink: 0, padding: '12px 16px', borderRadius: '10px', background: 'color-mix(in srgb, var(--brand) 16%, transparent)', color: 'var(--text-primary)', fontSize: '14px' }}>
          To receive stock, scan the item's barcode or type its name below, then press <b>Receive Stock</b> (the plus sign) on its row.
        </div>
      )}
      <div className="inv-filters" style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
        <div style={{ position: 'relative', width: '300px' }}>
          <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '10px' }} />
          <input 
            type="text" 
            autoFocus={receiving}
            placeholder="Search by name, SKU or barcode" 
            className="input-field" 
            style={{ paddingLeft: '36px', width: '100%' }}
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
          />
        </div>
        
        <Select className="input-field" style={{ width: '160px' }} value={filters.status} onChange={(e) => updateFilter('status', e.target.value)}>
          <option value="">All Inventory</option>
          <option value="HEALTHY">Healthy</option>
          <option value="LOW_STOCK">Low Stock</option>
          <option value="OUT_OF_STOCK">Out of Stock</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
        

        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
            <Select className="input-field" style={{ width: '180px' }} value={`${filters.sortBy}-${filters.order}`} onChange={(e) => {
              const [sortBy, order] = e.target.value.split('-');
              setFilters(prev => ({ ...prev, sortBy, order }));
            }}>
              <option value="updatedAt-desc">Recently Updated</option>
              <option value="quantity-asc">Lowest Stock First</option>
              <option value="quantity-desc">Highest Stock First</option>
              {showCost && <option value="inventoryValue-desc">Highest Value First</option>}
              <option value="productTitle-asc">Product Name (A-Z)</option>
              <option value="sku-asc">SKU (A-Z)</option>
            </Select>
        </div>
      </div>

      <div className="table-container" style={{ overflowX: 'auto' }}>
        {isLoading ? (
          <PageLoader text="Loading inventory..." />
        ) : isError ? (<LoadFailed what="inventory" error={error} onRetry={refetch} />) : variants.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No inventory records found.
          </div>
        ) : (
          <motion.table className="phone-cards cards-tight" variants={container} initial="hidden" animate="show" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr>
                <th>Product & SKU</th>
                <th>Category</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Stock Qty</th>
                {showCost && <th style={{ textAlign: 'right' }}>Avg Cost</th>}
                {showCost && <th style={{ textAlign: 'right' }}>Total Value</th>}
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {variants.map(variant => (
                <motion.tr variants={item} key={variant.variantId}>
                  <td>
                    <div>
                      <p style={{ margin: 0, fontWeight: '500', fontSize: '14px', color: 'var(--text-primary)' }}>{variant.productTitle}</p>
                      {/* Colour and size (20 Dec 2026): SKU letters alone do not tell Dark Red from Dark Goldenrod. */}
                      {(variant.colorName || (variant.size && !/^free\s*size$/i.test(variant.size))) && <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>{[variant.colorName, variant.size && !/^free\s*size$/i.test(variant.size) ? variant.size : null].filter(Boolean).join(' · ')}</p>}
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{variant.sku}</span>
                    </div>
                  </td>
                  <td>{categoryWord(variant.category)}</td>
                  <td className="card-state" data-label="Status">{getStatusBadge(inTrash(variant) ? 'TRASHED' : variant.inventoryStatus)}</td>
                  <td data-label="Stock" style={{ textAlign: 'right', fontWeight: '600', color: variant.quantity <= 0 ? 'var(--accent-danger)' : 'inherit' }}>
                    {isMeasured(variant.soldBy) ? formatQty(variant.quantity, variant.soldBy) : variant.quantity}
                  </td>
                  {/*
                    * "est." where the figure is a selling price standing in for a cost nobody
                    * ever entered. The number itself comes from the same chain the dashboard and
                    * the reports use -- this column used to read the average-cost column alone,
                    * so a shop that set opening stock without a costed purchase saw zero here
                    * and lakhs on the dashboard, with no way to tell which was lying. An
                    * unmarked estimate would only swap one silent wrong number for another.
                    */}
                  {showCost && (
                    <td data-label="Avg Cost" style={{ textAlign: 'right' }} title={costNote(variant)}>
                      {/* Indian grouping, like every other money figure in the app. toFixed
                          alone printed a lakh as 1376334.00, which has to be counted by eye. */}
                      {isMeasured(variant.soldBy)
                        ? `${formatRupees(pricePerUnit(variant.averageCost ?? 0, variant.soldBy))} / ${unitOf(variant.soldBy).per}`
                        : formatRupees(variant.averageCost ?? 0)}
                      {variant.costIsEstimate && <Est />}
                    </td>
                  )}
                  {showCost && (
                    <td data-label="Total Value" style={{ textAlign: 'right', fontWeight: '500' }} title={costNote(variant)}>
                      {formatRupees(variant.inventoryValue ?? 0)}
                      {variant.costIsEstimate && <Est />}
                    </td>
                  )}
                  <td className="phone-actions">
                    <div className="inv-row-actions" style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                      {can('inventory:receive') && (
                        // Named for their row, like Move (17 Dec 2026, the whole-app walk): a screen reader said "Receive Stock"
                        // on every row with nothing to say which piece it was.
                        <button type="button" disabled={inTrash(variant)} title="Receive Stock" aria-label={`Receive stock of ${variant.sku}`} className="btn-icon" onClick={() => setModalState({ type: 'IN', variant })}>
                          <Plus size={16} />
                        </button>
                      )}
                      {can('inventory:adjust') && (
                        <button type="button" disabled={inTrash(variant)} title="Issue Stock" aria-label={`Take stock out of ${variant.sku}`} className="btn-icon" onClick={() => setModalState({ type: 'OUT', variant })}>
                          <Minus size={16} />
                        </button>
                      )}
                      {/* On a phone each card showed five named buttons in three rows; there the less used three are
                          one "More" (9 Dec). On a computer: the same five icons as before. */}
                      {phone ? (
                        <MoreActions title={variant.productTitle ?? variant.sku ?? 'This item'} forName={variant.sku} items={[
                          can('inventory:adjust') && !inTrash(variant) && { key: 'adjust', label: 'Adjust Stock', icon: Settings2, onClick: () => setModalState({ type: 'ADJUST', variant }), hint: 'Set it to what you counted' },
                          can('inventory:transfer') && !inTrash(variant) && { key: 'move', label: 'Move to another location', icon: ArrowLeftRight, onClick: () => setModalState({ type: 'MOVE', variant }), hint: 'To another store or the godown' },
                          { key: 'ledger', label: inTrash(variant) ? 'Ledger' : 'View Ledger', icon: History, onClick: () => navigate(`/inventory/ledger?variantId=${variant.variantId}`), hint: 'Every piece in and out' }
                        ]} />
                      ) : (<>
                      {can('inventory:adjust') && (
                        <button type="button" disabled={inTrash(variant)} title="Adjust Stock" aria-label={`Adjust the stock of ${variant.sku}`} className="btn-icon" onClick={() => setModalState({ type: 'ADJUST', variant })}>
                          <Settings2 size={16} />
                        </button>
                      )}
                      {can('inventory:transfer') && (
                        <button type="button" disabled={inTrash(variant)} title="Move to another location" aria-label={`Move ${variant.sku} to another location`} className="btn-icon" onClick={() => setModalState({ type: 'MOVE', variant })}>
                          <ArrowLeftRight size={16} />
                        </button>
                      )}
                      <button type="button" title="View Ledger" aria-label={`Stock history of ${variant.sku}`} className="btn-icon" onClick={() => navigate(`/inventory/ledger?variantId=${variant.variantId}`)}>
                        <History size={16} />
                      </button>
                      </>)}
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </motion.table>
        )}
      </div>

      {data?.pagination && data.pagination.pages > 1 && (
        <div className="mobile-pagination" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', padding: '16px 0', borderTop: '1px solid var(--border-light)' }}>
          <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
            Showing page {data.pagination.page} of {data.pagination.pages} ({data.pagination.total} total)
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button 
              className="btn-secondary" 
              disabled={data.pagination.page <= 1} 
              onClick={() => setFilters(prev => ({ ...prev, page: prev.page - 1 }))}
            >
              Previous
            </button>
            <button 
              className="btn-secondary" 
              disabled={data.pagination.page >= data.pagination.pages} 
              onClick={() => setFilters(prev => ({ ...prev, page: prev.page + 1 }))}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {modalState.type === 'IN' && (
        <StockInModal variant={modalState.variant} onClose={() => setModalState({ type: null, variant: null })} />
      )}
      {modalState.type === 'OUT' && (
        <StockOutModal variant={modalState.variant} onClose={() => setModalState({ type: null, variant: null })} />
      )}
      {modalState.type === 'MOVE' && (
        <MoveStockModal startWith={modalState.variant} onClose={() => setModalState({ type: null, variant: null })} />
      )}
      {modalState.type === 'ADJUST' && (
        <AdjustModal variant={modalState.variant} onClose={() => setModalState({ type: null, variant: null })} />
      )}
    </div>
  );
}
