import { api } from '../lib/api';

export const getProducts = async (params: any = {}) => {
  return api.get('/products', { params });
};

export const getProductById = async (id: string) => {
  return api.get(`/products/${id}`);
};

export const createProduct = async (data: any) => {
  return api.post('/products', data);
};

export const updateProduct = async (id: string, data: any) => {
  return api.patch(`/products/${id}`, data);
};

export const archiveProduct = async (id: string) => {
  return api.post(`/products/${id}/archive`);
};

export const trashProduct = async (id: string) => {
  return api.post(`/products/${id}/trash`);
};

export const restoreProduct = async (id: string) => {
  return api.post(`/products/${id}/restore`);
};

export const hardDeleteProduct = async (id: string) => {
  return api.delete(`/products/${id}/hard`);
};

/** Publish or unpublish a selection at once. See backend productService.bulkSetStatus. */
/** "Sell online" on or off for many (PLAN-sell-online.md): { changed, unchanged, skipped:[{id,title,reason}] }. */
export const bulkSetSellOnline = async (ids: string[], on: boolean) => {
  const response: any = await api.post('/products/bulk-sell-online', { ids, on });
  return response?.data ?? response;
};

/** Many products at once (9 Dec): to the Trash, back out of it, or deleted forever (owner only). */
export type BulkResult = { done?: number; deleted?: number; photos?: number; kept: { id: string; title: string; why: string }[] };
export const bulkTrashProducts = async (ids: string[]): Promise<BulkResult> => { const r: any = await api.post('/products/bulk-trash', { ids }); return r?.data ?? r; };
export const bulkRestoreProducts = async (ids: string[]): Promise<BulkResult> => { const r: any = await api.post('/products/bulk-restore', { ids }); return r?.data ?? r; };
export const bulkDeleteProductsForever = async (ids: string[]): Promise<BulkResult> => { const r: any = await api.post('/products/bulk-delete-forever', { ids }); return r?.data ?? r; };

export const bulkSetProductStatus = async (ids: string[], status: 'ACTIVE' | 'DRAFT') => {
  const response: any = await api.post('/products/bulk-status', { ids, status });
  return response?.data ?? response;
};
