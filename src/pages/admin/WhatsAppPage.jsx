import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, RefreshCw } from 'lucide-react';
import { useAdminWhatsApp, useLinkScaleezyWhatsApp, useReconnectScaleezyWhatsApp } from '../../hooks/admin/useAdminConsole';
import { ConsolePage, Empty, Tag, Waiting, ago, dayName } from '../../components/admin/ConsoleKit';

/**
 * ScaleEzy's own WhatsApp number (sign-up codes, "your shop's WhatsApp is disconnected", etc.):
 * see it, reconnect it, or link it again -- without running a script against the service.
 * Below it, every shop's number, so a platform admin can see at a glance who has dropped.
 *
 * Inventory reaches the service with its own module key, granted only "may manage ScaleEzy's
 * number" -- never the service's admin key. Phones are masked by the service; nothing here shows
 * a message.
 */

const QR_REFRESH_MS = 18_000;      // a QR lives about 20 s
const LINK_GIVE_UP_MS = 4 * 60_000;

const STATUS = { CONNECTED: ['ok', 'Connected'], LINKING: ['amb', 'Linking'], DISCONNECTED: ['red', 'Disconnected'], LOGGED_OUT: ['red', 'Logged out'], NOT_LINKED: ['', 'Not linked'] };
const Pill = ({ status }) => { const [tone, word] = STATUS[status] ?? STATUS.NOT_LINKED; return <Tag tone={tone}>{word}</Tag>; };
const GUIDE = <>
  <p><b>ScaleEzy's number</b> sends our own messages: sign-up codes, and “your shop's WhatsApp is disconnected”.</p>
  <p><b>Reconnect</b> wakes it up again and keeps the link, so there is nothing to scan. Try it first.</p>
  <p><b>Link again</b> is for a phone that was logged out or replaced.</p>
  <p><b>Shop numbers</b> are linked by each shop in its own Settings, WhatsApp. They are only shown here.</p>
</>;

function LinkPanel({ connected, onDone }) {
  const link = useLinkScaleezyWhatsApp();
  const [method, setMethod] = useState('qr');
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState(null);
  const [phoneProblem, setPhoneProblem] = useState(null);
  const [startedAt, setStartedAt] = useState(null);
  const attempt = useRef(0);

  const start = (m = method) => {
    // Said in words, the server's own rule: a button that only switched itself off looked broken.
    if (m === 'code' && phone.replace(/\D/g, '').length < 10) { setPhoneProblem('Type ScaleEzy’s WhatsApp number, 10 digits, to get a pairing code.'); return; }
    const mine = ++attempt.current;
    if (!startedAt) setStartedAt(Date.now());
    link.mutate({ method: m, phone: m === 'code' ? phone : undefined }, {
      onSuccess: (r) => { if (mine === attempt.current) setResult(r); },
    });
  };
  const cancel = () => { attempt.current++; setResult(null); setStartedAt(null); onDone(); };

  useEffect(() => { if (connected && result) cancel(); }, [connected]); // linked: close the panel
  // A QR lives about 20 s: ask for a fresh one until linked, and give up after a few minutes.
  useEffect(() => {
    if (!result?.qr || connected) return undefined;
    if (startedAt && Date.now() - startedAt > LINK_GIVE_UP_MS) return undefined;
    const t = setTimeout(() => start('qr'), QR_REFRESH_MS);
    return () => clearTimeout(t);
  }, [result, connected]);

  const gaveUp = startedAt && Date.now() - startedAt > LINK_GIVE_UP_MS && !connected;
  return (
    <div style={{ marginTop: 18 }}>
      {!result && (
        <div className="cx-pw">
          <div className="cx-pick" role="radiogroup" aria-label="How to link">
            <button type="button" role="radio" aria-checked={method === 'qr'} onClick={() => { setMethod('qr'); setPhoneProblem(null); }}><b>QR code</b><span>Scan it with ScaleEzy's phone</span></button>
            <button type="button" role="radio" aria-checked={method === 'code'} onClick={() => setMethod('code')}><b>Pairing code</b><span>Type it on ScaleEzy's phone</span></button>
          </div>
          {method === 'code' && <label className="cx-field">ScaleEzy's WhatsApp number
            <input className="input-field" inputMode="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setPhoneProblem(null); }} />
            {phoneProblem && <small role="alert" style={{ color: 'var(--cx-red)' }}>{phoneProblem}</small>}
          </label>}
          <div className="cx-btns">
            <button type="button" className="btn-primary" disabled={link.isPending} onClick={() => start()}>{link.isPending && <Loader2 size={16} className="animate-spin" />}{method === 'qr' ? 'Show QR code' : 'Get pairing code'}</button>
            <button type="button" className="btn-secondary" onClick={cancel}>Cancel</button>
          </div>
          {link.isPending && <p className="cx-say">Asking WhatsApp. This can take half a minute.</p>}
        </div>
      )}
      {result?.status === 'CONNECTED' && <p>It is already connected. Nothing to do.</p>}
      {result?.qr && !gaveUp && (
        <div className="cx-qr">
          <img src={result.qr} alt="QR code to link ScaleEzy's WhatsApp" />
          <div>On ScaleEzy's phone open <b>WhatsApp, Settings, Linked devices, Link a device</b> and scan this. A new code comes every 18 seconds, and this page sees by itself when it is linked.
            <div className="cx-btns"><button type="button" className="btn-secondary" onClick={cancel}>Cancel</button></div></div>
        </div>
      )}
      {result?.pairingCode && (
        <div className="cx-pw">
          <div className="cx-secret" style={{ fontSize: 26, letterSpacing: 4 }}>{result.pairingCode}</div>
          <p className="cx-say">On ScaleEzy's phone open <b>WhatsApp, Settings, Linked devices, Link a device, Link with phone number instead</b> and type this code.</p>
          <div className="cx-btns"><button type="button" className="btn-secondary" onClick={cancel}>Cancel</button></div>
        </div>
      )}
      {gaveUp && <><p>Not linked after 4 minutes.</p><div className="cx-btns"><button type="button" className="btn-primary" onClick={() => { setStartedAt(Date.now()); start('qr'); }}>Try again</button><button type="button" className="btn-secondary" onClick={cancel}>Cancel</button></div></>}
    </div>
  );
}

export default function WhatsAppPage() {
  const [linking, setLinking] = useState(false);
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminWhatsApp({ poll: linking });
  const reconnect = useReconnectScaleezyWhatsApp();
  const sc = data?.scaleezy;

  return (
    <ConsolePage title="WhatsApp" guide={GUIDE} action={<button type="button" className="btn-secondary" onClick={() => refetch()} disabled={isFetching}><RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} /> Refresh</button>}>
      {isLoading && <Waiting />}
      {(isError || data?.problem) && <Empty>{data?.problem || error?.response?.data?.message || 'The WhatsApp service could not be reached just now.'}</Empty>}
      {data && !data.problem && <>
        <section className="cx-box">
          <div className="cx-line" style={{ padding: 0 }}><h2>ScaleEzy's number</h2><Pill status={sc?.status ?? 'NOT_LINKED'} /></div>
          <p>{sc?.phone || 'No number'}{sc?.linkedAt ? `, linked ${dayName(sc.linkedAt)}` : ''}. Last seen: {ago(sc?.lastSeenAt)}.{sc?.queued ? ` ${sc.queued} waiting to send.` : ''}</p>
          {!linking && (
            <div className="cx-btns">
              <button type="button" className="btn-secondary" disabled={!sc || reconnect.isPending} onClick={() => reconnect.mutate()}>{reconnect.isPending && <Loader2 size={16} className="animate-spin" />} Reconnect</button>
              <button type="button" className="btn-secondary" onClick={() => setLinking(true)}>Link again</button>
            </div>
          )}
          {linking && <LinkPanel connected={sc?.status === 'CONNECTED'} onDone={() => setLinking(false)} />}
        </section>
        <h2 className="cx-day">Shop numbers</h2>
        {data.shops.length === 0 ? <Empty>No shop has linked a number yet.</Empty> : (
          <div className="cx-list" style={{ '--cols': 'minmax(0, 1.5fr) minmax(0, 1fr) 140px 90px 120px' }}>
            <div className="cx-hd"><span>Shop</span><span>Number</span><span>Last seen</span><span>Waiting</span><span>State</span></div>
            {data.shops.map(s => (
              <Link key={s.clientId} className="cx-row" to={`/platformconsole/clients/${s.clientId}`}>
                <span className="cx-nm">{s.businessName || s.clientId}</span>
                <span className="cx-x">{s.phone || 'No number'}{s.queued ? <span className="cx-m">, {s.queued} waiting</span> : null}</span>
                <span className="cx-h cx-s">{ago(s.lastSeenAt)}</span>
                <span className="cx-h">{s.queued || 0}</span>
                <span className="cx-r"><Pill status={s.status} /></span>
              </Link>
            ))}
          </div>
        )}
      </>}
    </ConsolePage>
  );
}
