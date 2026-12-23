import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import LoadFailed from '../../components/LoadFailed';
import { useAdminClients, useAdminOffersHealth, useAdminTillHealth } from '../../hooks/admin/useAdminConsole';
import { Chips, ConsolePage, Empty, Tabs, Tag, Waiting, ago, useShopNames, useShowMore, when } from '../../components/admin/ConsoleKit';
import { formatINR } from '../../utils/formatUtils';

/**
 * How every shop is doing, worst first: its stock, the bills its tills send, its offers and Shopify (three pages until
 * 23 Dec 2026). Read only: a refused bill is fixed by the owner at the till, a parked order in the shop's Shopify panel.
 */
const TABS = [{ id: 'stock', label: 'Stock' }, { id: 'tills', label: 'Tills' }, { id: 'offers', label: 'Offers and Shopify' }];
const GUIDE = <>
  <p>Shops that need somebody come first in every tab.</p>
  <p><b>Stock</b>: products on sale, what the stock is worth, and stock alerts the shop has not cleared.</p>
  <p><b>Tills, refused</b>: Inventory would not take the bill. The till holds every later bill behind it until the owner fixes it at the till: More, Inventory link, then try again or leave the bill out.</p>
  <p><b>Tills, stuck</b>: a bill has waited more than 5 minutes. That is our side: check the server is running.</p>
  <p><b>Offers and Shopify</b>: offers Shopify refused, orders waiting for a location or product to be matched, offers with no codes left, and roles missing an offer permission.</p>
</>;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const Filter = ({ show, setShow, help, all, word = 'Need help' }) => (
  <div className="cx-tools"><Chips value={show} onChange={setShow} items={[{ id: 'help', label: word, count: help }, { id: 'all', label: 'All shops', count: all }]} /></div>
);

export default function ShopHealthPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(t => t.id === params.get('tab')) ? params.get('tab') : 'stock';
  return (
    <ConsolePage title="Shop health" guide={GUIDE}>
      <Tabs label="What to check" items={TABS} value={tab} onChange={id => setParams(id === 'stock' ? {} : { tab: id }, { replace: true })} />
      {tab === 'stock' ? <Stock /> : tab === 'tills' ? <Tills /> : <Offers />}
    </ConsolePage>
  );
}

function Stock() {
  const { data, isLoading, isError, error, refetch } = useAdminClients();
  const [show, setShow] = useState('help');
  const all = (data ?? []).filter(c => (c.modules ?? ['inventory']).includes('inventory')).sort((a, b) => b.activeAlertCount - a.activeAlertCount);
  const help = all.filter(c => c.activeAlertCount > 0);
  const [rows, more] = useShowMore(show === 'help' ? help : all, 25, show);
  if (isLoading) return <Waiting />;
  if (isError) return <LoadFailed what="stock health" error={error} onRetry={refetch} />;
  return <>
    <Filter show={show} setShow={setShow} help={help.length} all={all.length} word="With alerts" />
    {!rows.length ? <Empty>No shop has a stock alert open.</Empty> : (
      <div className="cx-list" style={{ '--cols': 'minmax(0, 1.6fr) 1fr 1fr 120px' }}>
        <div className="cx-hd"><span>Shop</span><span>Products on sale</span><span>Stock value</span><span>Alerts</span></div>
        {rows.map(c => (
          <Link key={c.clientId} className="cx-row" to={`/platformconsole/clients/${c.clientId}`}>
            <span className="cx-nm">{c.shopName || c.clientId}</span>
            <span className="cx-h cx-num">{c.activeProductCount}</span>
            <span className="cx-x cx-num">{formatINR(c.inventoryValue)}</span>
            <span className="cx-r">{c.activeAlertCount ? <Tag tone={c.activeAlertCount > 20 ? 'red' : 'amb'}>{plural(c.activeAlertCount, 'alert')}</Tag> : <Tag tone="ok">All fine</Tag>}</span>
          </Link>
        ))}
      </div>
    )}
    {more}
  </>;
}

const TILL = { STUCK: ['red', 'Stuck'], CHECK: ['amb', 'Check'], NO_BILLS: ['', 'No bills yet'], OK: ['ok', 'Working'] };
const KIND = { 'sale.completed': 'Sale', 'sale.returned': 'Return', 'sale.exchanged': 'Exchange', 'payment.updated': 'Payment', 'order.written_off': 'Write-off' };

function Tills() {
  const { data, isLoading, isError, error, refetch } = useAdminTillHealth();
  const shop = useShopNames();
  const [picked, setShow] = useState(null);
  const [open, setOpen] = useState(null);
  const all = data?.clients ?? [];
  const help = all.filter(c => c.state === 'STUCK' || c.state === 'CHECK');
  const show = picked ?? (help.length ? 'help' : 'all');
  const [rows, more] = useShowMore(show === 'help' ? help : all, 25, show);
  if (isLoading) return <Waiting />;
  if (isError) return <LoadFailed what="till link health" error={error} onRetry={refetch} />;
  if (!all.length) return <Empty>No shop has connected a till yet.</Empty>;
  return <>
    <Filter show={show} setShow={setShow} help={help.length} all={all.length} />
    {!rows.length ? <Empty>Every till is sending its bills.</Empty> : (
      <div className="cx-list" data-testid="till-health" style={{ '--cols': 'minmax(0, 1.5fr) 80px 150px minmax(0, 1.2fr) 120px' }}>
        <div className="cx-hd"><span>Shop</span><span>Tills</span><span>Last bill in</span><span>Bills</span><span>State</span></div>
        {rows.map(c => {
          const [tone, word] = TILL[c.state];
          const isOpen = open === c.clientId;
          const bills = [c.waiting && `${c.waiting} waiting`, c.stuck && `${c.stuck} stuck`, c.refused7d && `${c.refused7d} refused in 7 days`].filter(Boolean).join(', ');
          return (
            <React.Fragment key={c.clientId}>
              <button type="button" className="cx-row" data-client={c.clientId} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.clientId)}>
                <span className="cx-nm">{shop(c.clientId)}</span>
                <span className="cx-h">{c.tills || 'None'}</span>
                <span className="cx-h cx-s">{ago(c.lastBillAt)}</span>
                <span className="cx-x">{bills || 'All sent'}</span>
                <span className="cx-r"><Tag tone={tone}>{word}</Tag></span>
              </button>
              {isOpen && (
                <div className="cx-open">
                  {c.problems.length === 0 && <span>No bill is stuck or refused. Last bill in: {when(c.lastBillAt)}. {c.tills ? plural(c.tills, 'till') : 'No till'} linked.</span>}
                  {c.problems.map(p => (
                    <div key={`${p.kind}:${p.invoiceNo}`}>
                      <b>{p.invoiceNo}</b> {KIND[p.kind] ?? p.kind}, {when(p.receivedAt)} <Tag tone={p.status === 'REJECTED' ? 'amb' : 'red'}>{p.status === 'REJECTED' ? 'Refused' : 'Stuck'}</Tag>
                      <div className="cx-s cx-wrap">{[p.answer, p.detail].filter(Boolean).join(': ') || 'No reason given'}{p.attempts > 1 ? `. Tried ${p.attempts} times` : ''}</div>
                    </div>
                  ))}
                  <div><Link className="btn-secondary" to={`/platformconsole/clients/${c.clientId}`}>Open this shop</Link></div>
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

const COPY = { SYNCED: 'on Shopify', PENDING: 'waiting to copy', FAILED: 'failed', DRIFTED: 'changed in Shopify', UNSUPPORTED: "can't be copied", REMOVING: 'being removed' };
// Why a Shopify order is waiting, said for one or for several.
const REASON = {
  UNMAPPED_LOCATION: ['location not paired', 'locations not paired'], UNMAPPED_VARIANT: ['product not matched', 'products not matched'],
  CURRENCY_MISMATCH: ['in the wrong currency', 'in the wrong currency'], NOT_SYNCED: ['not synced yet', 'not synced yet'],
  UNCLAIMED_INSTALL: ['store not claimed', 'store not claimed'], RECONCILE_MISMATCH: ['totals disagree', 'totals disagree'], FAILED: ['failed', 'failed']
};
const reason = (r, n) => `${n} ${(REASON[r] ?? [r.toLowerCase(), r.toLowerCase()])[n === 1 ? 0 : 1]}`;

function Offers() {
  const { data, isLoading, isError, error, refetch } = useAdminOffersHealth();
  const shop = useShopNames();
  const [picked, setShow] = useState(null);
  const [open, setOpen] = useState(null);
  const all = data?.clients ?? [];
  const help = all.filter(c => c.attention.length > 0);
  const show = picked ?? (help.length ? 'help' : 'all');
  const [rows, more] = useShowMore(show === 'help' ? help : all, 25, show);
  if (isLoading) return <Waiting />;
  if (isError) return <LoadFailed what="offers and Shopify health" error={error} onRetry={refetch} />;
  const p = data?.platform;
  const waiting = p ? p.shopifyOrdersWaiting + p.shopifyOrdersUnclaimed : 0;
  return <>
    {p && (
      <div className="cx-box" style={{ marginBottom: 14 }}>
        <b>{plural(p.offersRunning, 'offer')} running, used {plural(p.usesLast30Days, 'time')} in 30 days, {formatINR(p.discountGivenLast30Days)} given off</b>
        <p>Shopify: {p.shopifyCopiesFailing ? `${plural(p.shopifyCopiesFailing, 'offer copy', 'offer copies')} failing` : 'every offer copy is fine'}, {waiting ? `${plural(waiting, 'order')} waiting` : 'no order waiting'}.
          {p.shopifyOrdersUnclaimed > 0 && ` ${plural(p.shopifyOrdersUnclaimed, 'order')} came from a store no shop has claimed yet.`}</p>
      </div>
    )}
    <Filter show={show} setShow={setShow} help={help.length} all={all.length} />
    {!rows.length ? <Empty>{all.length ? 'Nothing needs help.' : 'No shops yet.'}</Empty> : (
      <div className="cx-list" data-testid="offers-health" style={{ '--cols': 'minmax(0, 1.4fr) 1fr 1.2fr 130px' }}>
        <div className="cx-hd"><span>Shop</span><span>Offers</span><span>Last 30 days</span><span>State</span></div>
        {rows.map(c => {
          const isOpen = open === c.clientId;
          const offers = c.offers.total === 0 ? 'No offers' : [`${c.offers.running} running`, c.offers.scheduled && `${c.offers.scheduled} starting later`, c.offers.waiting && `${c.offers.waiting} draft or paused`].filter(Boolean).join(', ');
          const copies = Object.entries(c.shopify.copies).map(([s, n]) => `${n} ${COPY[s] ?? s.toLowerCase()}`);
          return (
            <React.Fragment key={c.clientId}>
              <button type="button" className="cx-row" data-client={c.clientId} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.clientId)}>
                <span className="cx-nm">{shop(c.clientId)}</span>
                <span className="cx-x">{c.offers.total ? `${c.offers.running} running` : 'No offers'}</span>
                <span className="cx-h">{c.last30Days.uses ? `${plural(c.last30Days.uses, 'use')}, ${formatINR(c.last30Days.discountGiven)} off` : 'Not used'}</span>
                <span className="cx-r">{c.attention.length ? <Tag tone="red">{c.attention.length} to fix</Tag> : <Tag tone="ok">All fine</Tag>}</span>
              </button>
              {isOpen && (
                <div className="cx-open">
                  {c.attention.map(a => <div key={a} style={{ display: 'flex', gap: 10 }}><span className="cx-dot bad" /><span>{a}</span></div>)}
                  <dl className="cx-kv">
                    {c.rolesMissingOfferPermissions.length > 0 && <><dt>Roles to fix</dt><dd>{c.rolesMissingOfferPermissions.join('; ')}</dd></>}
                    <dt>Offers</dt><dd>{offers}</dd>
                    <dt>Last 30 days</dt><dd>{c.last30Days.uses ? `${plural(c.last30Days.uses, 'use')} on ${plural(c.last30Days.ordersWithOffers, 'order')}, ${formatINR(c.last30Days.discountGiven)} off` : 'Not used'}</dd>
                    <dt>Discount by hand</dt><dd>{c.tillLimitPercent == null ? 'No limit at the till' : `Up to ${c.tillLimitPercent}% at the till`}</dd>
                    <dt>Shopify</dt><dd>{[...copies, c.shopify.ordersWaiting > 0 && `${plural(c.shopify.ordersWaiting, 'order')} waiting: ${Object.entries(c.shopify.ordersWaitingByReason).map(([r, n]) => reason(r, n)).join(', ')}`].filter(Boolean).join('; ') || 'Nothing on Shopify'}</dd>
                  </dl>
                  <div><Link className="btn-secondary" to={`/platformconsole/clients/${c.clientId}`}>Open this shop</Link></div>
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
