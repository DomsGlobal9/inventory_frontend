/**
 * "How it works" for the selling side of the app: Dashboard, Products, Orders, Returns, Offers, Reel links,
 * Customers, Gift vouchers, Day Book and the Dashboard reports. Written from each page's Help Center guide
 * (help/content/<section>/<page>.md); the format is documented in ./index.js.
 */
export default {
  dashboard: {
    title: 'How the dashboard works',
    icon: 'LayoutDashboard',
    summary: 'The first screen after you sign in: your stock, your sales and what is waiting for you.',
    steps: [
      { b: 'Choose the store', t: 'at the top of the screen. Everything on the dashboard is for that store.' },
      { b: 'Read the cards.', t: 'Stock value, stock on hand and running low. Click a card to open the page behind it.' },
      { b: 'Check Waiting on you.', t: 'Returns to check, transfers on the way and kept orders past their date.' },
      { b: 'Restock.', t: 'To restock lists sold-out colours first. Raise a purchase order from there.' }
    ],
    good: [
      'Each colour and size is counted on its own. A saree in red and blue is two colours.',
      'Stock value is at what you paid. Pieces with no cost are counted at their selling price, or at ₹0.',
      'Cancelled orders, drafts and deleted orders are never counted as sales.',
      'You see only the parts your role allows. Money figures are for the owner, admins and inventory managers.'
    ],
    guide: '/help/dashboard/dashboard'
  },

  products: {
    title: 'How the products list works',
    icon: 'Package',
    summary: 'Everything you sell. Find a product, change many at once, or add many from a sheet.',
    steps: [
      { b: 'Search.', t: 'Type a name, product code, barcode, SKU or colour. The list changes as you type.' },
      { b: 'Narrow the list', t: 'with the filters: type, colour, price, fabric, craft, brand, stock and photos.' },
      { b: 'Tick products', t: 'to publish, unpublish or stop selling online many at once.' },
      { b: 'Add many at once', t: 'with Import Products. Fill in the template, then check the preview before anything is saved.' }
    ],
    good: [
      'Imported products arrive as drafts. Choose Drafts only to find them, add photos, then publish.',
      'Import Updates changes stock or reorder levels of items you already have, found by SKU.',
      'In Import Updates, quantity is the new total in one store, not pieces to add.',
      'The list shows 50 products at a time. Press Show 50 more at the bottom for the next ones.'
    ],
    guide: '/help/products/find-products'
  },

  product: {
    title: 'How a product page works',
    icon: 'Package',
    summary: 'Everything about one product: its stock in each store, its history, and where it is on sale.',
    steps: [
      { b: 'Check the top.', t: 'Base price, how many colours and sizes, total stock, and how many are low.' },
      { b: 'Open Variants', t: 'to see each colour and size. Press the i next to Total Stock to see each store.' },
      { b: 'Publish', t: 'to put a draft on sale. Unpublish takes it off sale and keeps its stock.' },
      { b: 'Choose where it is sold:', t: 'Till and online, or Till only. It saves at once.' }
    ],
    good: [
      'Total Stock adds up all your stores, not only the store chosen at the top of the screen.',
      'Archive products you no longer sell. Use the Trash only for products added by mistake.',
      'A product can be deleted for ever only after 7 days in the Trash, with no stock and no stock history.',
      'Record Transaction changes stock in the store chosen at the top of the screen. Check it first.'
    ],
    guide: '/help/products/product-page'
  },

  'add-product': {
    title: 'How adding a product works',
    icon: 'PackagePlus',
    summary: 'Add a new saree, kurti or any other item in three steps, then publish it or keep it as a draft.',
    steps: [
      { b: 'General information.', t: 'Type the name, and choose the category and dress type. Add GST and HSN if your shop charges GST.' },
      { b: 'Measurements.', t: 'Type your price and what you paid. Pick the sizes and colours, and type the pieces you have.' },
      { b: 'Upload photos.', t: 'Press a box and add its photo. A phone asks: gallery or camera.' },
      { b: 'Review and publish.', t: 'Look through the photos, price and stock, then press Publish product. Or press Save as draft.' }
    ],
    good: [
      // One tap picks, a second tap takes it off (pages/Measurements.jsx). The double-click belongs to the product's
      // Variants tab, not here: following it picked a colour and took it straight off (found by the whole-app walk, 17 Dec).
      'Press a colour once to pick it, and again to take it off. Its shades show underneath by name; All shades has the rest.',
      'The stock you type goes into the store chosen at the top of the screen.',
      'Publish product stays grey while something is missing. The page names it, and Go takes you there. Most often it is the photo.',
      'You can change the name, price and GST later, with Edit details on the product page.'
    ],
    guide: '/help/products/add-a-product'
  },

  orders: {
    title: 'How orders work',
    icon: 'ShoppingBag',
    summary: 'Every sale in one list: bills from the POS till, online orders and Shopify orders.',
    steps: [
      { b: 'Search', t: 'by order number, bill number, phone number, name or item code.' },
      { b: 'Filter', t: 'by date, status, payment, where it came from or kept orders. The line under the filters adds them up.' },
      { b: 'Open an order', t: 'to see its items, discounts and payments.' },
      { b: 'Export to Excel', t: 'to download every order that matches, not only the 50 on screen.' }
    ],
    good: [
      'Walk-in bills are made on the ScaleEzy POS till. They come into this list by themselves.',
      'Cancelled orders and drafts are not counted in the sales total.',
      'Your filters are in the page address. Copy it to send someone the same list.'
    ],
    guide: '/help/orders/find-an-order'
  },

  order: {
    title: 'How an order page works',
    icon: 'Receipt',
    summary: 'One order: its items, discounts and payments, and what to do next.',
    steps: [
      { b: 'Confirm Order.', t: 'A draft holds no stock. Confirming holds the stock for this order.' },
      { b: 'Ship this order.', t: 'When the parcel is packed, say how many of each item go now and how: Courier, Our delivery or Collect. Then press Mark as sent.' },
      { b: 'Follow the parcel.', t: 'The Parcel card has Track, WhatsApp messages ready to send, Mark delivered, Came back and an Address slip.' },
      { b: 'Send the rest later.', t: 'Press Ship this order again, or Close rest of order if the rest will never be sent.' }
    ],
    good: [
      'Deliver to shows where the order goes; Change sends it to another address or person until it leaves. With ScaleEzy Logistics on, the order has Pick and pack instead.',
      'Record payment adds money collected later, like cash on delivery. A till bill is paid on the till.',
      'Cancel Order cannot be undone. The held stock goes back on sale. Only admins and the owner can cancel.',
      'An order paid online through Razorpay is refunded in full by itself when cancelled, in 5–7 working days.',
      "Print receipt is only for bills made at Inventory's own counter. Every reprint says DUPLICATE."
    ],
    guide: '/help/orders/send-online-orders'
  },

  shipping: {
    title: 'How Logistics works',
    icon: 'Truck',
    summary: 'Track every parcel and see what needs your attention.',
    steps: [
      { b: 'Pack an order.', t: 'Select the box, enter the weight and send it to Logistics.' },
      { b: 'Compare and book.', t: 'Under To book, the lowest price is selected. Choose another courier if you prefer, then book.' },
      { b: 'Print the label and hand over.', t: 'The courier collects from your store. If a pickup is missed, request it again from the parcel.' },
      { b: 'Check Action needed daily.', t: 'Parcels that need your attention are listed there with the next step.' }
    ],
    good: [
      'A parcel can be cancelled until the courier collects it. The charge is refunded and the items return to your stock.',
      'Nothing is charged until you book a courier.',
      'Record returned parcels with Receive return, so the items go back into stock.'
    ]
  },
  'shipping-wallet': {
    title: 'How the shipping wallet works',
    icon: 'Wallet',
    summary: 'Add money here. Shipping charges are paid from this balance.',
    steps: [
      { b: 'Press Add money.', t: 'Pay online by UPI or card, or submit the details of a bank transfer.' },
      { b: 'Book your parcels.', t: 'The price shown for the courier you select is the amount charged.' },
      { b: 'Review transactions.', t: 'Every charge, refund and payment is listed with its order.' }
    ],
    good: [
      'Bank transfers are added after verification. Each transaction reference can be used once.',
      'Parcels cancelled before pickup are refunded in full.',
      'Extra weight charges can be disputed within 3 days.'
    ]
  },
  returns: {
    title: 'How returns work',
    icon: 'RotateCcw',
    summary: 'Take back what customers bring to the counter, and check returned parcels.',
    steps: [
      { b: 'Press Take a return.', t: "Type the bill number, or the customer's phone or name, and pick the bill." },
      { b: 'Choose what comes back.', t: 'Use + and − on each item. Mark it Back on sale or Damaged, and say why.' },
      { b: 'Give the money back.', t: 'Choose Cash, UPI, Card or Store credit, then press the button.' }
    ],
    good: [
      'A returned parcel goes through four steps: Requested, Received, Inspected, Completed. Stock changes only at the last one.',
      'A bill made on the POS till is returned on the till. That return comes here by itself.',
      'The money back is what the customer paid after discounts, not the price on the tag.',
      "Past your shop's return days or money limit, a manager must take the return."
    ],
    guide: '/help/returns/take-a-return'
  },

  'take-return': {
    title: 'How taking a return works',
    icon: 'RotateCcw',
    summary: 'A customer at the counter brings something back: find the bill, take the pieces back and give the money back, in one go.',
    steps: [
      { b: 'Find the bill.', t: "Type the bill number from the receipt, or the customer's phone or name, and click the bill." },
      { b: 'Choose what comes back.', t: 'Use + and − on each item, choose Back on sale or Damaged, and say why.' },
      { b: 'Give the money back.', t: 'Choose Cash, UPI, Card or Store credit, then press the button and hand it over.' }
    ],
    good: [
      'The money back is what the customer paid after discounts, not the price on the tag.',
      'Cloth sold by the metre is taken back in metres. Cut cloth is not taken back unless the fabric is set to allow it.',
      'Store credit keeps the money on the customer\'s page, to spend on a later bill.',
      "Past your shop's return days or money limit, a manager must take the return."
    ],
    guide: '/help/returns/take-a-return'
  },

  return: {
    title: 'How a return works',
    icon: 'RotateCcw',
    summary: 'One return, from booked in to finished, and the money owed back.',
    steps: [
      { b: 'Mark as Received', t: 'when the parcel or bag is in your hands.' },
      { b: 'Inspect Items.', t: 'Choose Restock, Damaged or Scrap for each piece, then press Save Dispositions.' },
      { b: 'Complete Return.', t: 'Pieces marked Restock go back into the stock of the store that sold them.' },
      { b: 'Pay back what is owed.', t: 'Give the money, then press how you paid it: Cash, UPI, Card or Store credit.' }
    ],
    good: [
      'Stock changes only when you press Complete Return.',
      'Chose Restock by mistake? Press Inspect Items again before you complete the return.',
      'Paid online through Razorpay? The refund goes back by itself, in 5–7 working days.',
      'The goods never came? Press Turn down. Nothing goes back into stock and nothing is owed.'
    ],
    guide: '/help/returns/finish-a-return'
  },

  offers: {
    title: 'How offers work',
    icon: 'Percent',
    summary: 'Write a discount once. It comes off by itself at the POS till and online.',
    steps: [
      { b: 'Press New offer.', t: 'Choose the discount, what it applies to, who gets it, and when.' },
      { b: 'Check the sentence.', t: 'It says in plain words what the offer will do. Then press Create offer.' },
      { b: 'Start it.', t: 'Every new offer is saved as a draft. Press the start button on its row.' },
      { b: 'Pause or retire it', t: 'when you need to. Pause stops it for now. Retire ends it for good.' }
    ],
    good: [
      'When two offers fit the same item, the higher priority wins. Only one applies, unless both can combine.',
      'Editing, pausing or retiring an offer changes only future bills. Past bills never change.',
      'Till rules sets the most a cashier may take off by hand. Offers do not count towards it.',
      'On stitched clothes, GST follows one piece\'s price after the offer: a piece brought down to ₹2,625 or less pays 5% instead of 18%. Sarees and fabric stay at 5%.',
      'Only the owner or an admin can create or change offers. Everyone else can see them.'
    ],
    guide: '/help/offers/how-offers-work'
  },

  offer: {
    title: 'How an offer page works',
    icon: 'Percent',
    summary: 'One offer: what it does, how it did, and every order that used it.',
    steps: [
      { b: 'Read what it does.', t: 'What it applies to, what it needs, where it sells, the dates and the limits.' },
      { b: 'Press Start', t: 'if it is still a draft. An offer with single-use codes needs its codes made first.' },
      { b: 'See how it did.', t: 'Times used, discount given, sales with this offer, and how many customers.' },
      { b: 'Edit it', t: 'and write why. The change is kept in the History at the bottom.' }
    ],
    good: [
      'A retired offer cannot be edited or started. Press Copy into a new draft to run it again.',
      'Each single-use code works once. Copy unused copies them all, to send or print.',
      'Past bills never change when you edit, pause or retire an offer.'
    ],
    guide: '/help/offers/manage-offers'
  },

  'reel-links': {
    title: 'How reel links work',
    icon: 'Film',
    summary: 'One link for each Instagram reel, with only the pieces it shows. Shoppers open it and buy in your online shop.',
    steps: [
      { b: 'Press New reel link.', t: 'Search or scan the pieces your reel shows, and tap each one. Or narrow them by a craft, occasion, fabric or saree type, then Add all.' },
      { b: 'Give it a title.', t: 'The shopper sees it. You can add the Instagram reel address too.' },
      { b: 'Save and get link.', t: 'Copy the link, the QR code or the caption line.' },
      { b: 'Share it', t: 'on a story link sticker, your bio link, WhatsApp or direct messages.' }
    ],
    good: [
      'Instagram does not let people tap a link in a caption. Use a story sticker or your bio link.',
      'Your bio link lists every reel, newest first. Put it in your Instagram profile once.',
      'A reel link switched off or deleted shows that the look is no longer available, with your new arrivals.',
      'Reel links need your online shop address first. Set it in Settings, Online shop.',
      'Everything of one kind: a link that shows every piece of one craft, occasion or saree type (for example all Wedding pieces). New pieces of that kind join by themselves.',
      'The crafts, occasions and saree types come from Settings, Catalogue. Add one there and it shows here.'
    ]
  },

  customers: {
    title: 'How customers work',
    icon: 'Users',
    summary: 'Everyone who bought from you, found by phone number. Add them, find them and see what they bought.',
    steps: [
      { b: 'Search', t: 'by phone, name, customer code, email or bill number.' },
      { b: 'Filter', t: 'by bought, where from, phone, WhatsApp offers, date added or group.' },
      { b: 'Add a customer', t: 'with their phone number and name. Email, company and GSTIN are optional.' },
      { b: 'Import customers', t: 'to add many at once from Excel. Check what will happen, then agree.' }
    ],
    good: [
      'One phone number belongs to one customer.',
      "A POS till bill with the customer's phone number on it saves the customer here by itself.",
      'An import never changes a customer you already have, and signs nobody up for WhatsApp offers.',
      'Groups like VIP are made and changed in ScaleEzy CRM.'
    ],
    guide: '/help/customers/customers'
  },

  customer: {
    title: 'How a customer page works',
    icon: 'Users',
    summary: 'One customer: their details, groups, points, store credit and everything they bought.',
    good: [
      'Sales Orders lists everything they bought. Dispatches is where you book a return.',
      'Points are earned by themselves on what they pay. Change points adds or takes away by hand, with a reason.',
      'Points used on returned items go back as points, not as money.',
      'Store credit from a return shows here. A manager can pay it out with Pay out in money.'
    ],
    guide: '/help/customers/customers'
  },

  'gift-vouchers': {
    title: 'How gift vouchers work',
    icon: 'Gift',
    summary: 'Vouchers are sold and spent at the POS till. This page shows every voucher and what your shop still owes.',
    steps: [
      { b: 'Switch it on', t: 'in Settings → Gift vouchers. Choose how many months a voucher is valid.' },
      { b: 'Sell it at the till.', t: 'The customer pays and the till prints a code like GV-7KQM-3XPA.' },
      { b: 'Spend it at the till.', t: 'Type or scan the code at payment. It can be used over several bills.' },
      { b: 'Look it up here.', t: 'Search by code, phone or name. Press a voucher to see its history.' }
    ],
    good: [
      'Selling a voucher is not a sale of goods, so there is no GST on it. GST is charged on the goods it buys.',
      'Extend an open voucher before it expires. Once it expires, the unused money stays with the shop.',
      'Block a lost or stolen voucher. Unblock brings it back with the same balance.',
      '₹2,00,000 or more in cash for one voucher is always refused. That is the law.'
    ],
    guide: '/help/customers/gift-vouchers'
  },

  daybook: {
    title: 'How the Day Book works',
    icon: 'BookOpen',
    summary: 'One page for one business day, or several: what stock came in, what went out, and whether it adds up.',
    steps: [
      { b: 'Choose the day and the store.', t: 'It opens on today. Choose All locations for the whole shop.' },
      { b: 'Read the four numbers.', t: 'Opening stock + came in − went out = closing stock.' },
      { b: 'Check sales and profit.', t: 'Profit is the sales you keep, less what the pieces cost you.' },
      { b: 'Keep a copy.', t: "Press PDF, or Send on WhatsApp to send it to the owner's number." }
    ],
    good: [
      'STILL RUNNING means the day is not over. The numbers can still change.',
      'A return lowers sales and profit on the day it is finished, not on the day of the sale.',
      'Profit looks too high when some items have no cost recorded. Add what you paid for them.',
      'Press From - to for up to 31 days in one book.'
    ],
    guide: '/help/settings/day-book'
  },

  'analytics-sales': {
    title: 'How the Sales report works',
    icon: 'BarChart3',
    summary: 'Your sales for a period: by day or month, by store, by product and by how customers paid.',
    steps: [
      { b: 'Choose the period.', t: '7 days, 30 days, this month, 12 months, or your own dates, up to one year.' },
      { b: 'Choose the store,', t: 'or All stores. It opens on the store chosen at the top of the screen.' },
      { b: 'Read the totals.', t: 'Total sales, invoices, average invoice and returns, compared with the period before.' },
      { b: 'Look lower down', t: 'for sales by store, top products, payment methods and sales by category.' }
    ],
    good: [
      'Sales are counted before returns. Returns are shown on their own.',
      'Cancelled and draft orders are never counted.',
      'The chart shows sales at the till and online apart.',
      'Dates follow Indian Standard Time.'
    ],
    guide: '/help/dashboard/dashboard'
  },

  'analytics-stock-value': {
    title: 'How the Stock value report works',
    icon: 'Wallet',
    summary: 'What the stock in all your stores is worth, at cost or at selling price.',
    steps: [
      { b: 'Choose At cost or At selling price.', t: 'At cost is what you paid. At selling price is what it would sell for.' },
      { b: 'Compare your stores.', t: 'Each store shows its value and its share of the whole.' },
      { b: 'Click a store', t: 'to open its stock in Inventory.' }
    ],
    good: [
      'Pieces with no cost recorded are valued at their selling price. Record the cost when you receive stock.',
      'The six-month trend and the value by category are always at cost.',
      'Clicking a store also makes it the store chosen at the top of the screen.'
    ],
    guide: '/help/dashboard/dashboard'
  },

  'analytics-stock': {
    title: 'How the Stock on hand report works',
    icon: 'Boxes',
    summary: 'How many pieces you hold in each store, and how many colours are low or sold out.',
    steps: [
      { b: 'Choose a category,', t: 'or All categories.' },
      { b: 'Compare your stores.', t: 'Each store shows its pieces, and how many colours are in stock, low or out.' },
      { b: 'Click the low or out number', t: 'to open Running low for that store.' },
      { b: 'Click a store', t: 'to open its stock in Inventory.' }
    ],
    good: [
      'Each colour and size is counted on its own. A saree in red and blue is two.',
      'Fabric sold by the metre or by weight is shown apart from pieces.',
      'Clicking a store also makes it the store chosen at the top of the screen.'
    ],
    guide: '/help/dashboard/dashboard'
  },

  'analytics-running-low': {
    title: 'How Running low works',
    icon: 'AlertTriangle',
    summary: 'Every colour and size that is low or sold out, how fast it sells, and what to do next.',
    steps: [
      { b: 'Choose what to show:', t: 'All, Low stock or Out of stock, for one store or all stores.' },
      { b: 'Check the cover.', t: 'It says how long the stock left will last at the speed it sells now.' },
      { b: 'Take the next step', t: 'on each row: transfer from another store, receive stock, or create a purchase order.' },
      { b: 'Order many at once.', t: 'Tick several items to put them on one purchase order.' }
    ],
    good: [
      'An item shows here when its stock falls to its reorder level.',
      'Transfer shows when another store has more of the same item than it needs.',
      'Review reorder level shows for an item that has not been selling. Its level is probably too high.',
      'You see only the steps your role can take.'
    ],
    guide: '/help/dashboard/dashboard'
  }
};
