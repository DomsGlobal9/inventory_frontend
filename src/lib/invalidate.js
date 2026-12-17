/**
 * Cache invalidation for the DERIVED views.
 *
 * Most screens read a resource directly and their own hook invalidates it. The aggregate
 * screens don't: the Dashboard, the report widgets and the inventory rollups are computed
 * from stock, orders and purchase orders, so nothing about them looks like the thing you
 * just mutated -- and every one of them was left out of every mutation's onSuccess.
 *
 * Combined with their staleTime (dashboard-summary 1 min, dead-stock and supplier-spend
 * 5 min, snapshots and stock-movement 10 min) that meant: receive a PO, open the Dashboard,
 * and see the old inventory value until the timer expired or the page was reloaded.
 *
 * invalidateQueries ignores staleTime -- it marks the query stale and refetches it if it is
 * currently mounted, otherwise on its next mount. So calling this after any stock-affecting
 * mutation is what makes those screens correct, and the staleTimes stay useful for plain
 * navigation.
 *
 * Keys are matched by prefix, so ['reports'] covers reports/dead-stock,
 * reports/recent-transactions, reports/snapshots and reports/stock-movement, and ['daybook']
 * covers every date and location variant of it.
 *
 * Anything derived from stock belongs in this list. Three were missing and each failed the
 * same way -- the screen was correct only once its own staleTime happened to expire:
 * the day book (60s), whose whole purpose is today's running total; the reorder suggestions
 * (30s), where a stale answer means reordering something that was just restocked; and the
 * per-product variant tables, which show quantity and value per variant.
 */
import { getStoredLocationId } from './api';

export function invalidateDerivedViews(queryClient) {
  const keys = [
    ['dashboard-summary'],       // Dashboard.jsx headline figures
    ['dashboard'],               // legacy dashboard key still used by some hooks
    ['reports'],                 // dead stock, recent transactions, snapshots, stock movement
    ['inventory-variants'],      // Inventory Overview rows
    ['inventory-transactions'],  // Inventory Ledger
    ['inventory'],               // alerts + inventory rollups
    ['daybook'],                 // today's opening/in/out/closing, and the per-location split
    ['reorder-suggestions'],     // what is below its reorder level, which stock changes decide
    ['variants'],                // per-product variant tables, which show quantity and value
  ];
  keys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
}

/**
 * Patch the Inventory Overview rows from a stock mutation's own response, so the number
 * changes the instant the server confirms instead of after a list refetch.
 *
 * Without this the flow was: mutate -> success toast -> invalidate -> refetch. On this
 * database a refetch is several seconds, so the user saw "Stock added successfully" above a
 * row still showing the old quantity, which reads as a failed save.
 *
 * applyMovement returns { quantity, globalQuantity, averageCost } -- `quantity` is the new
 * quantity AT THE MUTATED LOCATION, `globalQuantity` is across all locations. The overview
 * shows whichever of those matches the query's own location filter, so we mirror that here
 * rather than guessing. The invalidation still runs afterwards and is the source of truth;
 * this only removes the visible lag.
 */
/**
 * Patch one row of a cached list straight away, and hand back what to restore if it fails.
 *
 * The pattern this replaces is everywhere in these hooks: mutate, invalidate, wait. On a
 * database this far away that is a second or more of a screen showing the opposite of what
 * the person just chose -- and a toggle that does not move is a toggle that gets pressed
 * twice. Team member status had no toast either, so the row changing WAS the only feedback,
 * and it arrived last.
 *
 * Deliberately narrow. It patches rows that already exist; it does not invent them. Creating
 * and deleting change the shape of a list -- and its counts, and its empty state -- so those
 * stay on the server's answer, where being right matters more than being quick.
 *
 *   const ctx = optimisticRowPatch(qc, ['team','members'], r => r.id === id, { status });
 *   ...
 *   onError: (e, vars, ctx) => restoreRows(qc, ctx)
 */
export function optimisticRowPatch(queryClient, queryKey, matches, patch) {
  const snapshots = [];

  queryClient.setQueriesData({ queryKey }, (old) => {
    if (!old) return old;
    snapshots.push(old);

    const apply = (row) => (matches(row) ? { ...row, ...patch } : row);

    // This API wraps its lists differently depending on the endpoint -- a bare array, a
    // { data: [] } envelope, an { items: [] } page, an { alerts: [] } -- so rather than
    // assume one, find the array and patch it. Patching nothing silently would look exactly
    // like the delay this exists to remove, which is the hardest kind of bug to notice.
    if (Array.isArray(old)) return old.map(apply);
    if (old && typeof old === 'object') {
      const listKey = Object.keys(old).find(k => Array.isArray(old[k]));
      if (listKey) return { ...old, [listKey]: old[listKey].map(apply) };
    }
    return old;
  });

  return { queryKey, snapshots };
}

/** Put back what optimisticRowPatch replaced, when the server refuses. */
export function restoreRows(queryClient, context) {
  if (!context?.snapshots?.length) return;
  let i = 0;
  queryClient.setQueriesData({ queryKey: context.queryKey }, () => context.snapshots[i++]);
}

/**
 * Move a row's quantity by a known delta, before the server has answered.
 *
 * patchInventoryRows below applies the server's numbers, which is the truth -- but it can only
 * run once the round trip is done, and this database is seconds away. Receiving three pieces
 * and watching the row sit on its old figure for six seconds reads as a button that did
 * nothing, and the shopkeeper presses it again.
 *
 * So the delta is applied first from what was asked for, and the response corrects it after.
 * Returns the previous cache entries so a failure can put them back.
 *
 * Returns the same { queryKey, snapshots } shape optimisticRowPatch does, so restoreRows can
 * undo it. It used to return a bare array, which restoreRows cannot read -- and the two stock
 * hooks that call this were the only optimistic mutations in the app with no rollback at all.
 *
 * Average cost is deliberately NOT guessed here. Receiving at a different unit cost moves a
 * weighted average, and the arithmetic for that lives on the server; inventing a number that
 * the response then corrects would be a figure about money that was briefly wrong. The
 * quantity is what the eye is on, and the quantity is knowable.
 */
export function optimisticQuantityDelta(queryClient, variables, delta) {
  const queryKey = ['inventory-variants'];
  if (!variables?.variantId || !Number.isFinite(delta)) return { queryKey, snapshots: [] };

  const snapshots = [];
  queryClient.setQueriesData({ queryKey }, (old) => {
    if (!old?.items) return old;
    snapshots.push(old);
    return {
      ...old,
      items: old.items.map((row) => {
        if (row.variantId !== variables.variantId) return row;
        const before = Math.max(Number(row.quantity ?? 0), 0);
        const quantity = Math.max(before + delta, 0);
        // Pieces received at a price of their own move the average the way the server will (a weighted average), so
        // the row does not show the new count at the old cost while the answer is on its way (17 Dec 2026, the walk:
        // 2 at 8,000 + 4 at 8,600 read "8,000 / 48,000" for the round trip, then 8,400 / 50,400). Without a price the
        // server values them at the average, which then stays as it is.
        const paid = Number(variables.unitCost);
        const averageCost = delta > 0 && variables.unitCost !== undefined && variables.unitCost !== '' && Number.isFinite(paid) && paid >= 0
          ? (before * Number(row.averageCost ?? 0) + delta * paid) / (before + delta)
          : Number(row.averageCost ?? 0);

        // Move the badge with the number it describes.
        //
        // Receiving six pieces against a reorder level of five used to leave the row reading
        // "Low Stock 10" until the refetch caught up, because only the quantity was patched.
        // A row that contradicts itself is worse than a row that is briefly behind, and this
        // is the screen whose entire job is saying what is running out. Archived and trashed
        // stock keeps its own badge -- that one is about the PRODUCT, not the quantity.
        const threshold = Number((row.lowStockThreshold === undefined ? row.reorderLevel : row.lowStockThreshold) ?? 0);
        let inventoryStatus = row.inventoryStatus;
        if (inventoryStatus !== 'ARCHIVED' && threshold >= 0) {
          if (quantity <= 0) inventoryStatus = 'OUT_OF_STOCK';
          else if (threshold > 0 && quantity <= threshold) inventoryStatus = 'LOW_STOCK';
          else if (threshold > 0) inventoryStatus = 'HEALTHY';
        }

        // No averageCost on the row means this person may not see cost: the server left both
        // numbers out, and a value of quantity x 0 must not appear in their place.
        if (row.averageCost === undefined) return { ...row, quantity, inventoryStatus };
        return { ...row, quantity, averageCost, inventoryValue: quantity * averageCost, inventoryStatus };
      })
    };
  });
  return { queryKey, snapshots };
}

export function patchInventoryRows(queryClient, variables, result) {
  if (!result || !variables?.variantId) return;

  // Scoped to one location when the movement named one OR the app has one selected -- the list
  // is fetched with the selected location in its header, so its rows are that shop's figures.
  // Reading only variables.locationId treated every Receive Stock as unscoped (the modal does not
  // pass it): receiving 2 into a back room that held 0 showed "8" -- every shop's total -- until
  // the refetch replaced it with 2.
  const scoped = Boolean(variables.locationId || getStoredLocationId());

  queryClient.setQueriesData({ queryKey: ['inventory-variants'] }, (old) => {
    if (!old?.items) return old;

    // The cache key's second element is the filter object this query was built from.
    return {
      ...old,
      items: old.items.map((row) => {
        if (row.variantId !== variables.variantId) return row;
        const quantity = Number(
          result.globalQuantity !== undefined && !scoped ? result.globalQuantity : result.quantity ?? row.quantity
        );
        if (result.averageCost === undefined && row.averageCost === undefined) {
          // Not allowed to see cost -- see optimisticQuantityDelta.
          return { ...row, quantity };
        }
        const averageCost = Number(result.averageCost ?? row.averageCost);
        return { ...row, quantity, averageCost, inventoryValue: quantity * averageCost };
      })
    };
  });
}
