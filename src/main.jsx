import './lib/storageFallback.js'; // first: everything after it may read storage
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider, QueryCache } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import './index.css';
import App from './App.jsx';
import { watchTypingInPopups, escapeClosesPopups } from './lib/sheet';

// A popup typed in keeps its typing on a stray tap outside (lib/sheet.js).
watchTypingInPopups();
escapeClosesPopups();
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './contexts/ThemeContext.jsx';
import toast from 'react-hot-toast';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { installGlobalErrorReporting } from './lib/errorReporter.js';
import { installUpdateReload } from './lib/updateReload.js';
import { shouldRetry, isPermissionError } from './lib/access.js';

// First, so a part that fails to load after an update reloads the page instead of being reported as a crash.
installUpdateReload();
installGlobalErrorReporting();

/**
 * A request that failed must not look like an empty shelf.
 *
 * Nothing surfaced a failed query. The interceptor rejects with a clean { message }, the
 * component reads `data?.x || []`, and the screen renders its empty state -- so "No
 * transactions found.", "No products added yet.", "No suppliers found." were printed with
 * equal confidence whether the answer was genuinely nothing or the request never succeeded.
 * Nineteen screens are built that way. That is not a rendering bug; it is the app telling a
 * shopkeeper something untrue about their own shop, quietly, with no way to tell.
 *
 * One handler here covers all of them, and every screen added later.
 *
 * Three refusals are deliberately silent, because something else already says more than a
 * toast could:
 *   - a permission refusal: Guard renders the page that explains it
 *   - a 401: the interceptor has already sent them to sign in
 *   - a 404: the screen itself says what was not found, in context
 *
 * Keyed on the message so a screen firing several queries at once reports a dropped
 * connection once, not five times.
 */
const queryCache = new QueryCache({
  onError: (error, query) => {
    // An optional extra on a screen (meta.quiet) hides itself when it cannot load; a toast about
    // something the person never asked for is only alarming.
    if (query?.meta?.quiet) return;
    if (isPermissionError(error)) return;
    const status = error?.response?.status ?? error?.statusCode;
    if (status === 401 || status === 404) return;
    const message = error?.message || 'Something did not load. Check your connection and try again.';
    toast.error(message, { id: `query:${message}` });
  }
});

const queryClient = new QueryClient({
  queryCache,
  defaultOptions: {
    // A save with no internet fails at once and says so ("Could not reach the server"). The library's default holds it
    // in silence and sends it whenever the internet is back: Publish said "Publishing..." for ever (10 Dec 2026).
    mutations: { networkMode: 'always' },
    queries: {
      refetchOnWindowFocus: false,
      // A refusal is not a blip. Retrying one doubles the requests and delays the moment the
      // screen settles into telling the person the truth -- see lib/access.
      retry: shouldRetry,

      // Treat data as good for half a minute.
      //
      // The default is zero, which means every screen refetches the moment it mounts. This
      // database is a round trip away -- measured at three to four seconds for a variants
      // call -- so moving Products -> Inventory -> Products showed a spinner three times for
      // numbers that had not changed.
      //
      // Thirty seconds is chosen against how this app is actually used: a shopkeeper moving
      // between screens while doing one task sees what they were just looking at, instantly;
      // anyone who leaves a screen open longer than that gets fresh data when they come back.
      // Anything a mutation changes is invalidated explicitly by its own hook regardless of
      // this, so a stale figure cannot survive an edit.
      staleTime: 30_000,

      // And keep it in memory a good while after nothing is watching it, so going back to a
      // screen paints from cache rather than from nothing.
      gcTime: 5 * 60_000,
    }
  }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <App />
            {/* Top centre (18 Dec 2026). Bottom right is where the buttons people press after reading a refusal live
              (Complete sale, Put away); top right is where every page header keeps its actions (Complete Audit,
              Cancel count, Create PO) -- two toasts there covered them for seconds, unpressable. Titles sit on the
              left and actions on the right, so the middle is the one place a message covers nothing. */}
            <Toaster position="top-center" />
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
