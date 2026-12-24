import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Plus } from 'lucide-react';
import { api } from '../lib/api';
import PageLoader from '../components/PageLoader';
import { usePermission } from '../hooks/usePermission';

/**
 * Past moves between stores (20 Dec 2026, owner's sphl test): /inventory/transfers only opened the Move stock window,
 * and a move could be found only line by line in the ledger. One row per move: when, from -> to, pieces, who, note;
 * press a row to see its items.
 */
export default function Transfers() {
  const navigate = useNavigate();
  const { can } = usePermission();
  const [open, setOpen] = useState(null);
  const { data = [], isLoading, isError } = useQuery({
    queryKey: ['inventory-transfers'],
    queryFn: async () => (await api.get('/inventory-transfers')).data ?? []
  });
  const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  if (isLoading) return <PageLoader text="Loading moves..." />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: '24px', margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ArrowRightLeft size={24} style={{ color: 'var(--text-secondary)' }} /> Transfers
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: '4px 0 0' }}>Stock moved between your stores and godowns, newest first.</p>
        </div>
        {can('inventory:transfer') && (
          <button className="btn-primary" onClick={() => navigate('/inventory?transfer=1')} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Plus size={16} /> Move stock
          </button>
        )}
      </div>

      {isError ? (
        <p style={{ color: 'var(--text-secondary)' }}>The moves could not be loaded. Refresh the page to try again.</p>
      ) : data.length === 0 ? (
        <div className="card" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          No stock has been moved between stores yet. Press Move stock to send pieces from one store to another.
        </div>
      ) : (
        <div className="table-container">
          <table className="phone-cards cards-tight" style={{ width: '100%', minWidth: '640px', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr>{['When', 'From', 'To', 'Pieces', 'By', 'Note'].map(h => <th key={h} style={{ padding: '12px 16px', fontWeight: 500, color: 'var(--text-secondary)', textAlign: h === 'Pieces' ? 'right' : 'left' }}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {data.map(m => (
                <React.Fragment key={m.id}>
                  <tr className="table-row-hover" style={{ cursor: 'pointer', borderTop: '1px solid var(--border-light)' }} tabIndex={0}
                    aria-expanded={open === m.id} onClick={() => setOpen(open === m.id ? null : m.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(open === m.id ? null : m.id); } }}>
                    <td style={{ padding: '12px 16px', whiteSpace: 'nowrap', fontWeight: 600 }}>{when(m.at)}</td>
                    <td data-label="From" style={{ padding: '12px 16px' }}>{m.from ?? '—'}</td>
                    <td data-label="To" style={{ padding: '12px 16px' }}>{m.to ?? '—'}</td>
                    <td data-label="Pieces" style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 500 }}>{m.pieces} in {m.items.length} {m.items.length === 1 ? 'item' : 'items'}</td>
                    <td data-label="By" style={{ padding: '12px 16px' }}>{m.by ?? '—'}</td>
                    <td data-label={m.note ? 'Note' : undefined} style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{m.note ?? ''}</td>
                  </tr>
                  {open === m.id && (
                    <tr><td colSpan={6} style={{ padding: '0 16px 14px 32px' }}>
                      {m.items.map((i, n) => (
                        <div key={n} style={{ display: 'flex', gap: '12px', padding: '4px 0', fontSize: '13.5px' }}>
                          <button type="button" className="hover-underline" style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'left' }}
                            onClick={() => i.productId && navigate(`/products/${i.productId}`)}>{i.title ?? i.sku}</button>
                          <span style={{ color: 'var(--text-secondary)' }}>{[i.colour, i.size].filter(Boolean).join(' · ')}</span>
                          <span style={{ marginLeft: 'auto' }}>{i.pieces} {i.pieces === 1 ? 'piece' : 'pieces'}</span>
                        </div>
                      ))}
                    </td></tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
