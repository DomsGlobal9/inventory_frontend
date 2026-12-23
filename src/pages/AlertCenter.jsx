import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertTriangle, AlertCircle, ArrowLeft, Download, Pin, X } from 'lucide-react';
import { useAlerts, useTogglePinAlert, useDeleteAlert, useMarkAlertRead } from '../hooks/useAlerts';
import PageLoader from '../components/PageLoader';
import { exportToCSV } from '../utils/csvUtils';
import { usePermission } from '../hooks/usePermission';
import { useGoBack } from '../hooks/useGoBack';
import { qtyShown, isMeasured } from '../lib/units';
import PageHelp from '../components/common/PageHelp';
import { useExportWarning } from '../hooks/useExportWarning';

export default function AlertCenter() {
  const [askExport, exportWarning] = useExportWarning();
  const navigate = useNavigate();
  const goBack = useGoBack('/dashboard');
  const { can } = usePermission();
  const { data, isLoading } = useAlerts();
  const togglePinAlert = useTogglePinAlert();
  const deleteAlert = useDeleteAlert();
  const markAlertRead = useMarkAlertRead();

  // ?tab=low_stock opens on Low Stock: the Dashboard's Running low card sends people here.
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') === 'low_stock' ? 'low_stock' : 'out_of_stock');

  if (isLoading) {
    return <PageLoader text="Loading Alerts..." />;
  }

  const allAlerts = data?.alerts || [];
  const outOfStock = allAlerts.filter(a => a.type === 'OUT_OF_STOCK');
  const lowStock = allAlerts.filter(a => a.type === 'LOW_STOCK');
  /*
   * Everything that is not about stock levels -- today that is the online shop's own alerts,
   * a new order and a cancellation.
   *
   * This page grouped alerts into exactly two buckets and rendered nothing else, so an online
   * order raised the bell's count and then could not be found anywhere: the shop saw a red 1,
   * opened it, clicked through, and landed here on a page that did not contain it. They are
   * listed rather than put in the table above, which is built around stock figures an order
   * does not have.
   */
  const others = allAlerts.filter(a => a.type !== 'OUT_OF_STOCK' && a.type !== 'LOW_STOCK');

  const handleExport = () => {
    const rows = (activeTab === 'out_of_stock' ? outOfStock : lowStock).map(v => ({
      Product: v.productTitle,
      SKU: v.sku,
      VariantCode: v.variantCode,
      Color: v.colorName,
      Size: v.size,
      CurrentStock: v.quantity,
      ReorderLevel: v.reorderLevel
    }));
    exportToCSV(rows, activeTab === 'out_of_stock' ? 'out_of_stock_alerts' : 'low_stock_alerts');
  };

  const container = {
    hidden: { opacity: 1 },   // no entrance of its own: the page fades in once, as one (1 Dec)
    show: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const item = {
    hidden: { opacity: 1, y: 0 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <motion.div variants={container} initial="hidden" animate="show" style={{ display: 'flex', flexDirection: 'column', gap: '24px', height: '100%', minHeight: 0 }}>
      {/* Header */}
      <motion.div variants={item} className="act-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px 16px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button className="btn-secondary" onClick={goBack} style={{ padding: '8px' }}>
            <ArrowLeft size={16} />
          </button>
          <div>
            <div className="page-title-row">
              <h1 style={{ fontSize: '24px', margin: 0, color: 'var(--text-primary)' }}>Inventory Alerts</h1>
              <PageHelp id="stock-alerts" />
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: '4px 0 0' }}>Review items that need immediate attention.</p>
          </div>
        </div>
        <button className="btn-secondary" onClick={() => askExport({ what: activeTab === 'out_of_stock' ? 'the out-of-stock list' : 'the low-stock list', count: (activeTab === 'out_of_stock' ? outOfStock : lowStock).length, holds: 'stock counts' }, handleExport)} disabled={!(activeTab === 'out_of_stock' ? outOfStock : lowStock).length} title={(activeTab === 'out_of_stock' ? outOfStock : lowStock).length ? undefined : 'Nothing on this list to download'} style={{ display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}>
          <Download size={16} /> Export Report
        </button>
        {exportWarning}
      </motion.div>

      {/* Tabs */}
      <motion.div variants={item} className="alert-tabs" style={{ display: 'flex', flexWrap: 'wrap', gap: '0 4px', borderBottom: '1px solid var(--border-light)', flexShrink: 0 }}>
        <button
          onClick={() => setActiveTab('out_of_stock')}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '12px clamp(8px, 2.5vw, 24px)', whiteSpace: 'nowrap', fontSize: 'clamp(13px, 3.4vw, 14px)',
            background: 'transparent',
            borderBottom: `2px solid ${activeTab === 'out_of_stock' ? 'var(--accent-danger)' : 'transparent'}`,
            color: activeTab === 'out_of_stock' ? 'var(--accent-danger)' : 'var(--text-secondary)',
            fontWeight: activeTab === 'out_of_stock' ? '600' : '400',
            transition: 'all 0.2s',
            position: 'relative'
          }}
        >
          <AlertTriangle size={16} />
          Out of Stock ({outOfStock.length})
        </button>
        <button
          onClick={() => setActiveTab('low_stock')}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '12px clamp(8px, 2.5vw, 24px)', whiteSpace: 'nowrap', fontSize: 'clamp(13px, 3.4vw, 14px)',
            background: 'transparent',
            borderBottom: `2px solid ${activeTab === 'low_stock' ? 'var(--accent-gold)' : 'transparent'}`,
            color: activeTab === 'low_stock' ? 'var(--accent-gold)' : 'var(--text-secondary)',
            fontWeight: activeTab === 'low_stock' ? '600' : '400',
            transition: 'all 0.2s',
            position: 'relative'
          }}
        >
          <AlertCircle size={16} />
          Low Stock ({lowStock.length})
        </button>
        {others.length > 0 && (
          <button
            onClick={() => setActiveTab('other')}
            style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              padding: '12px clamp(8px, 2.5vw, 24px)', whiteSpace: 'nowrap', fontSize: 'clamp(13px, 3.4vw, 14px)',
              background: 'transparent',
              borderBottom: `2px solid ${activeTab === 'other' ? 'var(--accent-success, #16a34a)' : 'transparent'}`,
              color: activeTab === 'other' ? 'var(--accent-success, #16a34a)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'other' ? '600' : '400',
              transition: 'all 0.2s',
              position: 'relative'
            }}
          >
            <AlertCircle size={16} />
            Your shop ({others.length})
          </button>
        )}
      </motion.div>

      {/* The shop's own alerts, which have no stock figures to put in the table below. Title,
          what happened, and when -- which for a new order is everything needed to go and pack it. */}
      {activeTab === 'other' && (
        <motion.div variants={item} className="table-container mobile-no-scroll"
          style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px' }}>
          {others.map(a => (
            <div key={a.id} style={{
              padding: '14px 16px', borderBottom: '1px solid var(--border-light)',
              background: a.isRead ? 'transparent' : 'rgba(22, 163, 74, 0.05)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                <b style={{ fontSize: '14px', color: 'var(--text-primary)' }}>{a.title}</b>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {new Date(a.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                </span>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>{a.message}</p>
            </div>
          ))}
        </motion.div>
      )}

      {/* Content */}
      {activeTab !== 'other' && (
      <motion.div variants={item} className="table-container mobile-no-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <table className="phone-cards" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr>
              <th>Product</th>
              <th>Identifiers</th>
              <th>Color / Size</th>
              <th>Current Stock</th>
              <th>Reorder Level</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {(activeTab === 'out_of_stock' ? outOfStock : lowStock).map(v => (
              <tr
                key={v.id}
                style={{
                  borderBottom: '1px solid var(--border-light)',
                  background: v.isPinned ? 'rgba(212, 175, 55, 0.06)' : (!v.isRead ? 'rgba(239, 68, 68, 0.04)' : 'transparent')
                }}
              >
                <td>
                  {/* A floor under the name: on a phone the six columns shared the width and the name
                      wrapped to four lines; now the other columns scroll sideways instead. */}
                  <div style={{ fontWeight: !v.isRead ? '700' : '500', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px', minWidth: '170px' }}>
                    {!v.isRead && <span title="Unread" style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--accent-danger)', flexShrink: 0 }} />}
                    {v.isPinned && <Pin size={12} style={{ color: 'var(--accent-gold)' }} fill="var(--accent-gold)" />}
                    {v.productTitle}
                  </div>
                </td>
                <td data-label="Identifiers">
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '13px' }}>{v.sku}</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-secondary)' }}>{v.variantCode}</div>
                </td>
                <td data-label="Color / Size">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {v.hexCode && <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: v.hexCode }} />}
                    <span>{v.colorName} • {v.size}</span>
                  </div>
                </td>
                <td data-label="Current Stock">
                  <span style={{
                    fontWeight: '600',
                    color: v.quantity <= 0 ? 'var(--accent-danger)' : 'var(--accent-gold)'
                  }}>
                    {qtyShown(v.quantity, v.soldBy)}
                  </span>
                </td>
                <td data-label="Reorder Level">
                  <span style={{ color: 'var(--text-secondary)' }}>{qtyShown(v.reorderLevel, v.soldBy)}</span>
                </td>
                <td className="phone-actions" style={{ textAlign: 'right' }}>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center' }}>
                    <button
                      className="btn-icon"
                      title={v.isPinned ? 'Unpin' : 'Pin'}
                      onClick={() => togglePinAlert.mutate(v.id)}
                      style={{ color: v.isPinned ? 'var(--accent-gold)' : 'var(--text-muted)' }}
                    >
                      <Pin size={16} fill={v.isPinned ? 'var(--accent-gold)' : 'none'} />
                    </button>
                    {/* Disabled per row, not per screen. deleteAlert.isPending is shared by
                        every row, so disabling on that alone would freeze the whole list while
                        one alert is dismissed; comparing the id it was called with narrows it
                        to the row actually being removed. Without this, a second click on a
                        slow connection deletes nothing and shows an error for work that in
                        fact succeeded. */}
                    <button
                      className="btn-icon"
                      title="Dismiss"
                      onClick={() => deleteAlert.mutate(v.id)}
                      disabled={deleteAlert.isPending && deleteAlert.variables === v.id}
                      style={{
                        color: 'var(--text-muted)',
                        opacity: deleteAlert.isPending && deleteAlert.variables === v.id ? 0.4 : 1,
                        cursor: deleteAlert.isPending && deleteAlert.variables === v.id ? 'wait' : 'pointer'
                      }}
                    >
                      <X size={16} />
                    </button>
                    <button
                      className="btn-secondary"
                      onClick={() => {
                        if (!v.isRead) markAlertRead.mutate(v.id);
                        navigate(`/products/${v.productId}`);
                      }}
                    >
                      View
                    </button>
                    {can('purchase_order:create') && !isMeasured(v.soldBy) && <button
                      className="btn-primary"
                      onClick={() => {
                        if (!v.isRead) markAlertRead.mutate(v.id);
                        navigate('/inventory/purchase-orders/new', {
                          state: {
                            // v.id is this InventoryAlert's own id, not the variant's --
                            // the API response deliberately keeps them as separate fields
                            // (see inventory-alert.controller.ts) precisely so this
                            // wouldn't get confused, but it did: saving a PO built from
                            // this prefill would reference a non-existent variant.
                            variantId: v.variantId,
                            sku: v.sku,
                            orderedQty: v.reorderQty || v.reorderLevel || 10,
                            title: v.productTitle,
                            // Filled from the alert (20 Dec 2026): the usual supplier, its price, colour and size.
                            supplierId: v.supplierId ?? undefined,
                            costPrice: v.costPrice ?? undefined,
                            color: v.colorName ?? '',
                            size: v.size ?? '',
                            // The alert is about one store; the order is for that store.
                            locationId: v.locationId
                          }
                        });
                      }}
                    >
                      Create PO
                    </button>}
                  </div>
                </td>
              </tr>
            ))}
            {(activeTab === 'out_of_stock' ? outOfStock : lowStock).length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
                  No alerts in this category.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </motion.div>
      )}
    </motion.div>
  );
}
