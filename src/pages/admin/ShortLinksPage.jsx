import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import BottomSheet from '../../components/common/BottomSheet';
import { useAdminShortLink, useSetShortLinkBlocked } from '../../hooks/admin/useAdminConsole';
import { ConsolePage, Empty, Tag, Waiting, useShopNames, when } from '../../components/admin/ConsoleKit';

/**
 * Look up one short link by its code and, if it is used for something it should not be, switch it off for everybody.
 *
 * A lookup and not a list on purpose: every link belongs to one shop, and listing them would put every client's marketing
 * in front of someone asked about one complaint. The switch is the platform's: a link the shop switched off itself
 * (DISABLED_BY_SHOP) is never switched on from here, because that would overrule the owner on their own link.
 */
const STATE = { ACTIVE: ['ok', 'Working'], DISABLED_BY_PLATFORM: ['red', 'Switched off by ScaleEzy'], DISABLED_BY_SHOP: ['amb', 'Switched off by the shop'], EXPIRED: ['', 'Ended'] };
const MADE_BY = { campaigns: 'A WhatsApp campaign, sent before campaigns moved to CRM', 'reel-links': 'A reel link' };
const TARGET = { WHATSAPP: 'Chat with the shop', EXTERNAL: 'A web page', PRODUCT: 'A product page', SHOP: 'The shop page', CAMPAIGN: 'A campaign page' };
const GUIDE = <>
  <p>For when somebody reports a <b>go.scaleezy.com</b> link. Look it up, see where it goes, and switch it off if it should not be there.</p>
  <p><b>Switched off by the shop</b> is the owner's own choice, so it cannot be undone here. <b>Ended</b> is past its last day, 90 days unless the shop chose another.</p>
  <p>No customer is named here. A link holds no phone number, name or place.</p>
</>;

/** Accepts a bare code, a full go.scaleezy.com address, or either with stray spaces around it. */
function codeFrom(typed) {
  const last = typed.trim().replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() || '';
  return /^[A-Za-z0-9]{7}$/.test(last) ? last : '';
}

export default function ShortLinksPage() {
  const [typed, setTyped] = useState('');
  const [code, setCode] = useState('');
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const shop = useShopNames();
  const { data: link, isFetching, isError, error } = useAdminShortLink(code);
  const change = useSetShortLinkBlocked();
  const [tone, word] = STATE[link?.state] ?? STATE.ACTIVE;
  const bad = typed.trim() !== '' && !codeFrom(typed);

  return (
    <ConsolePage title="Short links" guide={GUIDE}>
      <div className="cx-stack">
        <form className="cx-box" role="search" onSubmit={e => { e.preventDefault(); if (codeFrom(typed)) setCode(codeFrom(typed)); }}>
          <label className="cx-field">Link or code
            <input className="input-field" value={typed} onChange={e => setTyped(e.target.value)} placeholder="go.scaleezy.com/x7Kq9Pm" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
            {bad && <small>A code is the 7 letters and numbers at the end of the link.</small>}
          </label>
          <div className="cx-btns"><button type="submit" className="btn-primary" disabled={!codeFrom(typed)}>Look it up</button></div>
        </form>
        {isFetching && <Waiting rows={3} />}
        {isError && !isFetching && <Empty>{error?.message || 'No link has that code.'}</Empty>}
        {link && !isFetching && (
          <section className="cx-box">
            <div className="cx-line" style={{ padding: 0, flexWrap: 'wrap' }}><h2 className="cx-wrap">{link.shortUrl || `go.scaleezy.com/${link.code}`}</h2><Tag tone={tone}>{word}</Tag></div>
            <dl className="cx-kv" style={{ marginTop: 16 }}>
              <dt>Shop</dt><dd><Link className="cx-link" to={`/platformconsole/clients/${link.clientId}`}>{shop(link.clientId)}</Link></dd>
              <dt>Goes to</dt><dd>{TARGET[link.targetType] ?? link.targetType}<br />{link.target}</dd>
              <dt>Made by</dt><dd>{MADE_BY[link.ownerModule] ?? link.ownerModule}{link.isTest ? ' (a test)' : ''}, {when(link.createdAt)}</dd>
              <dt>Works until</dt><dd>{link.expiresAt ? when(link.expiresAt) : 'No end date'}</dd>
              <dt>Taps</dt><dd>{link.tapCount} by people{link.botOpenCount ? `, ${link.botOpenCount} by link previews` : ''}{link.firstTapAt ? `. First ${when(link.firstTapAt)}, last ${when(link.lastTapAt)}` : ''}</dd>
              {link.disabledAt && <><dt>Switched off</dt><dd>{when(link.disabledAt)}{link.disabledNote ? `: ${link.disabledNote}` : ''}</dd></>}
            </dl>
            {link.state === 'DISABLED_BY_SHOP' ? <p style={{ marginTop: 14 }}>The shop switched this off itself, so only the shop can switch it on.</p> : (
              <div className="cx-btns">
                {link.state === 'DISABLED_BY_PLATFORM'
                  ? <button type="button" className="btn-primary" disabled={change.isPending} onClick={() => change.mutate({ code: link.code, block: false })}>{change.isPending && <Loader2 size={16} className="animate-spin" />} Switch it back on</button>
                  : <button type="button" className="btn-danger" onClick={() => setAsking(true)}>Switch this link off</button>}
              </div>
            )}
          </section>
        )}
      </div>
      {asking && (
        <BottomSheet title="Switch this link off?" onClose={() => { setAsking(false); setNote(''); }} foot={
          <button type="button" className="btn-danger" disabled={!note.trim() || change.isPending} onClick={() => change.mutate({ code: link.code, block: true, note }, { onSuccess: () => { setAsking(false); setNote(''); } })}>{change.isPending && <Loader2 size={16} className="animate-spin" />} Switch it off</button>}>
          <div className="cx-pw">
            <p className="cx-say">Everyone who taps it sees “This link is not available”. The shop is not told.</p>
            <label className="cx-field">Why?<textarea className="input-field" rows={3} value={note} onChange={e => setNote(e.target.value)} /><small>Kept in the audit log with your name.</small></label>
          </div>
        </BottomSheet>
      )}
    </ConsolePage>
  );
}
