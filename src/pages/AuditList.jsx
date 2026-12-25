import React, { useState } from 'react';
import LoadFailed from '../components/LoadFailed';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { ClipboardList, Plus, ChevronRight, Clock, CheckCircle2 } from 'lucide-react';
import { useStockCounts, useCreateStockCount } from '../hooks/useStockCounts';
import PageLoader from '../components/PageLoader';
import { useAuth } from '../context/AuthContext';
import StatusPill from '../components/StockCountStatus';
import { rowLink } from '../components/common/rowLink';
import { usePermission } from '../hooks/usePermission';
import PageHelp from '../components/common/PageHelp';
import BottomSheet from '../components/common/BottomSheet';
import Dropdown from '../components/Dropdown';
import { useLocationContext } from '../contexts/LocationContext';
import { api } from '../lib/api';
import { dateShown } from '../lib/dates.js';

export default function AuditList() {
  const navigate = useNavigate();
  const { can } = usePermission();
  const { user } = useAuth();
  const { data, isLoading, isError, error, refetch } = useStockCounts();
  const createMutation = useCreateStockCount();
  const [isCreating, setIsCreating] = useState(false);
  // What to count is asked first (20 Dec 2026, owner's sphl test: New Audit always made a count of all 131 items).
  const { locations = [], currentLocation } = useLocationContext();
  const stores = locations.filter(l => l.active !== false);
  const [asking, setAsking] = useState(false);
  const [storeId, setStoreId] = useState('');
  const [what, setWhat] = useState('held');
  const [chosen, setChosen] = useState([]);
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  React.useEffect(() => {
    if (what !== 'chosen' || q.trim().length < 2) { setFound([]); return; }
    const t = setTimeout(async () => {
      try { const r = await api.get('/products', { params: { q: q.trim(), limit: 8 } }); setFound(Array.isArray(r?.data) ? r.data : []); } catch { setFound([]); }
    }, 250);
    return () => clearTimeout(t);
  }, [q, what]);
  const openAsk = () => { setStoreId(currentLocation?.id ?? stores[0]?.id ?? ''); setWhat('held'); setChosen([]); setQ(''); setAsking(true); };

  const handleCreate = async () => {
    setIsCreating(true);
    try {
      const month = new Date().toLocaleString('default', { month: 'long', year: 'numeric' });
      const store = stores.find(l => l.id === storeId);
      const kind = what === 'all' ? 'Full Count' : what === 'held' ? 'Stock Count' : `Count of ${chosen.length} ${chosen.length === 1 ? 'product' : 'products'}`;
      const result = await createMutation.mutateAsync({
        name: `${month} ${kind}${store ? `, ${store.name}` : ''}`,
        locationId: storeId || undefined,
        ...(what === 'held' ? { onlyHeld: true } : {}),
        ...(what === 'chosen' ? { productIds: chosen.map(c => c.id) } : {}),
        createdBy: user?.name || user?.id
      });
      setAsking(false);
      // `result` is already the created stock count: api.ts unwraps the HTTP body to
      // { success, data }, and useCreateStockCount returns `.data` on top of that. Reading
      // `result.data.id` threw a TypeError that this catch swallowed into console.error --
      // so the audit was created and listed, but the app never navigated into it.
      navigate(`/inventory/audits/${result.id}`);
    } catch (error) {
      console.error("Failed to create audit:", error);
      toast.error(error?.message || 'Could not open the new audit.');
    } finally {
      setIsCreating(false);
    }
  };

  const container = {
    hidden: { opacity: 1 },   // no entrance of its own: the page fades in once, as one (1 Dec)
    show: { opacity: 1, transition: { staggerChildren: 0.1 } }
  };

  const item = {
    hidden: { opacity: 1, y: 0 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <motion.div variants={container} initial="hidden" animate="show" style={{ display: 'flex', flexDirection: 'column', gap: '24px', height: '100%' }}>
      {/* Header */}
      <motion.div variants={item} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div className="page-title-row hiw-tight">
            <h1 style={{ fontSize: '24px', margin: 0, color: 'var(--text-primary)' }}>Inventory Audits</h1>
            <PageHelp id="stock-counts" />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: '4px 0 0' }}>Count what is really in the shop, and correct the stock to match.</p>
        </div>
        {can('stock_count:create') && <button 
          className="btn-primary" 
          onClick={openAsk}
          disabled={isCreating}
          style={{ display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          {isCreating ? <Clock size={16} className="animate-spin" /> : <Plus size={16} />} 
          New Audit
        </button>}
      </motion.div>

      {/* List */}
      <motion.div variants={item} className="table-container mobile-no-scroll" style={{ flex: 1, overflowY: 'auto' }}>
        {isLoading ? (
          <PageLoader text="Loading audits..." />
        ) : isError ? (<LoadFailed what="audits" error={error} onRetry={refetch} />) : data?.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '64px', color: 'var(--text-muted)' }}>
            <ClipboardList size={48} style={{ opacity: 0.2, marginBottom: '16px' }} />
            <h3>No Audits Found</h3>
            <p>Start your first stock count to ensure inventory accuracy.</p>
          </div>
        ) : (
          <table className="phone-cards cards-tight" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr>
                <th>Audit Name</th>
                <th>Status</th>
                <th>Date</th>
                <th>Items</th>
                <th>Accuracy</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.map(audit => (
                <tr
                  key={audit.id}
                  style={{ borderBottom: '1px solid var(--border-light)' }}
                  {...rowLink(() => navigate(`/inventory/audits/${audit.id}`), { label: `Open stock count ${audit.countNumber || ''}` })}
                >
                  <td>
                    <div style={{ fontWeight: '500', color: 'var(--text-primary)' }}>{audit.name}</div>
                  </td>
                  <td className="card-state" data-label="Status">
                    <StatusPill status={audit.status} />
                  </td>
                  <td>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                      {dateShown(audit.createdAt)}
                    </span>
                  </td>
                  <td>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {/* A cancelled count lets go of its lines; how many it held is kept. */}
                      {(audit.status === 'CANCELLED' ? audit.totalItems : audit._count?.items) || 0} {((audit.status === 'CANCELLED' ? audit.totalItems : audit._count?.items) || 0) === 1 ? 'item' : 'items'}
                    </span>
                  </td>
                  <td className={audit.accuracy ? undefined : 'card-open'} data-label="Accuracy">
                    {audit.accuracy ? (
                      <span style={{ 
                        color: Number(audit.accuracy) >= 95 ? 'var(--accent-success)' : 'var(--accent-danger)',
                        fontWeight: '500',
                        display: 'flex', alignItems: 'center', gap: '4px'
                      }}>
                        {Number(audit.accuracy) >= 95 && <CheckCircle2 size={14} />}
                        {Number(audit.accuracy).toFixed(1)}%
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>-</span>
                    )}
                  </td>
                  <td className="phone-actions card-open" style={{ textAlign: 'right' }}>
                    {/* Did nothing of its own and had no name, so a screen reader announced "button". */}
                    <button
                      className="btn-secondary"
                      style={{ padding: '4px 8px' }}
                      onClick={(e) => { e.stopPropagation(); navigate(`/inventory/audits/${audit.id}`); }}
                      aria-label={`Open ${audit.name}`}
                      title="Open this count"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </motion.div>
      {asking && (
        <BottomSheet title="New audit" onClose={() => setAsking(false)} foot={<div className="cp-two">
          <button type="button" className="btn-secondary" onClick={() => setAsking(false)}>Cancel</button>
          <button type="button" className="btn-primary" disabled={isCreating || !storeId || (what === 'chosen' && chosen.length === 0)} onClick={handleCreate}>
            {isCreating ? 'Starting...' : 'Start the count'}
          </button>
        </div>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label className="input-label">Store to count</label>
              <Dropdown value={storeId} onChange={setStoreId} placeholder="Choose the store" options={stores.map(l => ({ value: l.id, label: l.name }))} />
            </div>
            <div role="radiogroup" aria-label="What to count" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {[['held', 'Everything this store holds', 'Only items with stock here.'], ['all', 'Every item in the shop', 'Also items that should be here but show none.'], ['chosen', 'Chosen products', 'For one shelf or a few pieces.']].map(([k, t, d]) => (
                <button key={k} type="button" role="radio" aria-checked={what === k} onClick={() => setWhat(k)}
                  style={{ textAlign: 'left', padding: '10px 12px', borderRadius: '10px', cursor: 'pointer', background: what === k ? 'var(--bg-hover, rgba(22,75,30,0.06))' : 'transparent', border: `1.5px solid ${what === k ? 'var(--accent-primary, #164B1E)' : 'var(--border-light)'}`, color: 'var(--text-primary)' }}>
                  <b style={{ fontWeight: 500 }}>{t}</b><br /><small style={{ color: 'var(--text-secondary)' }}>{d}</small>
                </button>
              ))}
            </div>
            {what === 'chosen' && (
              <div>
                <input className="input-field" aria-label="Find a product to count" placeholder="Type a product name or code" value={q} onChange={e => setQ(e.target.value)} />
                {found.filter(p => !chosen.some(c => c.id === p.id)).map(p => (
                  <button key={p.id} type="button" className="hover-underline" style={{ display: 'block', background: 'none', border: 'none', padding: '6px 0', cursor: 'pointer', color: 'var(--text-primary)', textAlign: 'left' }}
                    onClick={() => setChosen(c => [...c, { id: p.id, title: p.title }])}>+ {p.title}</button>
                ))}
                {chosen.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                    {chosen.map(c => (
                      <button key={c.id} type="button" className="btn-secondary" style={{ padding: '4px 10px', fontSize: '13px' }} aria-label={`Take ${c.title} off the count`}
                        onClick={() => setChosen(x => x.filter(y => y.id !== c.id))}>{c.title} ×</button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </BottomSheet>
      )}
    </motion.div>
  );
}
