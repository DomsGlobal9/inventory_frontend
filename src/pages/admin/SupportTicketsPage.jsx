import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Send } from 'lucide-react';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import LoadFailed from '../../components/LoadFailed';
import Select from '../../components/common/Select';
import { useAdminSupportTickets, useAdminSupportTicket, useAdminSendSupportMessage, useAdminUpdateTicketStatus } from '../../hooks/admin/useAdminConsole';
import { Chips, ConsolePage, Empty, Tag, Waiting, ago, roleName, useShopNames, useShowMore, when } from '../../components/admin/ConsoleKit';

const STATUS = { OPEN: ['red', 'Open'], IN_PROGRESS: ['amb', 'Working on it'], RESOLVED: ['ok', 'Solved'], CLOSED: ['', 'Closed'] };
const GUIDE = <><p>Every question and problem shops send from Help, newest first. New messages come in by themselves.</p><p>Open one to answer it, and set how it is going so the shop knows.</p></>;

function Ticket({ ticketId, onBack }) {
  const { data: ticket, isLoading, isError, error, refetch } = useAdminSupportTicket(ticketId);
  const shop = useShopNames();
  const [reply, setReply] = useState('');
  const { admin } = usePlatformAdmin();
  const send = useAdminSendSupportMessage(ticketId, admin?.name, text => setReply(typed => (typed ? `${typed} ${text}` : text)));
  const change = useAdminUpdateTicketStatus();
  // Follow the conversation down as it grows, but only when the reader is already at the bottom: somebody who has
  // scrolled up to re-read is not pulled back down by every refresh.
  const box = useRef(null);
  const atBottom = useRef(true);
  const count = ticket?.messages?.length ?? 0;
  useEffect(() => {
    // After paint: before it, scrollHeight does not include the message just added.
    const raf = requestAnimationFrame(() => { if (box.current && atBottom.current) box.current.scrollTop = box.current.scrollHeight; });
    return () => cancelAnimationFrame(raf);
  }, [count]);

  if (isLoading || !ticket) return <ConsolePage title="Support" onBack={onBack}>{isError ? <LoadFailed what="this ticket" error={error} onRetry={refetch} /> : <Waiting />}</ConsolePage>;
  const status = change.isPending ? change.variables?.status ?? ticket.status : ticket.status;
  const submit = (e) => {
    e.preventDefault();
    if (!reply.trim()) return;
    atBottom.current = true; // your own message is always brought into view
    send(reply.trim());
    setReply('');
  };
  return (
    <ConsolePage title={ticket.subject} onBack={onBack}>
      <div className="cx-tools" style={{ justifyContent: 'space-between' }}>
        <div style={{ minWidth: 0, flex: '1 1 260px' }}>
          <Link className="cx-link" to={`/platformconsole/clients/${ticket.clientId}`}>{shop(ticket.clientId)}</Link>
          <span className="cx-s cx-wrap">{ticket.createdByName}, {ticket.createdByEmail}</span>
          <span className="cx-s cx-wrap">{roleName(ticket.category)}, {ticket.priority.toLowerCase()} priority</span>
        </div>
        <div style={{ width: 170 }}>
          <Select className="input-field" aria-label="How it is going" value={status} disabled={change.isPending} onChange={e => change.mutate({ ticketId, status: e.target.value })}>
            {Object.keys(STATUS).map(s => <option key={s} value={s}>{STATUS[s][1]}</option>)}
          </Select>
        </div>
      </div>
      <div className="cx-chat">
        <div className="cx-chat-in" ref={box} tabIndex={0} aria-label="Messages" onScroll={() => { const el = box.current; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
          {ticket.messages.map(m => (
            <div key={m.id} className={`cx-msg${m.authorType === 'PLATFORM_ADMIN' ? ' me' : ''}`}><small>{m.authorName}, {m.pending ? <Clock size={12} role="img" aria-label="Sending" /> : when(m.createdAt)}</small><div>{m.body}</div></div>
          ))}
        </div>
        <form onSubmit={submit}>
          <input type="text" className="input-field" value={reply} onChange={e => setReply(e.target.value)} placeholder="Write an answer" aria-label="Write an answer" />
          <button type="submit" className="btn-primary" aria-label="Send" disabled={!reply.trim()} onMouseDown={e => e.preventDefault()}><Send size={18} /></button>
        </form>
      </div>
    </ConsolePage>
  );
}

export default function SupportTicketsPage() {
  const { data, isLoading, isError, error, refetch } = useAdminSupportTickets();
  const shop = useShopNames();
  // The open ticket is in the address, so the phone's own Back button closes it.
  const [params, setParams] = useSearchParams();
  const [show, setShow] = useState('all');
  const all = data ?? [];
  const going = all.filter(t => t.status === 'OPEN' || t.status === 'IN_PROGRESS');
  const list = { all, going, done: all.filter(t => !going.includes(t)) }[show];
  const [rows, more] = useShowMore(list, 25, show);
  if (params.get('ticket')) return <Ticket ticketId={params.get('ticket')} onBack={() => setParams({})} />;

  return (
    <ConsolePage title="Support" guide={GUIDE}>
      {isLoading ? <Waiting /> : isError ? <LoadFailed what="support tickets" error={error} onRetry={refetch} /> : <>
        <div className="cx-tools"><Chips value={show} onChange={setShow} items={[{ id: 'all', label: 'All', count: all.length }, { id: 'going', label: 'Waiting for us', count: going.length }, { id: 'done', label: 'Done', count: all.length - going.length }]} /></div>
        {!rows.length ? <Empty>{all.length ? 'Nothing here.' : 'No shop has asked for help.'}</Empty> : (
          <div className="cx-list" style={{ '--cols': 'minmax(0, 1.7fr) minmax(0, 1fr) 130px 120px' }}>
            {rows.map(t => (
              <button key={t.id} type="button" className="cx-row" onClick={() => setParams({ ticket: t.id })}>
                <span><span className="cx-nm">{t.subject}</span><span className="cx-s">{shop(t.clientId)}</span></span>
                <span className="cx-h">{['URGENT', 'HIGH'].includes(t.priority) ? <Tag tone={t.priority === 'URGENT' ? 'red' : 'amb'}>{t.priority === 'URGENT' ? 'Urgent' : 'High priority'}</Tag> : null}</span>
                <span className="cx-h cx-s">{ago(t.updatedAt)}</span>
                <span className="cx-r"><Tag tone={(STATUS[t.status] ?? STATUS.OPEN)[0]}>{(STATUS[t.status] ?? STATUS.OPEN)[1]}</Tag></span>
              </button>
            ))}
          </div>
        )}
        {more}
      </>}
    </ConsolePage>
  );
}
