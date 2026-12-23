import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import LoadFailed from '../../components/LoadFailed';
import { useAdminClients } from '../../hooks/admin/useAdminConsole';
import { Chips, ConsolePage, Empty, Search, Tag, Waiting, ago, useShopProblems, useShowMore } from '../../components/admin/ConsoleKit';

const APP = { inventory: 'Inventory', pos: 'POS', crm: 'CRM', boutique: 'Boutique', logistics: 'Logistics' };
const GUIDE = <>
  <p>Every shop on ScaleEzy. Open one to see its team, apps, keys and usage, or to open the shop itself.</p>
  <p><b>Need help</b>: a till bill is stuck or refused, or an offer or Shopify needs somebody.</p>
  <p><b>Setting up</b>: a shop with Inventory that has no product on sale yet.</p>
  <p><b>Suspended</b>: nobody in the shop can sign in.</p>
</>;
/** Only a shop with Inventory is set up by adding products; a POS or Boutique shop never has to. */
const settingUp = (c) => !c.suspended && (c.modules ?? ['inventory']).includes('inventory') && c.onboardingStatus !== 'ACTIVE';

export default function ClientsPage() {
  const { data, isLoading, isError, error, refetch } = useAdminClients();
  const problems = useShopProblems();
  const [params, setParams] = useSearchParams();
  const show = params.get('show') ?? 'all';
  const [query, setQuery] = useState('');

  const sets = useMemo(() => {
    const at = (c) => new Date(c.lastActiveAt || c.lastLoginAt || 0).getTime();
    const all = [...(data ?? [])].sort((a, b) => at(b) - at(a));
    return { all, help: all.filter(c => !c.suspended && problems.has(c.clientId)), setup: all.filter(settingUp), suspended: all.filter(c => c.suspended) };
  }, [data, problems]);
  const q = query.trim().toLowerCase();
  // Typing looks through every shop, whatever filter is on: a support email names a shop, not its state.
  const list = q ? sets.all.filter(c => [c.shopName, c.clientId, c.adminName, c.adminEmail].some(f => f?.toLowerCase().includes(q))) : sets[show] ?? sets.all;
  const [rows, more] = useShowMore(list, 20, q || show);

  return (
    <ConsolePage title="Clients" guide={GUIDE} action={<Link className="btn-primary" to="/platformconsole/onboarding"><Plus size={18} /> Add a client</Link>}>
      <div className="cx-tools">
        <Search value={query} onChange={setQuery} label="Find a shop, owner or email" />
        <Chips value={q ? '' : show} onChange={id => { setQuery(''); setParams(id === 'all' ? {} : { show: id }, { replace: true }); }} items={[
          { id: 'all', label: 'All', count: sets.all.length }, { id: 'help', label: 'Need help', count: sets.help.length },
          { id: 'setup', label: 'Setting up', count: sets.setup.length }, { id: 'suspended', label: 'Suspended', count: sets.suspended.length }]} />
      </div>
      {isLoading ? <Waiting /> : isError ? <LoadFailed what="the shops" error={error} onRetry={refetch} />
        : rows.length === 0 ? <Empty>{q ? `No shop matches “${query.trim()}”.` : { help: 'No shop needs help right now.', setup: 'No shop is being set up.', suspended: 'No shop is suspended.' }[show] ?? 'No shops yet.'}</Empty> : (
          <div className="cx-list" data-testid="clients" style={{ '--cols': 'minmax(0, 1.5fr) minmax(0, 1.2fr) minmax(0, 1.3fr) 130px 110px' }}>
            <div className="cx-hd"><span>Shop</span><span>Owner</span><span>Apps</span><span>Last used</span><span>State</span></div>
            {rows.map(c => {
              const fix = problems.get(c.clientId)?.length ?? 0;
              return (
                <Link key={c.clientId} className="cx-row" data-client={c.clientId} to={`/platformconsole/clients/${c.clientId}`}>
                  <span><span className="cx-nm">{c.shopName || c.clientId}</span><span className="cx-s">{c.clientId}</span></span>
                  <span className="cx-h"><span className="cx-x" style={{ display: 'block', whiteSpace: 'nowrap' }}>{c.adminName || 'No owner yet'}</span>{q && c.adminEmail && <span className="cx-s">{c.adminEmail}</span>}</span>
                  <span className="cx-x">{(c.modules ?? []).map(m => APP[m]).join(', ') || 'No apps'}</span>
                  <span className="cx-h cx-s">{ago(c.lastActiveAt || c.lastLoginAt)}</span>
                  <span className="cx-r">{c.suspended ? <Tag>Suspended</Tag> : fix ? <Tag tone="red">{fix} to fix</Tag> : settingUp(c) ? <Tag tone="amb">Setting up</Tag> : <Tag tone="ok">Working</Tag>}</span>
                </Link>
              );
            })}
          </div>
        )}
      {more}
    </ConsolePage>
  );
}
