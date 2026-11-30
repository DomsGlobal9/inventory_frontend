import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { usePermission } from './usePermission';
import { invalidateDerivedViews } from '../lib/invalidate';

/**
 * Suppliers on credit -- sale or return (PLAN-supplier-credit.md, 30 Nov 2026). The screens' side of
 * /api/v1/supplier-credit: a supplier's buying terms, credit deliveries, and everything done to one
 * (extend, lost or damaged, payments, settle, cancel). Every write answers with the delivery as it is now.
 */

const FALLBACK = 'Could not save just now. Please try again.';

/**
 * The server's own sentence when it is one a shop owner can read; otherwise a plain fallback. The backend's
 * messages for this service are written in words ("Only 5 of Kanchi silk saree are left on CR-000014"), but
 * anything that looks like it came out of the engine is never shown.
 */
export function plainError(error, fallback = FALLBACK) {
  const m = error?.message;
  if (typeof m !== 'string' || !m.trim() || m.length > 400) return fallback;
  if (/[{}<>`]|prisma|invocation|stack|TypeError|ReferenceError|ECONN|status code|undefined|\bnull\b|\.ts:\d/i.test(m)) return fallback;
  return m.trim();
}
const showError = (fallback) => (error) => toast.error(plainError(error, fallback));
/** A write's warnings (GST six-month reminder, ...) are said once, after the success. */
const sayWarnings = (d) => { for (const w of d?.warnings ?? []) toast(w, { duration: 9000 }); };

const KEY = 'supplier-credit';

export const useCreditDeliveries = ({ status, supplierId, page = 1 } = {}) => {
  const { can } = usePermission();
  return useQuery({
    enabled: can('supplier:view'),
    queryKey: [KEY, 'deliveries', status || 'LIVE', supplierId || '', page],
    queryFn: async () => (await api.get('/supplier-credit/deliveries', {
      params: { status: status || 'LIVE', ...(supplierId ? { supplierId } : {}), page, limit: 50 }
    })).data,
    placeholderData: (prev) => prev
  });
};

export const useCreditDelivery = (id) => useQuery({
  enabled: !!id,
  queryKey: [KEY, 'delivery', id],
  queryFn: async () => (await api.get(`/supplier-credit/deliveries/${id}`)).data
});

/** Who bought each piece: names, masked phones, order codes. */
export const useCreditDeliverySales = (id) => useQuery({
  enabled: !!id,
  queryKey: [KEY, 'delivery', id, 'sales'],
  queryFn: async () => (await api.get(`/supplier-credit/deliveries/${id}/sales`)).data
});

/** The statement (and the return note's rows), read fresh when a note is printed. */
export const fetchCreditStatement = async (id) => (await api.get(`/supplier-credit/deliveries/${id}/statement`)).data;

/** A supplier's buying terms and their credit at a glance. */
export const useSupplierCredit = (supplierId) => {
  const { can } = usePermission();
  return useQuery({
    enabled: !!supplierId && can('supplier:view'),
    queryKey: [KEY, 'supplier', supplierId],
    queryFn: async () => (await api.get(`/supplier-credit/suppliers/${supplierId}`)).data
  });
};

const refresh = (qc, { stock = false } = {}) => {
  qc.invalidateQueries({ queryKey: [KEY] });
  if (stock) {
    // Pieces came in or went out: stock, the ledger and every figure made from them.
    invalidateDerivedViews(qc);
    qc.invalidateQueries({ queryKey: ['inventory-variants'] });
  }
};

export const useSetBuyingTerms = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ supplierId, ...body }) => (await api.put(`/supplier-credit/suppliers/${supplierId}/terms`, body)).data,
    onSuccess: (d, vars) => {
      toast.success(vars.buyingTerms ? `Saved: ${d.buyingTermsWords}.` : `Saved: usual credit period ${d.creditDays} days.`);
      if (d.note) toast(d.note, { duration: 9000 });
      refresh(qc);
      // The supplier list carries buyingTerms: the Receive on credit form picks from it.
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      qc.invalidateQueries({ queryKey: ['supplier', vars.supplierId] });
    },
    onError: showError()
  });
};

export const useReceiveOnCredit = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body) => (await api.post('/supplier-credit/deliveries', body)).data,
    onSuccess: (d) => {
      toast.success(`${d.number} received on credit from ${d.supplier?.name ?? 'the supplier'}.`);
      sayWarnings(d);
      refresh(qc, { stock: true });
    },
    onError: showError()
  });
};

/** One write on one delivery: POST /deliveries/:id/<action>. */
const useDeliveryWrite = (action, { stock = false, done } = {}) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }) => (await api.post(`/supplier-credit/deliveries/${id}/${action}`, body)).data,
    onSuccess: (d, vars) => {
      if (done) toast.success(done(d, vars));
      sayWarnings(d);
      refresh(qc, { stock });
    },
    onError: showError()
  });
};

export const useExtendDelivery = () => useDeliveryWrite('extend', { done: (d) => `${d.number} is now due on ${new Date(d.dueAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.` });
export const useRecordLoss = () => useDeliveryWrite('lost', { stock: true, done: (d, v) => `Recorded as ${v.kind === 'DAMAGED' ? 'damaged' : 'lost'} on ${d.number}.` });
export const useRecordCreditPayment = () => useDeliveryWrite('payments', { done: (d) => `Payment recorded on ${d.number}.` });
/** Settling says its own success (it knows what was given back and bought out). */
export const useSettleDelivery = () => useDeliveryWrite('settle', { stock: true });
export const useCancelDelivery = () => useDeliveryWrite('cancel', { stock: true, done: (d) => `${d.number} cancelled. Its pieces are out of your stock.` });
