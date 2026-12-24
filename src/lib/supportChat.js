/**
 * Support chat at chat speed (24 Dec 2026), for the shop's Help and support and for the Platform Console.
 *
 * The server hands each message to the open screens as it is saved (backend services/live/support-chat). A message
 * being sent is shown at once under an id made here; the saved one has the same id, so the two can never both show,
 * and one sent again after a lost connection is not saved twice.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from './api';

export const SHOP_TICKETS = ['support-tickets'];
export const CONSOLE_TICKETS = ['admin', 'support-tickets'];

// Which live lines are up and bring support messages. While one is, asking is only a safety net.
const up = new Set();
export const lineIs = (key, on) => { if (on) up.add(key[0]); else up.delete(key[0]); };
export const askEvery = (key, slowly, quickly) => () => (up.has(key[0]) ? slowly : quickly);

/** Saved messages in the order they were written, then the ones still being sent. */
const inOrder = (messages) => [...messages].sort((a, b) => (!!a.pending - !!b.pending) || (a.pending ? 0 : new Date(a.createdAt) - new Date(b.createdAt)));

/** `fresh` with nothing on screen lost: an answer that set out before a message arrived does not have it yet. */
export function mergeTicket(cached, fresh) {
  if (!cached?.messages) return fresh;
  const messages = new Map(cached.messages.map(m => [m.id, m]));
  for (const m of fresh.messages ?? []) messages.set(m.id, m);
  const newer = new Date(cached.updatedAt) > new Date(fresh.updatedAt) ? cached : fresh;
  return { ...cached, ...fresh, status: newer.status, updatedAt: newer.updatedAt, messages: inOrder(messages.values()) };
}

const change = (queryClient, key, ticketId, fn) => queryClient.setQueryData([...key, ticketId], old => (old ? fn(old) : old));

/** News from the live line: the open ticket takes it as it is; the list, which shows counts and order, asks again. */
export function takeTicketNews(queryClient, key, { ticketId, status, updatedAt, message }) {
  change(queryClient, key, ticketId, old => mergeTicket(old, { status, updatedAt, messages: message ? [message] : [] }));
  queryClient.invalidateQueries({ queryKey: key, exact: true });
}

/** One ticket. Asks every 15 seconds while the live line is up, every 3 when it is not. */
export const ticketQuery = (queryClient, key, path, ticketId) => ({
  queryKey: [...key, ticketId],
  queryFn: async () => {
    const fresh = (await api.get(`${path}/${ticketId}`)).data;
    return mergeTicket(queryClient.getQueryData([...key, ticketId]), fresh);
  },
  enabled: !!ticketId,
  refetchInterval: askEvery(key, 15_000, 3000),
  // A phone that slept has a dead line it does not know about: ask at once, however fresh the screen looks.
  refetchOnWindowFocus: 'always',
  refetchOnReconnect: 'always'
});

const newId = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

/**
 * send(text): on screen at once, without waiting for the one before. They are saved one after another, so they keep
 * their order. One that cannot be sent leaves the screen and is handed back to `onFail`, so nothing typed is lost.
 */
export function useSendMessage({ key, path, ticketId, author, onFail }) {
  const queryClient = useQueryClient();
  const drop = (id) => change(queryClient, key, ticketId, old => ({ ...old, messages: old.messages.filter(m => m.id !== id) }));
  const { mutate } = useMutation({
    scope: { id: `${key[0]}-${ticketId}` },
    mutationFn: async ({ id, body }) => (await api.post(`${path}/${ticketId}/messages`, { id, body }, { timeout: 15_000 })).data,
    // Only when no answer came at all. A refusal is an answer.
    retry: (tries, error) => tries < 4 && !error?.statusCode,
    retryDelay: tries => 500 * 2 ** tries,
    onMutate: ({ id, body }) => change(queryClient, key, ticketId, old => ({
      ...old, messages: inOrder([...old.messages, { id, body, ...author, createdAt: new Date().toISOString(), pending: true }])
    })),
    onSuccess: (saved, { id }) => {
      if (saved.id !== id) drop(id); // a server from before ids were sent
      change(queryClient, key, ticketId, old => mergeTicket(old, { status: old.status, updatedAt: old.updatedAt, messages: [saved] }));
    },
    onError: (error, { id, body }) => {
      drop(id);
      toast.error(error?.statusCode ? error.message : 'Your message was not sent. Check your connection and try again.');
      onFail(body);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key, exact: true })
  });
  return (body) => mutate({ id: newId(), body });
}
