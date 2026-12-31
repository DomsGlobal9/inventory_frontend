import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { api } from '../lib/api';
import { holdsEverything } from '../lib/authority';
import { forgetCrm, settleJoined } from '../lib/switchApp';
import { cameFromWebsite, signedInAgain, startAfresh } from '../lib/loginPage';
import { foundAtOtherAddress } from '../lib/road';

const STORAGE_KEY = 'scaleezy_auth_user';

const AuthContext = createContext(null);

/** What the app keeps of a session: the person, their shop, and which ScaleEzy apps they may open. */
const fromSession = (res) => ({
  ...res.user, clientId: res.user.clientId ?? res.client?.id ?? null, shopName: res.client?.name ?? null,
  modules: Array.isArray(res.modules) ? res.modules : ['inventory'], apps: Array.isArray(res.apps) ? res.apps : null, crmMoved: res.crmMoved ?? null
});

function readStoredUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const pause = (ms) => new Promise(done => setTimeout(done, ms));
/** Who is signed in. Straight from the website's login page the answer decides everything, so it is looked for harder. */
async function askSession() {
  if (!cameFromWebsite()) return api.get('/auth/session');
  for (let tries = 1; ; tries += 1) {
    try { return await api.get('/auth/session'); } catch (e) {
      if (e?.statusCode === 401) {
        if (await foundAtOtherAddress()) return api.get('/auth/session');
        throw e;
      }
      // A dropped connection or a busy server is not "nobody is signed in". A plain refusal (switched off) is not asked again.
      if (tries === 3 || (e?.statusCode >= 400 && e.statusCode < 500)) throw e;
      await pause(700 * tries);
    }
  }
}

export function AuthProvider({ children }) {
  // Just signed in on the website: on a shared counter the person kept here may be the one before. Nobody, until it is known.
  const [user, setUser] = useState(() => (cameFromWebsite() ? null : readStoredUser()));
  const [isLoading, setIsLoading] = useState(true);

  // Who this tab is showing, for the checks below that run outside a render.
  const current = React.useRef(user);
  current.current = user;

  // How many times in a row the session check could not be answered (not a refusal): asked again a few seconds later.
  const unanswered = React.useRef(0);
  const checkSession = useCallback(async () => {
    try {
      const res = await askSession();
      if (res.authenticated && res.user) {
        // /auth/session returns the tenant separately as client.id; it used to be thrown
        // away, leaving the app with no idea which tenant it was acting for. Fold it into
        // the stored user so there is exactly one place to read it from.
        const hydrated = fromSession(res);
        settleJoined(hydrated.id);
        setUser(hydrated);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(hydrated));
      } else {
        setUser(null);
        localStorage.removeItem(STORAGE_KEY);
      }
      unanswered.current = 0;
    } catch (e) {
      /*
       * Only "you are not signed in" signs a person out (a 401 also sends them to /login from the api client). Found
       * 9 Dec: ANY failure here -- a dropped connection, a timeout, a busy server, too many requests -- signed people
       * out, so shaky shop wifi threw staff to the login page mid-work. Now they stay signed in as they were and the
       * check is asked again shortly; the server still refuses anything their session may not do.
       */
      const refused = e?.statusCode === 401 || e?.statusCode === 403;
      if (refused || !readStoredUser()) {
        setUser(null);
        localStorage.removeItem(STORAGE_KEY);
      } else if (unanswered.current < 3) {
        // Asked again after 3, 6 and 9 seconds; after that the next page or tab focus asks. Never a sign-out.
        unanswered.current += 1;
        setTimeout(() => { checkSession(); }, 3000 * unanswered.current);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  /*
   * Permissions change while people work: the owner edits a role, or moves someone to another one.
   * Read them again when the tab comes back into view, every five minutes while it is open, and at
   * once when the server refuses something for a missing permission -- so the screen shows what the
   * person may do NOW. Quiet: a failed refresh changes nothing (a real sign-out arrives as a 401,
   * which the api client already handles), and an unchanged answer does not re-render the app.
   */
  useEffect(() => {
    let busy = false;
    const refresh = async () => {
      if (busy || !readStoredUser()) return;
      busy = true;
      try {
        const res = await api.get('/auth/session');
        if (res?.authenticated && res.user) {
          const hydrated = fromSession(res);
          // Somebody else signed in, in another tab of this browser: start afresh, nothing of the person before stays.
          if (current.current && current.current.id !== hydrated.id) { localStorage.setItem(STORAGE_KEY, JSON.stringify(hydrated)); window.location.reload(); return; }
          setUser(prev => {
            const same = prev && JSON.stringify([prev.permissions, prev.roles, prev.modules, prev.apps ?? null, prev.shopName, prev.crmMoved]) === JSON.stringify([hydrated.permissions, hydrated.roles, hydrated.modules, hydrated.apps, hydrated.shopName, hydrated.crmMoved]);
            if (same) return prev;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(hydrated));
            return hydrated;
          });
        }
      } catch { /* offline or slow: keep what we have */ } finally { busy = false; }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    // Another tab of this browser signed out, or signed somebody else in (Switch app, a shared counter): at once here too.
    const onOtherTab = (e) => {
      if (e.key !== STORAGE_KEY) return;
      const now = readStoredUser();
      // This tab was left on the sign-in page and somebody signed in next door: back to where it was, as them.
      // Never while a password is being typed here.
      if (!current.current) {
        if (now && window.location.pathname === '/login' && !document.getElementById('password')?.value) window.location.replace(window.history.state?.usr?.from || '/dashboard');
        return;
      }
      if (!now) { startAfresh(); setUser(null); }
      else if (now.id !== current.current.id) window.location.reload();
    };
    window.addEventListener('storage', onOtherTab);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('scaleezy:permissions-stale', refresh);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 5 * 60 * 1000);
    return () => {
      window.removeEventListener('storage', onOtherTab);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('scaleezy:permissions-stale', refresh);
      clearInterval(timer);
    };
  }, []);

  const login = useCallback(async (email, password, clientId) => {
    // Just like any normal SaaS login: email + password, no workspace ID needed from
    // the visitor. `clientId` is only ever passed on the rare retry where the backend
    // reported the same email/password pair matches more than one workspace and the
    // visitor picked which one (see `requiresWorkspaceSelection` below).
    const response = await api.post('/auth/login', { email, password, ...(clientId ? { clientId } : {}) });

    if (response.requiresWorkspaceSelection) {
      return { requiresWorkspaceSelection: true, workspaces: response.workspaces };
    }

    const userData = response.data.user;
    forgetCrm();
    signedInAgain();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
    setUser(userData);
    // The rest of the session (which customer fields CRM looks after). Quietly, after: a failure just leaves it to the next session refresh.
    api.get('/auth/session').then(res => {
      if (!res?.authenticated || !Array.isArray(res.modules)) return;
      setUser(prev => {
        if (!prev || prev.id !== res.user?.id) return prev;
        const next = { ...prev, ...fromSession(res) };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    }).catch(() => {});
    return userData;
  }, []);

  const logout = useCallback(async () => {
    startAfresh();
    try {
      await api.post('/auth/logout');
    } catch (e) {
      // Ignore network errors on logout
    }
    localStorage.removeItem(STORAGE_KEY);
    forgetCrm();
    // A basket being rung up is saved in the browser so a reload keeps it. On a shared till the next
    // person to sign in must not find the last customer's name, number and items waiting for them.
    try {
      Object.keys(localStorage).filter(k => k.startsWith('scaleezy:new-sale:')).forEach(k => localStorage.removeItem(k));
    } catch { /* storage unavailable: nothing was saved either */ }
    setUser(null);
  }, []);

  const value = {
    user,
    // The authenticated tenant. Anything that scopes data by tenant must read it from
    // here -- never from a build-time constant, which is identical for every customer.
    clientId: user?.clientId || null,
    roles: user?.roles || [],
    permissions: user?.permissions || [],
    // Single source of truth for "can this user do X", so screens stop showing buttons
    // that the backend will only reject. The owner's '*' grant passes everything, matching
    // how requirePermission resolves it server-side.
    hasPermission: (permission) =>
      holdsEverything(user) || (user?.permissions || []).includes(permission),
    isAuthenticated: !!user,
    isLoading,
    login,
    logout,
    // Re-reads /auth/session and updates both state and localStorage. Without this,
    // saving a new profile name toasted "saved" while the header, the avatar initials
    // and Settings all kept rendering the old name until a full page reload.
    refreshUser: checkSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

