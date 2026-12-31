import React, { useEffect, useState } from 'react';
import { usePixelPals } from '../components/landing/usePixelPals';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2, ArrowRight, Building2, Eye, EyeOff, AlertCircle } from 'lucide-react';
import AuthShell, { authField, authLabel, authPrimary } from '../components/AuthShell';
import AuthScene from '../components/auth/AuthScene';
import { startOf } from '../components/apps/useAppSwitch';
import AppOpening from '../components/apps/AppOpening';
import Arrived from '../components/apps/Arrived';
import { openCrm, ownPath } from '../lib/switchApp';
import { FORGOT_PAGE, LOGIN_PAGE, goToLoginPage, startsAfresh } from '../lib/loginPage';
import PageLoader from '../components/PageLoader';
import { cookiesBlocked } from '../lib/storageFallback';
import { useOnce } from '../hooks/useOnce';

/**
 * /login: on to the one login page on the website, or our own form where that cannot be (lib/loginPage). Every "please sign
 * in" of the app ends here, so this is the one place that decides it.
 */
export default function Login() {
  const location = useLocation();
  const asked = new URLSearchParams(location.search);
  const fromWebsite = asked.get('from') === 'website';
  const wanted = startsAfresh() ? null : location.state?.from ?? ownPath(asked.get('next'));
  // CRM asking who is signed in (/connect) waits in this tab for its answer: signed in right here, without a trip.
  const [here, setHere] = useState(() => !LOGIN_PAGE || fromWebsite || String(wanted).startsWith('/connect'));

  useEffect(() => {
    if (here) return undefined;
    let live = true;
    const ours = () => { if (live) setHere(true); };
    goToLoginPage(wanted).then(gone => { if (!gone) ours(); });
    const late = setTimeout(ours, 10_000); // the website answered, and then its page did not come
    return () => { live = false; clearTimeout(late); };
  }, [here, wanted]);

  return here ? <LoginForm requested={wanted} fromWebsite={fromWebsite} /> : <PageLoader fullScreen text="Opening the login page" />;
}

function LoginForm({ requested, fromWebsite }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // A Peeper on the email box (Piixpal, self-hosted; components/landing/usePixelPals).
  const peepers = usePixelPals(['peeper']);
  // Only populated in the rare case where the same email+password combination
  // matches more than one workspace -- see auth.controller.ts's `login`.
  const [workspaceChoices, setWorkspaceChoices] = useState(null);
  const [opening, setOpening] = useState(false); // CRM, for somebody with only CRM

  // "/" is the public marketing page now, not the dashboard. Sending a freshly signed-in
  // user there looked exactly like a failed login: correct password, and you land back on
  // the page that invites you to sign up. `from` is also ignored when it points at "/" or
  // the login page itself, so a bounce through either does not send you straight back.
  const redirectTo = !requested || requested === '/' || requested.startsWith('/login')
    ? '/dashboard'
    : requested;

  const attemptLogin = useOnce(async (clientId) => {
    setError('');
    // The password would be right and the next page would still ask to sign in: say why instead.
    if (cookiesBlocked()) {
      setError(`This browser blocks cookies, so it cannot keep you signed in. Allow cookies for ${window.location.host} in the browser's settings, then sign in again.`);
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await login(email, password, clientId);
      if (result?.requiresWorkspaceSelection) {
        setWorkspaceChoices(result.workspaces);
        return;
      }
      // Where they asked to go, if they asked for somewhere specific. Otherwise the first
      // page their role can actually open: hard-coding /dashboard meant a role without
      // dashboard:view hit a wall on its very first screen, before doing anything at all.
      // Two or more ScaleEzy apps: "Choose your app" first. Only CRM: straight there, already signed in.
      const start = startOf(result, redirectTo);
      if (!start) {
        setOpening(true);
        openCrm(result, { replace: true });
        return;
      }
      navigate(start, { replace: true });
    } catch (err) {
      setError(err?.message || 'Invalid email or password.');
    } finally {
      setIsSubmitting(false);
    }
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    /*
     * Check the fields ourselves, because the form carries noValidate.
     *
     * With the browser doing it, an empty field produced its own grey tooltip -- "Please fill
     * in this field." -- in the operating system's font, anchored to the input, gone on the
     * next click, and untranslatable. This screen already has somewhere to put a problem: the
     * error line below the fields, in the app's own type, which stays until it is fixed. Two
     * different ways of telling somebody the same kind of thing, one of which does not look
     * like this product at all.
     *
     * Same reason the browser's alert() and confirm() were removed everywhere else.
     */
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter the email address you signed up with.');
      return;
    }
    // Deliberately forgiving -- the server is the one that decides whether an address exists.
    // This only catches what is obviously not an address at all, so a typo is answered here
    // instead of after a round trip.
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail)) {
      setError('That does not look like an email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    await attemptLogin();
  };

  if (opening) return <AppOpening app="crm" />;
  return (
    <AuthShell
      scene={<AuthScene />}
      eyebrow="Welcome back"
      title="Sign in to your shop"
      subtitle={fromWebsite ? 'We could not finish signing you in. Please sign in once more here.' : 'Your stock, your costs and your margins, exactly where you left them.'}
      points={[
        'Every movement still on the ledger, none of it overwritten',
        'What each piece cost, and what it leaves you',
        'Every shop you keep stock in, and the total across them'
      ]}
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link to="/signup" style={{ color: 'var(--brand-ink)', textDecoration: 'none', fontWeight: 600 }}>
            Request access
          </Link>
        </>
      }
    >
      <Arrived />
      {workspaceChoices ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14.5px', lineHeight: 1.6, margin: '0 0 4px' }}>
            This email is used in more than one shop. Choose which one to sign into.
          </p>
          {workspaceChoices.map(w => (
            <button
              key={w.clientId}
              onClick={() => attemptLogin(w.clientId)}
              disabled={isSubmitting}
              style={{
                ...authField,
                display: 'flex', alignItems: 'center', gap: '12px', textAlign: 'left',
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                opacity: isSubmitting ? 0.6 : 1, fontWeight: 500
              }}
            >
              <Building2 size={18} style={{ color: 'var(--brand-ink)', flexShrink: 0 }} />
              {w.businessName || 'Your shop'}
            </button>
          ))}
          <button
            onClick={() => setWorkspaceChoices(null)}
            style={{
              background: 'none', border: 'none', color: 'var(--text-secondary)',
              fontSize: '13.5px', cursor: 'pointer', padding: '6px', fontFamily: 'inherit'
            }}
          >
            ← Back
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            {/* Room above the box for the Peeper, which stands on the box's top edge: without it, it stood on the label. */}
            <label htmlFor="email" style={peepers ? { ...authLabel, marginBottom: '34px' } : authLabel}>Email address</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@yourshop.com"
              className="auth-field"
              style={authField}
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              required
            />
            {/* Peeper (Piixpal): its eyes follow what is typed here. One only: not on the password box. */}
            {peepers && <piix-pal pal="peeper"></piix-pal>}
          </div>

          <div>
            <label htmlFor="password" style={authLabel}>Password</label>
            <div style={{ position: 'relative' }}>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
                className="auth-field"
                style={{ ...authField, paddingRight: '52px' }}
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', padding: '10px',
                  color: 'var(--text-muted)', display: 'flex'
                }}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {/*
            The message goes above the button, not below it. Below, it sits under the thumb on a
            phone and off the bottom of a short window -- so the form reads as having done
            nothing at all when the password was simply wrong.
          */}
          {error && (
            <div role="alert" style={{
              display: 'flex', alignItems: 'flex-start', gap: '10px',
              padding: '13px 16px', borderRadius: '14px',
              background: 'color-mix(in srgb, var(--accent-danger) 12%, transparent)',
              border: '1px solid color-mix(in srgb, var(--accent-danger) 30%, transparent)',
              color: 'var(--accent-danger)', fontSize: '14px', lineHeight: 1.5
            }}>
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="auth-primary" disabled={isSubmitting} style={authPrimary(isSubmitting)}>
            {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : null}
            {isSubmitting ? 'Signing in…' : 'Sign in'}
            {!isSubmitting && <ArrowRight size={18} />}
          </button>

          {/* There is no self-service reset: the shop owner or an admin sets passwords in Team & Users.
              Saying so here beats a person trying passwords until they are rate-limited. */}
          <details style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <summary style={{ cursor: 'pointer', textAlign: 'center', listStyle: 'none', fontWeight: 500 }}>Forgot your password?</summary>
            <p style={{ margin: '8px 0 0', textAlign: 'center' }}>
              <a href={FORGOT_PAGE} style={{ color: 'var(--brand-ink)', fontWeight: 600, textDecoration: 'none' }}>Get a link by email</a> to choose a new one, or ask
              your shop owner or manager to set one in <strong>Settings → Team members</strong>.
              {' '}<Link to="/help/start/sign-in" style={{ color: 'var(--brand-ink)', fontWeight: 600, textDecoration: 'none' }}>Help with signing in</Link>
            </p>
          </details>
        </form>
      )}
    </AuthShell>
  );
}
