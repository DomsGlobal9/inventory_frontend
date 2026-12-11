import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { usePermission } from './usePermission';

/**
 * Shipping with ScaleEzy Logistics (11 Dec 2026): the parcels and the shop's shipping wallet. Every key starts with
 * 'logistics', so an order changing anywhere refreshes these too (hooks/useLiveUpdates). Amounts are whole paise.
 */
/** The shop's Logistics standing and box sizes (null while loading or when not allowed). */
export const useLogistics = (enabled = true) => useQuery({
  queryKey: ['logistics'],
  enabled,
  queryFn: async () => (await api.get('/logistics')).data,
  staleTime: 60_000,
  meta: { quiet: true }
});

const get = async (url, params) => (await api.get(url, params ? { params } : undefined)).data;
export const SHIP = ['logistics', 'desk'];
export const WALLET = ['logistics', 'wallet'];

/** Are the shipping screens offered to this person, in this shop? */
export function useShippingAccess() {
  const { can } = usePermission();
  const parcels = can('dispatch:create'), wallet = can('shipping:wallet_view'), pay = can('shipping:wallet_recharge');
  // The shop's standing needs dispatch:create; somebody who only sees the money asks for the wallet itself.
  const standing = useLogistics(parcels);
  const own = useQuery({ queryKey: [...WALLET, 'balance'], queryFn: () => get('/logistics/wallet'), enabled: wallet && (!parcels || standing.data?.screens === true), staleTime: 30_000, retry: false, meta: { quiet: true } });
  const on = parcels ? standing.data?.screens === true : own.isSuccess;
  return { on, ready: parcels ? standing.isSuccess || standing.isError : own.isSuccess || own.isError, parcels: on && parcels, wallet: on && wallet, pay: on && pay, balance: own };
}

export const useTabs = (on) => useQuery({ enabled: on, queryKey: [...SHIP, 'tabs'], queryFn: async () => (await get('/logistics/shipping/summary')).tabs, refetchInterval: 30_000 });
/** Parcels being booked or waiting change by themselves, so those tabs look again often. */
export const useParcels = (tab, q) => useQuery({
  queryKey: [...SHIP, 'list', tab, q], queryFn: () => get('/logistics/shipping/parcels', q ? { q } : { tab }),
  enabled: !!tab || !!q, // One still on its way to Logistics is there in a second or two.
  refetchInterval: (s) => (tab === 'to_book' && (s.state.data?.parcels ?? []).some(p => !p.can?.can_book) ? 1_500 : ['to_book', 'to_fix', 'being_booked'].includes(tab) ? 10_000 : 60_000), placeholderData: (old) => old
});
export const useParcel = (id) => useQuery({
  queryKey: [...SHIP, 'parcel', id], queryFn: () => get(`/logistics/shipping/parcels/${id}`), enabled: !!id,
  refetchInterval: (s) => (['READY', 'BOOKING', 'UNKNOWN', 'WAITING_FOR_MONEY', 'WAITING_FOR_SCALEEZY'].includes(s.state.data?.state) ? 4_000 : false), meta: { quiet: true }
});

/** Where each store stands with the couriers, for whoever manages the stores. `on`: this shop ships with ScaleEzy Logistics. */
export function useCourierStores() {
  const { can } = usePermission();
  return useQuery({
    queryKey: ['logistics', 'stores'], queryFn: () => get('/logistics/stores'), enabled: can('admin:locations'), staleTime: 30_000, retry: false, meta: { quiet: true },
    refetchInterval: (q) => (q.state.data?.stores?.some(s => s.status === 'IN_PROGRESS') ? 30_000 : false)
  });
}
export const STORE_WORDS = {
  READY: { text: 'Ready for courier pickup', tone: 'good' }, IN_PROGRESS: { text: 'Setting up courier pickup', tone: 'busy' }, DETAILS_NEEDED: { text: 'Details needed', tone: 'bad' },
  ACTION_NEEDED: { text: 'Action needed', tone: 'bad' }, UNKNOWN: { text: 'Courier pickup', tone: 'quiet' }
};

/** The couriers' prices for one parcel. Kept five minutes: a price is good for longer than that at Logistics. */
export const usePrices = (id, on) => useQuery({
  queryKey: [...SHIP, 'prices', id], queryFn: () => get(`/logistics/shipping/parcels/${id}/prices`), enabled: !!id && on, staleTime: 5 * 60_000, refetchOnWindowFocus: false, retry: false, meta: { quiet: true }
});

export const why = (e) => e?.message || 'The request could not be completed. Please try again in a minute.';
/** Anything done to a parcel moves the order, the stock and the wallet: all of them are read again. */
export function useParcelAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, what, body }) => api.post(`/logistics/shipping/parcels/${id}/${what}`, body ?? {}, what === 'book' ? { timeout: 140_000 } : undefined),
    onSuccess: (r, v) => { if (v.said) toast.success(typeof v.said === 'function' ? v.said(r.data) : v.said); },
    onError: (e) => toast.error(why(e), { duration: 7000 }),
    onSettled: () => { for (const k of [['logistics'], ['sales-orders'], ['sales-order'], ['inventory'], ['inventory-variants'], ['shelves'], ['dashboard-overview']]) qc.invalidateQueries({ queryKey: k }); }
  });
}

/** The PDF through our own server, in a new tab. Opened before waiting, or the browser blocks it as a pop-up. */
export async function openPdf(id, what = 'label') {
  const tab = window.open('', '_blank');
  try {
    const blob = await api.get(`/logistics/shipping/parcels/${id}/${what}`, { responseType: 'blob' });
    const url = URL.createObjectURL(blob instanceof Blob ? blob : new Blob([blob], { type: 'application/pdf' }));
    if (tab) tab.location.href = url; else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
  } catch (e) {
    tab?.close();
    let said = e?.message;
    if (e instanceof Blob) { try { said = JSON.parse(await e.text()).message; } catch { said = null; } }
    toast.error(said || 'The label could not be opened. Please try again in a minute.', { duration: 7000 });
  }
}

export const rs = (paise, { sign = false } = {}) => {
  const n = Number(paise ?? 0) / 100, whole = Number.isInteger(n);
  const t = `₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
  return n < 0 ? `−${t}` : sign ? `+${t}` : t;
};
/** `mid`: inside a sentence, so "today" and not "Today". */
export const when = (iso, mid = false) => {
  if (!iso) return '';
  const d = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`), now = new Date();
  const day = (x) => x.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  if (day(d) === day(now)) return `${mid ? 'today' : 'Today'} ${time}`;
  if (day(d) === day(new Date(now.getTime() - 86_400_000))) return `${mid ? 'yesterday' : 'Yesterday'} ${time}`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
};
