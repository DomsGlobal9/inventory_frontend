import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import ConfirmModal from '../ConfirmModal';
import ClientLogistics from './ClientLogistics';
import { CopyButton, Switch } from './ConsoleKit';

/**
 * Platform Console → client → Modules and Connections (26 Nov 2026, one-switch onboarding; the owner approved the
 * mockup in CRM's plan). One switch per module the client may have; every module it has connects to the others by
 * itself, and the checklist below shows, in each module's own words, how far each has got. Replaces the separate
 * Boutique and Till (POS) boxes. The owner gets an email about every change. Boutique is not switched here (26 Nov
 * 2026, the owner): boutiques are the Boutique app team's; a client linked to one shows it in the checklist only.
 */
const MODULE_TEXT = {
  inventory: { hint: 'Products, stock, orders, online shop', on: 'The owner can use Inventory\'s screens: products, stock, orders and the online shop. POS and CRM are told at once and connect to it.', off: 'Inventory\'s screens close for this shop, the till\'s link to Inventory closes and Logistics goes off with it. Nothing is deleted; switching it on again brings everything back.' },
  pos: { hint: 'Billing at the counter', on: 'POS makes (or joins) the shop\'s POS, connects it to the shop\'s other modules, and emails the owner a link to set their POS password.', off: 'Every till of this shop closes at once and none can open. Bills, staff and settings are kept, and POS opens as it was when switched on again.' },
  crm: { hint: 'Customers, follow-ups, offers', on: 'CRM switches the shop on and, when Inventory is on, copies its past customers. The owner signs in to CRM with the same ScaleEzy email and password.', off: 'CRM pauses for this shop: no customer messages in or out. Customers stay in CRM and are back as they were when it is switched on again.' },
  boutique: { hint: 'The Boutique app runs on ScaleEzy', on: '', off: 'The Boutique app account is unlinked from this shop. Its items stay here; the Boutique app can no longer change them.' },
  logistics: { hint: 'Couriers for online orders', on: 'Packing an order books the courier through ScaleEzy Logistics, and tracking shows on the order.', off: 'Parcels stop going to Logistics. It is refused while parcels are still with Logistics.' }
};
const STATE_WORD = { ok: 'Done', warn: 'Needs a look', bad: 'Not working' };

export default function ClientModules({ clientId }) {
  const qc = useQueryClient();
  const mKey = ['admin', 'clients', clientId, 'modules'];
  const cKey = ['admin', 'clients', clientId, 'connections'];
  const modules = useQuery({ queryKey: mKey, queryFn: async () => (await api.get(`/admin/clients/${clientId}/modules`)).data, enabled: !!clientId });
  const connections = useQuery({
    queryKey: cKey, queryFn: async () => (await api.get(`/admin/clients/${clientId}/connections`)).data, enabled: !!clientId, retry: false,
    // While a module is still being told, look again every 5 seconds; otherwise every minute.
    refetchInterval: (q) => (q.state.data?.groups ?? []).some(g => g.lines.some(l => /-told$/.test(l.key))) ? 5000 : 60000
  });
  const [ask, setAsk] = useState(null); // { module, on }
  const [confirmReset, setConfirmReset] = useState(false);
  const [ownerLink, setOwnerLink] = useState(null);

  const refresh = () => { qc.invalidateQueries({ queryKey: mKey }); qc.invalidateQueries({ queryKey: cKey }); qc.invalidateQueries({ queryKey: ['admin', 'clients', clientId] }); qc.invalidateQueries({ queryKey: ['admin', 'logistics', clientId] }); };
  const fail = (e) => toast.error(e?.response?.data?.message ?? e?.message ?? 'That could not be changed just now. Please try again.');
  const set = useMutation({
    mutationFn: async ({ module, on }) => (await api.put(`/admin/clients/${clientId}/modules`, { modules: { [module]: on } })).data,
    onSuccess: (d, v) => { toast.success(`${labelOf(v.module)} is ${v.on ? 'on' : 'off'} for this client. The owner gets an email.`); setAsk(null); refresh(); },
    onError: fail
  });
  const retry = useMutation({ mutationFn: async (module) => (await api.post(`/admin/clients/${clientId}/modules/${module}/retry`)).data, onSuccess: () => { toast.success('Asked again.'); setTimeout(refresh, 1500); }, onError: fail });
  const posLink = useMutation({ mutationFn: async (reset) => (await api.post(`/admin/clients/${clientId}/pos/owner-link`, reset ? { reset: true } : {})).data, onSuccess: (d) => { setOwnerLink(d?.ownerLink ?? null); toast.success(d?.ownerLink ? 'A new welcome link is ready' : 'Done'); }, onError: fail });

  const all = modules.data?.all ?? [];
  const labelOf = (m) => all.find(x => x.module === m)?.label ?? m;
  const onNow = (m) => all.find(x => x.module === m)?.on === true;
  const groups = connections.data?.groups ?? [];
  const overall = connections.data?.overall;

  return (
    <>
      <section className="cx-box" data-testid="client-modules" aria-labelledby="modules-title">
        <h2 id="modules-title">Apps</h2>
        <p>Switch on what they bought. The apps connect to each other by themselves, and the owner gets an email.</p>
        {modules.isLoading ? <p>Loading…</p>
          : modules.isError ? <p>The apps could not be read just now. <button type="button" className="cx-link" onClick={() => modules.refetch()}>Try again</button></p>
          : all.filter(m => m.module !== 'boutique').map(m => (
            <div key={m.module} data-module={m.module} className="cx-line">
              <div><b>{m.label}</b><span className="cx-s cx-wrap">{MODULE_TEXT[m.module]?.hint}</span></div>
              <Switch on={m.on} label={`${m.label} on`} disabled={set.isPending} onClick={() => setAsk({ module: m.module, on: !m.on })} />
            </div>
          ))}
      </section>

      {onNow('logistics') && <ClientLogistics clientId={clientId} />}

      <section className="cx-box" data-testid="client-connections" aria-labelledby="connections-title">
        <h2 id="connections-title">Connections</h2>
        <p>{overall === 'ok' ? 'Everything is connected.' : overall === 'warn' ? 'Mostly connected. The orange lines need a look.' : overall === 'bad' ? 'Something is not working. The red lines say what.' : 'What each app says about this shop.'}</p>
        {connections.isLoading ? <p>Asking every app…</p>
          : connections.isError ? <p>The apps could not be asked just now.</p>
          : groups.map(g => (
            <div key={g.module} data-group={g.module} style={{ marginTop: 16 }}>
              <h3>{g.label}</h3>
              {g.lines.map(l => (
                <div key={l.key} data-line={l.key} data-state={l.state} className="cx-line" style={{ gap: 11 }}>
                  <span aria-hidden="true" className={`cx-dot ${['ok', 'bad'].includes(l.state) ? l.state : 'warn'}`} />
                  <div style={{ flex: 1, minWidth: 0 }}>{l.label} <span className="sr-only">({STATE_WORD[l.state]})</span><span className="cx-s cx-wrap">{l.says}</span></div>
                  {l.action?.retry ? <button type="button" className="btn-secondary" disabled={retry.isPending} onClick={() => retry.mutate(l.action.retry)}>{l.action.label}</button>
                    : l.action?.href ? <a className="btn-secondary" href={l.action.href} target="_blank" rel="noreferrer">{l.action.label}</a> : null}
                </div>
              ))}
              {g.module === 'pos' && (
                <div className="cx-btns" style={{ marginTop: 6 }}>
                  <button type="button" className="btn-secondary" disabled={posLink.isPending} onClick={() => posLink.mutate(false)}>New owner link</button>
                  <button type="button" className="btn-secondary" disabled={posLink.isPending} onClick={() => setConfirmReset(true)}>Owner can't sign in</button>
                </div>
              )}
              {g.module === 'pos' && ownerLink && <>
                <p>The owner's welcome link. It works once.</p>
                <pre className="cx-code" style={{ margin: '8px 0' }}>{ownerLink}</pre>
                <CopyButton text={ownerLink}>Copy the link</CopyButton>
              </>}
            </div>
          ))}
        <div className="cx-btns"><button type="button" className="btn-secondary" onClick={() => connections.refetch()} disabled={connections.isFetching}>{connections.isFetching ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Check again</button></div>
      </section>

      {/* Switching a module: what will happen, in words, before it does. */}
      <ConfirmModal isOpen={!!ask} onClose={() => setAsk(null)}
        onConfirm={async () => { await set.mutateAsync(ask); }}
        title={ask ? `Switch ${labelOf(ask.module)} ${ask.on ? 'on' : 'off'}?` : ''}
        message={ask ? `${MODULE_TEXT[ask.module]?.[ask.on ? 'on' : 'off'] ?? ''} The owner gets an email about it.` : ''}
        confirmText={ask?.on ? 'Switch on' : 'Switch off'} confirmStyle={ask?.on ? undefined : 'danger'} />
      <ConfirmModal isOpen={confirmReset} onClose={() => setConfirmReset(false)} onConfirm={async () => { await posLink.mutateAsync(true); }}
        title="Reset the owner's POS password?" message="Their old password stops working, and the new welcome link lets them choose a new one. Any earlier link stops working."
        confirmText="Reset and make link" />
    </>
  );
}
