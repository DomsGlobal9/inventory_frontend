import React, { useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import LoadFailed from '../../components/LoadFailed';
import ConfirmModal from '../../components/ConfirmModal';
import BottomSheet from '../../components/common/BottomSheet';
import { firstMissingField, missingFieldMessage } from '../../lib/formGuard';
import { usePlatformAdmins, useCreatePlatformAdmin, useSetPlatformAdminStatus, useResetPlatformAdminPassword } from '../../hooks/admin/useAdminConsole';
import { ConsolePage, CopyButton, Tag, Waiting } from '../../components/admin/ConsoleKit';

/**
 * Who can reach this Console: add, switch on and off, give a new password, and nothing else.
 *
 * There is no "see password" here, unlike a shop's team. These are kept only as a one-way hash: a readable copy of a key
 * that opens every shop is too great a prize to keep.
 */
const MIN = 12; // longer than a shop's 6: this one account reaches every shop
const GUIDE = <><p>Everyone here can see and change every shop, so keep the list short.</p><p>A password is shown once, when it is made, and emailed to the person. Nobody can read it again; if it is lost, make a new one.</p></>;

function PasswordChoice({ own, setOwn, value, setValue }) {
  return (
    <div className="cx-pw">
      <div className="cx-pick" role="radiogroup" aria-label="Password">
        <button type="button" role="radio" aria-checked={!own} onClick={() => setOwn(false)}><b>Make one</b><span>A strong one, for you</span></button>
        <button type="button" role="radio" aria-checked={own} onClick={() => setOwn(true)}><b>Type one</b><span>At least {MIN} characters</span></button>
      </div>
      {own && <label className="cx-field">Password<input className="input-field" type="text" autoComplete="new-password" value={value} onChange={e => setValue(e.target.value)} />
        {value.length > 0 && value.length < MIN && <small>{MIN - value.length} more to go.</small>}</label>}
    </div>
  );
}

export default function PlatformAdminsPage() {
  const { data: admins = [], isLoading, isError, error, refetch } = usePlatformAdmins();
  const create = useCreatePlatformAdmin();
  const setStatus = useSetPlatformAdminStatus();
  const reset = useResetPlatformAdminPassword();
  const [sheet, setSheet] = useState(null);     // 'add', or the admin getting a new password
  const [form, setForm] = useState({ name: '', email: '' });
  const [own, setOwn] = useState(false);
  const [typed, setTyped] = useState('');
  const [made, setMade] = useState(null);
  const [turning, setTurning] = useState(null);

  const open = (what) => { setForm({ name: '', email: '' }); setOwn(false); setTyped(''); setSheet(what); };
  const adding = sheet === 'add';
  const busy = create.isPending || reset.isPending;
  const active = admins.filter(a => a.status === 'ACTIVE').length;
  const save = async (e) => {
    e.preventDefault();
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    if (own && typed.length < MIN) { toast.error(`Use at least ${MIN} characters for the password.`); return; }
    const customPassword = own ? typed : undefined;
    try {
      setMade(adding ? await create.mutateAsync({ name: form.name.trim(), email: form.email.trim(), customPassword }) : await reset.mutateAsync({ id: sheet.id, customPassword }));
      setSheet(null);
    } catch { /* said by the hook; the form stays open */ }
  };
  const off = turning?.status === 'ACTIVE';

  return (
    <ConsolePage title="Platform admins" guide={GUIDE} action={<button type="button" className="btn-primary" onClick={() => open('add')}><Plus size={18} /> Add an admin</button>}>
      {isLoading ? <Waiting rows={3} /> : isError ? <LoadFailed what="platform admins" error={error} onRetry={refetch} /> : (
        <div className="cx-stack">
          {admins.map(a => {
            const only = a.status === 'ACTIVE' && active <= 1;
            return (
              <section key={a.id} className="cx-box" data-admin={a.id}>
                <div className="cx-line" style={{ padding: 0 }}><div><h2>{a.name}</h2><span className="cx-s">{a.email}</span></div>{a.status === 'ACTIVE' ? <Tag tone="ok">Active</Tag> : <Tag>Off</Tag>}</div>
                <div className="cx-btns">
                  <button type="button" className="btn-secondary" disabled={busy} onClick={() => open(a)}>New password</button>
                  {!only && <button type="button" className="btn-secondary" disabled={setStatus.isPending} onClick={() => setTurning(a)}>{setStatus.isPending && setStatus.variables?.id === a.id && <Loader2 size={16} className="animate-spin" />}{a.status === 'ACTIVE' ? 'Switch off' : 'Switch on'}</button>}
                </div>
                {only && <p>The only active admin, so this one cannot be switched off.</p>}
              </section>
            );
          })}
        </div>
      )}
      {sheet && (
        <BottomSheet title={adding ? 'Add an admin' : `New password for ${sheet.name}`} onClose={() => { if (!busy) setSheet(null); }} foot={
          <button type="submit" form="cx-admin" className="btn-primary" disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />}{busy ? 'Saving and emailing…' : adding ? 'Add this admin' : 'Change the password'}</button>}>
          <form id="cx-admin" className="cx-pw" onSubmit={save} noValidate>
            {adding ? <>
              <label className="cx-field">Name<input className="input-field" required autoFocus value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
              <label className="cx-field">Email<input className="input-field" type="email" required autoCapitalize="none" spellCheck={false} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
            </> : <p className="cx-say">Their password now stops working at once.</p>}
            <PasswordChoice own={own} setOwn={setOwn} value={typed} setValue={setTyped} />
            <p className="cx-say">It is emailed to them and shown here once.</p>
          </form>
        </BottomSheet>
      )}
      {made && (
        <BottomSheet title={`Password for ${made.name}`} onClose={() => setMade(null)} foot={<CopyButton className="btn-primary" text={`Email: ${made.email}\nPassword: ${made.password}`}>Copy</CopyButton>}>
          <div className="cx-pw">
            <div className="cx-secret">{made.password}</div>
            <p className="cx-say"><b>Copy it now.</b> Nobody can read it again after you close this.</p>
            <p className="cx-say">{made.emailed ? `Emailed to ${made.email}.` : `Not emailed${made.emailReason ? `: ${made.emailReason}` : '.'}`}</p>
          </div>
        </BottomSheet>
      )}
      <ConfirmModal isOpen={!!turning} onClose={() => setTurning(null)} title={turning ? `Switch ${turning.name} ${off ? 'off' : 'on'}?` : ''} confirmText={off ? 'Switch off' : 'Switch on'} confirmStyle={off ? 'danger' : 'primary'}
        message={off ? 'They are signed out at once and cannot open the Console.' : 'They can see and change every shop again.'}
        onConfirm={() => setStatus.mutateAsync({ id: turning.id, status: off ? 'INACTIVE' : 'ACTIVE' })} />
    </ConsolePage>
  );
}
