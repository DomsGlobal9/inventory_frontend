import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import LoadFailed from '../../components/LoadFailed';
import { useAdminUsers } from '../../hooks/admin/useAdminConsole';
import { Chips, ConsolePage, Empty, Search, Tag, Waiting, ago, rolesOf, useShopNames, useShowMore } from '../../components/admin/ConsoleKit';

const GUIDE = <><p>Everyone who can sign in to a shop, the most recently active first.</p><p>Open a person to go to their shop. Their password is under <b>Team</b> there.</p></>;

export default function UsersPage() {
  const { data, isLoading, isError, error, refetch } = useAdminUsers();
  const shop = useShopNames();
  const [query, setQuery] = useState('');
  const [show, setShow] = useState('all');
  const all = data ?? [];
  const sets = { all, owners: all.filter(u => u.roles.some(r => r.role.name === 'SUPER_ADMIN')), off: all.filter(u => u.status !== 'ACTIVE') };
  const q = query.trim().toLowerCase();
  const list = sets[show].filter(u => !q || [u.name, u.email, u.clientId, shop(u.clientId)].some(f => f?.toLowerCase().includes(q)));
  const [rows, more] = useShowMore(list, 30, `${show}|${q}`);

  return (
    <ConsolePage title="Users" guide={GUIDE}>
      <div className="cx-tools">
        <Search value={query} onChange={setQuery} label="Find a person, email or shop" />
        <Chips value={show} onChange={setShow} items={[{ id: 'all', label: 'All', count: sets.all.length }, { id: 'owners', label: 'Owners', count: sets.owners.length }, { id: 'off', label: 'Switched off', count: sets.off.length }]} />
      </div>
      {isLoading ? <Waiting /> : isError ? <LoadFailed what="users" error={error} onRetry={refetch} />
        : rows.length === 0 ? <Empty>{q ? `Nobody matches “${query.trim()}”.` : 'Nobody here.'}</Empty> : (
          <div className="cx-list" style={{ '--cols': 'minmax(0, 1.6fr) minmax(0, 1.2fr) minmax(0, 1fr) 130px 110px' }}>
            <div className="cx-hd"><span>Person</span><span>Shop</span><span>Role</span><span>Last used</span><span>State</span></div>
            {rows.map(u => (
              <Link key={u.id} className="cx-row" to={`/platformconsole/clients/${u.clientId}?tab=team`}>
                <span><span className="cx-nm">{u.name}</span><span className="cx-s">{u.email}</span></span>
                <span className="cx-x">{shop(u.clientId)}</span>
                <span className="cx-h">{rolesOf(u)}</span>
                <span className="cx-h cx-s">{ago(u.lastActiveAt || u.lastLoginAt)}</span>
                <span className="cx-r">{u.status === 'ACTIVE' ? <Tag tone="ok">Active</Tag> : <Tag>Off</Tag>}</span>
              </Link>
            ))}
          </div>
        )}
      {more}
    </ConsolePage>
  );
}
