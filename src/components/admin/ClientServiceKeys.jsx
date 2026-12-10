import React, { useState } from 'react';
import { firstMissingField, missingFieldMessage } from '../../lib/formGuard';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { KeyRound, Loader2, Check, Plug, Unplug } from 'lucide-react';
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
  CATALOG_TRYON: 'Catalog Try-On',
  SHOPPER_TRYON: 'Try-On'
};

/** What each service does, so an admin pasting a key knows which one they are pasting into. */
const SERVICE_BLURBS = {
  CATALOG_TRYON: 'Staff turn one garment photograph into three catalogue views, inside the app.',
  SHOPPER_TRYON: 'Customers scan the QR code on a garment and see themselves wearing it.'
};

/** A generation and a try-on are counted the same way and are not the same thing. */
const SERVICE_UNITS = {
  CATALOG_TRYON: 'generations',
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
    <p data-testid="usage-charges" style={{
      margin: '12px 0 0', fontSize: '12.5px', lineHeight: 1.45,
      color: charges.state === 'ON' ? 'var(--text-primary)' : 'var(--text-secondary)'
    }}>
      {text}
    </p>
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
  const tone = u.overLimit ? 'var(--accent-danger,#ef4444)' : u.approachingLimit ? 'var(--accent-warning,#f59e0b)' : 'var(--brand-solid)';

  return (
    <div data-testid={`usage-${service}`} style={{
      background: 'var(--bg-input)', borderRadius: '10px', padding: '14px 16px', marginBottom: '16px'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: catalog ? '12px' : 0 }}>
        <div style={{ fontSize: '13px', minWidth: 0 }}>
          {catalog ? (
            <strong>This month · {monthLabel(u.month)}</strong>
          ) : (
            <>
              <strong>{u.generations}</strong>
              {u.monthlyLimit === null ? ` ${unit}` : ` of ${u.monthlyLimit}`} this month
            </>
          )}
          <span style={{ color: 'var(--text-muted)' }}>
            {' · '}{u.viewsGenerated} views
            {u.failed > 0 && <>{' · '}<Link to={`/platformconsole/errors?tab=tryon&shop=${encodeURIComponent(clientId)}&service=${service}&days=30`} style={{ color: 'var(--accent-danger)' }}>{u.failed} failed — see why</Link></>}
            {!catalog && u.cancelled > 0 ? ` · ${u.cancelled} cancelled` : ''}
          </span>
        </div>

        {!editing && (
          <button className="btn-secondary" style={{ fontSize: '12.5px', minHeight: '34px', padding: '0 12px' }}
            onClick={() => { setEditing(true); setValue(u.monthlyLimit === null ? '' : String(u.monthlyLimit)); }}>
            {u.monthlyLimit === null ? 'Set a limit' : 'Change limit'}
          </button>
        )}
      </div>

      {catalog && <CatalogUsageTiles usage={u} />}

      {/* Since 10 Dec 2026 the allowance counts what the Gateway bills: the runs that finished. */}
      {catalog && limited && (
        <div style={{ marginTop: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '12.5px', marginBottom: '6px', flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Allowance</span>
            <strong data-testid="usage-allowance">{u.generations} of {u.monthlyLimit} used</strong>
          </div>
          <div style={{ height: '6px', borderRadius: '3px', background: 'var(--bg-card)', overflow: 'hidden' }}>
            <div style={{ width: `${fraction * 100}%`, height: '100%', background: tone, transition: 'width .3s' }} />
          </div>
          <p style={{ margin: '6px 0 0', fontSize: '11.5px', color: 'var(--text-muted)' }}>
            Failed tries are not counted. Every shop is on <Link to="/platformconsole/photo-limits">Photo limits</Link>.
          </p>
        </div>
      )}

      {catalog && u.productPhotos > 0 && <p style={{ margin: '10px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>Product photos only: {u.productPhotos}, not counted.</p>}
      {catalog && <ChargesLine charges={data.charges} />}

      {/* Unlimited is a real state, and a quiet one -- try-on is GPU work, so a client with no
          ceiling is worth naming rather than leaving as an absence on the screen. */}
      {u.monthlyLimit === null && !editing && (
        <p style={{ margin: '8px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
          No limit set — this client can generate without a ceiling.
        </p>
      )}
      {u.overLimit && (
        <p style={{ margin: '8px 0 0', fontSize: '12px', color: 'var(--accent-danger,#ef4444)' }}>
          Over the limit. Their {unit} are being refused.
        </p>
      )}

      {editing && (
        <form onSubmit={save} style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }} noValidate>
          <input className="input-field" type="number" min="0" value={value}
            onChange={e => setValue(e.target.value)}
            placeholder="Blank for unlimited"
            style={{ flex: 1, minWidth: '160px' }} />
          <button type="submit" className="btn-primary" disabled={setLimit.isPending}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minHeight: '38px' }}>
            {setLimit.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Save
          </button>
          <button type="button" className="btn-secondary" onClick={() => setEditing(false)} style={{ minHeight: '38px' }}>
            Cancel
          </button>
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

  const submit = async (e, service) => {
    e.preventDefault();
    if (!key.trim()) return;
    await save.mutateAsync({ clientId, service, key: key.trim() });
    setKey('');
    setEditing(null);
  };

  if (isLoading) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
        <Loader2 size={20} className="animate-spin" />
      </div>
    );
  }

  return (
    <div style={{
      border: '1px solid var(--border-light)', borderRadius: '16px',
      marginTop: '24px', overflow: 'hidden', background: 'var(--bg-card)'
    }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-light)' }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px' }}>
          <KeyRound size={17} /> Service keys
        </strong>
        <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
          Generate the key in the gateway, then paste it here. Until one is set, this client
          uses the platform's shared key and their usage cannot be told apart.
        </p>
      </div>

      {services.map((svc, i) => (
        <div key={svc.service} style={{
          padding: '18px 20px',
          // Each service is its own block with its own key, allowance and figures. Without a
          // divider the two run together and it stops being obvious which key belongs to which.
          borderTop: i === 0 ? 'none' : '1px solid var(--border-light)'
        }}>
          <UsageAndLimit clientId={clientId} service={svc.service} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
            <div style={{ minWidth: '240px', flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                <strong style={{ fontSize: '14px' }}>{SERVICE_LABELS[svc.service] ?? svc.service}</strong>
                {/* Two try-ons on one page, and pasting a key into the wrong one gives a
                    client a service they did not buy while the one they did stays broken.
                    Naming what each does costs a line and removes the guess. */}
                <span style={{
                  fontSize: '11px', fontWeight: 700, letterSpacing: '.04em',
                  color: svc.configured ? 'var(--accent-success,#22c55e)' : 'var(--text-muted)'
                }}>
                  {svc.configured ? 'OWN KEY' : svc.usingSharedFallback ? 'SHARED KEY' : 'NOT AVAILABLE'}
                </span>
              </div>

              {SERVICE_BLURBS[svc.service] && (
                <p style={{ margin: '0 0 8px', fontSize: '12px', color: 'var(--text-muted)' }}>
                  {SERVICE_BLURBS[svc.service]}
                </p>
              )}

              {svc.configured ? (
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  {/* The prefix, which is all the server will ever return. */}
                  <div style={{ fontFamily: 'ui-monospace,Menlo,monospace' }}>{svc.keyPrefix}••••</div>
                  <div style={{ marginTop: '4px' }}>
                    Added by {svc.addedByAdmin}
                    {svc.addedAt ? ` on ${new Date(svc.addedAt).toLocaleDateString()}` : ''}
                    {svc.lastUsedAt
                      ? ` · last used ${new Date(svc.lastUsedAt).toLocaleDateString()}`
                      : ' · not used yet'}
                  </div>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  {svc.usingSharedFallback
                    ? 'Running on the shared key. Working, but their usage is counted with everyone else’s.'
                    : 'No key for this client, and no shared key on this deployment.'}
                </p>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
              {editing === svc.service ? null : (
                <button className="btn-secondary" onClick={() => { setEditing(svc.service); setKey(''); }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', minHeight: '38px' }}>
                  <Plug size={14} /> {svc.configured ? 'Replace key' : 'Add key'}
                </button>
              )}
              {svc.configured && editing !== svc.service && (
                <button className="btn-secondary" disabled={revoke.isPending}
                  onClick={() => revoke.mutate({ clientId, service: svc.service })}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', minHeight: '38px', color: 'var(--accent-warning,#f59e0b)' }}>
                  {revoke.isPending ? <Loader2 size={14} className="animate-spin" /> : <Unplug size={14} />}
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {editing === svc.service && (
            <form onSubmit={e => submit(e, svc.service)} style={{ marginTop: '14px' }}>
              <input
                className="input-field" value={key} onChange={e => setKey(e.target.value)}
                placeholder="Paste the key generated in the gateway"
                autoComplete="off" spellCheck={false}
                style={{ width: '100%', fontFamily: 'ui-monospace,Menlo,monospace', marginBottom: '10px' }}
              />
              <p style={{ margin: '0 0 12px', fontSize: '12px', color: 'var(--text-muted)' }}>
                It is checked against the gateway before it is saved. A key that does not work
                is refused here rather than failing later in front of the merchant.
              </p>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="submit" className="btn-primary" disabled={!key.trim() || save.isPending}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '40px' }}>
                  {save.isPending ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                  {save.isPending ? 'Checking with the gateway…' : 'Save key'}
                </button>
                <button type="button" className="btn-secondary"
                  onClick={() => { setEditing(null); setKey(''); }} style={{ minHeight: '40px' }}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      ))}
    </div>
  );
}
