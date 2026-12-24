import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import LoadFailed from '../../components/LoadFailed';
import Select from '../../components/common/Select';
import Chat, { PHONE } from '../../components/support/Chat';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useAdminSupportTickets, useAdminSupportTicket, useAdminSendSupportMessage, useAdminUpdateTicketStatus } from '../../hooks/admin/useAdminConsole';
import { Chips, ConsolePage, Empty, Tag, Waiting, ago, roleName, useShopNames, useShowMore } from '../../components/admin/ConsoleKit';

const STATUS = { OPEN: ['red', 'Open'], IN_PROGRESS: ['amb', 'Working on it'], RESOLVED: ['ok', 'Solved'], CLOSED: ['', 'Closed'] };
const GUIDE = <><p>Every question and problem shops send from Help, newest first. New messages come in by themselves.</p><p>Open one to answer it, and set how it is going so the shop knows.</p></>;

function Ticket({ ticketId, onBack }) {
  const { data: ticket, isLoading, isError, error, refetch } = useAdminSupportTicket(ticketId);
  const shop = useShopNames();
  const phone = useMediaQuery(PHONE);
  const [reply, setReply] = useState('');
  const { admin } = usePlatformAdmin();
  const send = useAdminSendSupportMessage(ticketId, admin?.name, text => setReply(typed => (typed ? `${typed} ${text}` : text)));
  const change = useAdminUpdateTicketStatus();

  if (isLoading || !ticket) return <ConsolePage title="Support" onBack={onBack}>{isError ? <LoadFailed what="this ticket" error={error} onRetry={refetch} /> : <Waiting />}</ConsolePage>;
  const status = change.isPending ? change.variables?.status ?? ticket.status : ticket.status;
  const who = `${ticket.createdByName}, ${ticket.createdByEmail}`, kind = `${roleName(ticket.category)}, ${ticket.priority.toLowerCase()} priority`;
  const shopLink = <Link className="cx-link" to={`/platformconsole/clients/${ticket.clientId}`}>{shop(ticket.clientId)}</Link>;
  const going = (
    <Select className="input-field" aria-label="How it is going" value={status} disabled={change.isPending} onChange={e => change.mutate({ ticketId, status: e.target.value })}>
      {Object.keys(STATUS).map(s => <option key={s} value={s}>{STATUS[s][1]}</option>)}
    </Select>
  );
  return (
    <ConsolePage title={ticket.subject} onBack={onBack}>
      {!phone && <div className="cx-tools" style={{ justifyContent: 'space-between' }}>
        <div style={{ minWidth: 0, flex: '1 1 260px' }}>
          {shopLink}
          <span className="cx-s cx-wrap">{who}</span>
          <span className="cx-s cx-wrap">{kind}</span>
        </div>
        <div style={{ width: 170 }}>{going}</div>
      </div>}
      <Chat console title={ticket.subject} under={shopLink} state={going} about={`${who}. ${kind}.`}
        messages={ticket.messages} mySide="PLATFORM_ADMIN" me={admin?.name}
        draft={reply} setDraft={setReply} onSend={send} placeholder="Write an answer" onBack={onBack} />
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
