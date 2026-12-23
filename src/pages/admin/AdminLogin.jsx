import React, { useLayoutEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { firstMissingField, missingFieldMessage } from '../../lib/formGuard';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';
import '../../components/admin/console.css';

export default function AdminLogin() {
  const { login } = usePlatformAdmin();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  // The Console's colours: this page opens outside its frame.
  useLayoutEffect(() => { document.body.classList.add('cx-body'); return () => document.body.classList.remove('cx-body'); }, []);

  const submit = async (e) => {
    e.preventDefault();
    const missing = firstMissingField(e.currentTarget);
    if (missing) { toast.error(missingFieldMessage(missing)); return; }
    setError('');
    setBusy(true);
    try { await login(email, password); navigate('/platformconsole/clients', { replace: true }); }
    catch (err) { setError(err?.message || 'That email or password is not right.'); }
    finally { setBusy(false); }
  };
  const plain = { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, required: true, className: 'input-field' };
  return (
    <main className="cx-login">
      <form onSubmit={submit} noValidate>
        <div><h1>ScaleEzy Console</h1><p>For the ScaleEzy team</p></div>
        <label className="cx-field">Email<input type="email" autoComplete="username" autoFocus value={email} onChange={e => setEmail(e.target.value)} {...plain} /></label>
        <div className="cx-field"><label htmlFor="cx-pass">Password</label>
          <div className="cx-pass"><input id="cx-pass" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} {...plain} />
            <button type="button" className="cx-ib" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
        </div>
        {error && <p role="alert" className="cx-say bad">{error}</p>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? <Loader2 size={18} className="animate-spin" /> : 'Sign in'}</button>
      </form>
    </main>
  );
}
