import React, { useState } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FileText, Plus, Search, ChevronRight, Building2, Calendar, Package, Truck, RefreshCw, Handshake } from 'lucide-react';
import Select from '../components/common/Select';
import { usePurchaseOrders } from '../hooks/usePurchaseOrders';
import PageLoader from '../components/PageLoader';
import Suppliers from './Suppliers';
import ReorderSuggestions from './ReorderSuggestions';
import CreditDeliveries from './CreditDeliveries';
import { usePermission } from '../hooks/usePermission';
import { rowLink } from '../components/common/rowLink';
import PageHelp from '../components/common/PageHelp';
import SendPoPrompt from '../components/whatsapp/SendPoPrompt';

export default function PurchaseOrders() {
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = usePermission();
  const activeTab =
    location.pathname.startsWith('/inventory/suppliers') ? 'suppliers'
    : location.pathname.startsWith('/inventory/reorder') ? 'reorder'
    : location.pathname.startsWith('/inventory/credit-deliveries') ? 'credit'
    : 'orders';
  const canSeeSuppliers = can('supplier:view');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', height: '100%', minHeight: 0 }}>
      <div className="po-tabs" style={{ display: 'flex', gap: '4px', borderBottom: '1px solid var(--border-light)', flexShrink: 0, flexWrap: 'wrap' }}>
        <button
          onClick={() => navigate('/inventory/purchase-orders')}
          className="btn-tab"
          style={{
            display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px',
            border: 'none', background: 'none', cursor: 'pointer',
            fontSize: '14px', fontWeight: activeTab === 'orders' ? '600' : '500',
            color: activeTab === 'orders' ? 'var(--text-primary)' : 'var(--text-secondary)',
            borderBottom: activeTab === 'orders' ? '2px solid var(--accent-gold)' : '2px solid transparent',
            marginBottom: '-1px'
          }}
        >
          <FileText size={16} />
          Orders
        </button>
        {canSeeSuppliers && (
          <button
            onClick={() => navigate('/inventory/suppliers')}
            className="btn-tab"
            style={{
              display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px',
              border: 'none', background: 'none', cursor: 'pointer',
              fontSize: '14px', fontWeight: activeTab === 'suppliers' ? '600' : '500',
              color: activeTab === 'suppliers' ? 'var(--text-primary)' : 'var(--text-secondary)',
              borderBottom: activeTab === 'suppliers' ? '2px solid var(--accent-gold)' : '2px solid transparent',
              marginBottom: '-1px'
            }}
          >
            <Truck size={16} />
            Suppliers
          </button>
        )}
        {/* Sits with orders and suppliers because it is where an order starts: what is low,
            who supplies it, one action to draft the orders. */}
        <button
          onClick={() => navigate('/inventory/reorder')}
          className="btn-tab"
          style={{
            display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px',
            border: 'none', background: 'none', cursor: 'pointer',
            fontSize: '14px', fontWeight: activeTab === 'reorder' ? '600' : '500',
            color: activeTab === 'reorder' ? 'var(--text-primary)' : 'var(--text-secondary)',
            borderBottom: activeTab === 'reorder' ? '2px solid var(--accent-gold)' : '2px solid transparent',
            marginBottom: '-1px'
          }}
        >
          <RefreshCw size={16} />
          Reorder
        </button>
        {/* Suppliers on credit (sale or return), 30 Nov 2026: pieces a supplier gave unpaid. */}
        {canSeeSuppliers && (
          <button
            onClick={() => navigate('/inventory/credit-deliveries')}
            className="btn-tab"
            style={{
              display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px',
              border: 'none', background: 'none', cursor: 'pointer',
              fontSize: '14px', fontWeight: activeTab === 'credit' ? '600' : '500',
              color: activeTab === 'credit' ? 'var(--text-primary)' : 'var(--text-secondary)',
              borderBottom: activeTab === 'credit' ? '2px solid var(--accent-gold)' : '2px solid transparent',
              marginBottom: '-1px'
            }}
          >
            <Handshake size={16} />
            Credit deliveries
          </button>
        )}
      </div>

      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
        {activeTab === 'reorder' ? <ReorderSuggestions />
          : activeTab === 'credit' && canSeeSuppliers ? <CreditDeliveries />
          : activeTab === 'suppliers' && canSeeSuppliers ? <Suppliers />
          : <PurchaseOrdersList />}
      </div>
      {/* A purchase order just made: send it to the supplier on WhatsApp now? (SendPoPrompt). Asked once. */}
      {location.state?.askSend?.length ? (
        <SendPoPrompt ids={location.state.askSend} onClose={() => navigate(location.pathname + location.search, { replace: true, state: null })} />
      ) : null}
    </div>
  );
}

/**
 * "Open" is what the dashboard's Open PO Value tile adds up: sent to the supplier and not yet fully
 * received. The tile links here with ?filter=open, so the orders behind its number are the ones shown.
 */
const STATUS_FILTERS = {
  open: ['SENT', 'PARTIALLY_RECEIVED'],
  draft: ['DRAFT'],
  sent: ['SENT'],
  partly_received: ['PARTIALLY_RECEIVED'],
  received: ['RECEIVED'],
  cancelled: ['CANCELLED']
};

function PurchaseOrdersList() {
  const { can } = usePermission();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: pos = [], isLoading } = usePurchaseOrders();
  const [searchTerm, setSearchTerm] = useState('');
  const statusFilter = STATUS_FILTERS[searchParams.get('filter')] ? searchParams.get('filter') : '';

  const setStatusFilter = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('filter', value); else next.delete('filter');
    setSearchParams(next, { replace: true });
  };

  const filteredPOs = pos.filter(po =>
    (!statusFilter || STATUS_FILTERS[statusFilter].includes(po.status)) && (
      (po.poNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (po.supplier?.name || '').toLowerCase().includes(searchTerm.toLowerCase())
    )
  );

  const getStatusColor = (status) => {
    switch (status) {
      case 'DRAFT': return 'var(--text-secondary)';
      case 'SENT': return '#3b82f6';
      case 'PARTIALLY_RECEIVED': return 'var(--accent-gold)';
      case 'RECEIVED': return 'var(--accent-success)';
      case 'CANCELLED': return 'var(--accent-danger)';
      default: return 'var(--text-secondary)';
    }
  };

  const getStatusLabel = (status) => {
    return status.replace('_', ' ');
  };

  const containerVariants = {
    hidden: { opacity: 1 },   // no entrance of its own: the page fades in once, as one (1 Dec)
    show: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const itemVariants = {
    hidden: { opacity: 1, y: 0 },
    show: { opacity: 1, y: 0 }
  };

  if (isLoading) return <PageLoader text="Loading purchase orders..." />;

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" style={{ display: 'flex', flexDirection: 'column', gap: '24px', height: '100%', minHeight: 0 }}>
      {/* Header */}
      <motion.div variants={itemVariants} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <div>
          <div className="page-title-row hiw-tight">
            <h1 style={{ fontSize: '24px', margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={24} style={{ color: 'var(--text-secondary)' }} />
              Purchase Orders
            </h1>
            <PageHelp id="purchase-orders" />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: '4px 0 0' }}>Manage inbound inventory from suppliers</p>
        </div>

        {can('purchase_order:create') && (
          // Offered only to somebody who can actually save one: the stock room could open the whole
          // form, fill it in, and be refused at the end.
          <button
            onClick={() => navigate('/inventory/purchase-orders/new')}
            className="btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            <Plus size={16} />
            Create PO
          </button>
        )}
      </motion.div>

      {/* Toolbar */}
      <motion.div variants={itemVariants} className="inv-filters one" style={{ display: 'flex', gap: '16px', flexShrink: 0 }}>
        <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
          <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="input-field"
            style={{ paddingLeft: '40px' }}
            placeholder="Search POs by number or supplier..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <Select className="input-field" style={{ width: '220px' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          <option value="open">Open (waiting for delivery)</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="partly_received">Partly received</option>
          <option value="received">Received</option>
          <option value="cancelled">Cancelled</option>
        </Select>
      </motion.div>

      {/* Table */}
      <motion.div variants={itemVariants} className="table-container mobile-no-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <table className="phone-cards cards-tight">
          <thead>
            <tr>
              <th>PO Number</th>
              <th>Supplier</th>
              <th>Deliver to</th>
              <th>Status</th>
              <th>Items</th>
              <th>Date</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredPOs.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  {statusFilter && pos.length > 0
                    ? <>No purchase orders with this status. <button type="button" className="btn-secondary" style={{ marginLeft: 8, padding: '4px 10px' }} onClick={() => setStatusFilter('')}>Show all</button></>
                    : 'No purchase orders found.'}
                </td>
              </tr>
            ) : filteredPOs.map((po) => (
              // Was already clickable, but by mouse only and with no sign it could be: no hover,
              // no keyboard, and a click on a button inside it fired this as well.
              <tr
                key={po.id}
                {...rowLink(() => navigate(`/inventory/purchase-orders/${po.id}`), { label: `Open ${po.poNumber || 'purchase order'}` })}
              >
                <td>
                  <div style={{ fontWeight: '600', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>{po.poNumber}</div>
                </td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Building2 size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                    <span style={{ fontWeight: '500', color: 'var(--text-primary)' }}>{po.supplier?.name}</span>
                  </div>
                </td>
                <td data-label="Deliver to">
                  {po.location
                    ? <span style={{ color: 'var(--text-primary)' }}>{po.location.name}</span>
                    : <span style={{ color: 'var(--accent-warning, #f59e0b)', fontSize: '13px' }}>Not chosen</span>}
                </td>
                <td className="card-state" data-label="Status">
                  <span style={{
                    padding: '4px 10px',
                    borderRadius: '20px',
                    fontSize: '11px',
                    fontWeight: '700',
                    letterSpacing: '0.5px',
                    color: getStatusColor(po.status),
                    backgroundColor: `color-mix(in srgb, ${getStatusColor(po.status)} 13%, transparent)`
                  }}>
                    {getStatusLabel(po.status)}
                  </span>
                </td>
                <td data-label="Items">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
                    <Package size={16} style={{ color: 'var(--text-muted)' }} />
                    {po._count?.items || 0}
                  </div>
                </td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontSize: '13px' }}>
                    <Calendar size={16} style={{ color: 'var(--text-muted)' }} />
                    {new Date(po.createdAt).toLocaleDateString()}
                  </div>
                </td>
                <td className="card-open" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {/* The whole row opens the order; this used to be a ⋮ button that did nothing. */}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 500 }}>
                    Open <ChevronRight size={16} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </motion.div>
    </motion.div>
  );
}
