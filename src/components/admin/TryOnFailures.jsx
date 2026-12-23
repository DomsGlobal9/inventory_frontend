import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import LoadFailed from '../LoadFailed';
import Select from '../common/Select';
import { useAdminTryOnFailures } from '../../hooks/admin/useAdminConsole';
import { CopyButton, Empty, Search, Waiting, ago, useShopNames, useShowMore, when } from './ConsoleKit';

/**
 * Platform Console → Errors → Try-on.
 *
 * Shops only ever see a friendly sentence when a try-on fails. This is the far end's real reason,
 * next to what the shop was told -- so "the photo studio could not be reached" turns out to be
 * "429 monthly spending cap" here, not in a server log that has already rolled away.
 */
const SERVICE = { CATALOG_TRYON: 'Model photos', SHOPPER_TRYON: 'Customer try-on' };
const PLACE = { PHOTO_JOB: 'Photo job', CATALOG_STREAM: 'Model photos (live)', SHOP_PAGE: 'Online shop', COUNTER: 'Counter', STOREFRONT: 'Website' };

export default function TryOnFailures() {
  // A shop's console page links here with ?shop=&service= already chosen.
  const [params] = useSearchParams();
  const shop = useShopNames();
  const [service, setService] = useState(params.get('service') ?? '');
  const [clientId, setClientId] = useState(params.get('shop') ?? '');
  const [days, setDays] = useState([1, 7, 30, 90].includes(Number(params.get('days'))) ? Number(params.get('days')) : 7);
  const [open, setOpen] = useState(null);
  const { data, isLoading, isError, error, refetch } = useAdminTryOnFailures({ service: service || undefined, clientId: clientId.trim() || undefined, days });
  const [rows, more] = useShowMore(data?.rows ?? [], 25, `${service}|${clientId}|${days}`);
  const day = data?.lastDay;

  return (
    <div>
      {data?.outage && (
        <div role="alert" className="cx-box" style={{ marginBottom: 14, background: 'var(--cx-red-bg)', color: 'var(--cx-red)' }}>
          <b>{data.outage.failures} failures in the last hour</b> across {data.outage.shops} shop{data.outage.shops === 1 ? '' : 's'}
          {data.outage.topReason ? <>, mostly “{data.outage.topReason}”</> : null}. The photo studio itself may be down or out of allowance.
        </div>
      )}
      {day && (
        <div className="cx-box" style={{ marginBottom: 14 }}>
          <b>{day.total} failed in the last 24 hours</b>
          <p>Model photos {day.byService.CATALOG_TRYON}, customer try-on {day.byService.SHOPPER_TRYON}.
            {day.topReasons.length > 0 && <span className="cx-wrap"> Mostly: {day.topReasons.map(r => `${r.reason} (${r.count})`).join('; ')}.</span>}</p>
        </div>
      )}
      <div className="cx-tools">
        <Search value={clientId} onChange={setClientId} label="Shop id, or leave empty for all" />
        <Select className="input-field" aria-label="Service" value={service} onChange={e => setService(e.target.value)} style={{ width: 'auto' }}>
          <option value="">All services</option>
          <option value="CATALOG_TRYON">Model photos</option>
          <option value="SHOPPER_TRYON">Customer try-on</option>
        </Select>
        <Select className="input-field" aria-label="Period" value={days} onChange={e => setDays(Number(e.target.value))} style={{ width: 'auto' }}>
          {[1, 7, 30, 90].map(d => <option key={d} value={d}>{d === 1 ? 'Last 24 hours' : `Last ${d} days`}</option>)}
        </Select>
      </div>

      {isLoading ? <Waiting /> : isError ? <LoadFailed what="try-on failures" error={error} onRetry={refetch} />
        : rows.length === 0 ? <Empty>No try-on failed in this period. Failures are kept for 90 days.</Empty> : (
          <div className="cx-list" data-testid="tryon-failures" style={{ '--cols': 'minmax(0, 1.6fr) minmax(0, 1fr) 140px' }}>
            {rows.map(f => {
              const isOpen = open === f.id;
              const what = f.jobKind === 'COLOUR' ? 'Colour photos' : SERVICE[f.service] ?? f.service;
              const reason = [[f.httpStatus, f.code].filter(Boolean).join(' '), f.error].filter(Boolean).join(': ');
              return (
                <React.Fragment key={f.id}>
                  <button type="button" className="cx-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : f.id)}>
                    <span><span className="cx-nm">{reason}</span><span className="cx-s">{shop(f.clientId)}</span></span>
                    <span className="cx-h">{what}</span>
                    <span className="cx-r cx-s">{ago(f.createdAt)}</span>
                  </button>
                  {isOpen && (
                    <div className="cx-open">
                      <dl className="cx-kv">
                        <dt>When</dt><dd>{when(f.createdAt)}</dd>
                        <dt>What</dt><dd>{what}, {PLACE[f.place] ?? f.place}</dd>
                        <dt>The shop was told</dt><dd>{f.shownMessage || 'Nothing'}</dd>
                        {f.productId && <><dt>Product</dt><dd>{f.productId}</dd></>}
                        {f.jobId && <><dt>Job</dt><dd>{f.jobId}{f.attempt ? `, attempt ${f.attempt}` : ''}</dd></>}
                      </dl>
                      <pre className="cx-code" tabIndex={0}>{reason}</pre>
                      <div className="cx-btns" style={{ marginTop: 0 }}>
                        <CopyButton text={reason}>Copy the error</CopyButton>
                        <Link className="btn-secondary" to={`/platformconsole/clients/${f.clientId}`}>Open this shop</Link>
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}
      {more}
    </div>
  );
}
