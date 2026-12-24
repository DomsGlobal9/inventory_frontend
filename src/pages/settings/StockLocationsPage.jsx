import React, { useState, useEffect } from 'react';
import { backdropClose } from '../../lib/sheet';
import { useDialog } from '../../hooks/useDialog';
import { createPortal } from 'react-dom';
import { firstMissingField, missingFieldMessage } from '../../lib/formGuard';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';
import { Plus, Edit2, Trash2, MapPin, Search } from 'lucide-react';
import { useLocationContext } from '../../contexts/LocationContext';
import { usePermission } from '../../hooks/usePermission';
import Select from '../../components/common/Select';
import ConfirmModal from '../../components/ConfirmModal';
import TickWarning from '../../components/common/TickWarning';
import { typedPhone } from '../../utils/phone';
import { STORE_WORDS, useCourierStores } from '../../hooks/useShippingDesk';
import PageHelp from '../../components/common/PageHelp';


/** "14 Gandhi Road, Guntur 522002": the street in one box, 522002 in the other. */
const splitPin = (text) => {
  const pin = /\b[1-9]\d{5}\b/.exec(text ?? '')?.[0] ?? '';
  return { pin, address: (text ?? '').replace(pin, '').replace(/[ \t]+/g, ' ').replace(/[\s,;-]+$/, '').trim() };
};

export default function StockLocationsPage() {
  const [locations, setLocations] = useState([]);
  // A shop on ScaleEzy Logistics (11 Dec 2026): its stores are registered for courier pickup by themselves, from this form.
  const courier = useCourierStores();
  const pickup = (id) => courier.data?.stores?.find(s => s.id === id);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const { refreshLocations } = useLocationContext();
  const { can } = usePermission();
  const canManage = can('admin:locations');

  const [confirmState, setConfirmState] = useState({ isOpen: false });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  // Why the last save was refused, shown in the form beside the boxes rather than in a toast that
  // is gone before it is read.
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  // The add/edit window as a real dialog (17 Dec 2026, the whole-app walk): the cursor starts in Location Name, Tab
  // stays inside, Escape closes, and it is announced by its title. Its labels now belong to their boxes too.
  const dialogRef = useDialog(isModalOpen, { onClose: () => setIsModalOpen(false), canClose: !saving });

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    type: 'STORE',
    active: true,
    address: '',
    phone: ''
  });

  const fetchLocations = async () => {
    try {
      setIsLoading(true);
      setErrorMsg('');
      const data = await api.get('/locations');
      setLocations(data);
    } catch (error) {
      console.error('Fetch locations error:', error);
      const msg = error?.error || error?.message || String(error) || 'Failed to load locations';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLocations();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    // The browser no longer draws this warning (the form carries noValidate) -- see
    // lib/formGuard. Same `required` fields, same rule, said in the app's own voice.
    const missing = firstMissingField(e.currentTarget);
    if (missing) { setFormError(missingFieldMessage(missing)); return; }
    if (saving) return;
    // The PIN code has its own box only where couriers need it; everywhere else the address is one text, as before.
    const { pin, ...fields } = formData;
    // A courier collects from here, so the full address, PIN and a mobile are needed (20 Dec 2026, owner's sphl test:
    // two stores were saved without them and couriers could not be booked). Only for a store that is switched on.
    if (courier.data?.on && fields.active) {
      if (!fields.address.trim()) { setFormError('Add the street address: couriers collect parcels from here.'); return; }
      if (!pin) { setFormError('Add the 6-digit PIN code: couriers need it to collect from this store.'); return; }
      if (!String(fields.phone ?? '').replace(/\D/g, '').length) { setFormError('Add a mobile number at this store: the courier calls it when collecting.'); return; }
    }
    if (courier.data?.on && pin && !/^[1-9]\d{5}$/.test(pin)) { setFormError('Please enter a valid 6-digit PIN code.'); return; }
    const sent = courier.data?.on ? { ...fields, address: [fields.address.trim(), pin].filter(Boolean).join(fields.address.trim() ? ' ' : '') } : fields;
    setSaving(true);
    setFormError('');
    try {
      if (editingLocation) {
        await api.put(`/locations/${editingLocation.id}`, sent);
        toast.success('Location updated successfully');
      } else {
        await api.post('/locations', sent);
        toast.success('Location created successfully');
      }
      setIsModalOpen(false);
      fetchLocations();
      refreshLocations();
      setTimeout(() => courier.refetch(), 1500);   // it is sent in the background
    } catch (error) {
      setFormError(error?.error || error?.message || 'Could not save this location. Please try again.');
      // Switching the store off was refused, so it is still on: the switch says so, rather than
      // staying off as if that had been saved.
      if (error?.field === 'active' && editingLocation) {
        setFormData(f => ({ ...f, active: editingLocation.active }));
      }
    } finally {
      setSaving(false);
    }
  };

  const openNewModal = () => {
    setEditingLocation(null);
    setFormData({ name: '', code: '', type: 'STORE', active: true, address: '', phone: '', pin: '' });
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (loc) => {
    setEditingLocation(loc);
    setFormData({ name: loc.name, code: loc.code, type: loc.type, active: loc.active, ...(courier.data?.on ? splitPin(loc.address) : { address: loc.address || '', pin: '' }), phone: loc.phone || '' });
    setFormError('');
    setIsModalOpen(true);
  };

  /**
   * Deleting a location.
   *
   * Was a window.confirm reading "Are you sure you want to delete this location?" -- a grey
   * browser box naming neither the location nor what happens to it, on a page where the rows
   * look alike and the icon buttons that opened it had no label, no title and no aria-label
   * at all. Nothing on the row said which button was which, or which row it belonged to.
   *
   * The server refuses while stock is still there and now explains exactly what is in the
   * way, so nothing is duplicated here: a count taken in the browser would only go stale.
   */
  const handleDelete = (loc) => {
    setConfirmState({
      isOpen: true,
      title: 'Delete location',
      message:
        `"${loc.name}" (${loc.code}) will be removed from your shop. Stock history that ` +
        `mentions it is kept, so past movements still read correctly. If it still holds stock, ` +
        `this will be refused and nothing will change.`,
      confirmText: 'Delete location',
      confirmStyle: 'danger',
      onConfirm: async () => {
        // This endpoint answers with { error: "..." } where the rest of the API uses
        // { message }, so both are read -- whichever the server sends, the person gets the
        // real reason rather than the generic fallback.
        try {
          await api.delete(`/locations/${loc.id}`);
          toast.success(`${loc.name} deleted`);
          fetchLocations();
          refreshLocations();
        } catch (error) {
          toast.error(error?.error || error?.message || 'Could not delete that location.', { duration: 7000 });
          throw error; // rethrown so the dialog stays open and the reason can be read
        }
      }
    });
  };

  const filteredLocations = (locations || []).filter(loc =>
    (loc?.name || '').toLowerCase().includes((searchTerm || '').toLowerCase()) ||
    (loc?.code || '').toLowerCase().includes((searchTerm || '').toLowerCase())
  );

  if (isLoading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '48px', color: 'var(--text-secondary)' }}>
      <div className="animate-spin" style={{ marginRight: '8px' }}>◌</div> Loading locations...
    </div>
  );

  if (errorMsg) return (
    <div style={{ padding: '48px', color: 'var(--accent-danger)', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '12px', border: '1px solid var(--accent-danger)' }}>
      <h3 style={{ marginBottom: '8px' }}>Error Loading Locations</h3>
      <p>{errorMsg}</p>
      <button onClick={fetchLocations} className="btn-primary" style={{ marginTop: '16px' }}>Retry</button>
    </div>
  );

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div className="page-title-row" style={{ marginBottom: '8px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '12px', margin: 0 }}>
              <div style={{ background: 'var(--bg-input)', padding: '8px', borderRadius: '8px', display: 'flex', color: 'var(--primary-color)' }}>
                <MapPin size={20} />
              </div>
              Stock locations
            </h2>
            <PageHelp id="settings-locations" />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', maxWidth: '600px' }}>
            Your stores and godowns. Each one needs a short code of its own.
          </p>
        </div>

        {canManage && (
          <button className="btn-primary" onClick={openNewModal} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px', borderRadius: '8px', fontSize: '14px' }}>
            <Plus size={18} /> Add Location
          </button>
        )}
      </div>

      <div style={{ position: 'relative', maxWidth: '400px' }}>
        <div style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }}>
          <Search size={16} />
        </div>
        <input
          type="text"
          className="input-field"
          placeholder="Search locations by name or code..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ paddingLeft: '36px', borderRadius: '8px', border: '1px solid var(--border-light)' }}
        />
      </div>

      <div className="table-container" style={{ borderRadius: '12px', border: '1px solid var(--border-light)', overflow: 'auto hidden', background: 'var(--bg-card)' }}>
        <table className="phone-cards cards-tight acts-inline" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'var(--bg-input)', borderBottom: '1px solid var(--border-light)' }}>
              <th style={{ padding: '16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Location Details</th>
              <th style={{ padding: '16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Type</th>
              <th style={{ padding: '16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Status</th>
              {canManage && <th style={{ padding: '16px', textAlign: 'right', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {filteredLocations.map(loc => (
              <tr key={loc.id} style={{ borderBottom: '1px solid var(--border-light)', transition: 'background-color 0.2s' }} className="table-row-hover">
                <td style={{ padding: '16px' }}>
                  <div style={{ fontWeight: 500, color: 'var(--text-primary)', marginBottom: '4px', fontSize: '15px' }}>{loc.name}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '13px', fontFamily: 'var(--font-mono)' }}>{loc.code}</div>
                  {(loc.address || loc.phone) && (
                    <div style={{ color: 'var(--text-secondary)', fontSize: '12.5px', marginTop: '4px', overflowWrap: 'anywhere', maxWidth: '360px' }}>
                      {[loc.address, loc.phone].filter(Boolean).join(' · ')}
                    </div>
                  )}
                  {loc.active && pickup(loc.id) && (
                    <div className="loc-pickup" data-pickup={pickup(loc.id).status}>
                      <span className={`shp-tag ${STORE_WORDS[pickup(loc.id).status].tone}`}>{STORE_WORDS[pickup(loc.id).status].text}</span>
                      {pickup(loc.id).status === 'READY' && pickup(loc.id).attention && <span className="shp-tag bad">Action needed</span>}
                      {pickup(loc.id).message && <small>{pickup(loc.id).message}</small>}
                    </div>
                  )}
                </td>
                <td style={{ padding: '16px' }}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', padding: '4px 10px',
                    background: 'var(--bg-hover)', color: 'var(--text-secondary)',
                    borderRadius: '6px', fontSize: '12px', fontWeight: 500
                  }}>
                    {{ STORE: 'Store', WAREHOUSE: 'Warehouse', ONLINE: 'Online' }[loc.type] ?? loc.type}
                  </span>
                </td>
                <td className="card-state" data-label="Status" style={{ padding: '16px' }}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', padding: '4px 10px',
                    background: loc.active ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                    color: loc.active ? 'var(--accent-success)' : 'var(--accent-danger)',
                    borderRadius: '6px', fontSize: '12px', fontWeight: 600
                  }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'currentColor', marginRight: '6px' }}></span>
                    {loc.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                {canManage && (
                  <td className="phone-actions" style={{ padding: '16px', textAlign: 'right' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                      <button
                        onClick={() => openEditModal(loc)}
                        title={`Edit ${loc.name}`}
                        aria-label={`Edit ${loc.name}`}
                        style={{ color: 'var(--text-secondary)', transition: 'all 0.2s', padding: '6px', borderRadius: '6px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                        onMouseOver={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; e.currentTarget.style.background = 'var(--bg-hover)'; }}
                        onMouseOut={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.background = 'transparent'; }}
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        onClick={() => handleDelete(loc)}
                        title={`Delete ${loc.name}`}
                        aria-label={`Delete ${loc.name}`}
                        style={{ color: 'var(--text-secondary)', transition: 'all 0.2s', padding: '6px', borderRadius: '6px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                        onMouseOver={(e) => { e.currentTarget.style.color = 'var(--accent-danger)'; e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'; }}
                        onMouseOut={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.background = 'transparent'; }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {filteredLocations.length === 0 && (
              <tr>
                <td colSpan={canManage ? 4 : 3} style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <MapPin size={32} style={{ opacity: 0.2, margin: '0 auto 12px' }} />
                  <p style={{ fontSize: '15px', fontWeight: 500 }}>No locations found</p>
                  <p style={{ fontSize: '13px', marginTop: '4px' }}>Try adjusting your search or add a new location.</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        createPortal(<>
          <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', zIndex: 1000 }} onClick={(e) => backdropClose(e, () => setIsModalOpen(false))} />
          <div ref={dialogRef} className="card" data-sheet data-sheet-fixed role="dialog" aria-modal="true" aria-labelledby="location-form-title" tabIndex={-1} style={{
            position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            width: 'calc(100% - 32px)', maxWidth: '480px', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', zIndex: 1000, padding: '32px',
            boxShadow: 'var(--shadow-modal)', borderRadius: '16px'
          }}>
            <h2 id="location-form-title" style={{ fontSize: '20px', fontWeight: 600, marginBottom: '24px', color: 'var(--text-primary)' }}>
              {editingLocation ? 'Edit Location' : 'Create New Location'}
            </h2>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }} noValidate>
              <div className="form-group">
                <label style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }} htmlFor="location-name">Location Name</label>
                <input id="location-name" required type="text" className="input-field" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="e.g., Downtown Store" />
              </div>
              <div className="form-group">
                <label style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }} htmlFor="location-code">Location Code (Unique)</label>
                <input id="location-code" required type="text" className="input-field" value={formData.code} onChange={e => setFormData({...formData, code: e.target.value.toUpperCase()})} placeholder="e.g., DOWNTOWN-01" style={{ fontFamily: 'var(--font-mono)' }} />
              </div>
              <div className="form-group">
                <label style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }} htmlFor="location-type">Type</label>
                <Select id="location-type" className="input-field" value={formData.type} onChange={e => setFormData({...formData, type: e.target.value})}>
                  <option value="STORE">Retail Store</option>
                  <option value="WAREHOUSE">Warehouse</option>
                  <option value="ONLINE">Online / Virtual</option>
                </Select>
              </div>
              {/* Printed as the delivery address on purchase orders for this store. */}
              <div className="form-group">
                <label htmlFor="location-address" style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }}>{courier.data?.on ? 'Address' : 'Address (optional)'}</label>
                <textarea id="location-address" className="input-field" rows={2} maxLength={300} value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} placeholder={courier.data?.on ? 'e.g., Shop 4, 14 Gandhi Road, Guntur' : 'e.g., 14 Gandhi Road, Guntur 522002'} style={{ resize: 'vertical' }} />
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>{courier.data?.on ? 'Couriers collect parcels here, and suppliers deliver here. Please enter the shop number, street and city.' : "Suppliers deliver here for orders to this store. Left empty, the shop's address is used."}</div>
              </div>
              {courier.data?.on && (
                <div className="form-group">
                  <label htmlFor="location-pin" style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }}>PIN code</label>
                  <input id="location-pin" type="text" inputMode="numeric" autoComplete="postal-code" maxLength={6} className="input-field" value={formData.pin} onChange={e => { setFormError(''); setFormData({...formData, pin: e.target.value.replace(/\D/g, '')}); }} placeholder="e.g., 522002" />
                </div>
              )}
              <div className="form-group">
                <label htmlFor="location-phone" style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }}>{courier.data?.on ? 'Mobile number at this store' : 'Phone at this store (optional)'}</label>
                <input id="location-phone" type="tel" inputMode="tel" maxLength={20} className="input-field" value={formData.phone} onChange={e => setFormData({...formData, phone: typedPhone(e.target.value)})} placeholder="e.g., +91 98765 43210" />
              </div>

              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '16px', background: 'var(--bg-input)', borderRadius: '8px', marginTop: '4px'
              }}>
                <div>
                  <div id="location-active-label" style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)' }}>Active Status</div>
                  <div id="location-active-hint" style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>Inactive locations hide from active inventory.</div>
                </div>
                {/* A switch with a name: the checkbox is invisible, so without these a screen reader
                    announced an unlabelled checkbox and a keyboard user could not see it had focus. */}
                <label className="loc-switch" style={{ position: 'relative', display: 'inline-block', width: '44px', height: '24px' }}>
                  <input type="checkbox" role="switch" aria-checked={formData.active}
                    aria-labelledby="location-active-label" aria-describedby="location-active-hint"
                    checked={formData.active} onChange={e => { setFormError(''); setFormData({...formData, active: e.target.checked}); }}
                    style={{ position: 'absolute', opacity: 0, width: '100%', height: '100%', margin: 0, cursor: 'pointer', zIndex: 1 }} />
                  <span style={{
                    position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: formData.active ? 'var(--accent-success)' : 'var(--border-focus)',
                    transition: '.3s', borderRadius: '24px'
                  }}>
                    <span style={{
                      position: 'absolute', content: '""', height: '18px', width: '18px',
                      left: formData.active ? '22px' : '3px', bottom: '3px',
                      backgroundColor: 'var(--bg-card)', transition: '.3s', borderRadius: '50%'
                    }} />
                  </span>
                </label>
              </div>
              <TickWarning show={!formData.active}>An inactive location stops selling at the till and online, and can't take in stock from purchase orders. A store can be switched off only once its stock is moved out and its open orders are finished.</TickWarning>

              {formError && (
                <p role="alert" style={{ margin: 0, padding: '10px 12px', borderRadius: '8px', fontSize: '13px', lineHeight: 1.5, color: 'var(--accent-danger)', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
                  {formError}
                </p>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: formError ? '4px' : '24px' }}>
                <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)} style={{ padding: '10px 20px', borderRadius: '8px' }}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={saving} style={{ padding: '10px 20px', borderRadius: '8px' }}>{saving ? 'Saving...' : editingLocation ? 'Save Changes' : 'Create Location'}</button>
              </div>
            </form>
          </div>
        </>, document.body)
      )}

      <style>{`
        .table-row-hover:hover {
          background-color: var(--bg-hover) !important;
        }
        .loc-switch input:focus-visible + span {
          outline: 2px solid var(--accent-primary, #3b82f6);
          outline-offset: 2px;
        }
      `}</style>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ isOpen: false })}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
        confirmStyle={confirmState.confirmStyle}
      />
    </div>
  );
}
