/**
 * A role's name as people read it. The ready-made roles are stored as codes (SUPER_ADMIN, INVENTORY_MANAGER); a role
 * the owner made is shown exactly as they typed it.
 */
const READY = { SUPER_ADMIN: 'Owner', ADMIN: 'Admin', INVENTORY_MANAGER: 'Inventory Manager', SALES: 'Sales', WAREHOUSE: 'Warehouse' };
export const roleWords = (name) => {
  const n = String(name ?? '').trim();
  return READY[n] ?? n.replace(/_/g, ' ');
};
