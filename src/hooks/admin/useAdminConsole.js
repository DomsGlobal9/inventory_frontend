import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../../lib/api';

export const useAdminClients = () => {
  return useQuery({
    queryKey: ['admin', 'clients'],
    queryFn: async () => (await api.get('/admin/clients')).data
  });
};

export const useAdminClient = (clientId) => {
  return useQuery({
    queryKey: ['admin', 'clients', clientId],
    queryFn: async () => (await api.get(`/admin/clients/${clientId}`)).data,
    enabled: !!clientId
  });
};

export const useAdminUsers = () => {
  return useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () => (await api.get('/admin/users')).data
  });
};

export const useAdminAuditLog = () => {
  return useQuery({
    queryKey: ['admin', 'audit-log'],
    queryFn: async () => (await api.get('/admin/audit-log')).data,
    refetchInterval: 25000
  });
};

// Offers and Shopify across every shop. Polled like the errors screen: a copy failing or an order
// parking is something to notice while the page is open, not on the next visit.
export const useAdminOffersHealth = () => {
  return useQuery({
    queryKey: ['admin', 'offers-health'],
    queryFn: async () => (await api.get('/admin/offers-health')).data,
    refetchInterval: 60000
  });
};

export const useAdminTillHealth = () => {
  return useQuery({
    queryKey: ['admin', 'till-health'],
    queryFn: async () => (await api.get('/admin/till-health')).data,
    refetchInterval: 60000
  });
};

export const useAdminTryOnFailures = (filters) => {
  return useQuery({
    queryKey: ['admin', 'tryon-failures', filters],
    queryFn: async () => (await api.get('/admin/tryon-failures', { params: filters })).data,
    refetchInterval: 30000
  });
};

export const useAdminClientErrors = () => {
  return useQuery({
    queryKey: ['admin', 'client-errors'],
    queryFn: async () => (await api.get('/admin/client-errors')).data,
    // "Instantly" here means a short poll, not a websocket -- plenty for an admin console
    // at this scale, and far simpler than standing up real-time infra for it.
    refetchInterval: 25000
  });
};

export const useAdminSupportTickets = () => {
  return useQuery({
    queryKey: ['admin', 'support-tickets'],
    queryFn: async () => (await api.get('/admin/support-tickets')).data,
    refetchInterval: 25000
  });
};

export const useAdminSupportTicket = (ticketId) => {
  return useQuery({
    queryKey: ['admin', 'support-tickets', ticketId],
    queryFn: async () => (await api.get(`/admin/support-tickets/${ticketId}`)).data,
    enabled: !!ticketId,
    // Same reasoning as the client's own ticket view: an open chat window should not make
    // somebody wait fifteen seconds for a reply that has already been sent.
    refetchInterval: 3000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true
  });
};

/**
 * Put a message on screen the moment it is sent.
 *
 * Sending used to fire the request, wait for it, then invalidate and wait for a refetch --
 * two round trips on a database that answers in seconds. You typed, pressed send, the box
 * emptied, and nothing appeared. The natural reading is that it did not go, so people send it
 * again; the natural fix people found was refreshing the page.
 *
 * The message is shown immediately with a temporary id, marked as sending so it is honest
 * about not being confirmed yet, and replaced by the server's own copy when the refetch
 * lands. A failure takes it back off and says why, rather than leaving a message that looks
 * delivered and is not.
 */
export const useAdminReplySupportTicket = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ticketId, body }) => (await api.post(`/admin/support-tickets/${ticketId}/messages`, { body })).data,
    // See the note on this file: a chat message must appear when it is sent.
    onMutate: async ({ ticketId, body }) => {
      const key = ['admin', 'support-tickets', ticketId];
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);

      queryClient.setQueryData(key, (old) => {
        if (!old) return old;
        const target = old.messages ? old : (old.data?.messages ? old.data : null);
        if (!target) return old;
        const pending = {
          id: `pending-${Date.now()}`,
          authorType: 'PLATFORM',
          authorName: 'You',
          body,
          createdAt: new Date().toISOString(),
          pending: true
        };
        const next = { ...target, messages: [...target.messages, pending] };
        return old.messages ? next : { ...old, data: next };
      });

      return { key, previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous !== undefined) queryClient.setQueryData(context.key, context.previous);
      toast.error(error?.message || 'Could not send that message.');
    },
    onSettled: (_data, _err, { ticketId }) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'support-tickets', ticketId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'support-tickets'] });
    }
  });
};

export const useAdminUpdateTicketStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ticketId, status }) => (await api.patch(`/admin/support-tickets/${ticketId}`, { status })).data,
    onSuccess: (_data, { ticketId }) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'support-tickets', ticketId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'support-tickets'] });
    },
    onError: (error) => {
      toast.error(error?.message || 'Failed to update ticket');
    }
  });
};

export const useOnboardClient = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => (await api.post('/admin/clients', payload)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'clients'] });
    },
    onError: (error) => {
      toast.error(error?.message || 'Failed to onboard client');
    }
  });
};

export const useAssumeClient = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (clientId) => (await api.post(`/admin/clients/${clientId}/assume`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-log'] });
    },
    onError: (error) => {
      toast.error(error?.message || 'Failed to assume client session');
    }
  });
};

// Recovery path of last resort: a client with only one Super Admin has no in-app way to
// recover a forgotten password (Team & Users blocks managing your own row) -- this is the
// platform admin's escape hatch, same encrypted-password mechanism as Team & Users.
export const useAdminViewUserPassword = () => {
  return useMutation({
    mutationFn: async (userId) => (await api.post(`/admin/users/${userId}/password/view`)).data,
    onError: (error) => toast.error(error?.message || 'Failed to view password')
  });
};

export const useAdminSetUserPassword = () => {
  return useMutation({
    mutationFn: async ({ userId, customPassword }) => (await api.post(`/admin/users/${userId}/password`, { customPassword })).data,
    onError: (error) => toast.error(error?.message || 'Failed to set password')
  });
};

// ─── SIGNUP LEADS ───

export const useAdminLeads = (params = {}) => {
  const page = params.page || 1;
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.search) query.set('search', params.search);
  // The list is newest-first and the server pages at 25. Without sending a page the older
  // leads were simply unreachable -- a burst of new enquiries pushed genuine earlier ones
  // off the only page the console could show, with nothing on screen to say more existed.
  query.set('page', String(page));
  const qs = query.toString();

  return useQuery({
    // params are part of the key so switching filter, search or page refetches rather than
    // serving the previous one's rows.
    queryKey: ['admin', 'leads', params.status || 'ALL', params.search || '', page],
    queryFn: async () => (await api.get(`/admin/leads${qs ? `?${qs}` : ''}`)),
    // Keeps the current rows on screen while the next page loads, instead of flashing the
    // empty state between pages.
    placeholderData: (prev) => prev,
    // A lead arriving is the one thing on this page worth seeing without a refresh --
    // same short poll as errors and tickets.
    refetchInterval: 25000
  });
};

export const useUpdateLead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }) => (await api.patch(`/admin/leads/${id}`, data)).data,
    onSuccess: () => {
      // Waited for, so a saved note never flashes back to its old words while the list refreshes.
      return queryClient.invalidateQueries({ queryKey: ['admin', 'leads'] });
    },
    onError: (error) => {
      toast.error(error?.message || 'Failed to update lead');
    }
  });
};

export const useConvertLead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...overrides }) => (await api.post(`/admin/leads/${id}/convert`, overrides)).data,
    onSuccess: () => {
      // Converting creates a real workspace, so the Clients list is stale too.
      queryClient.invalidateQueries({ queryKey: ['admin', 'leads'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'clients'] });
    },
    onError: (error) => {
      toast.error(error?.message || 'Failed to convert lead');
    }
  });
};

// ─── PLATFORM ADMINS ──────────────────────────────────────────────────────────
// Who can reach this console at all. Every account here sees every tenant, so the list is
// deliberately small and the actions on it are few.

export const usePlatformAdmins = () => {
  return useQuery({
    queryKey: ['admin', 'platform-admins'],
    queryFn: async () => (await api.get('/admin/platform-admins')).data ?? []
  });
};

export const useCreatePlatformAdmin = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input) => (await api.post('/admin/platform-admins', input)).data,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'platform-admins'] });
      // Not toasted as the whole story: the password is shown on screen and must stay there
      // until dismissed, because there is no way to retrieve it afterwards.
      if (result?.emailed) toast.success(`Added. Login sent to ${result.email}.`);
      else toast.error(`Added, but not emailed: ${result?.emailReason ?? 'unknown reason'}`, { duration: 12000 });
    },
    onError: (error) => toast.error(error?.message || 'Could not add that platform admin')
  });
};

export const useSetPlatformAdminStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }) => (await api.patch(`/admin/platform-admins/${id}/status`, { status })).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'platform-admins'] });
      toast.success('Updated');
    },
    onError: (error) => toast.error(error?.message || 'Could not update that admin')
  });
};

/**
 * Issues a NEW password and emails it.
 *
 * There is no "resend" for a platform admin, because no recoverable copy of the password is
 * kept -- these accounts can see every tenant, so a decryptable copy would be a far larger
 * prize than a shop assistant's. The honest operation is replacement, and the existing
 * password stops working immediately.
 */
export const useResetPlatformAdminPassword = () => {
  return useMutation({
    // An object rather than a bare id, so the caller can pass a chosen password AND so the
    // page can tell WHICH row is currently working -- `reset.variables.id`. With a bare id
    // every card in the grid shows the same spinner at once.
    mutationFn: async ({ id, customPassword }) =>
      (await api.post(`/admin/platform-admins/${id}/password`, { customPassword })).data,
    onSuccess: (result) => {
      if (result?.emailed) toast.success(`New password sent to ${result.email}.`);
      else toast.error(`Password changed, but not emailed: ${result?.emailReason ?? 'unknown reason'}`, { duration: 12000 });
    },
    onError: (error) => toast.error(error?.message || 'Could not reset that password')
  });
};

// ─── SUSPENDING AND DELETING A CLIENT ─────────────────────────────────────────

export const useSetClientSuspended = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ clientId, suspended }) =>
      (await api.patch(`/admin/clients/${clientId}/suspend`, { suspended })).data,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'clients'] });
      toast.success(result?.suspended
        ? `Suspended. ${result.usersAffected} account${result.usersAffected === 1 ? '' : 's'} can no longer sign in.`
        : 'Reinstated. Their team can sign in again.');
    },
    onError: (error) => toast.error(error?.message || 'Could not change that client')
  });
};

/** What a deletion would destroy. Read before anyone is asked to confirm it. */
export const useClientDeletionPreview = (clientId, enabled) => {
  return useQuery({
    queryKey: ['admin', 'clients', clientId, 'deletion-preview'],
    queryFn: async () => (await api.get(`/admin/clients/${clientId}/deletion-preview`)).data,
    enabled: Boolean(clientId && enabled),
    // Always refetched when the dialog opens. A cached count from ten minutes ago is exactly
    // the wrong thing to show someone deciding whether to erase a business.
    staleTime: 0
  });
};

export const useDeleteClient = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ clientId, confirmation }) =>
      (await api.delete(`/admin/clients/${clientId}`, { data: { confirmation } })).data,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      toast.success(`${result?.clientId} has been erased.`);
    },
    onError: (error) => toast.error(error?.message || 'Could not delete that client', { duration: 12000 })
  });
};

// ─── A CLIENT'S SERVICE KEYS ──────────────────────────────────────────────────
// Generated in the gateway, pasted here. The response never contains the key itself -- only a
// prefix -- so there is nothing sensitive in this cache.

export const useClientServiceKeys = (clientId) => {
  return useQuery({
    queryKey: ['admin', 'clients', clientId, 'service-keys'],
    queryFn: async () => (await api.get(`/admin/clients/${clientId}/service-keys`)).data ?? [],
    enabled: !!clientId
  });
};

export const useSetClientServiceKey = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ clientId, service, key }) =>
      (await api.post(`/admin/clients/${clientId}/service-keys`, { service, key })).data,
    onSuccess: (_result, { clientId }) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'clients', clientId, 'service-keys'] });
      toast.success('Key saved and checked against the gateway.');
    },
    // The server checks the key by using it, so this message is the real reason it failed --
    // "rejected", "not reachable", "not a full key" -- rather than a generic failure.
    onError: (error) => toast.error(error?.message || 'Could not save that key', { duration: 10000 })
  });
};

export const useRevokeClientServiceKey = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ clientId, service }) =>
      (await api.delete(`/admin/clients/${clientId}/service-keys?service=${service}`)).data,
    onSuccess: (_result, { clientId }) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'clients', clientId, 'service-keys'] });
      toast.success('Disconnected. They fall back to the shared key.');
    },
    onError: (error) => toast.error(error?.message || 'Could not disconnect that key')
  });
};

// The service is in the query key as well as the URL. Without it the two services share one
// cache entry and each shows the other's figures under its own heading.
export const useClientTryOnUsage = (clientId, service = 'CATALOG_TRYON') => {
  return useQuery({
    queryKey: ['admin', 'clients', clientId, 'tryon-usage', service],
    queryFn: async () => (await api.get(`/admin/clients/${clientId}/tryon-usage?service=${service}`)).data,
    enabled: !!clientId
  });
};

export const useSetClientTryOnLimit = () => {
  const queryClient = useQueryClient();
  return useMutation({
    // Empty means unlimited, deliberately -- clearing a limit and setting it to zero are
    // opposite intentions, and a blank field reads as the first.
    mutationFn: async ({ clientId, monthlyLimit, service = 'CATALOG_TRYON' }) =>
      (await api.patch(`/admin/clients/${clientId}/tryon-limit`, { monthlyLimit, service })).data,
    onSuccess: (result, { clientId, service = 'CATALOG_TRYON' }) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'clients', clientId, 'tryon-usage', service] });
      const unit = service === 'SHOPPER_TRYON' ? 'try-ons' : 'generations';
      toast.success(result?.monthlyLimit === null
        ? 'Limit removed — this client is now unlimited.'
        : `Limit set to ${result.monthlyLimit} ${unit} a month.`);
    },
    onError: (error) => toast.error(error?.message || 'Could not set that limit')
  });
};

// ── Short links ───────────────────────────────────────────────────────────────────────────
// A lookup, not a list. There is no "all links" screen on purpose: they are a shop's private
// business, and an admin should have a reason (a report, a complaint) and a code in hand before
// looking. `enabled` keeps the query idle until one is typed, and retry is off so a wrong code
// answers once instead of four times.
export const useAdminShortLink = (code) => {
  return useQuery({
    queryKey: ['admin', 'links', code],
    queryFn: async () => (await api.get(`/admin/links/${code}`)).data,
    enabled: !!code,
    retry: false
  });
};

export const useSetShortLinkBlocked = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ code, block, note }) =>
      (await api.post(`/admin/links/${code}/${block ? 'disable' : 'enable'}`, block ? { note } : {})).data,
    onSuccess: (_result, { code, block }) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'links', code] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-log'] });
      toast.success(block ? 'Link switched off. Anyone who taps it now sees a plain notice.' : 'Link switched back on.');
    },
    onError: (error) => toast.error(error?.message || 'Could not change that link')
  });
};

// ── WhatsApp: ScaleEzy's own number and every shop's ─────────────────────────────────────────
export const useAdminWhatsApp = ({ poll = false } = {}) => {
  return useQuery({
    queryKey: ['admin', 'whatsapp'],
    queryFn: async () => (await api.get('/admin/whatsapp')).data,
    // While linking, notice the scan by itself.
    refetchInterval: poll ? 3000 : false
  });
};

export const useLinkScaleezyWhatsApp = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ method, phone }) => (await api.post('/admin/whatsapp/scaleezy/link', { method, phone })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'whatsapp'] }),
    onError: (e) => toast.error(e?.response?.data?.message || 'Could not start linking. Try again in a minute.')
  });
};

export const useReconnectScaleezyWhatsApp = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => (await api.post('/admin/whatsapp/scaleezy/reconnect')).data,
    onSuccess: (r) => {
      toast.success(r?.status === 'CONNECTED' ? 'Connected.' : 'Asked WhatsApp to reconnect. If it stays disconnected, use Link again.');
      queryClient.invalidateQueries({ queryKey: ['admin', 'whatsapp'] });
    },
    onError: (e) => toast.error(e?.response?.data?.message || 'Could not reconnect just now.')
  });
};
