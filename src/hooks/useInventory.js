import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import toast from 'react-hot-toast';
import { invalidateDerivedViews, patchInventoryRows, optimisticQuantityDelta, restoreRows } from '../lib/invalidate';

export function useInventoryVariants(filters) {
  const queryObj = Object.fromEntries(
    Object.entries(filters || {}).filter(([_, v]) => v !== '' && v !== null && v !== undefined)
  );
  const queryParams = new URLSearchParams(queryObj).toString();

  return useQuery({
    queryKey: ['inventory-variants', queryObj],
    queryFn: async () => {
      const response = await api.get(`/inventory/variants?${queryParams}`);
      return response.data; // axios interceptor already unwraps response.data -> inner data field
    }
  });
}

export function useInventoryMetadata() {
  return useQuery({
    queryKey: ['inventory-metadata'],
    queryFn: async () => {
      const response = await api.get('/inventory/metadata');
      return response.data;
    }
  });
}

export function useInventoryTransactions(filters) {
  const queryObj = Object.fromEntries(
    Object.entries(filters || {}).filter(([_, v]) => v !== '' && v !== null && v !== undefined)
  );
  const queryParams = new URLSearchParams(queryObj).toString();

  return useQuery({
    queryKey: ['inventory-transactions', queryObj],
    queryFn: async () => {
      const response = await api.get(`/inventory/transactions?${queryParams}`);
      return response.data; // axios interceptor already unwraps response.data -> inner data field
    }
  });
}

export function useStockIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data) => {
      const response = await api.post('/inventory/stock-in', data);
      return response.data;
    },
    // The row moves now; onSuccess replaces the guess with the server's own figures.
    onMutate: (variables) => ({ snapshots: optimisticQuantityDelta(queryClient, variables, Number(variables?.quantity) || 0) }),
    onSuccess: (result, variables) => {
      // Update the visible row from the response first so it changes immediately; the
      // invalidation below then reconciles against the server.
      patchInventoryRows(queryClient, variables, result);
      queryClient.invalidateQueries({ queryKey: ['inventory-variants'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] });
      invalidateDerivedViews(queryClient); // Dashboard + reports + inventory rollups
      toast.success('Stock added successfully');
    },
    onError: (error, variables, context) => {
      // Put the row back. onMutate moves the quantity before the server has answered, and
      // nothing undid that when the answer was no -- so a refused movement left the shelf
      // showing a figure that had never happened, alongside a toast saying it had failed.
      // The number is the thing being looked at; a red message next to a changed quantity
      // reads as "it saved but something else went wrong".
      //
      // It matters more now than it did: stock movements are properly validated, so
      // fractional pieces and negative costs are refused where they used to be accepted,
      // and a refusal is something a shop will actually meet.
      restoreRows(queryClient, context?.snapshots);
      toast.error(error?.message || 'Failed to add stock');
    }
  });
}

export function useStockOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data) => {
      const response = await api.post('/inventory/stock-out', data);
      return response.data;
    },
    onMutate: (variables) => ({ snapshots: optimisticQuantityDelta(queryClient, variables, -(Number(variables?.quantity) || 0)) }),
    onSuccess: (result, variables) => {
      // Update the visible row from the response first so it changes immediately; the
      // invalidation below then reconciles against the server.
      patchInventoryRows(queryClient, variables, result);
      queryClient.invalidateQueries({ queryKey: ['inventory-variants'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] });
      invalidateDerivedViews(queryClient); // Dashboard + reports + inventory rollups
      toast.success('Stock deducted successfully');
    },
    onError: (error, variables, context) => {
      // Put the row back. onMutate moves the quantity before the server has answered, and
      // nothing undid that when the answer was no -- so a refused movement left the shelf
      // showing a figure that had never happened, alongside a toast saying it had failed.
      // The number is the thing being looked at; a red message next to a changed quantity
      // reads as "it saved but something else went wrong".
      //
      // It matters more now than it did: stock movements are properly validated, so
      // fractional pieces and negative costs are refused where they used to be accepted,
      // and a refusal is something a shop will actually meet.
      restoreRows(queryClient, context?.snapshots);
      toast.error(error?.message || 'Failed to deduct stock');
    }
  });
}

export function useAdjustment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data) => {
      const response = await api.post('/inventory/adjustment', data);
      return response.data;
    },
    onSuccess: (result, variables) => {
      // Update the visible row from the response first so it changes immediately; the
      // invalidation below then reconciles against the server.
      patchInventoryRows(queryClient, variables, result);
      queryClient.invalidateQueries({ queryKey: ['inventory-variants'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] });
      invalidateDerivedViews(queryClient); // Dashboard + reports + inventory rollups
      // What changed, said (20 Dec 2026): "Stock changed by +1" rather than a bare success.
      { const d = Number(variables?.quantity); toast.success(Number.isFinite(d) && d !== 0 ? `Stock changed by ${d > 0 ? '+' : ''}${d}.` : 'Stock checked: no change.'); }
    },
    onError: (error) => {
      toast.error(error?.message || 'Failed to adjust stock');
    }
  });
}
