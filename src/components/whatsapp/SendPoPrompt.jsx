import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Loader2, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useDialog } from '../../hooks/useDialog';
import { useWhatsAppOverview } from '../../hooks/useWhatsApp';
import { usePermission } from '../../hooks/usePermission';
import { useAuth } from '../../context/AuthContext';
import PurchaseOrderPDF from '../PurchaseOrderPDF';
import { makePdf } from '../pdf/downloadPdf';
import { logoAsPng } from '../pdf/pdfLogo';
import WhatsAppIcon from './WhatsAppIcon';
import { buildWhatsAppUrl, buildPurchaseOrderMessage, toWhatsAppNumber } from '../../utils/whatsappUtils';

/**
 * "Send it to the supplier on WhatsApp?" -- asked the moment purchase orders are made (owner, 18 Dec 2026: "after
 * creating a PO, warn: can you send it on WhatsApp, then send it automatically"). One order from New Purchase Order,
 * or several at once from Reorder.
 *
 * Every case says what will happen before anything goes:
 *   - the shop's WhatsApp linked, the supplier's number usable, a store to deliver to: Send now sends each order's PDF
 *     from the shop's own number, and the order turns Sent once WhatsApp has it (the server's rule, as with email);
 *   - not linked: one order opens WhatsApp on this device with the order typed (no PDF); owners are told how to link;
 *   - a supplier with no number, or one WhatsApp cannot use: said by name, with the way to fix it, and left as a draft;
 *   - no store to deliver to: said, left as a draft;
 *   - a send that fails: said on its row; the order stays a draft with its own Send on WhatsApp button.
 * Later closes it: the orders stay drafts and can be sent from their own page.
 */
const blobToBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
  reader.onerror = () => reject(new Error('The PDF could not be read. Please try again.'));
  reader.readAsDataURL(blob);
});

export default function SendPoPrompt({ ids, onClose }) {
  const { can } = usePermission();
  const { user } = useAuth();
  const qc = useQueryClient();
  const allowed = can('purchase_order:update');
  const { data: overview, isLoading: wLoading } = useWhatsAppOverview({ enabled: allowed });
  const linked = !!(overview?.configured && overview?.account?.status === 'CONNECTED');
  const [orders, setOrders] = useState(null);
  const [state, setState] = useState({});          // id -> 'sending' | 'sent' | message
  const [busy, setBusy] = useState(false);
  const going = useRef(false);
  const dialogRef = useDialog(true, { onClose: () => !busy && onClose(), canClose: !busy, initialFocus: '[data-send-now], [data-dialog-cancel]' });

  useEffect(() => {
    let live = true;
    Promise.all(ids.map(id => api.get(`/purchase-orders/${id}`).then(r => r.data).catch(() => null)))
      .then(list => { if (live) setOrders(list.filter(Boolean)); });
    return () => { live = false; };
  }, [ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Whether each order can go, and if not, why -- in the shopkeeper's words. */
  const rows = useMemo(() => (orders ?? []).map(po => {
    const number = toWhatsAppNumber(po.supplier?.phone);
    const why = po.status !== 'DRAFT' ? 'Already sent.'
      : !po.location ? 'Choose the store it is for first, so the supplier knows where to deliver.'
      : !po.supplier?.phone ? `${po.supplier?.name ?? 'This supplier'} has no phone number saved.`
      : !number ? `${po.supplier.phone} is not a WhatsApp number. Add the country code on the supplier.`
      : null;
    return { po, number, why };
  }), [orders]);
  const ready = rows.filter(r => !r.why);

  if (!allowed) return null;

  const sendAll = async () => {
    if (going.current || !ready.length) return;
    going.current = true; setBusy(true);
    const shop = await api.get('/branding').then(r => r.data).catch(() => ({})) || {};
    const logo = await logoAsPng(shop.logoUrl).catch(() => null);
    let sent = 0;
    for (const { po } of ready) {
      setState(s => ({ ...s, [po.id]: 'sending' }));
      try {
        const blob = await makePdf(<PurchaseOrderPDF order={po} shop={shop} logo={logo} />);
        const pdfBase64 = await blobToBase64(blob);
        await api.post('/whatsapp/send', { kind: 'PURCHASE_ORDER', id: po.id, pdfBase64, fileName: `${po.poNumber}.pdf`, nonce: crypto.randomUUID() });
        sent++;
        setState(s => ({ ...s, [po.id]: 'sent' }));
      } catch (err) {
        setState(s => ({ ...s, [po.id]: err?.message || 'It could not be sent. Open the order and try again.' }));
      }
    }
    // Each order turns Sent when WhatsApp has it, a moment later; the lists catch up then.
    setTimeout(() => { qc.invalidateQueries({ queryKey: ['purchase-orders'] }); qc.invalidateQueries({ queryKey: ['whatsapp', 'message'] }); }, 4000);
    setBusy(false); going.current = false;
    if (sent) toast.success(sent === 1 ? `Sending ${ready[0].po.poNumber} to ${ready[0].po.supplier?.name} on WhatsApp.` : `Sending ${sent} orders to their suppliers on WhatsApp.`);
    if (sent === ready.length) onClose();
  };

  const single = rows.length === 1 ? rows[0] : null;
  // WhatsApp not linked but the supplier has an email: the order can go that way now instead (it then counts as sent).
  const canEmail = !linked && single && single.po.status === 'DRAFT' && !!single.po.location && /@/.test(single.po.supplier?.email ?? '');
  const emailIt = async () => {
    if (going.current) return;
    going.current = true; setBusy(true);
    try {
      await api.post(`/purchase-orders/${single.po.id}/email`);
      qc.invalidateQueries({ queryKey: ['purchase-orders'] });
      toast.success(`${single.po.poNumber} emailed to ${single.po.supplier.name}. It is now marked as sent.`);
      onClose();
    } catch (err) {
      setState(s => ({ ...s, [single.po.id]: err?.message || 'The email could not be sent. Try again from the order.' }));
    } finally { setBusy(false); going.current = false; }
  };
  const title = !orders ? 'Send it to the supplier?'
    : single ? `Send ${single.po.poNumber} to ${single.po.supplier?.name} on WhatsApp?`
    : `Send ${rows.length} purchase orders to their suppliers on WhatsApp?`;
  // Not linked: one order can still go from this device, typed (no PDF), as the order page offers.
  const typedHref = single && !single.why && !linked ? buildWhatsAppUrl(single.po.supplier.phone, buildPurchaseOrderMessage({
    poNumber: single.po.poNumber, supplierName: single.po.supplier?.name, items: single.po.items || [], total: single.po.totalAmount,
    expectedDeliveryDate: single.po.expectedDeliveryDate, senderName: user?.name,
    deliverTo: single.po.location ? { name: single.po.location.name, address: single.po.location.address, phone: single.po.location.phone } : null
  })) : null;

  return createPortal(
    <div className="spo-veil" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="spo-title" tabIndex={-1} className="spo-box"
        initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.2 }}>
        <div className="spo-head">
          <span className="spo-icon"><WhatsAppIcon size={22} /></span>
          <h2 id="spo-title">{title}</h2>
          <button type="button" className="btn-icon" aria-label="Close" disabled={busy} onClick={onClose}><X size={20} /></button>
        </div>
        <div className="spo-body">
          {!orders || wLoading ? <p className="spo-note"><Loader2 size={14} className="animate-spin" /> Getting the order ready…</p> : (
            <>
              <p className="spo-note">
                {!linked ? 'Your shop\'s WhatsApp is not linked, so the PDF cannot go from here.'
                  : !ready.length ? (single ? 'It cannot go on WhatsApp yet. It is saved as a draft; add what is missing below, then send it from the order.' : 'None of these can go on WhatsApp yet. They are saved as drafts; add what is missing below, then send each from its order.')
                  : single ? 'The order goes as a PDF from your shop\'s WhatsApp. It counts as sent once WhatsApp has it.'
                  : 'Each order goes as a PDF from your shop\'s WhatsApp to its own supplier, and counts as sent once WhatsApp has it.'}
              </p>
              <ul className="spo-list">
                {rows.map(({ po, number, why }) => {
                  const st = state[po.id];
                  return (
                    <li key={po.id} data-po={po.poNumber}>
                      <span className="spo-who"><b>{po.supplier?.name}</b><small>{po.poNumber}{number ? ` · ••••${number.slice(-4)}` : ''}</small></span>
                      <span className={`spo-st${why || (st && st !== 'sending' && st !== 'sent') ? ' bad' : st === 'sent' ? ' good' : ''}`}>
                        {st === 'sending' ? <><Loader2 size={13} className="animate-spin" /> Sending…</>
                          : st === 'sent' ? <><CheckCircle2 size={13} /> Sending on WhatsApp</>
                          : st ? <><AlertTriangle size={13} /> {st}</>
                          : why ? <><AlertTriangle size={13} /> {why}{(!po.supplier?.phone || !number) && po.status === 'DRAFT' && po.location && po.supplier?.id ? <> <Link to={`/inventory/suppliers/${po.supplier.id}`} onClick={onClose}>Open the supplier</Link></> : null}</>
                          : linked ? 'Ready to send' : 'Not linked'}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {!linked && overview?.canManage && overview?.configured ? (
                <p className="spo-note"><Link to="/settings?section=WHATSAPP" onClick={onClose}>Link your shop's WhatsApp</Link> once, and orders go straight to suppliers from here.</p>
              ) : null}
              {rows.some(r => r.why) && linked && ready.length ? <p className="spo-note">The others stay as drafts until that is fixed.</p> : null}
            </>
          )}
        </div>
        <div className="spo-foot">
          <button type="button" className="btn-secondary" data-dialog-cancel disabled={busy} onClick={onClose}>Later</button>
          {canEmail ? (
            <button type="button" className="btn-secondary" disabled={busy} onClick={emailIt} title={`Sends it to ${single.po.supplier.email}`}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : null} Email it
            </button>
          ) : null}
          {linked ? (
            <button type="button" className="btn-primary" data-send-now disabled={busy || !ready.length} onClick={sendAll}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <WhatsAppIcon size={16} />}
              {busy ? 'Sending…' : ready.length > 1 ? `Send ${ready.length} now` : 'Send now'}
            </button>
          ) : typedHref ? (
            <a className="btn-primary" data-send-now href={typedHref} target="_blank" rel="noopener noreferrer" onClick={onClose}>
              <WhatsAppIcon size={16} /> Open WhatsApp
            </a>
          ) : null}
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
