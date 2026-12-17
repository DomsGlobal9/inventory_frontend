/*
 * What a stock movement's reason is called on screen. The server keeps codes (DAMAGE, RETURN_TO_VENDOR); the windows
 * and the ledger showed them as they are -- "RETURN TO VENDOR" in capitals -- until the whole-app walk (17 Dec 2026).
 * One list, so the window that records a reason and the ledger that shows it later use the same words.
 */
const WORDS = {
  PURCHASE: 'Bought from a supplier',
  PURCHASE_RECEIPT: 'Purchase order delivery',
  SUPPLIER_DELIVERY: 'Supplier delivery',
  INITIAL_STOCK: 'Opening stock',
  RETURN: 'Returned',
  CUSTOMER_RETURN: 'Customer return',
  SALE: 'Sold',
  DAMAGE: 'Damaged',
  SAMPLE: 'Sample',
  RETURN_TO_VENDOR: 'Returned to supplier',
  TRANSFER: 'Moved between locations',
  ADJUSTMENT: 'Adjustment',
  MANUAL_ADJUSTMENT: 'Corrected by hand',
  MANUAL_CORRECTION: 'Correction',
  AUDIT: 'Stock count',
  AUDIT_CORRECTION: 'Stock count correction',
};

/** The words for a reason code; an unknown one reads as itself, without underscores, in sentence case. */
export function reasonWords(code) {
  if (!code) return '';
  if (WORDS[code]) return WORDS[code];
  const s = String(code).replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
