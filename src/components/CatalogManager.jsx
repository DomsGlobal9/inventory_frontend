import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Edit2, Trash2, Check, X, Loader2, Save, RotateCcw, Lock, ChevronDown, Search } from 'lucide-react';
import { useCatalogItems, useAddCatalogItem, useUpdateCatalogItem, useDeleteCatalogItem } from '../hooks/useCatalogSettings';
import ConfirmModal from './ConfirmModal';
import ColourField, { shadesOf } from './common/ColourField';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../hooks/useDialog';
import { useFabrics } from '../hooks/useFabrics';

export default function CatalogManager({ type }) {
  const { data: response, isLoading } = useCatalogItems();
  // Kind types (16 Dec 2026) are kept per kind (the row's category): a Border's sorts, a Dori's sorts...
  const { data: fabrics } = useFabrics();
  const kindName = (k) => fabrics?.kinds?.find(x => x.key === k)?.label || String(k || '').replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase());
  const categoryChoices = type === 'DRESS_TYPE'
    ? [{ val: 'WOMEN', label: 'Women' }, { val: 'MEN', label: 'Men' }, { val: 'KIDS', label: 'Kids' }]
    : type === 'KIND_TYPE' ? (fabrics?.kinds ?? []).filter(k => k.key !== 'OTHER').map(k => ({ val: k.key, label: k.label })) : null;
  // Every write route on this screen is guarded by `admin:catalog` server-side. Roles
  // without it (SALES, WAREHOUSE) were still shown Add New, and every chip was a live
  // edit button opening a modal whose Save/Disable/Delete could only ever 403 -- so the
  // catalog looked editable to people who can only read it.
  const { hasPermission } = useAuth();
  const canManageCatalog = hasPermission('admin:catalog');
  const addMutation = useAddCatalogItem();
  const updateMutation = useUpdateCatalogItem();
  const deleteMutation = useDeleteCatalogItem();

  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [confirmState, setConfirmState] = useState({ isOpen: false });
  
  const [formData, setFormData] = useState({ label: '', value: '', category: '', hex: '#000000', shades: [] });
  const [searchQuery, setSearchQuery] = useState('');
  // Shown only once someone has tried to save. Marking a field red before they have finished
  // typing it is nagging, not helping.
  const [showErrors, setShowErrors] = useState(false);

  // #RGB and #RRGGBB, which is what a colour input and a hand-typed value both produce.
  const HEX_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
  const labelError = !formData.label.trim() ? 'Give it a name.' : '';
  const kindError = type === 'KIND_TYPE' && !isEditing && !formData.category ? 'Choose what it is a type of.' : '';
  // A ready-made fabric word (16 Dec 2026) is switched off, never deleted, so it can always come back.
  const readyMade = Boolean(editingItem?.metadata?.readyMade);
  const hexError = type === 'COLOR' && !HEX_PATTERN.test(formData.hex.trim())
    ? 'Use a hex colour like #FF69B4.' : '';
  // The server refuses a bad shade hex outright rather than dropping it silently, so the
  // form has to catch it here or the whole save fails on one mistyped square.
  const badShade = type === 'COLOR'
    ? formData.shades.findIndex(s => !HEX_PATTERN.test(String(s.hex || '').trim()))
    : -1;
  // Two rows of the same colour are one shade, and the server keeps one. Said here rather
  // than discovered afterwards: a new shade starts as a copy of the base colour, so adding
  // two and only recolouring one is the ordinary way to arrive at this.
  const duplicateShade = type === 'COLOR'
    ? formData.shades.findIndex((s, i) =>
        formData.shades.findIndex(o => String(o.hex || '').toLowerCase() === String(s.hex || '').toLowerCase()) !== i)
    : -1;
  const shadeError = badShade >= 0
    ? `Shade ${badShade + 1} is not a hex colour like #FF69B4.`
    : duplicateShade >= 0
      ? `Shade ${duplicateShade + 1} is the same colour as one above it. Change it or remove it.`
      : '';
  const cannotSave = Boolean(labelError || kindError || hexError || shadeError);

  const itemsList = Array.isArray(response?.data) ? response.data : (Array.isArray(response) ? response : []);
  const items = itemsList
    .filter(item => item.type === type)
    .filter(item => !searchQuery || item.label.toLowerCase().includes(searchQuery.toLowerCase()) || (item.value && item.value.toLowerCase().includes(searchQuery.toLowerCase())))
    .sort((a, b) => {
      if (a.category && b.category && a.category !== b.category) {
        return a.category.localeCompare(b.category);
      }
      if (a.sortOrder !== b.sortOrder) {
        return (a.sortOrder || 0) - (b.sortOrder || 0);
      }
      return (a.label || '').localeCompare(b.label || '');
    });

  const handleAddStart = () => {
    setIsEditing(false);
    setEditingItem(null);
    setFormData({ label: "", value: "", category: "", hex: "#000000", shades: [] });
    setShowErrors(false);
    setModalOpen(true);
  };

  const handleEditStart = (item) => {
    setIsEditing(true);
    setEditingItem(item);
    setFormData({
      label: item.label,
      value: item.value,
      category: item.category || '',
      hex: item.metadata?.hex || '#000000',
      // Carried into the form so that saving carries them back out. This form used to hold
      // only the hex and send `metadata: { hex }`, which replaced the stored metadata whole
      // -- so correcting a colour's spelling deleted all seven of its shades, with no
      // warning and no way back.
      shades: Array.isArray(item.metadata?.shades)
        ? item.metadata.shades.map(s => (typeof s === 'string' ? { hex: s, name: '' } : { hex: s?.hex || '', name: s?.name || '' }))
        : []
    });
    setModalOpen(true);
  };

  const updateShade = (index, patch) => setFormData(prev => ({
    ...prev,
    shades: prev.shades.map((s, i) => (i === index ? { ...s, ...patch } : s))
  }));

  const addShade = () => setFormData(prev => ({
    ...prev,
    // Seeded from the base colour rather than black: every shade of a colour starts life as
    // that colour, and a row of black squares is harder to correct than a row of near-misses.
    shades: [...prev.shades, { hex: prev.hex, name: '' }]
  }));

  // Named shades of the colour in one tap (30 Nov 2026): Light pink, Pink, Dark pink... each still editable.
  const suggestShades = () => setFormData(prev => {
    const base = prev.label.trim() || 'Colour';
    const have = new Set(prev.shades.map(s => s.name.trim().toLowerCase()));
    const add = shadesOf(prev.hex)
      .filter(sh => sh.name !== 'Medium')
      .map(sh => ({ hex: sh.hex, name: `${sh.name} ${base.toLowerCase()}`.replace(/^./, c => c.toUpperCase()) }))
      .filter(sh => !have.has(sh.name.toLowerCase()));
    return { ...prev, shades: [...prev.shades, ...add] };
  });

  const removeShade = (index) => setFormData(prev => ({
    ...prev,
    shades: prev.shades.filter((_, i) => i !== index)
  }));

  const handleCloseModal = () => {
    setModalOpen(false);
    setShowErrors(false);
    setEditingItem(null);
  };

  // A real dialog for the keyboard (15 Dec): Escape closes it, Tab stays inside, focus goes back to
  // the chip. It was a plain div, so Escape did nothing and the popup stayed over every other chip.
  // The delete confirmation opens on top and answers Escape first (useDialog keeps a stack).
  const modalTitleId = useId();
  const modalBusy = addMutation.isPending || updateMutation.isPending || deleteMutation.isPending;
  const modalRef = useDialog(modalOpen, { onClose: handleCloseModal, canClose: !modalBusy });

  const handleSave = () => {
    // This used to be a bare `return` on an empty label: the button moved, nothing happened,
    // and the screen said nothing about why. Now the reason is on the field.
    if (cannotSave) { setShowErrors(true); return; }

    const finalValue = formData.value.trim() || formData.label.toUpperCase().replace(/\s+/g, '_');

    const payload = {
      type,
      label: formData.label,
      value: finalValue,
    };

    if (type === 'DRESS_TYPE') {
      // Send the key even when empty. Guarding on truthiness meant clearing the category
      // just omitted it from the payload, so the old value was left untouched and a
      // mis-categorised dress type could never be moved back to uncategorised.
      payload.category = formData.category || null;
    }
    // A kind type belongs to its kind; it is chosen when the word is added and not moved afterwards.
    if (type === 'KIND_TYPE' && !isEditing) payload.category = formData.category;

    if (type === 'COLOR') {
      // A blank name is sent as no name, not as "". The server then chooses one -- see
      // backend lib/colorNames.ts -- and that is the only way a shade is ever nameless.
      payload.metadata = {
        hex: formData.hex,
        shades: formData.shades.map(s => (s.name.trim() ? { hex: s.hex, name: s.name.trim() } : { hex: s.hex }))
      };
    }

    if (isEditing && editingItem) {
      updateMutation.mutate({ id: editingItem.id, ...payload }, {
        onSuccess: () => {
          handleCloseModal();
        }
      });
    } else {
      addMutation.mutate(payload, {
        onSuccess: () => {
          handleCloseModal();
        }
      });
    }
  };

  const handleToggleActive = () => {
    if (!editingItem) return;
    
    if (editingItem.isActive) {
      setConfirmState({
        isOpen: true,
        title: `Disable ${editingItem.label}?`,
        // Says what happens rather than asking whether they are sure. "Are you sure" is a
        // question nobody can answer without already knowing the consequence.
        message: `It stops appearing when someone is adding a product. Products already using ${editingItem.label} keep it and are not changed. You can turn it back on at any time.`,
        confirmText: `Disable ${editingItem.label}`,
        confirmStyle: 'warning',
        onConfirm: () => updateMutation.mutateAsync({ id: editingItem.id, isActive: false })
          .then(() => {
            setConfirmState({ isOpen: false });
            handleCloseModal();
          })
      });
    } else {
      updateMutation.mutate({ id: editingItem.id, isActive: true }, {
        onSuccess: () => handleCloseModal()
      });
    }
  };

  const handleDelete = () => {
    if (!editingItem) return;
    
    setConfirmState({
      isOpen: true,
      title: `Delete ${editingItem.label}?`,
      message: `${editingItem.label} is removed from this ${getTypeName(type).toLowerCase()} list for good. Nothing is using it, so no product changes — but it cannot be brought back, and you would have to add it again from scratch.`,
      confirmText: `Delete ${editingItem.label}`,
      confirmStyle: 'danger',
      onConfirm: () => deleteMutation.mutateAsync(editingItem.id)
        .then(() => {
          setConfirmState({ isOpen: false });
          handleCloseModal();
        })
    });
  };

  const getPlaceholders = (catalogType) => {
    switch (catalogType) {
      case 'SIZE': return { label: 'e.g. Extra Small', value: 'e.g. XS' };
      case 'COLOR': return { label: 'e.g. Navy Blue', value: 'e.g. NAVY' };
      case 'DRESS_TYPE': return { label: 'e.g. Lehenga', value: 'e.g. LEHENGA' };
      case 'MATERIAL': return { label: 'e.g. Pure Silk', value: 'e.g. PURE_SILK' };
      case 'DESIGN_TYPE': return { label: 'e.g. Zari Work', value: 'e.g. ZARI' };
      case 'OCCASION': return { label: 'e.g. Sangeet', value: 'e.g. SANGEET' };
      case 'WEAVE': return { label: 'e.g. Bomkai', value: 'e.g. BOMKAI' };
      case 'PATTERN': return { label: 'e.g. Peacock', value: 'e.g. PEACOCK' };
      case 'BORDER': return { label: 'e.g. Korvai border', value: 'e.g. KORVAI_BORDER' };
      case 'BLOUSE': return { label: 'e.g. Readymade blouse', value: 'e.g. READYMADE_BLOUSE' };
      case 'CATEGORY': return { label: 'e.g. Teens', value: 'e.g. TEENS' };
      case 'PRODUCT_TYPE': return { label: 'e.g. Custom Made', value: 'e.g. CUSTOM' };
      case 'KIND_TYPE': return { label: 'e.g. Kuthu border', value: 'e.g. KUTHU' };
      case 'WEAVING': return { label: 'e.g. Double ikat', value: 'e.g. DOUBLE_IKAT' };
      case 'BORDER_WIDTH': return { label: 'e.g. Extra broad', value: 'e.g. EXTRA_BROAD' };
      case 'PALLU': return { label: 'e.g. Peacock pallu', value: 'e.g. PEACOCK_PALLU' };
      case 'ZARI': return { label: 'e.g. Gold-dipped', value: 'e.g. GOLD_DIPPED' };
      case 'ZARI_COLOUR': return { label: 'e.g. Rose gold', value: 'e.g. ROSE_GOLD' };
      default: return { label: 'Label', value: 'Value' };
    }
  };
  const placeholders = getPlaceholders(type);

  const getTypeName = (catalogType) => {
    switch (catalogType) {
      case 'SIZE': return 'Size';
      case 'COLOR': return 'Color';
      case 'DRESS_TYPE': return 'Dress Type';
      case 'MATERIAL': return 'Fabric';
      case 'DESIGN_TYPE': return 'Craft / work';
      case 'OCCASION': return 'Occasion';
      case 'WEAVE': return 'Saree type';
      case 'PATTERN': return 'Pattern';
      case 'BORDER': return 'Border';
      case 'BLOUSE': return 'Blouse option';
      case 'CATEGORY': return 'Category';
      case 'PRODUCT_TYPE': return 'Product Type';
      case 'KIND_TYPE': return 'Type';
      case 'WEAVING': return 'Weaving';
      case 'BORDER_WIDTH': return 'Border width';
      case 'PALLU': return 'Pallu';
      case 'ZARI': return 'Zari';
      case 'ZARI_COLOUR': return 'Zari colour';
      default: return 'Item';
    }
  };

  if (isLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}><Loader2 className="animate-spin text-gray-400" /></div>;
  }

  const renderChip = (item) => (
    <button
      key={item.id}
      onClick={canManageCatalog ? () => handleEditStart(item) : undefined}
      disabled={!canManageCatalog}
      title={canManageCatalog ? undefined : 'You do not have permission to edit the catalog'}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        padding: '6px 12px',
        background: item.isActive ? 'var(--bg-input)' : 'transparent',
        border: `1px solid ${item.isActive ? 'var(--border-light)' : 'rgba(255,255,255,0.1)'}`,
        borderRadius: '24px',
        color: item.isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
        fontSize: '14px',
        cursor: 'pointer',
        opacity: item.isActive ? 1 : 0.5,
        textDecoration: item.isActive ? 'none' : 'line-through',
        transition: 'all 0.2s',
      }}
      className="catalog-chip hover:border-[var(--primary-color)]"
    >
      {type === 'COLOR' && item.metadata?.hex && (
        <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: item.metadata.hex, border: '1px solid rgba(0,0,0,0.1)' }} />
      )}
      {item.label}
      {/* How many shades this colour offers, so a colour the shop added itself does not look
          identical to a seeded one that has seven. */}
      {type === 'COLOR' && item.metadata?.shades?.length > 0 && (
        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>+{item.metadata.shades.length}</span>
      )}
      {item.isSystem && <Lock size={12} style={{ color: 'var(--text-secondary)', marginLeft: '4px' }} />}
    </button>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '200px', maxWidth: '400px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
          <input 
            type="text" 
            placeholder={`Search ${getTypeName(type).toLowerCase()}s...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ 
              width: '100%', padding: '10px 12px 10px 36px', 
              border: '1px solid var(--border-light)', borderRadius: '8px', 
              background: 'var(--bg-input)', color: 'var(--text-primary)',
              fontSize: '14px'
            }}
          />
        </div>
        {canManageCatalog && <button 
          onClick={handleAddStart}
          style={{ 
            display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 20px', 
            // --bg-card, not '#fff': the background is --primary-color, which is an alias
            // for --text-primary and therefore white in dark mode. See Settings.jsx.
            background: 'var(--primary-color)', color: 'var(--bg-card)', border: 'none', borderRadius: '8px',
            fontSize: '14px', cursor: 'pointer', fontWeight: 500, flexShrink: 0
          }}>
          <Plus size={16} /> Add New
        </button>}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-start' }}>
        {(type === 'KIND_TYPE' || (type === 'WEAVE' && items.some(i => i.metadata?.group))) ? (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {[...new Set(items.map(i => (type === 'KIND_TYPE' ? i.category : i.metadata?.group) || ''))].sort((x, y) => (!x) - (!y) || (type === 'KIND_TYPE' ? kindName(x).localeCompare(kindName(y)) : x.localeCompare(y))).map(g => {
              const these = items.filter(i => ((type === 'KIND_TYPE' ? i.category : i.metadata?.group) || '') === g);
              return (
                <div key={g || 'NONE'} data-catalog-group={g || 'none'} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h4 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', margin: 0 }}>
                    {type === 'KIND_TYPE' ? kindName(g) : (g || 'Others')}
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>{these.map(renderChip)}</div>
                </div>
              );
            })}
          </div>
        ) : type === 'DRESS_TYPE' ? (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {['WOMEN', 'MEN', 'KIDS', null].map(category => {
              const catItems = items.filter(i => (i.category || null) === category);
              if (catItems.length === 0) return null;
              
              return (
                <div key={category || 'UNTAGGED'} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h4 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {category || 'Uncategorized'}
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                    {catItems.map(renderChip)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {items.map(renderChip)}
          </div>
        )}
      </div>

      {modalOpen && (
        createPortal(<div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
          // Centred, but allowed to scroll when the content is taller than the screen.
          // A flex-centred child that overflows is clipped at BOTH ends, so adding the shade
          // editor put Save off the bottom of the window with no way to reach it. overflowY
          // on the overlay and a height cap on the panel are what the other modals use.
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
          overflowY: 'auto', padding: '16px'
        }}>
          <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={modalTitleId} tabIndex={-1} style={{
            background: 'var(--bg-card)', width: '100%', maxWidth: '400px',
            maxHeight: 'calc(100vh - 32px)', overflowY: 'auto',
            borderRadius: '16px', border: '1px solid var(--border-light)',
            boxShadow: 'var(--shadow-modal)', padding: '24px',
            display: 'flex', flexDirection: 'column', gap: '20px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 id={modalTitleId} style={{ fontSize: '20px', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
                {isEditing ? `Edit ${editingItem?.label}` : `Add ${getTypeName(type)}`}
              </h3>
              <button onClick={handleCloseModal} aria-label="Close" style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '13px', marginBottom: '6px', color: 'var(--text-secondary)' }}>Label</label>
                <input 
                  autoFocus
                  type="text" 
                  value={formData.label} 
                  onChange={e => setFormData({...formData, label: e.target.value})} 
                  placeholder={placeholders.label}
                  style={{ width: '100%', padding: '12px 14px', border: `2px solid ${showErrors && labelError ? 'rgb(220, 38, 38)' : 'var(--text-primary)'}`, borderRadius: '8px', background: 'var(--bg-card)', color: 'var(--text-primary)', fontSize: '15px', fontWeight: 500, outline: 'none' }}
                />
                {showErrors && labelError && (
                  <p style={{ margin: '6px 0 0', fontSize: '12.5px', color: 'rgb(220, 38, 38)' }}>{labelError}</p>
                )}
              </div>

              {!isEditing && (
                <div>
                  <label style={{ display: 'block', fontSize: '13px', marginBottom: '6px', color: 'var(--text-secondary)' }}>Value/Code (Optional)</label>
                  <input 
                    type="text" 
                    value={formData.value} 
                    onChange={e => setFormData({...formData, value: e.target.value})} 
                    placeholder={placeholders.value + " (Auto-generates)"}
                    style={{ width: '100%', padding: '12px 14px', border: '1px solid var(--border-light)', borderRadius: '8px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  />
                </div>
              )}

              {type === 'COLOR' && (
                <div>
                  <label style={{ display: 'block', fontSize: '13px', marginBottom: '6px', color: 'var(--text-secondary)' }}>Hex Color</label>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <ColourField
                      // The swatch cannot represent a half-typed value like "#FF6", so it keeps
                      // showing the last good colour while the text is being edited.
                      value={hexError ? (editingItem?.metadata?.hex || '#000000') : formData.hex}
                      onChange={hex => setFormData(f => ({ ...f, hex }))}
                      label="Pick a colour"
                      size={48}
                    />
                    <input
                      type="text"
                      value={formData.hex}
                      onChange={e => setFormData({...formData, hex: e.target.value})}
                      spellCheck={false}
                      style={{ flex: 1, padding: '12px 14px', border: `2px solid ${showErrors && hexError ? 'rgb(220, 38, 38)' : 'var(--text-primary)'}`, borderRadius: '8px', background: 'var(--bg-card)', color: 'var(--text-primary)', fontSize: '15px', fontWeight: 500, outline: 'none', fontFamily: 'ui-monospace, Menlo, monospace' }}
                    />
                  </div>
                  {showErrors && hexError && (
                    <p style={{ margin: '6px 0 0', fontSize: '12.5px', color: 'rgb(220, 38, 38)' }}>{hexError}</p>
                  )}
                </div>
              )}

              {/*
                The shades of this colour, and what each one is called.

                A shade's name is not decoration. It is written onto the variant, printed on
                the purchase order the supplier reads, and shortened into the SKU -- so until
                shades had names, seven different blues all reached the supplier as "Blue
                Shade" and the SKUs collided. A colour a shop adds itself starts with none,
                which is why this is here and not only in the seeded palette.
              */}
              {type === 'COLOR' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '8px', flexWrap: 'wrap' }}>
                    <label style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                      Shades {formData.shades.length > 0 && `(${formData.shades.length})`}
                    </label>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={addShade}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'transparent', border: '1px solid var(--border-light)', color: 'var(--text-primary)', padding: '6px 12px', borderRadius: '8px', fontSize: '13px', cursor: 'pointer', minHeight: '36px' }}
                    >
                      <Plus size={14} /> Add shade
                    </button>
                    <button
                      type="button"
                      onClick={suggestShades}
                      data-suggest-shades
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'transparent', border: '1px solid var(--border-light)', color: 'var(--text-primary)', padding: '6px 12px', borderRadius: '8px', fontSize: '13px', cursor: 'pointer', minHeight: '36px' }}
                    >
                      Use suggested shades
                    </button>
                    </div>
                  </div>

                  {formData.shades.length === 0 ? (
                    <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                      None yet. Shades appear under {formData.label.trim() || 'this colour'} when
                      someone is adding a product. Leave a name blank and one is chosen for you.
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '210px', overflowY: 'auto' }}>
                      {formData.shades.map((shade, index) => (
                        <div key={index} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <ColourField
                            value={HEX_PATTERN.test(String(shade.hex || '').trim()) ? shade.hex : '#000000'}
                            onChange={hex => updateShade(index, { hex })}
                            label="Pick this shade"
                            size={36}
                          />
                          <input
                            type="text"
                            value={shade.name}
                            onChange={e => updateShade(index, { name: e.target.value })}
                            placeholder="Named automatically"
                            maxLength={40}
                            style={{ flex: 1, minWidth: 0, padding: '9px 12px', border: `1px solid ${showErrors && (badShade === index || duplicateShade === index) ? 'rgb(220, 38, 38)' : 'var(--border-light)'}`, borderRadius: '8px', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '14px' }}
                          />
                          <button
                            type="button"
                            onClick={() => removeShade(index)}
                            title="Remove this shade"
                            // 36px rather than an icon-sized hit area: this sits beside a text
                            // field people tap on a phone, and a 20px target next to it is the
                            // one they hit by accident.
                            style={{ width: '36px', height: '36px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', color: 'var(--text-secondary)', borderRadius: '8px', cursor: 'pointer' }}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {showErrors && shadeError && (
                    <p style={{ margin: '6px 0 0', fontSize: '12.5px', color: 'rgb(220, 38, 38)' }}>{shadeError}</p>
                  )}

                  {isEditing && editingItem?.usageCount > 0 && (
                    <p style={{ margin: '8px 0 0', fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                      Removing a shade only takes it out of this list. Products already using it
                      keep the colour they were given.
                    </p>
                  )}
                </div>
              )}

              {categoryChoices && !(type === 'KIND_TYPE' && isEditing) && (
                <div style={{ position: 'relative' }}>
                  <label style={{ display: 'block', fontSize: '13px', marginBottom: '6px', color: 'var(--text-secondary)' }}>{type === 'KIND_TYPE' ? 'A type of' : 'Category'}</label>
                  <div 
                    onClick={() => setCategoryDropdownOpen(!categoryDropdownOpen)}
                    style={{ 
                      width: '100%', padding: '12px 14px', border: '2px solid var(--text-primary)', 
                      borderRadius: '8px', background: 'var(--bg-card)', color: 'var(--text-primary)',
                      cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      fontSize: '15px', fontWeight: 500
                    }}
                  >
                    <span>
                      {categoryChoices.find(c => c.val === formData.category)?.label || (type === 'KIND_TYPE' ? 'Choose: Border, Dori, Lace...' : 'Select Category...')}
                    </span>
                    <ChevronDown size={18} style={{ color: 'var(--text-primary)' }} />
                  </div>
                  
                  {categoryDropdownOpen && (
                    <div style={{
                      position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '4px',
                      background: 'var(--bg-card)', border: '1px solid var(--border-light)',
                      borderRadius: '8px', overflowY: 'auto', maxHeight: '260px', zIndex: 10,
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }}>
                      {(type === 'KIND_TYPE' ? categoryChoices : [{ val: '', label: 'Select Category...' }, ...categoryChoices]).map(opt => (
                        <div 
                          key={opt.val}
                          onClick={() => {
                            setFormData({...formData, category: opt.val});
                            setCategoryDropdownOpen(false);
                          }}
                          style={{
                            padding: '12px 14px', cursor: 'pointer', fontSize: '15px', fontWeight: 500,
                            background: formData.category === opt.val ? 'var(--bg-hover)' : 'transparent',
                            color: formData.category === opt.val ? 'var(--primary-color)' : 'var(--text-primary)',
                            borderBottom: opt.val === '' ? '1px solid var(--border-light)' : 'none'
                          }}
                        >
                          {opt.label}
                        </div>
                      ))}
                    </div>
                  )}
                  {showErrors && kindError && <p style={{ margin: '6px 0 0', fontSize: '12.5px', color: 'rgb(220, 38, 38)' }}>{kindError}</p>}
                </div>
              )}

              {/* Whether this is safe to delete, said on the screen.
                  It used to live in a `title` tooltip on the Delete button -- invisible until
                  you hover, and invisible altogether on a touch screen. That is the one fact
                  that decides whether the destructive button is even allowed, so a greyed-out
                  Delete with no stated reason is the worst version of it. */}
              {isEditing && (
                <div style={{
                  display: 'flex', gap: '10px', alignItems: 'flex-start',
                  padding: '12px 14px', borderRadius: '8px', fontSize: '13px', lineHeight: 1.5,
                  background: editingItem?.usageCount > 0 ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-input)',
                  color: editingItem?.usageCount > 0 ? 'var(--text-primary)' : 'var(--text-secondary)'
                }}>
                  {editingItem?.usageCount > 0 || readyMade
                    ? <Lock size={15} style={{ flexShrink: 0, marginTop: '2px', color: 'rgb(180, 120, 10)' }} />
                    : <Check size={15} style={{ flexShrink: 0, marginTop: '2px' }} />}
                  <span data-ready-made-note={readyMade || undefined}>
                    {readyMade ? (
                      <>A ready-made word, so it cannot be deleted. Rename it if you call it something else, or disable it to take it out of the lists. You can enable it again any time.</>
                    ) : editingItem?.usageCount > 0 ? (
                      <>
                        In use by <strong>{editingItem.usageCount}</strong>{' '}
                        {editingItem.usageCount === 1 ? 'product' : 'products'}.
                        {' '}Renaming it is fine and updates everywhere. It cannot be deleted —
                        disable it instead to take it out of the dropdowns while the existing
                        products keep it.
                      </>
                    ) : (
                      <>Not used by any product yet, so it is safe to delete.</>
                    )}
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginTop: '24px', paddingTop: '24px', borderTop: '1px solid var(--border-light)' }}>
              {/* Disable and Delete are deliberately quieter than Save. They are the rare
                  actions on this screen; renaming is the common one. */}
              {isEditing ? (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {(() => {
                    const turningOff = editingItem?.isActive;
                    // Scoped to what is actually running: Save uses the same mutation, so a
                    // bare isPending spun this button while the user was saving a rename.
                    const busy = updateMutation.isPending
                      && updateMutation.variables?.isActive !== undefined;
                    return (
                      <button
                        onClick={handleToggleActive}
                        disabled={updateMutation.isPending}
                        style={{ background: 'transparent', border: '1px solid var(--border-light)', color: turningOff ? 'var(--text-secondary)' : 'rgb(22, 163, 74)', padding: '10px 16px', borderRadius: '8px', cursor: updateMutation.isPending ? 'default' : 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 500 }}
                      >
                        {busy
                          ? <><Loader2 size={16} className="animate-spin" /> {turningOff ? 'Disabling…' : 'Enabling…'}</>
                          // Not an X: that glyph already closes this modal in the corner, and
                          // having it also mean "disable" made three different ways to say no.
                          : <><RotateCcw size={16} /> {turningOff ? 'Disable' : 'Enable'}</>}
                      </button>
                    );
                  })()}

                  {/* Only offered when it is actually possible. A permanently disabled button
                      is a question the screen refuses to answer; the reason is stated above
                      instead, where there is room to say what to do about it. */}
                  {!(editingItem?.usageCount > 0) && !readyMade && (
                    <button
                      onClick={handleDelete}
                      disabled={deleteMutation.isPending}
                      style={{ background: 'transparent', border: 'none', color: 'rgb(220, 38, 38)', padding: '10px 12px', borderRadius: '8px', cursor: deleteMutation.isPending ? 'default' : 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 500 }}
                    >
                      {deleteMutation.isPending
                        ? <><Loader2 size={16} className="animate-spin" /> Deleting…</>
                        : <><Trash2 size={16} /> Delete</>}
                    </button>
                  )}
                </div>
              ) : (
                <div />
              )}

              {/* marginLeft:auto, not just space-between. On a phone the row wraps, and a
                  wrapped line ignores the parent's space-between -- so Cancel and Save fell to
                  the left of the second line, reading as though they belonged with Disable.
                  The auto margin keeps them on the right whether they wrap or not. */}
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginLeft: 'auto' }}>
                <button onClick={handleCloseModal} style={{ background: 'transparent', color: 'var(--text-secondary)', border: 'none', padding: '10px 16px', borderRadius: '8px', cursor: 'pointer', fontSize: '15px', fontWeight: 600 }}>
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  // Never disabled on invalid input: a button that cannot be pressed and does
                  // not say why is the reason people think the screen is broken. Pressing it
                  // reveals what is wrong instead.
                  disabled={addMutation.isPending || updateMutation.isPending}
                  style={{ background: 'var(--text-primary)', color: 'var(--bg-card)', border: 'none', padding: '10px 24px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 600, opacity: showErrors && cannotSave ? 0.6 : 1 }}
                >
                  {/* Save and Disable share one mutation, so this asks which of the two is
                      actually in flight -- otherwise both buttons spun for either action. */}
                  {addMutation.isPending
                    || (updateMutation.isPending && updateMutation.variables?.isActive === undefined)
                    ? <><Loader2 size={18} className="animate-spin" /> Saving…</>
                    : <><Save size={18} /> Save</>}
                </button>
              </div>
            </div>
          </div>
        </div>, document.body)
      )}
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
