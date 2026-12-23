import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import LoadFailed from '../../components/LoadFailed';
import { useAdminAuditLog } from '../../hooks/admin/useAdminConsole';
import { Chips, ConsolePage, Empty, Search, Tag, Waiting, clock, dayName, useShopNames, useShowMore } from '../../components/admin/ConsoleKit';

/**
 * The console actions that deserve to be found at a glance: the ones a client would want to know about, such as
 * reading or replacing someone's password, cutting a shop off, and erasing one.
 */
const SENSITIVE = new Set(['VIEW_PASSWORD', 'RESET_USER_PASSWORD', 'RESET_PLATFORM_ADMIN_PASSWORD', 'SUSPEND_CLIENT', 'DELETE_CLIENT']);
const GUIDE = <>
  <p>What changed, and who did it: our own team in the Console, and the people in each shop.</p>
  <p><b>Sensitive</b> marks what a shop would want to know about: a password seen or changed, a shop suspended or deleted.</p>
  <p>Only looking at a page is not recorded. Each shop keeps its last 30 events.</p>
</>;

const ours = (e) => e.type !== 'USER_ACTIVITY';
const passwords = (e) => /PASSWORD/.test(e.action ?? '');
/** The server's sentence, tidied; a visit to a shop says how long it lasted. */
function sentence(e) {
  if (e.type !== 'ADMIN_SESSION') return e.title.replace('(Scaleezy)', '(ScaleEzy)').replace(' -- ', ': ');
  if (!e.endedAt) return `${e.actorName} (ScaleEzy) opened this shop`;
  const mins = Math.max(1, Math.round((new Date(e.endedAt) - new Date(e.timestamp)) / 60_000));
  return `${e.actorName} (ScaleEzy) opened this shop${mins < 240 ? ` for ${mins} minute${mins === 1 ? '' : 's'}` : ''}`;
}

export default function AuditLogPage() {
  const { data, isLoading, isError, error, refetch } = useAdminAuditLog();
  const shop = useShopNames();
  const [query, setQuery] = useState('');
  const [show, setShow] = useState('all');
  const q = query.trim().toLowerCase();
  const pass = { all: () => true, ours, shops: e => !ours(e), passwords }[show];
  const list = (data ?? []).filter(e => pass(e) && (!q || [e.title, e.actorName, e.clientId, shop(e.clientId)].some(f => f?.toLowerCase().includes(q))));
  const [rows, more] = useShowMore(list, 30, `${show}|${q}`);
  const days = [];
  for (const e of rows) { const d = dayName(e.timestamp); if (days.at(-1)?.[0] !== d) days.push([d, []]); days.at(-1)[1].push(e); }

  return (
    <ConsolePage title="Audit log" guide={GUIDE}>
      <div className="cx-tools">
        <Search value={query} onChange={setQuery} label="Find a person or shop" />
        <Chips value={show} onChange={setShow} items={[{ id: 'all', label: 'Everything' }, { id: 'ours', label: 'Our team' }, { id: 'shops', label: 'Shops' }, { id: 'passwords', label: 'Passwords' }]} />
      </div>
      {isLoading ? <Waiting /> : isError ? <LoadFailed what="the audit log" error={error} onRetry={refetch} />
        : !rows.length ? <Empty>{data?.length ? 'Nothing matches.' : 'Nothing recorded yet.'}</Empty>
        : days.map(([day, events]) => (
          <section key={day}>
            <h2 className="cx-day">{day}</h2>
            <div className="cx-list" style={{ '--cols': 'minmax(0, 1fr) 90px' }}>
              {events.map(e => {
                const body = <>
                  <span><span className="cx-wrap" style={{ display: 'block' }}>{sentence(e)}</span>
                    <span className="cx-s">{e.clientId ? shop(e.clientId) : 'ScaleEzy Console'}{SENSITIVE.has(e.action) && e.type === 'ADMIN_ACTION' && <> <Tag tone="amb">Sensitive</Tag></>}{e.type === 'ADMIN_SESSION' && !e.endedAt && <> <Tag tone="ok">Open now</Tag></>}</span></span>
                  <span className="cx-r cx-s">{clock(e.timestamp)}</span>
                </>;
                return e.clientId ? <Link key={e.id} className="cx-row" to={`/platformconsole/clients/${e.clientId}`}>{body}</Link> : <div key={e.id} className="cx-row">{body}</div>;
              })}
            </div>
          </section>
        ))}
      {more}
    </ConsolePage>
  );
}
