import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../lib/api';

/**
 * Shipping for shops WITHOUT ScaleEzy Logistics (back 9 Dec 2026, owner: "when Logistics is off we still need the
 * must-haves"): the shop's couriers (Settings → Couriers), a parcel's courier, tracking number and delivery, and where
 * one order goes. Server: routes/shipping.routes.ts. Names and numbers only -- nothing is booked anywhere; booking,
 * labels and automatic updates are ScaleEzy Logistics'.
 */
const COURIERS = ['shipping', 'couriers'];

export const useCouriers = (enabled = true) => useQuery({
  queryKey: COURIERS,
  queryFn: async () => (await api.get('/shipping/couriers')).data,
  enabled,
  staleTime: 60_000
});

const useCourierChange = (fn, done) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: COURIERS });
      if (done) toast.success(typeof done === 'function' ? done(data) : done);
    },
    onError: (e) => toast.error(e?.message || 'That could not be saved. Try again.')
  });
};

export const useAddCourier = (quiet = false) =>
  useCourierChange(async (body) => (await api.post('/shipping/couriers', body)).data, quiet ? null : (c) => `${c.name} added`);
export const useEditCourier = () =>
  useCourierChange(async ({ id, ...body }) => (await api.patch(`/shipping/couriers/${id}`, body)).data, 'Saved');
export const useRemoveCourier = () =>
  useCourierChange(async (id) => (await api.delete(`/shipping/couriers/${id}`)).data, 'Courier removed');

/** Courier or tracking number of a dispatch already made, or Delivered / not yet. */
export const useParcelChange = (orderId) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, delivered, ...body }) =>
      delivered === undefined
        ? (await api.put(`/shipping/dispatches/${id}`, body)).data
        : (await api.post(`/shipping/dispatches/${id}/delivered`, { delivered })).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders', orderId] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    },
    onError: (e) => toast.error(e?.message || 'That could not be saved. Try again.')
  });
};

/** Mark delivered for many ticked orders at once. */
export const useDeliverMany = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (orderIds) => (await api.post('/shipping/delivered', { orderIds })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sales-orders'] }),
    onError: (e) => toast.error(e?.message || 'That could not be saved. Try again.')
  });
};

/** Where one order goes: its address now, whether it can still change, and the customer's saved addresses. */
export const useOrderAddress = (orderId, enabled = true) => useQuery({
  queryKey: ['sales-orders', orderId, 'address'],
  queryFn: async () => (await api.get(`/shipping/orders/${orderId}/address`)).data,
  enabled: !!orderId && enabled
});

/** Deliver this order to a saved address ({ addressId }) or a new one ({ name, phone, line, pincode, label?, save? }). */
export const useSetOrderAddress = (orderId) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body) => (await api.put(`/shipping/orders/${orderId}/address`, body)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders', orderId] });
      toast.success('Delivery address changed for this order.');
    },
    onError: (e) => toast.error(e?.message || 'That address could not be saved.')
  });
};
