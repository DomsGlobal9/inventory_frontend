import React, { useState } from 'react';
import { Eye, Loader2, Mail, MessageCircle } from 'lucide-react';
import BottomSheet from '../common/BottomSheet';
import { useAdminViewUserPassword, useAdminSetUserPassword } from '../../hooks/admin/useAdminConsole';
import { buildCredentialMailto, buildCredentialWhatsapp } from '../../lib/credentialShare';
import { CopyButton } from './ConsoleKit';

/**
 * A person's password: see it, or give them a new one. The way back in when a shop's only owner forgets theirs and
 * nobody inside the shop can help (Team & Users does not let anyone manage their own row). Both are in the audit log.
 */
export default function UserPasswordManager({ user, onClose }) {
  const [shown, setShown] = useState(null);     // { password, isNew }
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [tooShort, setTooShort] = useState(false);
  const view = useAdminViewUserPassword();
  const set = useAdminSetUserPassword();
  const busy = view.isPending || set.isPending;

  const see = async () => { try { setShown({ password: (await view.mutateAsync(user.id)).password }); } catch { /* said by the hook */ } };
  const change = async (own) => {
    if (own && typed.length < 6) { setTooShort(true); return; }
    try {
      const r = await set.mutateAsync({ userId: user.id, customPassword: own ? typed : undefined });
      setShown({ password: r.password, isNew: true }); setTyping(false); setTyped('');
    } catch { /* said by the hook */ }
  };
  const share = shown && { recipientName: user.name, email: user.email, tempPassword: shown.password };

  return (
    <BottomSheet title={`${user.name}'s password`} onClose={onClose}>
      <div className="cx-pw">
        <p className="cx-say">{user.email}</p>
        {shown && <>
          {shown.isNew && <p className="cx-say">This is the new password. The old one no longer works.</p>}
          <div className="cx-secret" data-testid="user-password">{shown.password}</div>
          <div className="cx-btns">
            <CopyButton className="btn-primary" text={`Email: ${user.email}\nPassword: ${shown.password}`}>Copy</CopyButton>
            <a className="btn-secondary" href={buildCredentialWhatsapp(share)} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> WhatsApp</a>
            <a className="btn-secondary" href={buildCredentialMailto(share)}><Mail size={16} /> Email</a>
          </div>
        </>}
        {!shown && !typing && <button type="button" className="btn-primary" onClick={see} disabled={busy}>{view.isPending ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />} Show the password</button>}
        {typing ? <>
          <label className="cx-field">New password
            <input type="text" className="input-field" autoFocus autoComplete="new-password" value={typed} onChange={e => { setTyped(e.target.value); setTooShort(false); }} />
            <small role={tooShort ? 'alert' : undefined} style={tooShort ? { color: 'var(--cx-red)' } : undefined}>At least 6 characters.</small>
          </label>
          <button type="button" className="btn-primary" onClick={() => change(true)} disabled={busy}>{set.isPending && <Loader2 size={16} className="animate-spin" />} Save this password</button>
          <button type="button" className="btn-secondary" onClick={() => change(false)} disabled={busy}>Make one for me</button>
        </> : <button type="button" className="btn-secondary" onClick={() => { setTyping(true); setShown(null); }} disabled={busy}>Set a new password</button>}
      </div>
    </BottomSheet>
  );
}
