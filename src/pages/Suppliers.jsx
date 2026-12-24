import PageHelp from '../components/common/PageHelp';
import { backdropClose } from '../lib/sheet';
import { useDialog } from '../hooks/useDialog';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { firstMissingField, missingFieldMessage } from '../lib/formGuard';
import toast from 'react-hot-toast';
import LoadFailed from '../components/LoadFailed';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Truck, Plus, Search, ChevronRight, Building2, Phone, Mail, X } from 'lucide-react';
import { typedPhone } from '../utils/phone';
import { useSuppliers, useCreateSupplier, SAME_PHONE } from '../hooks/useSuppliers';
import ConfirmModal from '../components/ConfirmModal';
import { formatPhone } from '../utils/phone';
import PageLoader from '../components/PageLoader';
import { usePermission } from '../hooks/usePermission';

export default function Suppliers() {
  const navigate = useNavigate();
  const { can } = usePermission();
  const { data: suppliers = [], isLoading, isError, error, refetch } = useSuppliers();
  const createSupplier = useCreateSupplier();
  const [samePhone, setSamePhone] = useState(null);   // another supplier has this number: asked in a pop-up
  
  const [searchTerm, setSearchTerm] = useState('');
  // ?new=1 (the Dashboard's + Supplier) opens the form at once; the address is then tidied.
  const [linkParams, setLinkParams] = useSearchParams();
  const [showAddModal, setShowAddModal] = useState(() => linkParams.get('new') === '1');
  // A real dialog (17 Dec 2026, the whole-app walk): the cursor starts in Company Name, Tab stays inside, Escape closes.
  const dialogRef = useDialog(showAddModal, { onClose: () => setShowAddModal(false), canClose: !createSupplier.isPending, initialFocus: '#sup-name' });
  React.useEffect(() => { if (linkParams.get('new')) setLinkParams(p => { p.delete('new'); return p; }, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [newSupplier, setNewSupplier] = useState({ name: '', email: '', phone: '', address: '' });

  const filteredSuppliers = suppliers.filter(s =>
    (s.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (s.supplierCode || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleAddSupplier = async (e) => {
    e.preventDefault();
    // The browser no longer draws this warning (the form carries noValidate) -- see
    // lib/formGuard. Same `required` fields, same rule, said in the app's own voice.
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    try {
      await createSupplier.mutateAsync(newSupplier);
    } catch (err) {
      if (SAME_PHONE.test(err?.message || '')) setSamePhone(err.message);
      // Refused -- a name another supplier has, say. The toast gives the reason; the form stays
      // open with what was typed.
      return;
    }
    setShowAddModal(false);
    setNewSupplier({ name: '', email: '', phone: '', address: '' });
  };

  const containerVariants = {
    hidden: { opacity: 1 },   // no entrance of its own: the page fades in once, as one (1 Dec)
    show: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const itemVariants = {
    hidden: { opacity: 1, y: 0 },
    show: { opacity: 1, y: 0 }
  };

  if (isLoading) return <PageLoader text="Loading suppliers..." />;

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" style={{ display: 'flex', flexDirection: 'column', gap: '24px', height: '100%', minHeight: 0 }}>
      {/* Header */}
      <motion.div variants={itemVariants} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <div>
          <div className="page-title-row hiw-tight">
            <h1 style={{ fontSize: '24px', margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Truck size={24} style={{ color: 'var(--text-secondary)' }} />
              Suppliers
            </h1>
            <PageHelp id="suppliers" />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: '4px 0 0' }}>Who you buy from, and what you have ordered from them</p>
        </div>

        {can('supplier:create') && <button
          onClick={() => setShowAddModal(true)}
          className="btn-primary"
          style={{ display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <Plus size={16} />
          Add Supplier
        </button>}
      </motion.div>

      {/* Toolbar */}
      <motion.div variants={itemVariants} style={{ display: 'flex', gap: '16px', flexShrink: 0 }}>
        <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
          <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="input-field"
            style={{ paddingLeft: '40px' }}
            placeholder="Search suppliers by name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </motion.div>

      {/* Grid */}
      <motion.div variants={itemVariants} style={{ flex: 1, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))', gap: '16px', alignContent: 'start', paddingBottom: '32px' }}>
        {filteredSuppliers.map(supplier => (
          <div 
            key={supplier.id} 
            className="glass-panel sup-card" 
            style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', cursor: 'pointer' }}
            onClick={() => navigate(`/inventory/suppliers/${supplier.id}`)}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-hover)'}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-card)'}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'var(--bg-input)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Building2 size={24} style={{ color: 'var(--text-secondary)' }} />
                </div>
                <div>
                  <h3 style={{ fontSize: '16px', fontWeight: '600', color: 'var(--text-primary)', margin: 0 }}>{supplier.name}</h3>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {supplier.supplierCode}
                  </span>
                </div>
              </div>
              {/* The card opens the supplier; this used to be a ⋮ button that did nothing. */}
              <ChevronRight size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} aria-hidden="true" />
            </div>
            
            {(supplier.email || supplier.phone) && <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {supplier.email && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  <Mail size={14} style={{ color: 'var(--text-muted)' }} />
                  {supplier.email}
                </div>
              )}
              {supplier.phone && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  <Phone size={14} style={{ color: 'var(--text-muted)' }} />
                  {formatPhone(supplier.phone)}
                </div>
              )}
            </div>}

            <div className="sup-card-foot" style={{ marginTop: '8px', paddingTop: '16px', borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Total POs</div>
                <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-primary)' }}>{supplier._count?.purchaseOrders || 0}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Status</div>
                <div style={{ fontSize: '13px', fontWeight: '500', color: supplier.isActive ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                  {supplier.isActive ? 'Active' : 'Inactive'}
                </div>
              </div>
            </div>
          </div>
        ))}
        {isError ? (<LoadFailed what="suppliers" error={error} onRetry={refetch} />) : filteredSuppliers.length === 0 && (
          <div style={{ gridColumn: '1 / -1', padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No suppliers found.
          </div>
        )}
      </motion.div>

      {/* Add Modal */}
      {/* Portalled as a whole: AnimatePresence must stay the outermost thing here, because it
          reads its own children to drive the enter and exit. A portal placed inside it is not a
          child it can work with, and the modal never appears. */}
      {createPortal(
      <AnimatePresence>
        {showAddModal && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
            onClick={(e) => backdropClose(e, () => setShowAddModal(false))}
          >
            <motion.div ref={dialogRef} tabIndex={-1} data-sheet role="dialog" aria-modal="true" aria-label="Add supplier"
              initial={{ scale: 0.95, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass-panel"
              style={{ width: '100%', maxWidth: '400px', padding: '24px', position: 'relative' }}
            >
              <button type="button" aria-label="Close"
                onClick={() => setShowAddModal(false)}
                style={{ position: 'absolute', top: '24px', right: '24px', color: 'var(--text-muted)' }}
              >
                <X size={20} />
              </button>
              
              <h2 style={{ fontSize: '20px', fontWeight: '600', marginBottom: '24px' }}>Add New Supplier</h2>
              
              <form onSubmit={handleAddSupplier} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }} noValidate>
                <div>
                  <label className="input-label" htmlFor="sup-name">Company Name *</label>
                  <input
                    id="sup-name"
                    required
                    type="text"
                    className="input-field"
                    value={newSupplier.name}
                    onChange={e => setNewSupplier({...newSupplier, name: e.target.value})}
                  />
                </div>
                <div>
                  <label className="input-label" htmlFor="sup-email">Email</label>
                  <input
                    id="sup-email"
                    type="email"
                    className="input-field"
                    value={newSupplier.email}
                    onChange={e => setNewSupplier({...newSupplier, email: e.target.value})}
                  />
                </div>
                <div>
                  <label className="input-label" htmlFor="sup-phone">Phone</label>
                  <input
                    id="sup-phone"
                    type="tel"
                    className="input-field"
                    value={newSupplier.phone}
                    maxLength={20}
                    onChange={e => setNewSupplier({...newSupplier, phone: typedPhone(e.target.value)})}
                  />
                </div>
                <div>
                  <label className="input-label" htmlFor="sup-address">Address</label>
                  <textarea
                    id="sup-address"
                    className="input-field"
                    rows="3"
                    style={{ resize: 'none' }}
                    value={newSupplier.address}
                    onChange={e => setNewSupplier({...newSupplier, address: e.target.value})}
                  ></textarea>
                </div>
                <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="btn-secondary"
                    style={{ flex: 1 }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createSupplier.isPending}
                    className="btn-primary"
                    style={{ flex: 1 }}
                  >
                    {createSupplier.isPending ? 'Creating...' : 'Create Supplier'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
        document.body
      )}
      <ConfirmModal isOpen={!!samePhone} onClose={() => setSamePhone(null)} title="This number is already a supplier's"
        message={samePhone || ''} confirmText="Save anyway" cancelText="Change the number"
        onConfirm={async () => {
          try { await createSupplier.mutateAsync({ ...newSupplier, samePhoneOk: true }); } catch { return; }
          setSamePhone(null); setShowAddModal(false); setNewSupplier({ name: '', email: '', phone: '', address: '' });
        }} />
    </motion.div>
  );
}
