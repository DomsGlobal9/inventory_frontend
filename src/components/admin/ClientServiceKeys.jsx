import React, { useState } from 'react';
import { firstMissingField, missingFieldMessage } from '../../lib/formGuard';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import ConfirmModal from '../ConfirmModal';
import { Tag, Waiting, dayName } from './ConsoleKit';
import {
  useClientServiceKeys, useSetClientServiceKey, useRevokeClientServiceKey,
  useClientTryOnUsage, useSetClientTryOnLimit
} from '../../hooks/admin/useAdminConsole';
import CatalogUsageTiles, { formatRupees } from '../tryon/CatalogUsageTiles';

/**
 * A client's keys for platform services, on their console page.
 *
 * The flow this screen exists for: generate the key in the gateway, paste it here, and this
 * shop's try-on calls start arriving at the gateway under their own identity instead of the
 * platform's shared one.
 *
 * The key is checked against the gateway before it is saved, so a paste that dropped a
 * character is refused here -- with the reason -- rather than discovered later by a merchant
 * pressing Generate and meeting a 401.
 */

const SERVICE_LABELS = {
  CATALOG_TRYON: 'Model photos',
  SHOPPER_TRYON: 'Customer try-on'
};

/** What each service does, so an admin pasting a key knows which one they are pasting into. */
const SERVICE_BLURBS = {
  CATALOG_TRYON: 'The shop turns one photo of a garment into photos on a model.',
  SHOPPER_TRYON: 'Customers scan the code on a tag and see themselves wearing it.'
};

/** A generation and a try-on are counted the same way and are not the same thing. */
const SERVICE_UNITS = {
  CATALOG_TRYON: 'photo sets',
  SHOPPER_TRYON: 'try-ons'
};

/**
 * This client's usage, and the allowance an admin can set.
 *
 * Sits above the key rather than below it because it is the question actually being asked when
 * someone opens this page -- "how much are they using" comes up far more often than "what is
 * their key".
 *
 * A blank field means unlimited, and zero means zero. Those are opposite intentions and the
 * input keeps them apart rather than treating an empty box as a number.
 */
/** "2026-10" -> "October 2026". */
function monthLabel(month) {
  const [y, m] = String(month || '').split('-').map(Number);
  if (!y || !m) return month || '';
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

/**
 * What this month has cost at ScaleEzy's prices, read server-side from the Gateway with the
 * shop's OWN key. Every state is one plain sentence; a Gateway that cannot answer is never an
 * error on this screen.
 */
function ChargesLine({ charges }) {
  if (!charges) return null;
  let text;
  if (charges.state === 'ON') {
    text = (
      <>
        This month at ScaleEzy's prices: <strong>{formatRupees(charges.totalPaise)}</strong>
        {charges.gstPaise !== null ? ` (incl. GST ${formatRupees(charges.gstPaise)})` : ' (no GST)'}
      </>
    );
  } else if (charges.state === 'SHARED_KEY') {
    text = "Uses ScaleEzy's shared key: give this shop its own key to see its charges.";
  } else if (charges.state === 'NO_KEY') {
    text = 'No catalog key for this shop yet, so there are no charges to show.';
  } else {
    text = 'Prices show here once billing is switched on.';
  }
  return (
    <p data-testid="usage-charges">{text}</p>
  );
}

function UsageAndLimit({ clientId, service }) {
  const { data, isLoading } = useClientTryOnUsage(clientId, service);
  const setLimit = useSetClientTryOnLimit();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');

  if (isLoading || !data?.summary) return null;
  const u = data.summary;
  const unit = SERVICE_UNITS[service] ?? 'generations';

  const save = async (e) => {
    e.preventDefault();
    // The browser no longer draws this warning (the form carries noValidate) -- see
    // lib/formGuard. Same `required` fields, same rule, said in the app's own voice.
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    await setLimit.mutateAsync({
      clientId,
      service,
      monthlyLimit: value.trim() === '' ? null : Number(value.trim())
    });
    setEditing(false);
  };

  const catalog = service === 'CATALOG_TRYON';
  const limited = u.monthlyLimit !== null;
  const fraction = limited && u.monthlyLimit > 0 ? Math.min(u.generations / u.monthlyLimit, 1) : (limited ? 1 : 0);

  return (
    <div data-testid={`usage-${service}`}>
      <div className="cx-line" style={{ padding: 0 }}>
        <div>
          <b>{u.generations}{limited ? ` of ${u.monthlyLimit}` : ''} {unit}</b> in {monthLabel(u.month)}
          <span className="cx-s cx-wrap">{u.viewsGenerated} {u.viewsGenerated === 1 ? 'photo' : 'photos'} made{u.cancelled > 0 ? `, ${u.cancelled} cancelled` : ''}
            {u.failed > 0 && <>, <Link className="cx-link" to={`/platformconsole/errors?tab=tryon&shop=${encodeURIComponent(clientId)}&service=${service}&days=30`}>{u.failed} failed, see why</Link></>}</span>
        </div>
        {!editing && <button type="button" className="btn-secondary" onClick={() => { setEditing(true); setValue(limited ? String(u.monthlyLimit) : ''); }}>{limited ? 'Change limit' : 'Set a limit'}</button>}
      </div>
      {limited && <div className="cx-meter" aria-hidden="true"><i className={u.overLimit ? 'full' : u.approachingLimit ? 'near' : ''} style={{ width: `${fraction * 100}%` }} /></div>}
      {/* Since 10 Dec 2026 the allowance counts what the Gateway bills: the runs that finished. */}
      {limited && catalog && <p data-testid="usage-allowance">{u.generations} of {u.monthlyLimit} used. Failed tries are not counted.</p>}
      {u.switchedOff && <p style={{ color: 'var(--cx-red)' }}>Switched off, so nothing is made. The limit is kept.</p>}
      {u.overLimit && !u.switchedOff && <p style={{ color: 'var(--cx-red)' }}>Over the limit, so their {unit} are refused.</p>}
      {!limited && !editing && <p>No limit: they can make as many as they like.</p>}
      {catalog && <div style={{ marginTop: 12 }}><CatalogUsageTiles usage={u} /></div>}
      {catalog && u.productPhotos > 0 && <p>Product photos only: {u.productPhotos}, not counted.</p>}
      {catalog && data.charges && <ChargesLine charges={data.charges} />}
      {editing && (
        <form onSubmit={save} noValidate>
          <label className="cx-field" style={{ marginTop: 14 }}>Limit a month
            <input className="input-field" type="text" inputMode="numeric" autoFocus value={value} onChange={e => { if (/^[0-9]{0,6}$/.test(e.target.value)) setValue(e.target.value); }} />
            <small>Leave it empty for no limit.</small>
          </label>
          <div className="cx-btns">
            <button type="submit" className="btn-primary" disabled={setLimit.isPending}>{setLimit.isPending && <Loader2 size={16} className="animate-spin" />} Save</button>
            <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function ClientServiceKeys({ clientId }) {
  const { data: services = [], isLoading } = useClientServiceKeys(clientId);
  const save = useSetClientServiceKey();
  const revoke = useRevokeClientServiceKey();

  const [editing, setEditing] = useState(null);
  const [key, setKey] = useState('');
  const [removing, setRemoving] = useState(null);

  const submit = async (e, service) => {
    e.preventDefault();
    if (!key.trim()) return;
    await save.mutateAsync({ clientId, service, key: key.trim() });
    setKey('');
    setEditing(null);
  };

  if (isLoading) return <Waiting rows={4} />;
  return (
    <div className="cx-stack">
      {services.map(svc => (
        <section key={svc.service} className="cx-box cx-svc">
          <div>
            <div className="cx-line" style={{ padding: 0 }}>
              <h2>{SERVICE_LABELS[svc.service] ?? svc.service}</h2>
              <Tag tone={svc.configured ? 'ok' : svc.usingSharedFallback ? 'amb' : ''}>{svc.configured ? 'Own key' : svc.usingSharedFallback ? 'Shared key' : 'No key'}</Tag>
            </div>
            <p>{SERVICE_BLURBS[svc.service]}</p>
          </div>
          <UsageAndLimit clientId={clientId} service={svc.service} />
          {/* The first letters of the key are all the server ever returns. */}
          <p style={{ margin: 0 }}>{svc.configured
            ? <>Key <code>{svc.keyPrefix}••••</code>, added by {svc.addedByAdmin}{svc.addedAt ? ` on ${dayName(svc.addedAt)}` : ''}. {svc.lastUsedAt ? `Last used: ${dayName(svc.lastUsedAt)}.` : 'Not used yet.'}</>
            : svc.usingSharedFallback ? 'It works on the shared key. Their use is counted with everyone else on it.' : 'No key for this shop, and no shared key either.'}</p>
          {editing === svc.service ? (
            <form onSubmit={e => submit(e, svc.service)}>
              <label className="cx-field">Key from the gateway
                <input className="input-field" value={key} onChange={e => setKey(e.target.value)} autoFocus autoComplete="off" spellCheck={false} style={{ fontFamily: 'ui-monospace, Consolas, monospace' }} />
                <small>It is tried before it is saved, so a wrong key is refused here.</small>
              </label>
              <div className="cx-btns">
                <button type="submit" className="btn-primary" disabled={!key.trim() || save.isPending}>{save.isPending && <Loader2 size={16} className="animate-spin" />}{save.isPending ? 'Trying the key…' : 'Save key'}</button>
                <button type="button" className="btn-secondary" onClick={() => { setEditing(null); setKey(''); }}>Cancel</button>
              </div>
            </form>
          ) : (
            <div className="cx-btns" style={{ margin: 0 }}>
              <button type="button" className="btn-secondary" onClick={() => { setEditing(svc.service); setKey(''); }}>{svc.configured ? 'Replace key' : 'Add key'}</button>
              {svc.configured && <button type="button" className="btn-danger" disabled={revoke.isPending} onClick={() => setRemoving(svc.service)}>Remove key</button>}
            </div>
          )}
        </section>
      ))}
      <ConfirmModal isOpen={!!removing} onClose={() => setRemoving(null)} title="Remove this key?" confirmText="Remove key" confirmStyle="danger"
        message={`${SERVICE_LABELS[removing] ?? 'This service'} goes back to the shared key if there is one, and stops for this shop if there is not.`}
        onConfirm={() => revoke.mutateAsync({ clientId, service: removing })} />
    </div>
  );
}
