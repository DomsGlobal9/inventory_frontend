import React, { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { firstMissingField, missingFieldMessage } from '../lib/formGuard';
import toast from 'react-hot-toast';
import LoadFailed from './LoadFailed';
import { LifeBuoy, Plus, ArrowLeft, Send, Loader2, Compass } from 'lucide-react';
import { useSupportTickets, useSupportTicket, useCreateSupportTicket, useSendSupportMessage } from '../hooks/useSupportTickets';
import Select from './common/Select';
import Chat, { PHONE } from './support/Chat';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { START_TOUR_EVENT } from './onboarding/WelcomeTour';


const STATUS_STYLE = {
  OPEN: { label: 'Open', color: 'var(--accent-danger)', bg: 'rgba(239, 68, 68, 0.1)' },
  IN_PROGRESS: { label: 'In Progress', color: 'var(--accent-gold)', bg: 'rgba(226, 193, 113, 0.1)' },
  RESOLVED: { label: 'Resolved', color: 'var(--accent-success)', bg: 'rgba(16, 185, 129, 0.1)' },
  CLOSED: { label: 'Closed', color: 'var(--text-secondary)', bg: 'var(--bg-input)' },
};

const CATEGORY_OPTIONS = [
  { value: 'BUG', label: 'Something is broken' },
  { value: 'QUESTION', label: 'How do I...' },
  { value: 'BILLING', label: 'Billing' },
  { value: 'FEATURE_REQUEST', label: 'Feature request' },
  { value: 'OTHER', label: 'Other' },
];

const PRIORITY_OPTIONS = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

function StatusBadge({ status }) {
  const s = STATUS_STYLE[status] || STATUS_STYLE.OPEN;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '3px 10px', background: s.bg, color: s.color, borderRadius: '6px', fontSize: '11px', fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 }}>
      {s.label}
    </span>
  );
}

function NewTicketForm({ onDone }) {
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('QUESTION');
  const [priority, setPriority] = useState('NORMAL');
  const createMutation = useCreateSupportTicket();

  const handleSubmit = async (e) => {
    e.preventDefault();
    // The browser no longer draws this warning (the form carries noValidate) -- see
    // lib/formGuard. Same `required` fields, same rule, said in the app's own voice.
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    if (!subject.trim() || !description.trim()) return;
    await createMutation.mutateAsync({ subject, description, category, priority });
    onDone();
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }} noValidate>
      <div>
        <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Subject</label>
        <input type="text" className="input-field" value={subject} onChange={e => setSubject(e.target.value)} placeholder="Short summary of the issue" required />
      </div>
      <div style={{ display: 'flex', gap: '12px' }}>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Category</label>
          <Select className="input-field" value={category} onChange={e => setCategory(e.target.value)}>
            {CATEGORY_OPTIONS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
        </div>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Priority</label>
          <Select className="input-field" value={priority} onChange={e => setPriority(e.target.value)}>
            {PRIORITY_OPTIONS.map(p => <option key={p} value={p}>{p.charAt(0) + p.slice(1).toLowerCase()}</option>)}
          </Select>
        </div>
      </div>
      <div>
        <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Describe the issue</label>
        <textarea className="input-field" rows={5} value={description} onChange={e => setDescription(e.target.value)} placeholder="What happened, what did you expect, and any steps to reproduce it" required style={{ resize: 'vertical' }} />
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="submit" className="btn-primary" disabled={createMutation.isPending} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px' }}>
          {createMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          Submit Ticket
        </button>
        <button type="button" className="btn-secondary" onClick={onDone} style={{ padding: '8px 16px' }}>Cancel</button>
      </div>
    </form>
  );
}

function TicketDetail({ ticketId, onBack }) {
  const { data: ticket, isLoading, isError, error, refetch } = useSupportTicket(ticketId);
  const phone = useMediaQuery(PHONE);
  const { user } = useAuth();
  const me = user?.name || user?.email;
  const [reply, setReply] = useState('');
  const send = useSendSupportMessage(ticketId, me, text => setReply(typed => (typed ? `${typed} ${text}` : text)));

  if (isLoading || !ticket) {
    if (isError) return <><BackToTickets onBack={onBack} /><LoadFailed what="this ticket" error={error} onRetry={refetch} /></>;
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px', color: 'var(--text-muted)' }}>
        <Loader2 size={24} className="animate-spin" />
      </div>
    );
  }

  return (
    <>
      {!phone && <>
        <BackToTickets onBack={onBack} />
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', margin: 0, minWidth: 0, overflowWrap: 'anywhere' }}>{ticket.subject}</h3>
          <StatusBadge status={ticket.status} />
        </div>
      </>}
      <Chat title={ticket.subject} under="ScaleEzy Support" state={<StatusBadge status={ticket.status} />}
        messages={ticket.messages} mySide="CLIENT" me={me} nameOf={m => (m.authorType === 'CLIENT' ? m.authorName : `${m.authorName}, ScaleEzy Support`)}
        draft={reply} setDraft={setReply} onSend={send} placeholder="Type a reply..." onBack={onBack}
        closed={ticket.status === 'CLOSED' && 'This ticket is closed. Raise a new one if you need more help.'} />
    </>
  );
}

const BackToTickets = ({ onBack }) => (
  <button type="button" onClick={onBack} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '13px', marginBottom: '16px', padding: 0 }}>
    <ArrowLeft size={14} /> Back to tickets
  </button>
);

export default function SupportPanel() {
  const [view, setView] = useState('LIST'); // LIST | NEW
  // The open ticket is in the address, so the phone's own Back button closes it.
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const fromList = useLocation().state?.fromTickets === true;
  const ticketId = params.get('ticket');
  const openTicket = (id) => setParams(p => { p.set('ticket', id); return p; }, { state: { fromTickets: true } });
  const closeTicket = () => (fromList ? navigate(-1) : setParams(p => { p.delete('ticket'); return p; }, { replace: true }));
  const { data: tickets, isLoading, isError, error, refetch } = useSupportTickets();
  // The owner and whoever manages the team see every ticket the shop raised; everyone else, their own.
  const { can } = usePermission();
  const seesAll = can('admin:users');

  if (view === 'NEW') {
    return <NewTicketForm onDone={() => setView('LIST')} />;
  }
  if (ticketId) return <TicketDetail key={ticketId} ticketId={ticketId} onBack={closeTicket} />;

  return (
    <div className="sup">
      {/* The short tour shows itself once, on somebody's first visit. This is how to ask for it again. */}
      <div className="sup-tour" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: '16px', padding: '12px 14px', border: '1px solid var(--border-light)', borderRadius: 10 }}>
        <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
          New to ScaleEzy, or want the quick look around again?
        </span>
        <button type="button" className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px' }}
          onClick={() => window.dispatchEvent(new CustomEvent(START_TOUR_EVENT))}>
          <Compass size={16} /> Show me around
        </button>
      </div>

      <div className="sup-intro" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px 24px', marginBottom: '20px' }}>
        <p style={{ color: 'var(--text-secondary)', margin: 0, flex: '1 1 300px' }}>
          Ask a question or report a problem, and ScaleEzy support answers here.
          {seesAll ? ' You see every ticket your team has raised.' : ' You see the tickets you raised.'}
        </p>
        <button onClick={() => setView('NEW')} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', flexShrink: 0 }}>
          <Plus size={16} /> New Ticket
        </button>
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '48px', color: 'var(--text-muted)' }}>
          <Loader2 size={24} className="animate-spin" />
        </div>
      ) : !tickets || isError ? (<LoadFailed what="support tickets" error={error} onRetry={refetch} />) : tickets.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--text-muted)' }}>
          <LifeBuoy size={32} style={{ opacity: 0.3, margin: '0 auto 12px' }} />
          <p style={{ fontSize: '15px', fontWeight: 500 }}>No support tickets yet.</p>
          <p style={{ fontSize: '13px', marginTop: '4px' }}>Something not working right, or have a question? Raise a ticket above.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {tickets.map(t => (
            <button
              key={t.id}
              className="sup-row"
              onClick={() => openTicket(t.id)}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
                padding: '14px 16px', background: 'var(--bg-input)', border: '1px solid var(--border-light)',
                borderRadius: '10px', cursor: 'pointer', textAlign: 'left', width: '100%'
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.subject}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {t._count?.messages ?? 1} message{(t._count?.messages ?? 1) === 1 ? '' : 's'} · updated {new Date(t.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </div>
              </div>
              <StatusBadge status={t.status} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
