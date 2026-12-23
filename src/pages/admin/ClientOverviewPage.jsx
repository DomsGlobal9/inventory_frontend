import React, { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useQuery } from '@tanstack/react-query';
import { LogIn } from 'lucide-react';
import { api } from '../../lib/api';
import { FEATURES } from '../../lib/features';
import { formatINR } from '../../utils/formatUtils';
import { useGoBack } from '../../hooks/useGoBack';
import LoadFailed from '../../components/LoadFailed';
import { useAdminClient, useAssumeClient } from '../../hooks/admin/useAdminConsole';
import ClientDangerZone from '../../components/admin/ClientDangerZone';
import ClientServiceKeys from '../../components/admin/ClientServiceKeys';
import ClientModules from '../../components/admin/ClientModules';
import ClientSells from '../../components/admin/ClientSells';
import ClientTryOnKiosk from '../../components/admin/ClientTryOnKiosk';
import UserPasswordManager from '../../components/admin/UserPasswordManager';
import { ConsolePage, Empty, Tabs, Tag, Waiting, ago, rolesOf, useShopProblems } from '../../components/admin/ConsoleKit';

const TABS = [{ id: 'overview', label: 'Overview' }, { id: 'team', label: 'Team' }, { id: 'apps', label: 'Apps' }, { id: 'keys', label: 'Keys and usage' }, { id: 'close', label: 'Close account' }];
const num = (n) => Number(n).toLocaleString('en-IN');

/** One shop: who is in it, which apps it has, its keys and usage, and the way to suspend or delete it. */
export default function ClientOverviewPage() {
  const { clientId } = useParams();
  const [params, setParams] = useSearchParams();
  const goBack = useGoBack('/platformconsole/clients');
  const { data, isLoading, isError, error, refetch } = useAdminClient(clientId);
  // The same answer the Apps tab asks for (same key, so one request).
  const modules = useQuery({ queryKey: ['admin', 'clients', clientId, 'modules'], queryFn: async () => (await api.get(`/admin/clients/${clientId}/modules`)).data, enabled: !!clientId });
  const assume = useAssumeClient();
  const [passwordOf, setPasswordOf] = useState(null);
  const tab = TABS.some(t => t.id === params.get('tab')) ? params.get('tab') : 'overview';

  const openShop = async () => {
    try {
      const result = await assume.mutateAsync(clientId);
      localStorage.setItem('scaleezy_platform_admin_impersonation', JSON.stringify({ sessionId: result.sessionId, clientId: result.clientId }));
      // False when this shop has no owner login, so the server fell back to their oldest active user, possibly staff.
      if (result.assumedAsFullAccess === false) toast(`This shop has no owner login. You are seeing it as their oldest active user, so some screens may be closed.`, { icon: '⚠️', duration: 7000 });
      window.location.href = '/';
    } catch { /* said by the hook */ }
  };

  if (isLoading) return <ConsolePage title="Client" onBack={goBack}><Waiting /></ConsolePage>;
  if (isError || !data) return <ConsolePage title="Client" onBack={goBack}>{isError ? <LoadFailed what="this shop" error={error} onRetry={refetch} /> : <Empty>There is no shop with this id.</Empty>}</ConsolePage>;

  const suspended = data.userCount > 0 && data.activeUserCount === 0;
  const inventory = (modules.data?.all ?? []).find(m => m.module === 'inventory')?.on !== false;
  const apps = (modules.data?.all ?? []).filter(m => m.on).map(m => m.label).join(', ');
  const last = data.lastActiveAt || data.lastLoginAt;

  return (
    <ConsolePage title="Client" onBack={goBack}>
      <section className="cx-hero">
        <div className="cx-hero-t">
          <div style={{ minWidth: 0 }}>
            <h2>{data.shopName || data.clientId}</h2>
            <p>{data.clientId}. {suspended ? 'Suspended: nobody can sign in.' : last ? `Last used: ${ago(last)}.` : 'Nobody has signed in yet.'}</p>
          </div>
          <button type="button" className="btn-primary" onClick={openShop} disabled={assume.isPending} title="Opens the shop's own Inventory, as them"><LogIn size={17} /> {assume.isPending ? 'Opening…' : 'Open their shop'}</button>
        </div>
        <dl className="cx-kp">
          <div><dt>{data.userCount === 1 ? 'Person' : 'People'}</dt><dd>{data.userCount}</dd></div>
          {inventory ? <>
            <div><dt>Products on sale</dt><dd>{num(data.activeProductCount)}</dd></div>
            <div><dt>Stock value</dt><dd>{formatINR(data.inventoryValue)}</dd></div>
            <div><dt>Stock alerts</dt><dd>{data.activeAlertCount}</dd></div>
          </> : <div style={{ gridColumn: 'span 3' }}><dt>Apps</dt><dd>{apps || 'None'}</dd></div>}
        </dl>
      </section>

      <Tabs label="About this client" items={TABS} value={tab} onChange={id => setParams(id === 'overview' ? {} : { tab: id }, { replace: true })} />
      {tab === 'overview' && <Overview data={data} inventory={inventory} />}
      {tab === 'team' && (
        <div className="cx-list" data-testid="client-team" style={{ '--cols': 'minmax(0, 1.6fr) minmax(0, 1fr) 130px 100px 110px' }}>
          {(data.users ?? []).length === 0 && <div className="cx-empty">Nobody is in this team yet.</div>}
          {data.users?.map(u => (
            <div key={u.id} className="cx-row">
              <span><span className="cx-nm">{u.name}</span><span className="cx-s">{u.email}</span></span>
              <span className="cx-x">{rolesOf(u)}{u.status !== 'ACTIVE' && <span className="cx-m">, switched off</span>}</span>
              <span className="cx-h cx-s">{ago(u.lastActiveAt || u.lastLoginAt)}</span>
              <span className="cx-h">{u.status === 'ACTIVE' ? <Tag tone="ok">Active</Tag> : <Tag>Off</Tag>}</span>
              <span className="cx-r"><button type="button" className="btn-secondary" aria-label={`Password of ${u.name}`} onClick={() => setPasswordOf(u)}>Password</button></span>
            </div>
          ))}
          {/* A Boutique shop's staff are the Boutique app's own accounts (23 Dec 2026): never listed here, so say where they are. */}
          {modules.data?.boutiqueTenant && <p style={{ margin: 0, padding: '12px 14px', fontSize: 14, lineHeight: 1.5, color: 'var(--text-secondary)' }}>Staff sign in with their Boutique app accounts. Reset those passwords in the Boutique app.</p>}
        </div>
      )}
      {tab === 'apps' && <div className="cx-stack cx-apps">
        <ClientModules clientId={clientId} />
        {/* What they sell is ScaleEzy's to set; the owner sees it and cannot change it (27 Nov 2026). */}
        <ClientSells clientId={clientId} />
        {/* Shop-floor try-on kiosk: hidden for now (lib/features). */}
        {FEATURES.tryOnKiosk && <ClientTryOnKiosk clientId={clientId} />}
      </div>}
      {tab === 'keys' && <ClientServiceKeys clientId={clientId} />}
      {tab === 'close' && <ClientDangerZone clientId={clientId} suspended={suspended} />}
      {passwordOf && <UserPasswordManager user={passwordOf} onClose={() => setPasswordOf(null)} />}
    </ConsolePage>
  );
}

function Overview({ data, inventory }) {
  const problems = useShopProblems().get(data.clientId) ?? [];
  const recent = (data.users ?? []).map(u => ({ ...u, at: u.lastActiveAt || u.lastLoginAt })).filter(u => u.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 5);
  const s = data.shelves;
  // How much of the stock value is a guess: a piece with no cost recorded is counted at its selling price, so too high.
  const atPrice = data.valuationCaveat?.unitsValuedAtPrice ?? 0, noFigure = data.valuationCaveat?.unitsWithoutAnyFigure ?? 0;
  return (
    <div className="cx-two">
      <div className="cx-stack one">
        <section className="cx-box">
          <h2>Needs help</h2>
          {problems.length === 0 && <p>Nothing. This shop is working well.</p>}
          {problems.map(p => <div key={p.text} className="cx-line" style={{ justifyContent: 'flex-start' }}><span className={`cx-dot ${p.tab === 'tills' ? 'bad' : 'warn'}`} /><div>{p.text}</div></div>)}
        </section>
        {inventory && (
          <section className="cx-box">
            <h2>Stock</h2>
            <div className="cx-line"><div>Products</div><b>{num(data.activeProductCount)} on sale of {num(data.productCount)}</b></div>
            {s && <div className="cx-line"><div>Racks and shelves
              {s.spots > 0 && <span className="cx-s cx-wrap">{s.shelvesDone} {s.shelvesDone === 1 ? 'shelf' : 'shelves'} filled{s.shelvesSkipped > 0 ? `, ${s.shelvesSkipped} skipped` : ''}, {s.percentShelved}% of the stock is on a shelf{s.state === 'DONE' ? '. First fill finished.' : s.state === 'FILLING' ? '. Still filling.' : '. Nothing filled yet.'}</span>}
            </div><b>{s.spots === 0 ? 'Not started' : `${num(s.spots)} spots`}</b></div>}
            {atPrice > 0 && <p>{num(atPrice)} pieces have no cost recorded and are counted at their selling price, so the stock value above is too high.</p>}
            {noFigure > 0 && <p>{num(noFigure)} pieces have no price or cost, and count as nothing.</p>}
          </section>
        )}
      </div>
      <section className="cx-box">
        <h2>Last used by</h2>
        {recent.length === 0 && <p>Nobody has signed in yet.</p>}
        {recent.map(u => <div key={u.id} className="cx-line"><div className="cx-nm" style={{ fontWeight: 400 }}>{u.name}</div><span className="cx-s">{ago(u.at)}</span></div>)}
      </section>
    </div>
  );
}
