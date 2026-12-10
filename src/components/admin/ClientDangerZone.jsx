import React, { useState } from 'react';
import { AlertTriangle, Ban, Trash2, Loader2, RotateCcw } from 'lucide-react';
import {
  useSetClientSuspended, useClientDeletionPreview, useDeleteClient
} from '../../hooks/admin/useAdminConsole';
import BottomSheet from '../common/BottomSheet';

/**
 * Suspending and erasing a client.
 *
 * Modelled on GitHub's danger zone, and for the reason GitHub built it that way: destructive
 * actions should look different from everything around them, sit apart from the ordinary
 * controls, and be impossible to trigger with a single misplaced click.
 *
 * Two actions, ordered on purpose. Suspend is first and presented as the normal one, because
 * almost every real reason to cut a client off -- unpaid invoice, a dispute, suspected misuse
 * -- is temporary. Deleting to solve a billing problem destroys a shop's records forever.
 */

const DAY = 24 * 60 * 60 * 1000;
/** "today", "yesterday", "5 days ago"; null when it never happened. */
function since(date) {
  if (!date) return null;
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / DAY);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}
const count = (n, one, many = `${one}s`) => (n > 0 ? `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}` : null);

/**
 * The warning before a shop is erased (made clear on 10 Dec 2026, owner: "warn before deleting").
 *
 * It names the SHOP, says if somebody is still working there, what goes (only what there is), and what else is switched
 * off. "Suspend instead" is offered every time: it can be undone, and is the right answer to nearly every reason for being
 * here. The id must be typed: a tick or an "are you sure" is pressed without reading, and the mistake worth stopping is
 * erasing the WRONG shop.
 */
function DeleteDialog({ clientId, preview, failed, suspended, busy, onCancel, onSuspend, onConfirm }) {
  const [typed, setTyped] = useState('');
  const ready = typed.trim() === clientId && !!preview && !busy;
  const name = preview?.shopName || clientId;
  const sold = since(preview?.lastOrderAt), seen = since(preview?.lastSeenAt);
  const inUse = [preview?.lastOrderAt, preview?.lastSeenAt].some(d => d && Date.now() - new Date(d).getTime() < 30 * DAY);
  const goes = preview ? [
    count(preview.products, 'product'), count(preview.orders, 'order'), count(preview.payments, 'payment'), count(preview.users, 'staff login'),
    count(preview.locations, 'store'), count(preview.suppliers, 'supplier'), count(preview.purchaseOrders, 'purchase order'), count(preview.offers, 'offer'),
    count(preview.shopifyOrdersWaiting, 'Shopify order waiting', 'Shopify orders waiting')
  ].filter(Boolean) : [];
  const also = preview ? [
    preview.alsoSwitchedOff?.length > 0 && `${preview.alsoSwitchedOff.join(' and ')} ${preview.alsoSwitchedOff.length === 1 ? 'is' : 'are'} switched off for this shop. What they hold is kept there.`,
    preview.shopIsLive && 'Their online shop closes at once, and its links stop working.',
    preview.boutiqueAccount && `The boutique ${preview.boutiqueAccount} is disconnected. Its fabrics, materials and held cloth here are deleted too.`
  ].filter(Boolean) : [];

  return (
    <BottomSheet title={`Delete ${name}?`} onClose={busy ? () => {} : onCancel} foot={<>
      <button type="button" className="btn-danger" disabled={!ready} onClick={() => onConfirm(typed.trim())}>{busy ? <><Loader2 size={17} className="animate-spin" /> Deleting. Keep this open</> : 'Delete for ever'}</button>
      {!suspended && <button type="button" className="btn-secondary" disabled={busy} onClick={onSuspend}>Suspend instead</button>}
    </>}>
      {failed ? <p>The shop could not be read just now, so it cannot be deleted. Close this and try again.</p> : !preview ? <p className="del-wait"><Loader2 size={16} className="animate-spin" /> Looking at what is there</p> : (
        <div className="del">
          {inUse && <p className="del-live" data-testid="delete-in-use"><AlertTriangle size={20} aria-hidden="true" /><span><b>This shop is in use.</b> {[sold && `Last order ${sold}`, seen && `${sold ? 'last' : 'Last'} signed in ${seen}`].filter(Boolean).join(', ')}.</span></p>}
          <p><b>This cannot be undone.</b> {goes.length ? 'All of this is erased:' : 'The shop has nothing in it yet.'}</p>
          {goes.length > 0 && <ul className="del-goes">{goes.map(g => <li key={g}>{g}</li>)}</ul>}
          {also.map(a => <p key={a} {...(a.startsWith('The boutique') ? { 'data-testid': 'delete-boutique-note' } : {})}>{a}</p>)}
          {!suspended && <p>To stop them signing in and keep everything, suspend the shop instead.</p>}
          <label><span>Type <b>{clientId}</b> to delete it</span>
            <input className="input-field" value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={busy} />
          </label>
        </div>
      )}
    </BottomSheet>
  );
}

export default function ClientDangerZone({ clientId, suspended }) {
  const suspend = useSetClientSuspended();
  const remove = useDeleteClient();

  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { data: preview, isError: previewFailed, isFetching } = useClientDeletionPreview(clientId, confirmDelete);

  const doDelete = async (confirmation) => {
    await remove.mutateAsync({ clientId, confirmation });
    setConfirmDelete(false);
    // Nothing left to show on this page -- the tenant it describes no longer exists.
    window.location.href = '/platformconsole/clients';
  };

  const box = {
    border: '1px solid var(--accent-danger, #ef4444)', borderRadius: '16px',
    marginTop: '32px', overflow: 'hidden'
  };
  const rowStyle = {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px',
    padding: '18px 20px', flexWrap: 'wrap'
  };

  return (
    <div style={box}>
      <div style={{ padding: '14px 20px', background: 'rgba(239,68,68,0.08)', borderBottom: '1px solid var(--accent-danger,#ef4444)' }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', color: 'var(--accent-danger,#ef4444)' }}>
          <AlertTriangle size={17} /> Danger zone
        </strong>
      </div>

      {/* Suspend first, and deliberately: it is the reversible answer to nearly every reason
          someone arrives at this box. */}
      <div style={{ ...rowStyle, borderBottom: '1px solid var(--border-light)' }}>
        <div style={{ minWidth: '260px', flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '4px' }}>
            {suspended ? 'Reinstate this client' : 'Suspend this client'}
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {suspended
              ? 'Their team will be able to sign in again. Storefronts stay paused until the shop turns them back on themselves.'
              : 'Nobody in the workspace can sign in, and connected storefronts stop receiving updates. Nothing is deleted, and it can be undone at any time.'}
          </p>
        </div>

        {suspended ? (
          <button className="btn-secondary" disabled={suspend.isPending}
            onClick={() => suspend.mutate({ clientId, suspended: false })}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '40px' }}>
            {suspend.isPending ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
            {suspend.isPending ? 'Reinstating…' : 'Reinstate'}
          </button>
        ) : confirmSuspend ? (
          // A second, deliberate click. Reversible, so it does not need typed confirmation --
          // but it does log every staff member out, which should not happen by brushing past.
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              onClick={() => { suspend.mutate({ clientId, suspended: true }); setConfirmSuspend(false); }}
              disabled={suspend.isPending}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '40px', padding: '0 16px', borderRadius: '8px', border: 'none', fontWeight: 600, background: 'var(--accent-warning,#f59e0b)', color: '#fff', cursor: 'pointer' }}>
              {suspend.isPending ? <Loader2 size={15} className="animate-spin" /> : <Ban size={15} />}
              {suspend.isPending ? 'Suspending…' : 'Yes, suspend them'}
            </button>
            <button className="btn-secondary" onClick={() => setConfirmSuspend(false)} style={{ minHeight: '40px' }}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn-secondary" onClick={() => setConfirmSuspend(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '40px', color: 'var(--accent-warning,#f59e0b)' }}>
            <Ban size={15} /> Suspend
          </button>
        )}
      </div>

      <div style={rowStyle}>
        <div style={{ minWidth: '260px', flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '4px' }}>Delete this client</div>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Erases the workspace and every record in it — products, stock, orders, staff and
            history. This cannot be undone.
          </p>
        </div>
        <button onClick={() => setConfirmDelete(true)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '40px', padding: '0 16px', borderRadius: '8px', fontWeight: 600, cursor: 'pointer', background: 'transparent', border: '1px solid var(--accent-danger,#ef4444)', color: 'var(--accent-danger,#ef4444)' }}>
          <Trash2 size={15} /> Delete this client
        </button>
      </div>

      {confirmDelete && (
        <DeleteDialog
          clientId={clientId}
          // Never yesterday's numbers: an answer still being read again is not shown.
          preview={isFetching ? null : preview}
          failed={previewFailed && !isFetching}
          suspended={suspended}
          onSuspend={() => { setConfirmDelete(false); suspend.mutate({ clientId, suspended: true }); }}
          busy={remove.isPending}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={doDelete}
        />
      )}
    </div>
  );
}
