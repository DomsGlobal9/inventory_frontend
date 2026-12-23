/**
 * The apps a shop can have and what it sells, in the words people read. One list for the public sign-up form, Leads and
 * Add a client, so all three offer the same things. The values are the server's own (services/client-modules).
 * Boutique is not here: it is another team's app, and a shop that has it is linked from its client page in the Console.
 */
export const APPS = [
  { value: 'inventory', label: 'Inventory', hint: 'Products, stock, orders, online shop', ask: 'Stock and products', askHint: 'Every piece counted, with your own online shop' },
  { value: 'pos', label: 'POS', hint: 'Billing at the counter', ask: 'Billing counter', askHint: 'Bills, UPI payments and returns' },
  { value: 'crm', label: 'CRM', hint: 'Customers, follow-ups, offers', ask: 'Customers', askHint: 'Follow-ups and offers on WhatsApp' },
  { value: 'logistics', label: 'Logistics', hint: 'Couriers for online orders. Needs Inventory.', ask: 'Courier delivery', askHint: 'Book parcels for your orders' }
];
export const SELLS = [
  { value: 'READY_MADE', label: 'Ready-made only', hint: 'Sarees, blouses, kurtis by the piece', ask: 'Clothes' },
  { value: 'FABRICS', label: 'Fabrics only', hint: 'Cloth by the metre, buttons by the packet', ask: 'Fabrics' },
  { value: 'BOTH', label: 'Both', hint: 'Garments and fabric side by side', ask: 'Both' }
];
export const labels = (list, values) => list.filter(o => (values ?? []).includes(o.value)).map(o => o.label).join(', ');

/** Tick or untick an app. Couriers carry Inventory's orders, so Logistics brings Inventory and leaves with it. */
export function toggleApp(chosen, app) {
  const on = !chosen.includes(app);
  let next = on ? [...chosen, app] : chosen.filter(a => a !== app);
  if (on && app === 'logistics' && !next.includes('inventory')) next.push('inventory');
  if (!on && app === 'inventory') next = next.filter(a => a !== 'logistics');
  return APPS.map(a => a.value).filter(v => next.includes(v));
}
