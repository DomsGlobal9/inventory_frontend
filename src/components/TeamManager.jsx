import { roleWords } from '../lib/roleWords';
import React, { useState } from 'react';
import { backdropClose } from '../lib/sheet';
import { createPortal } from 'react-dom';
import { firstMissingField, missingFieldMessage } from '../lib/formGuard';
import toast from 'react-hot-toast';
import { UserPlus, Loader2, Mail, MessageCircle, Copy, Check, X, KeyRound, Shield, Clock, ShieldCheck, Activity, ScrollText, Eye, EyeOff, RefreshCw, Send, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  useTeamMembers, useTeamRoles, useTeamActivity, useInviteTeamMember, useUpdateTeamMemberRole,
  useSetTeamMemberStatus, useSetTeamMemberStores, useViewTeamMemberPassword, useSetTeamMemberPassword,
  useResendTeamMemberCredentials, useSendTeamCredentialsWhatsApp, useSecurityLog
} from '../hooks/useTeam';
import { useDialog } from '../hooks/useDialog';
import { buildCredentialWhatsapp } from '../lib/credentialShare';
import Select from './common/Select';
import { usePermission } from '../hooks/usePermission';
import { holdsEverything } from '../lib/authority';
import { useLocationContext } from '../contexts/LocationContext';


function RecentActivity({ onClose }) {
  const { data: events, isLoading } = useTeamActivity();

  return (
    createPortal(<div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <div data-sheet role="dialog" aria-modal="true" aria-label="Recent activity" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '16px', padding: '24px', width: '100%', maxWidth: '540px', maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-modal)' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ padding: '8px', background: 'var(--bg-input)', borderRadius: '8px', color: 'var(--text-secondary)' }}>
              <ScrollText size={20} />
            </div>
            <div>
              <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Recent Activity</h3>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>What your team changed lately. Sign-ins and passwords are in the Security log.</p>
            </div>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-light)', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', borderRadius: '8px' }}><X size={16} /></button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', minHeight: '200px', paddingRight: '4px' }}>
          {isLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              <Loader2 size={24} className="animate-spin" />
            </div>
          ) : !events || events.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '14px', border: '1px dashed var(--border-light)', borderRadius: '10px', background: 'var(--bg-input)' }}>
              No activity recorded yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {events.map(event => {
                const isSession = event.type === 'ADMIN_SESSION';
                return (
                  <div key={event.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', border: '1px solid var(--border-light)', borderRadius: '10px', background: 'var(--bg-input)' }}>
                    {isSession ? <ShieldCheck size={16} color="var(--accent-gold)" /> : <Activity size={16} color="var(--text-secondary)" />}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '14px', fontWeight: 500, color: isSession ? 'var(--accent-gold)' : 'var(--text-primary)', marginBottom: '2px' }}>{event.title}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {new Date(event.timestamp).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>, document.body)
  );
}

/**
 * Who signed in, who viewed or set a password, and who changed a role or the team -- kept for
 * months, unlike Recent Activity. Refused and failed attempts are marked so they stand out.
 */
function SecurityLog({ onClose }) {
  const dialogRef = useDialog(true, { onClose });
  const { data, isLoading, isError, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useSecurityLog(true);
  const entries = data?.pages.flatMap(p => p.entries ?? []) ?? [];
  const days = data?.pages[0]?.keptForDays ?? 180;

  return (
    createPortal(<div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="security-log-title" tabIndex={-1}
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '16px', padding: '24px', width: '100%', maxWidth: '600px', maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-modal)' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div style={{ padding: '8px', background: 'var(--bg-input)', borderRadius: '8px', color: 'var(--text-secondary)' }}>
              <Shield size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3 id="security-log-title" style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Security log</h3>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Sign-ins, passwords, roles and team changes. Kept for {days} days.
              </p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close the security log" style={{ background: 'var(--bg-input)', border: '1px solid var(--border-light)', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', borderRadius: '8px', flexShrink: 0 }}><X size={16} /></button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', minHeight: '200px', paddingRight: '4px' }}>
          {isLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              <Loader2 size={24} className="animate-spin" />
            </div>
          ) : isError ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '14px' }}>
              Could not load the security log.{' '}
              <button onClick={() => refetch()} className="btn-secondary" style={{ marginLeft: '8px', padding: '4px 12px' }}>Try again</button>
            </div>
          ) : entries.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '14px', border: '1px dashed var(--border-light)', borderRadius: '10px', background: 'var(--bg-input)' }}>
              Nothing recorded in the last {days} days.
            </div>
          ) : (
            <ul style={{ display: 'flex', flexDirection: 'column', gap: '8px', listStyle: 'none', margin: 0, padding: 0 }}>
              {entries.map(entry => (
                <li key={entry.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '12px 14px', border: `1px solid ${entry.warning ? 'var(--status-error, #d9534f)' : 'var(--border-light)'}`, borderRadius: '10px', background: 'var(--bg-input)' }}>
                  <span style={{ marginTop: '2px', flexShrink: 0 }} aria-hidden="true">
                    {entry.warning ? <Shield size={16} color="var(--status-error, #d9534f)" /> : <ShieldCheck size={16} color="var(--text-secondary)" />}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)', marginBottom: '2px', overflowWrap: 'anywhere' }}>
                      {entry.warning && <span style={{ color: 'var(--status-error, #d9534f)', fontWeight: 600 }}>Check this: </span>}
                      {entry.sentence}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {new Date(entry.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      {entry.ipAddress ? ` · from ${entry.ipAddress.replace(/^::ffff:/, '')}` : ''}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {hasNextPage && (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '12px 0 4px' }}>
              <button onClick={() => fetchNextPage()} disabled={isFetchingNextPage} className="btn-secondary" style={{ padding: '6px 16px' }}>
                {isFetchingNextPage ? 'Loading…' : 'Show older'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>, document.body)
  );
}

function CredentialsPanel({ recipientName, email, password, roleLabel, emailed, emailReason, userId, phone, onDone }) {
  const [copied, setCopied] = useState(false);
  const resend = useResendTeamMemberCredentials();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`Email: ${email}\nPassword: ${password}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be denied by the browser -- the credentials are still shown
      // on screen either way, so this isn't the only way to get them.
    }
  };

  return (
    createPortal(<div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(4px)' }} onClick={onDone}>
      <div data-sheet role="dialog" aria-modal="true" aria-label="Login details" style={{ border: '1px solid var(--accent-gold)', background: 'var(--bg-card)', borderRadius: '16px', padding: '24px', width: '100%', maxWidth: '420px', boxShadow: 'var(--shadow-modal)' }} onClick={e => e.stopPropagation()}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '15px' }}>Credentials for {recipientName}</div>
        <button type="button" aria-label="Close" onClick={onDone} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={18} /></button>
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', background: 'var(--bg-input)', borderRadius: '8px', padding: '12px', marginBottom: '12px' }}>
        <div>Email: {email}</div>
        <div>Password: {password}</div>
      </div>
      {/* The admin has to know whether the person already has this, or is still waiting on
          them. Saying nothing means they either send it twice or assume it arrived when the
          mail server was down -- and the new staff member cannot log in either way. */}
      {emailed ? (
        <p style={{ fontSize: '12px', color: 'var(--accent-success, #22c55e)', marginBottom: '12px', display: 'flex', gap: '6px', alignItems: 'flex-start' }}>
          <Check size={14} style={{ flexShrink: 0, marginTop: '1px' }} />
          <span>
            Sent to {email}. They can sign in now. Nothing else to do — the buttons below are
            only if you want to share it another way as well.
          </span>
        </p>
      ) : (
        <p style={{ fontSize: '12px', color: 'var(--accent-warning, #f59e0b)', marginBottom: '12px' }}>
          {emailReason
            ? `Not emailed: ${emailReason} Share it with ${recipientName} using the buttons below.`
            : `Share these with ${recipientName} directly.`}
        </p>
      )}
      <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
        This password is permanent; you can view or change it any time from this page.
      </p>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {/* Two different things used to sit behind one word. This one sends through the
            shop's own mail server; the mailto link below opens the admin's mail app for them
            to send by hand. Labelled apart, because "Email" next to "Sent to ..." reads as a
            button that does the thing that has already happened. */}
        {userId && (
          <button
            onClick={() => resend.mutate(userId)}
            disabled={resend.isPending}
            className="btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px' }}
          >
            {resend.isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            {resend.isPending ? 'Sending…' : emailed ? 'Send again' : 'Send by email'}
          </button>
        )}
        {/* The mailto: link that used to sit here is gone. It handed the message to whatever
            mail client the admin's machine happened to have -- often none, in which case
            clicking it did nothing at all and looked like a broken button. Email now goes
            through the shop's own mail server, which works the same on every machine and can
            actually report whether it arrived. WhatsApp stays because it is a genuinely
            different channel, not a second way to do the same thing. */}
        <WhatsAppLoginButton userId={userId} phone={phone} recipientName={recipientName} email={email} password={password} roleLabel={roleLabel} />
        <button onClick={handleCopy} className="btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px' }}>
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
    </div>, document.body)
  );
}

/**
 * "WhatsApp": sends the login from the SHOP'S OWN NUMBER to the person's mobile.
 *
 * No number on file yet: asks for it first (it is saved on the person). The shop's WhatsApp not
 * connected: says so, and offers the old way -- the admin's own WhatsApp with the message ready.
 */
function WhatsAppLoginButton({ userId, phone, recipientName, email, password, roleLabel, compact }) {
  const send = useSendTeamCredentialsWhatsApp();
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState('');
  const [sentTo, setSentTo] = useState(null);
  const [problem, setProblem] = useState(null);
  const go = (number) => {
    setProblem(null);
    send.mutate({ userId, phone: number, nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` }, {
      onSuccess: (r) => { setSentTo(r?.to ?? number); setAsking(false); toast.success('Sent on WhatsApp from your shop\u2019s number.'); },
      onError: (e) => setProblem(e?.message || 'The login could not be sent on WhatsApp.')
    });
  };
  const size = compact ? { flex: 1, padding: '8px', fontSize: '12px' } : { padding: '8px 14px' };
  if (asking) {
    return (
      <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) go(typed.trim()); }} style={{ display: 'flex', gap: '6px', flexBasis: '100%', alignItems: 'center' }}>
        <input type="tel" className="input-field" autoFocus value={typed} onChange={e => setTyped(e.target.value)}
          placeholder="Their mobile number" aria-label={`${recipientName}'s mobile number`} style={{ flex: 1, minWidth: 0 }} />
        <button type="submit" className="btn-primary" disabled={send.isPending || !typed.trim()} style={{ padding: '8px 12px' }}>
          {send.isPending ? <Loader2 size={14} className="animate-spin" /> : 'Send'}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setAsking(false)} style={{ padding: '8px 12px' }}>Cancel</button>
      </form>
    );
  }
  return (
    <>
      <button type="button" className="btn-secondary" disabled={send.isPending}
        onClick={() => (phone ? go(null) : setAsking(true))}
        title={phone ? `Send to ${phone} from your shop's WhatsApp` : undefined}
        style={{ ...size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
        {send.isPending ? <Loader2 size={14} className="animate-spin" /> : sentTo ? <Check size={14} /> : <MessageCircle size={14} />}
        {send.isPending ? 'Sending…' : sentTo ? 'Sent' : 'WhatsApp'}
      </button>
      {problem && (
        <p role="alert" style={{ flexBasis: '100%', margin: '4px 0 0', fontSize: '12px', color: 'var(--accent-danger)' }}>
          {problem}{' '}
          <a href={buildCredentialWhatsapp({ recipientName, email, tempPassword: password, roleLabel, phone: phone || typed })} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--brand-ink)', textDecoration: 'none', fontWeight: 600 }}>
            Open in my own WhatsApp instead
          </a>
        </p>
      )}
    </>
  );
}

function InviteForm({ roles, onDone }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  // ADMIN sorts first alphabetically, so "the first role" meant every new person arrived with
  // almost every power in the shop. The quietest role is the safe default; the owner can raise it.
  const leastPowerful = ['SALES', 'WAREHOUSE', 'INVENTORY_MANAGER', 'ADMIN']
    .map(name => roles?.find(r => r.name === name)?.id).find(Boolean);
  const [roleId, setRoleId] = useState(leastPowerful || roles?.[0]?.id || '');
  const [passwordMode, setPasswordMode] = useState('auto'); // auto | custom
  const [customPassword, setCustomPassword] = useState('');
  const inviteMutation = useInviteTeamMember();
  const [credentials, setCredentials] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    // The browser no longer draws this warning (the form carries noValidate) -- see
    // lib/formGuard. Same `required` fields, same rule, said in the app's own voice.
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    if (!name.trim() || !email.trim() || !roleId) return;
    if (passwordMode === 'custom' && customPassword.length < 6) {
      toast.error('A password needs at least 6 characters.');
      return;
    }
    try {
      const result = await inviteMutation.mutateAsync({
        name, email, roleId, customPassword: passwordMode === 'custom' ? customPassword : undefined,
        phone: phone.trim() || undefined
      });
      setCredentials(result);
    } catch {
      // Toasted by the hook.
    }
  };

  if (credentials) {
    return (
      <CredentialsPanel
        recipientName={credentials.name}
        email={credentials.email}
        password={credentials.password}
        roleLabel={credentials.role}
        emailed={credentials.emailed}
        emailReason={credentials.emailReason}
        userId={credentials.id}
        phone={credentials.phone}
        onDone={onDone}
      />
    );
  }

  return (
    createPortal(<div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(4px)' }} onClick={(e) => backdropClose(e, onDone)}>
      <form data-sheet role="dialog" aria-modal="true" aria-label="Add team member" onSubmit={handleSubmit} noValidate onClick={e => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', gap: '14px', width: '100%', maxWidth: '420px', background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '16px', padding: '24px', boxShadow: 'var(--shadow-modal)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '15px' }}>Add Team Member</div>
        <button type="button" aria-label="Close" onClick={onDone} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={18} /></button>
      </div>
      <div>
        <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '4px' }} htmlFor="team-name">Name</label>
        <input id="team-name" type="text" className="input-field" value={name} onChange={e => setName(e.target.value)} required />
      </div>
      <div>
        <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '4px' }} htmlFor="team-email">Email</label>
        <input id="team-email" type="email" className="input-field" value={email} onChange={e => setEmail(e.target.value)} required />
      </div>
      <div>
        <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '4px' }} htmlFor="team-phone">Mobile number</label>
        <input id="team-phone" type="tel" className="input-field" value={phone} onChange={e => setPhone(e.target.value)} placeholder="98480 22338" />
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '4px 0 0' }}>Their login is sent here on WhatsApp, from your shop's number.</p>
      </div>
      <div>
        <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '4px' }} htmlFor="tm-role">Role</label>
        <Select id="tm-role" className="input-field" value={roleId} onChange={e => setRoleId(e.target.value)}>
          {roles?.map(r => <option key={r.id} value={r.id}>{roleWords(r.name)}</option>)}
        </Select>
      </div>
      <div>
        <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Password</label>
        <div style={{ display: 'flex', gap: '8px', marginBottom: passwordMode === 'custom' ? '8px' : 0 }}>
          <button type="button" onClick={() => setPasswordMode('auto')} style={{ flex: 1, padding: '8px', fontSize: '12px', fontWeight: 600, borderRadius: '6px', cursor: 'pointer', border: `1px solid ${passwordMode === 'auto' ? 'var(--accent-gold)' : 'var(--border-light)'}`, background: passwordMode === 'auto' ? 'rgba(226, 193, 113, 0.1)' : 'var(--bg-card)', color: passwordMode === 'auto' ? 'var(--accent-gold)' : 'var(--text-secondary)' }}>
            Auto-generate
          </button>
          <button type="button" onClick={() => setPasswordMode('custom')} style={{ flex: 1, padding: '8px', fontSize: '12px', fontWeight: 600, borderRadius: '6px', cursor: 'pointer', border: `1px solid ${passwordMode === 'custom' ? 'var(--accent-gold)' : 'var(--border-light)'}`, background: passwordMode === 'custom' ? 'rgba(226, 193, 113, 0.1)' : 'var(--bg-card)', color: passwordMode === 'custom' ? 'var(--accent-gold)' : 'var(--text-secondary)' }}>
            Custom
          </button>
        </div>
        {passwordMode === 'custom' && (
          <input id="team-password" type="text" className="input-field" placeholder="At least 6 characters" aria-label="Password for this person" value={customPassword} onChange={e => setCustomPassword(e.target.value)} required minLength={6} />
        )}
      </div>
      <button type="submit" className="btn-primary" disabled={inviteMutation.isPending} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px' }}>
        {inviteMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
        Create Account
      </button>
    </form>
    </div>, document.body)
  );
}

function ShareRow({ recipientName, email, password, userId, phone }) {
  const resend = useResendTeamMemberCredentials();
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`Email: ${email}\nPassword: ${password}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be denied by the browser -- the password is still shown
      // on screen either way, so this isn't the only way to get it.
    }
  };

  return (
    <div style={{ display: 'flex', gap: '8px' }}>
      <button onClick={() => userId && resend.mutate(userId)} disabled={!userId || resend.isPending}
        className="btn-secondary" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px', fontSize: '12px' }}>
        {resend.isPending ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />}
        {resend.isPending ? 'Sending…' : 'Email'}
      </button>
      <WhatsAppLoginButton compact userId={userId} phone={phone} recipientName={recipientName} email={email} password={password} />
      <button onClick={handleCopy} className="btn-secondary" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px', fontSize: '12px' }}>
        {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

/** The places a person can work in: open stores and warehouses, never the Online location. */
function useWorkplaces() {
  const { locations } = useLocationContext();
  return (locations || []).filter(l => l.active !== false && l.type !== 'ONLINE');
}

/** "All stores", one store's name, or "2 stores". Chosen stores that have since closed are left out. */
function storesLabel(ids, places) {
  if (!(ids || []).length) return 'All stores';
  const chosen = ids.map(id => places.find(p => p.id === id)).filter(Boolean);
  if (chosen.length === 1) return chosen[0].name;
  // Every chosen store has since been closed: "0 stores" read as if they could work nowhere on purpose.
  if (!chosen.length) return 'No open store';
  return `${chosen.length} stores`;
}

/**
 * Which stores a team member works in (11 Nov 2026). All stores, or only the ticked ones. ScaleEzy CRM
 * reads it to show them only their stores on its Sales dashboard and At the door; customers stay
 * shop-wide, and Inventory's own screens do not change.
 */
function StoresPicker({ member, onClose }) {
  const places = useWorkplaces();
  const start = (member.locationIds || []).filter(id => places.some(p => p.id === id));
  const [some, setSome] = useState(start.length > 0);
  const [picked, setPicked] = useState(new Set(start));
  const [said, setSaid] = useState(null);
  const save = useSetTeamMemberStores();
  const dialogRef = useDialog(true, { onClose });

  const toggle = (id) => {
    setSaid(null);
    setPicked(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  const submit = async () => {
    if (some && picked.size === 0) { setSaid('Tick at least one store, or choose All stores.'); return; }
    try {
      await save.mutateAsync({ userId: member.id, locationIds: some ? [...picked] : [] });
      onClose();
    } catch {
      // Toasted by the hook.
    }
  };
  const choice = (on) => ({
    flex: 1, padding: '8px', fontSize: '13px', fontWeight: 600, borderRadius: '8px', cursor: 'pointer',
    border: `1px solid ${on ? 'var(--brand-deep, #164B1E)' : 'var(--border-light)'}`,
    background: on ? 'rgba(22, 75, 30, 0.08)' : 'transparent', color: on ? 'var(--text-primary)' : 'var(--text-secondary)'
  });

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="stores-title" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '16px', padding: '24px', width: '100%', maxWidth: '420px', boxShadow: 'var(--shadow-modal)' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
          <h3 id="stores-title" style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Where {member.name} works</h3>
          <button type="button" aria-label="Close" onClick={onClose} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-light)', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', borderRadius: '8px', flexShrink: 0 }}><X size={14} /></button>
        </div>
        <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '0 0 14px' }}>
          In ScaleEzy CRM they see the Sales dashboard and At the door only for these stores. Customers stay shop-wide.
        </p>
        <div role="radiogroup" aria-label="Stores" style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
          <button type="button" role="radio" aria-checked={!some} onClick={() => { setSome(false); setSaid(null); }} style={choice(!some)}>All stores</button>
          <button type="button" role="radio" aria-checked={some} onClick={() => { setSome(true); setSaid(null); }} style={choice(some)}>Only some</button>
        </div>
        {some && (
          <div style={{ display: 'grid', gap: '6px', maxHeight: '240px', overflowY: 'auto', marginBottom: '8px' }}>
            {places.length === 0 && <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>No stores yet. Add them in Settings, Locations.</p>}
            {places.map(pl => (
              <label key={pl.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)', cursor: 'pointer', fontSize: '13.5px', color: 'var(--text-primary)' }}>
                <input type="checkbox" checked={picked.has(pl.id)} onChange={() => toggle(pl.id)} style={{ width: '16px', height: '16px' }} />
                <span style={{ flex: 1 }}>{pl.name}</span>
                {pl.type === 'WAREHOUSE' && <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Warehouse</span>}
              </label>
            ))}
          </div>
        )}
        {said && <p role="alert" style={{ margin: '0 0 8px', fontSize: '12.5px', color: 'var(--accent-danger)' }}>{said}</p>}
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '8px' }}>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" onClick={submit} disabled={save.isPending} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            {save.isPending && <Loader2 size={14} className="animate-spin" />} Save
          </button>
        </div>
      </div>
    </div>, document.body);
}

function PasswordManager({ member, onClose }) {
  const [revealed, setRevealed] = useState(null);
  // Without team:view_password only Set New is offered; the password it makes is still shown once.
  const canView = usePermission().can('team:view_password');
  const [mode, setMode] = useState(canView ? 'view' : 'set'); // view | set
  const [customPassword, setCustomPassword] = useState('');
  const [tooShort, setTooShort] = useState(false);
  const viewMutation = useViewTeamMemberPassword();
  const setMutation = useSetTeamMemberPassword();

  const handleView = async () => {
    try {
      const result = await viewMutation.mutateAsync(member.id);
      setRevealed(result.password);
    } catch {
      // Toasted by the hook.
    }
  };

  const handleSet = async (auto) => {
    if (!auto && customPassword.length < 6) { setTooShort(true); return; }
    try {
      const result = await setMutation.mutateAsync({ userId: member.id, customPassword: auto ? undefined : customPassword });
      setRevealed(result.password);
      setMode('view');
      setCustomPassword('');
    } catch {
      // Toasted by the hook.
    }
  };

  return (
    createPortal(<div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <div data-sheet role="dialog" aria-modal="true" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '16px', padding: '24px', width: '100%', maxWidth: '420px', boxShadow: 'var(--shadow-modal)' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>{member.name}'s Password</h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>{member.email}{member.phone ? ` · ${member.phone}` : ''}</p>
          </div>
          <button onClick={onClose} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-light)', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', borderRadius: '8px', flexShrink: 0 }}><X size={14} /></button>
        </div>

        <div style={{ display: 'flex', gap: '6px', marginBottom: '16px' }}>
          {canView && <button onClick={() => { setMode('view'); setRevealed(null); }} style={{ flex: 1, padding: '6px', fontSize: '12px', fontWeight: 600, borderRadius: '6px', cursor: 'pointer', border: `1px solid ${mode === 'view' ? 'var(--accent-gold)' : 'var(--border-light)'}`, background: mode === 'view' ? 'rgba(226, 193, 113, 0.1)' : 'transparent', color: mode === 'view' ? 'var(--accent-gold)' : 'var(--text-secondary)' }}>View Current</button>}
          <button onClick={() => { setMode('set'); setRevealed(null); }} style={{ flex: 1, padding: '6px', fontSize: '12px', fontWeight: 600, borderRadius: '6px', cursor: 'pointer', border: `1px solid ${mode === 'set' ? 'var(--accent-gold)' : 'var(--border-light)'}`, background: mode === 'set' ? 'rgba(226, 193, 113, 0.1)' : 'transparent', color: mode === 'set' ? 'var(--accent-gold)' : 'var(--text-secondary)' }}>Set New</button>
        </div>

        {mode === 'view' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {revealed ? (
              <>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '14px', background: 'var(--bg-input)', borderRadius: '8px', padding: '12px', textAlign: 'center', border: '1px solid var(--border-light)' }}>
                  {revealed}
                </div>
                <ShareRow recipientName={member.name} email={member.email} password={revealed} userId={member.id} phone={member.phone} />
              </>
            ) : canView && (
              <button onClick={handleView} disabled={viewMutation.isPending} className="btn-secondary" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px' }}>
                {viewMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />} Reveal Password
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <input type="text" className="input-field" placeholder="New password (at least 6 characters)" value={customPassword} onChange={e => { setCustomPassword(e.target.value); setTooShort(false); }} minLength={6} />
            {(tooShort || (customPassword.length > 0 && customPassword.length < 6)) && (
              // The button used to switch itself off below 6 characters and look exactly the same, so a
              // 5-letter password seemed to "not click". Say the rule instead.
              <p role={tooShort ? 'alert' : undefined} style={{ margin: '-4px 0 0', fontSize: '12.5px', color: tooShort ? 'var(--accent-danger)' : 'var(--text-secondary)' }}>
                {customPassword.length === 0 ? 'Type a password of at least 6 characters, or auto-generate one.' : `Use at least 6 characters (${6 - customPassword.length} more).`}
              </p>
            )}
            <button onClick={() => handleSet(false)} disabled={setMutation.isPending} className="btn-primary" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px' }}>
              {setMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />} Set This Password
            </button>
            <button onClick={() => handleSet(true)} disabled={setMutation.isPending} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px' }}>
              <RefreshCw size={14} /> Or Auto-generate Instead
            </button>
            {revealed && (
              <>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', background: 'var(--bg-input)', borderRadius: '8px', padding: '10px', textAlign: 'center', border: '1px solid var(--accent-gold)' }}>
                  New password: {revealed}
                </div>
                <ShareRow recipientName={member.name} email={member.email} password={revealed} userId={member.id} phone={member.phone} />
              </>
            )}
          </div>
        )}
      </div>
    </div>, document.body)
  );
}

export default function TeamManager() {
  const { user } = useAuth();
  const { data: members, isLoading } = useTeamMembers();
  const { data: roles } = useTeamRoles();
  const [showInvite, setShowInvite] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [showSecurity, setShowSecurity] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState(null);
  const [storesTarget, setStoresTarget] = useState(null);
  const places = useWorkplaces();

  const updateRoleMutation = useUpdateTeamMemberRole();
  const setStatusMutation = useSetTeamMemberStatus();

  const currentUserIsSuperAdmin = holdsEverything(user);

  return (
    <div className="team-panel">
      <style>{`
        /* Wherever the panel is narrow, every person is a card: a phone, a tablet, and a laptop too, where
           the app menu and the Settings menu leave the panel under 700px. Measured on the panel, not the
           screen. The table was wider than that and, with its box set to overflow visibly, pushed the whole
           Settings card sideways: the title slid off the left and the Password button off the right. */
        .team-panel { container: team / inline-size; }
        .team-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; }
        .team-head-actions { display: flex; align-items: center; gap: 12px; }
        /* A long name or email wraps instead of pushing Password out of sight. */
        .team-table td.team-name { min-width: 170px; max-width: 260px; overflow-wrap: anywhere; }
        .team-table td.team-seen > div { white-space: nowrap; }
        @container team (max-width: 700px) {
          .team-head { flex-direction: column; align-items: stretch; } .team-head > p { flex: none !important; }
          .team-head-actions { flex-wrap: wrap; }
          .team-head-actions > button { flex: 1 1 140px; justify-content: center; }
          .team-table-box { border: none !important; overflow: visible !important; padding-bottom: 0 !important; }
          .team-table thead { display: none; }
          .team-table, .team-table tbody { display: block; width: 100%; }
          .team-table tr.team-row {
            display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: center; gap: 10px;
            padding: 14px; margin-bottom: 10px; border: 1px solid var(--border-light) !important; border-radius: 12px;
            background: var(--bg-card);
          }
          /* index.css pins a table's first column for sideways scrolling; a card does not scroll. */
          .team-table td { display: block; padding: 0 !important; position: static !important; border-right: none !important; background: transparent !important; min-width: 0; }
          /* Name and state, then job and stores, then last seen and password: three short lines a person (24 Dec 2026). */
          .team-table.team-table tr.team-row > td { padding: 0 !important; }
          .team-table td.team-name { grid-column: 1 / -1; grid-row: 1; min-width: 0; max-width: none; z-index: 0 !important; }
          .team-table td.team-name > div:first-child { padding-right: 92px; }
          /* Above the name's cell, which shares its line, or a tap on it lands on the name. */
          .team-table.team-table tr.team-row > td.team-status { grid-column: 1 / -1; grid-row: 1; justify-self: end; align-self: start; position: relative !important; z-index: 1; }
          .team-table td.team-stores button { max-width: none !important; width: 100%; justify-content: flex-start; padding: 8px 10px !important; }
          .team-table td { border-bottom: none !important; }
          .team-table td.team-role .custom-select-container { width: 100% !important; padding: 0 !important; }
          .team-table td.team-status button { min-height: 32px; padding: 6px 12px !important; }
          .team-table td.team-password button { width: 100%; justify-content: center; padding: 8px 10px !important; font-size: 12px !important; }
        }
      `}</style>
      <div className="team-head">
        <p style={{ color: 'var(--text-secondary)', margin: 0, flex: '1 1 260px', maxWidth: '480px', fontSize: '14px' }}>
          Add your staff, and choose what each person can see and do.
        </p>
        <div className="team-head-actions">
          <button onClick={() => setShowActivity(true)} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', flexShrink: 0 }}>
            <Activity size={16} /> Recent Activity
          </button>
          <button onClick={() => setShowSecurity(true)} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', flexShrink: 0 }}>
            <Shield size={16} /> Security log
          </button>
          {!showInvite && (
            <button onClick={() => setShowInvite(true)} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', flexShrink: 0 }}>
              <UserPlus size={16} /> Add Team Member
            </button>
          )}
        </div>
      </div>

      {showInvite && <InviteForm roles={roles} onDone={() => setShowInvite(false)} />}

      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '48px', color: 'var(--text-muted)' }}>
          <Loader2 size={24} className="animate-spin" />
        </div>
      ) : (
        <div className="table-container team-table-box" style={{ border: '1px solid var(--border-light)', borderRadius: '12px' }}>
          <table className="team-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--bg-input)' }}>
                {['Name', 'Role', 'Stores', 'Status', 'Last Active', ''].map((h, index, arr) => (
                  <th key={h} style={{ textAlign: 'left', padding: '10px 16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', borderTopLeftRadius: index === 0 ? '12px' : 0, borderTopRightRadius: index === arr.length - 1 ? '12px' : 0 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {members?.map(m => {
                const isSelf = m.id === user?.id;
                const currentRoleId = m.roles?.[0]?.role?.id || '';
                const targetIsSuperAdmin = m.roles?.[0]?.role?.name === 'SUPER_ADMIN';
                // Super Admin outranks Admin -- an Admin viewing this list can see everyone,
                // but can't touch a Super Admin's role, status, or password. Mirrors the
                // same guard enforced server-side in team.service.ts.
                const canManageThisRow = !isSelf && (currentUserIsSuperAdmin || !targetIsSuperAdmin);
                const disabledReason = isSelf
                  ? "You can't manage your own account here"
                  : (!canManageThisRow ? "Only an owner can manage another owner's account" : undefined);
                return (
                  <tr key={m.id} className="team-row" style={{ borderTop: '1px solid var(--border-light)' }}>
                    <td className="team-name" style={{ padding: '10px 16px' }}>
                      <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{m.name} {isSelf && <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(you)</span>}</div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>{m.email}</div>
                    </td>
                    <td className="team-role" style={{ padding: '10px 16px' }}>
                      <Select
                        value={currentRoleId}
                        disabled={!canManageThisRow || updateRoleMutation.isPending}
                        onChange={(e) => updateRoleMutation.mutate({ userId: m.id, roleId: e.target.value })}
                        className="input-field"
                        style={{ padding: '4px 8px', fontSize: '12px', width: 'auto' }}
                        title={disabledReason}
                      >
                        {roles?.map(r => <option key={r.id} value={r.id}>{roleWords(r.name)}</option>)}
                      </Select>
                    </td>
                    <td className="team-stores" style={{ padding: '10px 16px' }}>
                      <button
                        type="button"
                        onClick={() => setStoresTarget(m)}
                        disabled={!canManageThisRow}
                        title={disabledReason || 'Choose which stores they work in'}
                        aria-label={`Stores for ${m.name}: ${storesLabel(m.locationIds, places)}`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', background: 'var(--bg-input)', border: '1px solid var(--border-light)', borderRadius: '6px', cursor: canManageThisRow ? 'pointer' : 'default', fontSize: '12px', color: 'var(--text-primary)', opacity: canManageThisRow ? 1 : 0.6, maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      >
                        <MapPin size={12} style={{ flexShrink: 0 }} /> {storesLabel(m.locationIds, places)}
                      </button>
                    </td>
                    <td className="team-status" style={{ padding: '10px 16px' }}>
                      <button
                        disabled={!canManageThisRow || setStatusMutation.isPending}
                        onClick={() => setStatusMutation.mutate({ userId: m.id, status: m.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' })}
                        title={disabledReason || (m.status === 'ACTIVE' ? 'Click to deactivate' : 'Click to reactivate')}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '3px 10px', borderRadius: '6px',
                          border: 'none', fontSize: '11px', fontWeight: 600, cursor: canManageThisRow ? 'pointer' : 'default',
                          background: m.status === 'ACTIVE' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                          color: m.status === 'ACTIVE' ? 'var(--accent-success)' : 'var(--accent-danger)'
                        }}
                      >
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'currentColor' }} />
                        {m.status}
                      </button>
                    </td>
                    <td className="team-seen" style={{ padding: '10px 16px', color: 'var(--text-secondary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} />
                        {(m.lastActiveAt || m.lastLoginAt) ? new Date(m.lastActiveAt || m.lastLoginAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : 'Never'}
                      </div>
                    </td>
                    <td className="team-password" style={{ padding: '10px 16px', textAlign: 'right' }}>
                      <button
                        onClick={() => setPasswordTarget(m)}
                        disabled={!canManageThisRow}
                        title={disabledReason || 'View or set password'}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', background: 'var(--bg-input)', border: '1px solid var(--border-light)', borderRadius: '6px', cursor: canManageThisRow ? 'pointer' : 'default', fontSize: '11px', color: canManageThisRow ? 'var(--text-secondary)' : 'var(--text-muted)', opacity: canManageThisRow ? 1 : 0.5 }}
                      >
                        <KeyRound size={12} /> Password
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showActivity && <RecentActivity onClose={() => setShowActivity(false)} />}
      {showSecurity && <SecurityLog onClose={() => setShowSecurity(false)} />}
      {passwordTarget && <PasswordManager member={passwordTarget} onClose={() => setPasswordTarget(null)} />}
      {storesTarget && <StoresPicker member={storesTarget} onClose={() => setStoresTarget(null)} />}
    </div>
  );
}
