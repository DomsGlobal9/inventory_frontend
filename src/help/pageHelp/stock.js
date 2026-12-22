/**
 * "How it works" for the stock pages: Inventory, alerts, stock counts, the ledger, purchase orders,
 * suppliers and every Shelves screen. Format: see ./index.js. Written from the English guides in
 * help/content/inventory, purchase-orders, transfers and shelves; button names follow the screens.
 */
export default {
  inventory: {
    title: 'How your stock works',
    icon: 'Boxes',
    summary: 'How many pieces of each item this store has, and the buttons to add, remove, correct or move stock.',
    steps: [
      { b: 'Check the store at the top.', t: 'Every number on this page is for that one store.' },
      { b: 'Find the item.', t: 'Type part of its name, SKU or barcode, or scan the price tag.' },
      { b: 'Use the buttons on the item\'s line.', t: '+ adds pieces, − takes some out, and adjust sets what you counted.' },
      { b: 'Send pieces to another store', t: 'with Move stock at the top, for example from the shop to the godown.' }
    ],
    good: [
      'Sales take stock off by themselves. Use − only for damage, samples or returns to the supplier.',
      'Typed a wrong number? Do not add or remove again. Use the adjust button and type the real count.',
      'Goods from a purchase order? Receive them on that order, not with +.',
      'Stock changes cannot be deleted. Each one is kept in the ledger with the name of who made it.'
    ],
    guide: '/help/inventory/see-your-stock'
  },

  'stock-alerts': {
    title: 'How stock alerts work',
    icon: 'Bell',
    summary: 'Items in this store that have run out or fallen to their reorder level, so you can order more in time.',
    steps: [
      { b: 'Open the Low Stock or Out of Stock tab.', t: 'Alerts are for the store chosen at the top.' },
      { b: 'Compare Current Stock with Reorder Level.', t: 'The reorder level is the number that sets off the alert.' },
      { b: 'Press Create PO to order more.', t: 'Choose the supplier and type the price for one piece. It starts at 0.' }
    ],
    good: [
      'An alert goes away by itself once the stock is back above the reorder level.',
      'There is no box here to change a reorder level. Change it with a file: bulk update or product import. New items start at 5.',
      'A reorder level of 0 means the item is never marked low, only out of stock.',
      'Dismissed an alert by mistake? If the item is still low, it comes back the next time its stock changes.'
    ],
    guide: '/help/inventory/low-stock-alerts'
  },

  'stock-counts': {
    title: 'How stock counts work',
    icon: 'ClipboardCheck',
    summary: 'Count every item in a store, type or scan what you find, and fix all the differences in one go.',
    steps: [
      { b: 'Press New Audit.', t: 'It makes a count for the store chosen at the top and opens it.' },
      { b: 'Press Start Counting', t: 'when you are ready. The boxes stay locked until then.' },
      { b: 'Scan or type what you count.', t: 'Each box saves by itself when you press Tab or click outside it.' },
      { b: 'Press Complete Audit.', t: 'Stock is set to your counts. This cannot be undone.' }
    ],
    good: [
      'Avoid selling while you count. Count before opening or after closing if you can.',
      'Items you leave empty are not changed.',
      'Accuracy is how many counted items matched. 100% means no differences.',
      'Only the super admin (the owner account that made the shop) can cancel a count. Cancelling changes no stock.'
    ],
    guide: '/help/inventory/stock-counts'
  },

  'stock-count': {
    title: 'How a stock count works',
    icon: 'ClipboardCheck',
    summary: 'Count every item on this list and type what you find. Completing the count corrects your stock.',
    steps: [
      { b: 'Press Start Counting.', t: 'The boxes stay locked until you do.' },
      { b: 'Scan an item\'s barcode.', t: 'The cursor jumps to that item\'s count box.' },
      { b: 'Type how many you counted.', t: 'Press Tab or click outside the box. It saves by itself.' },
      { b: 'Press Complete Audit, then confirm.', t: 'Every item with a difference is set to your count.' }
    ],
    good: [
      'Difference shows at once: green 0 means it matches, red means more or fewer than expected.',
      'Leave a box empty if you did not count that item. It is not changed.',
      '"not saved - retry" under a box means the app could not reach the server. Click it to try again.',
      'Completing cannot be undone. Each correction shows in the ledger as AUDIT CORRECTION.'
    ],
    guide: '/help/inventory/stock-counts'
  },

  'stock-history': {
    title: 'How stock history works',
    icon: 'History',
    summary: 'Every piece that came in, went out or was corrected, with when, why and who did it.',
    good: [
      'Type shows IN (came in), OUT (went out) or ADJ (corrected). Balance After is the stock right after that change.',
      'System in the user column means the app did it, for example when an order was sent.',
      'All stores are listed together. To follow one item, press the clock button on its line in Inventory.',
      'Nothing here can be changed or deleted. To fix a mistake, make a new correction on Inventory.'
    ],
    guide: '/help/inventory/stock-history'
  },

  'purchase-orders': {
    title: 'How purchase orders work',
    icon: 'FileText',
    summary: 'Order stock from a supplier, send the order, then receive the goods when they arrive.',
    steps: [
      { b: 'Press Create PO.', t: 'Choose the supplier and the store the goods should go to.' },
      { b: 'Add the items', t: 'with the price you pay for one piece and how many you want. A piece you have never stocked? Press New item: it becomes a product when you save.' },
      { b: 'Save the order.', t: 'It is kept as a DRAFT. Until you send it, Change items lets you fix it.' },
      { b: 'Send it.', t: 'Open the order and use Email to supplier, Send on WhatsApp or Mark as Sent.' },
      { b: 'Receive the goods.', t: 'When they arrive, open the order and type what came under Receive Now.' }
    ],
    good: [
      'Mark as Sent only records that you sent the order. It does not send anything.',
      'Email to supplier really sends the email. It cannot be called back.',
      'Choose Open (waiting for delivery) in the status list to see orders still to arrive.',
      'Made a wrong order? Raise a new one, and ask ScaleEzy support to cancel the wrong one.'
    ],
    guide: '/help/purchase-orders/create-a-purchase-order'
  },

  suppliers: {
    title: 'How suppliers work',
    icon: 'Truck',
    summary: 'Keep your weavers, mills and wholesalers in one list, with what you buy from each.',
    steps: [
      { b: 'Press Add Supplier.', t: 'Only the company name must be filled in.' },
      { b: 'Add an email and a mobile number', t: 'so you can email or WhatsApp purchase orders to them.' },
      { b: 'Open a supplier', t: 'to see their orders, total spend and the items you buy from them.' }
    ],
    good: [
      'A 10-digit phone number is taken as an Indian number. For other countries, type + and the country code.',
      'Items We Buy Here fills itself from your purchase orders. It stays empty until your first order to them.',
      'To stop ordering from a supplier, untick Active Supplier in Edit Supplier. Their history is kept.',
      'Stock room staff and salespeople cannot see suppliers.'
    ],
    guide: '/help/purchase-orders/suppliers'
  },

  reorder: {
    title: 'How reorder suggestions work',
    icon: 'ListChecks',
    summary: 'Every item running low in this store, grouped by supplier, so you can draft all the orders at once.',
    steps: [
      { b: 'Check the store at the top.', t: 'Suggestions are for that store only.' },
      { b: 'Tick the items to order.', t: 'Untick any you do not want now.' },
      { b: 'Check the Order Quantity.', t: 'It starts with a suggestion. Change it if you need to.' },
      { b: 'Press Create Draft Orders.', t: 'You get one draft order per supplier. Nothing is sent yet.' },
      { b: 'Open each order and send it', t: 'by email, WhatsApp or Mark as Sent.' }
    ],
    good: [
      'A saved order cannot be changed. Set the right quantities before you press Create Draft Orders.',
      'On order counts pieces already on open orders for this store, drafts too.',
      'Low items never ordered from any supplier show under Unassigned Items. Use Create Manual Order for them.',
      'An item under the wrong supplier? Press the star next to it on the right supplier\'s page.'
    ],
    guide: '/help/purchase-orders/reorder'
  },

  'purchase-order': {
    title: 'How a purchase order works',
    icon: 'FileText',
    summary: 'One order to one supplier: send it, then receive the goods against it when they arrive.',
    steps: [
      { b: 'Send the draft.', t: 'Email it, send it on WhatsApp, or press Mark as Sent if you sent it another way.' },
      { b: 'When the goods arrive, fill in Receive Now', t: 'with how many pieces of each item really came.' },
      { b: 'Fill in Received by', t: 'with the name of the person who took the goods, then press Confirm Receipt.' },
      { b: 'Download the receipt PDF', t: 'to print it or send it to the supplier.' }
    ],
    good: [
      'Only part came? Type what arrived. The rest stays open for the next delivery.',
      'A saved order cannot be edited. Only Deliver to can still be changed.',
      'Sent it on WhatsApp? Come back and press Mark as Sent. Mark as Sent itself sends nothing.',
      'In a store with shelves, received pieces wait in Put away until someone puts them on a shelf.'
    ],
    guide: '/help/purchase-orders/receive-a-delivery'
  },

  supplier: {
    title: 'How a supplier page works',
    icon: 'Truck',
    summary: 'Everything about one supplier: contact details, orders, total spend and the items you buy from them.',
    good: [
      'Items We Buy Here fills itself from your purchase orders. Their Price comes from your first order with them.',
      'PREFERRED means you usually buy that item from this supplier. Reorder suggestions order it from them. The star changes it.',
      'The bin removes an item from this supplier\'s list only. The item itself is not deleted.',
      'To stop ordering from them, untick Active Supplier in Edit Supplier. Their history is kept.'
    ],
    guide: '/help/purchase-orders/suppliers'
  },

  /* ---- Suppliers on credit, sale or return (30 Nov 2026). No Help Center guide yet, so no `guide`. ---- */

  'credit-deliveries': {
    title: 'How credit deliveries work',
    icon: 'Truck',
    summary: 'Pieces a supplier gives you unpaid. You pay only for what sells, and give the rest back by the due date.',
    steps: [
      { b: 'Set the supplier to On credit.', t: 'On their page, under Buying terms, with their usual credit period in days.' },
      { b: 'Press Receive on credit.', t: 'Choose the supplier, the due date, and each item with how many came and the agreed price each. A piece you have never stocked? Press New item: give its name and selling price, and it becomes a product when you save.' },
      { b: 'Sell as usual.', t: 'Each piece sold is owed to the supplier at the agreed price, whatever you sold it for.' },
      { b: 'Open a delivery when it is due.', t: 'Give back what is left or buy it out, pay what you owe, and print the return note.' }
    ],
    good: [
      'Pieces on credit stay the supplier\'s until they sell. They are not counted in your stock value.',
      'After the due date, the pieces left are kept off sale until you give them back, buy them out or extend the date.',
      'Each supplier\'s credit pieces need their own item. An item that holds your own stock, or another supplier\'s, is refused.',
      'Open shows everything not finished: with you, due, or still to pay.'
    ]
  },

  'credit-delivery': {
    title: 'How a credit delivery works',
    icon: 'Wallet',
    summary: 'One delivery on credit: what came, sold, was lost and is left, what you owe, and settling up.',
    steps: [
      { b: 'Check Sold and Left for each item.', t: 'Who bought shows under the item, with the order code.' },
      { b: 'Type Give back and Buy out.', t: 'Together they cannot be more than Left. The amount you owe changes as you type.' },
      { b: 'Press Settle and print return note.', t: 'Pieces given back leave your stock, and the note downloads for the supplier to sign.' },
      { b: 'Press Record payment', t: 'whenever you pay. Part payments are fine, but never more than is owed so far.' }
    ],
    good: [
      'You owe the agreed price for pieces sold, lost, damaged or bought out. Pieces given back cost nothing.',
      'Lost or damaged pieces are yours to pay for. Record them with Record lost/damaged.',
      'Past the due date the pieces left are kept off sale. Extend only when the supplier has agreed to more time.',
      'Cancel delivery is only for one entered by mistake, before anything was sold, lost, given back or paid.'
    ]
  },

  /* ---- Shelves (one entry per tab; ShelvesLayout picks it from the route) ---- */

  'shelves-find': {
    title: 'How Where is it? works',
    icon: 'Search',
    summary: 'Scan a price tag or type a name to see every shelf that holds the piece.',
    steps: [
      { b: 'Scan the price tag', t: 'or type part of the name, SKU or colour.' },
      { b: 'Go to the first shelf.', t: 'Shop floor shelves are listed first, in walking order. The back room comes after.' },
      { b: 'Not in this store?', t: 'Tick Look in every location to see your other stores and the godown.' }
    ],
    good: [
      'Not shelved means the pieces are in this store but on no shelf yet. Look where deliveries are unpacked.',
      'Scan a shelf label, or type its address like FLOOR-C1-1, to see what is on that shelf.',
      'The shelf says 3 but you find 2? Look on nearby shelves, then count the shelf so the difference is recorded.',
      'Fabric sold by the metre shows its length, like 18.50 m. Everything else shows the number of pieces.'
    ],
    guide: '/help/shelves/where-is-it'
  },

  'shelves-put-away': {
    title: 'How put away works',
    icon: 'PackagePlus',
    summary: 'New stock starts as Not shelved. Put it on a shelf so anyone in the shop can find it.',
    steps: [
      { b: 'Choose the item.', t: 'Scan its price tag, or click it in the list.' },
      { b: 'Set how many', t: 'go on this shelf with − and +. For fabric, type the length in metres, like 2.5.' },
      { b: 'Scan the label on the shelf.', t: 'It saves at once.' },
      { b: 'No scanner?', t: 'Click a shelf under Already kept on, or open Or choose another shelf, then press Put away.' }
    ],
    good: [
      'Same item on two shelves? Put some on the first shelf, then do it again for the rest.',
      'Put away never changes your stock. It only records where the pieces are.',
      'Put it on the wrong shelf? Use Move. Nothing is lost.',
      '"This label belongs to another store" means you are in the wrong store. Change it at the top and scan again.'
    ],
    guide: '/help/shelves/put-away'
  },

  'shelves-move': {
    title: 'How moving between shelves works',
    icon: 'ArrowRightLeft',
    summary: 'Record pieces moved from one shelf to another in this store, so Where is it? stays right.',
    steps: [
      { b: 'Scan the shelf the pieces are on now.', t: 'No scanner? Use Or choose the shelf.' },
      { b: 'Click the item you are moving.', t: 'If the shelf holds only one item, it is chosen for you.' },
      { b: 'Set how many', t: 'with − and +. All takes every piece of it on this shelf. Fabric is in metres: − and + change it by 25 cm.' },
      { b: 'Scan the shelf they are going to.', t: 'The move saves at once, so check the number first.' }
    ],
    good: [
      'Moving between shelves never changes your stock.',
      'To send pieces to another store or the godown, use Move stock on the Inventory page.',
      'Move everything on this shelf empties a whole shelf in one go.',
      'Moved the wrong number? Move them back the same way. Nothing is lost.'
    ],
    guide: '/help/shelves/move'
  },

  'shelves-issues': {
    title: 'How shelf problems work',
    icon: 'AlertTriangle',
    summary: 'When the shelves and your stock do not agree, it is listed here for a person to check.',
    steps: [
      { b: 'Read the problem.', t: 'It names the item, the shelf, how many pieces and what happened.' },
      { b: 'Fix the real problem.', t: 'Find the pieces, move them, or count the shelf.' },
      { b: 'Press Mark fixed.', t: 'Write what you found or did, then press Save as fixed.' }
    ],
    good: [
      'Marking a problem fixed changes nothing. It only records that someone looked, with your note.',
      'Only the owner, an admin or an inventory manager can mark a problem fixed.',
      'Tick Every location to see problems from all your stores.',
      'The same shelf keeps getting problems? Count the whole shelf, and make sure everyone scans the shelf label when they move pieces.'
    ],
    guide: '/help/shelves/shelf-issues'
  },

  'shelves-refill': {
    title: 'How refilling the shop floor works',
    icon: 'Store',
    summary: 'What to carry from the back room to the shop floor before the floor runs out.',
    steps: [
      { b: 'Set Keep at least', t: 'to how many pieces of each item you want on the floor. If you sell fabric, also set how many metres of each fabric.' },
      { b: 'Walk the list from top to bottom.', t: 'It is grouped by the back room shelf you pick up from.' },
      { b: 'Carry the pieces to the floor shelf shown.', t: 'Tap that shelf to choose another floor shelf.' },
      { b: 'Press Moved on each line.', t: 'The line leaves the list once the floor has enough.' }
    ],
    good: [
      'Counter sales take from shop floor shelves first. If the floor is empty, the sale comes off a back room shelf and shows under Problems.',
      'Moved records an ordinary shelf move. Your stock does not change.',
      'Print list prints the list so you can carry it with you.',
      'Says No shop-floor shelves yet? Mark the racks customers can see as Shop floor in Set up racks.'
    ],
    guide: '/help/shelves/refill-floor'
  },

  'shelves-pick': {
    title: 'How picking orders works',
    icon: 'ListChecks',
    summary: 'One walking list for many online orders: collect each piece shelf by shelf, then send the orders out.',
    steps: [
      { b: 'Tick the orders to pick,', t: 'up to 30 at a time, then press Start picking.' },
      { b: 'Walk the shelves in the order shown.', t: 'The shop floor comes first, then the back room.' },
      { b: 'Scan each piece\'s tag as you take it.', t: 'Or press Picked when you have all the pieces on that line.' },
      { b: 'Send the orders out.', t: 'Press Send out picked, or pack each order if you ship with ScaleEzy Logistics.' }
    ],
    good: [
      'A piece is not on the shelf? Press Not here. It is reported as a shelf problem and not sent.',
      'Ticks are not saved until the orders are sent. If you close the page, pick again. Nothing is sent twice.',
      'Only confirmed orders from the store at the top are listed. Fabric lines show the length to cut, like 2.50 m.',
      'An inventory manager can pick but not send out. The owner, an admin or the stock room finishes it.'
    ],
    guide: '/help/shelves/pick'
  },

  'shelves-count': {
    title: 'How counting a shelf works',
    icon: 'ScanLine',
    summary: 'Count what is really on one shelf. Differences are fixed on the shelf and listed as problems.',
    steps: [
      { b: 'Scan the shelf label,', t: 'or click the shelf under Or choose it.' },
      { b: 'Scan every piece on the shelf.', t: 'Each scan counts one. Or type the number, or use − and +. For fabric, type the length you measured in metres, like 8.5.' },
      { b: 'Keep I counted the whole shelf ticked', t: 'if you checked it all. Untick it if you counted only some items.' },
      { b: 'Press Save count', t: 'and read the result for each item.' }
    ],
    good: [
      'A shelf count never changes your stock. It only moves pieces between the shelf and Not shelved.',
      'Counted fewer than recorded? The missing pieces become Not shelved, and a problem asks someone to find them.',
      'With I counted the whole shelf ticked, anything you did not count is taken as not there.',
      'To correct how many pieces the store has, use Stock counts on the Inventory page.'
    ],
    guide: '/help/shelves/count'
  },

  'shelves-fill': {
    title: 'How recording your shelves works',
    icon: 'Layers',
    summary: 'A one-time walk round the shop to record what is already on each shelf. Your stock does not change.',
    steps: [
      { b: 'Go to the shelf shown', t: 'and tap I\'m at this shelf, or scan its label.' },
      { b: 'Scan each item on the shelf', t: 'or type its name or SKU, then type how many are there (for fabric, how many metres).' },
      { b: 'Tap Done with this shelf.', t: 'Everything on it is saved together, and you move to the next shelf.' },
      { b: 'Carry on until every shelf is done.', t: 'The walk then finishes by itself.' }
    ],
    good: [
      'Do it on a phone. Two or three people can work on different racks at the same time.',
      'Skip this shelf puts it on a list to come back to. It does not count as done.',
      'If one line asks for more pieces than you have, nothing on that shelf is saved. Fix that line and tap Done again.',
      'The owner or a manager can tap Finished to end the walk early. After that, use Put away for new stock.'
    ],
    guide: '/help/shelves/fill-shelves'
  },

  'shelves-map': {
    title: 'How the rack map works',
    icon: 'Grid3x3',
    summary: 'Every area, rack and shelf of this store on one screen. Search for an item and its shelves light up.',
    good: [
      'Type a name, SKU or colour, or scan a tag. The shelves holding it turn green, with how many pieces.',
      'Click a shelf to see everything on it. Move from here opens Move with that shelf chosen.',
      'A dot means the shelf is empty. Darker squares hold more pieces. Faded squares are switched off.',
      'The map only looks. It never changes your stock or your shelves.'
    ],
    guide: '/help/shelves/map'
  },

  'shelves-setup': {
    title: 'How setting up racks works',
    icon: 'Settings',
    summary: 'Describe the areas, racks and shelves of this store once, then print a label for every shelf.',
    steps: [
      { b: 'Check the store at the top.', t: 'Each store or godown has its own racks.' },
      { b: 'Choose how to start:', t: 'Set up step by step (a few plain questions), Set it up myself from a ready layout, or Import from a spreadsheet.' },
      { b: 'Mark each area as shop floor or back room.', t: 'Counter sales take from shop floor shelves first.' },
      { b: 'Press Print all labels', t: 'and stick each label on the front edge of its shelf.' }
    ],
    good: [
      'Every shelf gets an address like FLOOR-C1-1. Changing it later does not break printed labels.',
      'Earlier in the walk and Later in the walk set the walking order. Pick lists, Refill floor and till sales follow it.',
      'A rack or shelf can be removed, or stopped with Stop using, only when nothing is on it.',
      'Totals count pieces and fabric apart, for example 3 pieces · 18.50 m. Centimetres of fabric are never added to pieces.'
    ],
    guide: '/help/shelves/set-up-racks'
  }
};
