import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import LoadFailed from '../../components/LoadFailed';
import TryOnFailures from '../../components/admin/TryOnFailures';
import { useAdminClientErrors } from '../../hooks/admin/useAdminConsole';
import { Chips, ConsolePage, CopyButton, Empty, Tabs, Tag, Waiting, ago, clock, dayName, useShopNames, useShowMore, when } from '../../components/admin/ConsoleKit';

const TABS = [{ id: 'app', label: 'App errors' }, { id: 'tryon', label: 'Try-on' }];
const GUIDE = <>
  <p><b>App errors</b> are things that broke for a shop: on the server, or on their screen. The same error is shown once, with how many times it happened.</p>
  <p>Open one to see the technical details, and copy them for whoever will fix it.</p>
  <p><b>Try-on</b> lists every try-on that failed, with the real reason and what the shop was told.</p>
</>;

/** The one line that says what went wrong: a database or loading error in plain words, else the error's own last line. */
function headline(message) {
  const m = String(message ?? '').trim();
  if (/can't reach database|connection pool|server has closed the connection/i.test(m)) return 'The database could not be reached';
  if (/dynamically imported module|loading (css )?chunk|preload css/i.test(m)) return 'A page did not load, usually just after an update';
  if (/statement timeout|transaction already closed|unable to start a transaction/i.test(m)) return 'The database took too long to answer';
  const lines = m.split(/\n+/).map(l => l.trim()).filter(Boolean);
  const said = lines[/^invalid .*invocation/i.test(lines[0] ?? '') ? lines.length - 1 : 0];
  return said?.replace(/ Available options are marked.*$/i, '') || 'An error with no message';
}

export default function ClientErrorsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'tryon' ? 'tryon' : 'app';
  return (
    <ConsolePage title="Errors" guide={GUIDE}>
      <Tabs label="Kinds of error" items={TABS} value={tab} onChange={id => setParams(id === 'app' ? {} : { tab: id }, { replace: true })} />
      {tab === 'app' ? <AppErrors /> : <TryOnFailures />}
    </ConsolePage>
  );
}

function AppErrors() {
  const { data, isLoading, isError, error, refetch } = useAdminClientErrors();
  const shop = useShopNames();
  const [source, setSource] = useState('all');
  const [open, setOpen] = useState(null);

  // The same thing going wrong ten times is one problem: newest first, with its count.
  const groups = useMemo(() => {
    const map = new Map();
    for (const e of data ?? []) {
      const key = [e.clientId, e.source, headline(e.message)].join('|');
      const g = map.get(key);
      if (g) g.all.push(e); else map.set(key, { key, first: e, all: [e] });
    }
    return [...map.values()];
  }, [data]);
  const of = (s) => groups.filter(g => g.first.source === s);
  const list = source === 'all' ? groups : of(source);
  const [rows, more] = useShowMore(list, 20, source);

  if (isLoading) return <Waiting />;
  if (isError) return <LoadFailed what="errors" error={error} onRetry={refetch} />;
  if (!groups.length) return <Empty>No errors recorded.</Empty>;
  return <>
    <div className="cx-tools">
      <Chips value={source} onChange={setSource} items={[{ id: 'all', label: 'All', count: groups.length }, { id: 'BACKEND', label: 'Server', count: of('BACKEND').length }, { id: 'FRONTEND', label: 'Screen', count: of('FRONTEND').length }]} />
    </div>
    {rows.length === 0 ? <Empty>None of these.</Empty> : (
      <div className="cx-list" data-testid="app-errors" style={{ '--cols': 'minmax(0, 1fr) 150px 90px' }}>
        {rows.map(({ key, first: e, all }) => {
          const isOpen = open === key;
          const place = e.source === 'FRONTEND' ? 'on their screen' : 'on the server';
          const details = [e.route, e.statusCode && `Status ${e.statusCode}`, e.message, e.stack].filter(Boolean).join('\n\n');
          return (
            <React.Fragment key={key}>
              <button type="button" className="cx-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : key)}>
                <span><span className="cx-nm" title={headline(e.message)}>{headline(e.message)}</span><span className="cx-s">{shop(e.clientId)}, {place}</span></span>
                <span className="cx-x cx-s">{ago(e.createdAt)}</span>
                <span className="cx-r"><Tag tone={e.source === 'BACKEND' ? 'red' : 'amb'}>{all.length === 1 ? 'Once' : `${all.length} times`}</Tag></span>
              </button>
              {isOpen && (
                <div className="cx-open">
                  <dl className="cx-kv">
                    <dt>Last time</dt><dd>{when(e.createdAt)}</dd>
                    {all.length > 1 && <><dt>Also at</dt><dd>{all.slice(1, 6).map(x => `${dayName(x.createdAt)}, ${clock(x.createdAt)}${x.route && x.route !== e.route ? ` (${x.route.split('?')[0]})` : ''}`).join('; ')}{all.length > 6 ? `; and ${all.length - 6} more` : ''}</dd></>}
                    {e.userEmail && <><dt>Person</dt><dd>{e.userEmail}</dd></>}
                  </dl>
                  <pre className="cx-code" tabIndex={0}>{details}</pre>
                  <div className="cx-btns" style={{ marginTop: 0 }}>
                    <CopyButton text={details}>Copy details</CopyButton>
                    {e.clientId && <Link className="btn-secondary" to={`/platformconsole/clients/${e.clientId}`}>Open this shop</Link>}
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    )}
    {more}
  </>;
}
