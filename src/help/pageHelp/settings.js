/**
 * "How it works" for Settings (30 Nov 2026). One entry per section, written from that section's English Help Center
 * guide (help/content/settings/*.md, online-shop/*.md). Format: see ./index.js.
 */
export default {
  settings: {
    title: 'How Settings works',
    icon: 'Settings',
    summary: 'Your own profile is at the top. Your shop\'s settings are in the cards under it.',
    steps: [
      { b: 'Check your profile.', t: 'Your name, role and login email are at the top.' },
      { b: 'Pick a link in a card.', t: 'It opens that setting on its own page.' },
      { b: 'Go back with Settings.', t: 'Click Settings at the top of the page to come back to the cards.' }
    ],
    good: [
      'You see only the cards your role allows. If one is missing, ask the owner.',
      'Only the owner changes the shop name, logo and their own password. Staff passwords are set in Team members.',
      'Lost a phone or left a till signed in? Use Sign out of other devices.',
      'Help and support, at the bottom right, is there for everyone.'
    ],
    guide: '/help/settings/your-password'
  },

  'settings-profile': {
    title: 'How your profile works',
    icon: 'Lock',
    summary: 'Your name, your role and your login. Everyone can change their own name here.',
    steps: [
      { b: 'Click Edit profile.', t: 'The Full name box opens.' },
      { b: 'Type your name.', t: 'This is the name your team sees.' },
      { b: 'Press Save changes.', t: 'You see Profile updated.' }
    ],
    good: [
      'You cannot change your own role or email here. The owner or an admin does that in Team members.',
      'Only the owner changes their own password here. Staff passwords are set by whoever manages the team.',
      'Sign out of other devices signs your account out of every other phone, till and computer. You stay signed in here.',
      'If several tills share one login, all of those tills are signed out too.'
    ],
    guide: '/help/settings/your-password'
  },

  'settings-shop-details': {
    title: 'How shop details work',
    icon: 'FileText',
    summary: 'Your shop\'s name, logo, address and GST details. They print on receipts, bills and purchase orders.',
    steps: [
      { b: 'Add your logo.', t: 'It saves as soon as you choose it. A square picture up to 2MB works best.' },
      { b: 'Fill in the letterhead.', t: 'Address, phone, email and a short receipt footer. An empty box is left off.' },
      { b: 'Choose how you are registered for GST.', t: 'Type your GSTIN if your shop has one.' },
      { b: 'Check the preview and save.', t: 'Press Save changes. Discard goes back to what was saved.' }
    ],
    good: [
      'GST is optional. With no GSTIN saved, bills are plain receipts with no GST.',
      'The state fills in by itself from the first two digits of the GSTIN.',
      'The POS till takes these details from here. Change them here, not on the till.',
      'A store with its own address in Stock locations prints that address on its receipts.'
    ],
    guide: '/help/settings/shop-details'
  },

  'settings-catalog': {
    title: 'How catalogue lists work',
    icon: 'Grid3x3',
    summary: 'The lists you choose from when you add a product: sizes, colours, fabrics, craft and more.',
    steps: [
      { b: 'Pick a list.', t: 'Click a list at the top, for example Sizes, Fabrics or Saree types.' },
      { b: 'Press Add New.', t: 'Type the label people will see. The code is made for you if you leave it empty.' },
      { b: 'Press Save.', t: 'The new entry shows in the list when someone adds a product.' },
      { b: 'Click an entry to change it.', t: 'Rename it, switch it off with Disable, or delete it.' }
    ],
    good: [
      'Renaming an entry changes it on every product that uses it.',
      'Disable takes an entry out of the lists. Products that already use it keep it.',
      'An entry that products use cannot be deleted. Disable it instead.',
      'Do not add new categories. Products save only in Women, Men, Kids and Unisex.'
    ],
    guide: '/help/settings/catalog-settings'
  },

  'settings-locations': {
    title: 'How stock locations work',
    icon: 'MapPin',
    summary: 'Every shop, godown or online stock place is a location. Every stock number belongs to one.',
    steps: [
      { b: 'Press Add Location.', t: 'Type a name and a short code. No two locations can share a code.' },
      { b: 'Choose the type.', t: 'Retail Store, Warehouse or Online / Virtual. It is only a label.' },
      { b: 'Add the address and phone if you like.', t: 'They print on this store\'s receipts and purchase orders.' },
      { b: 'Press Create Location.', t: 'It shows in this list and in the store list at the top.' }
    ],
    good: [
      'When a store closes, switch it off with Active Status. Its history stays.',
      'A store switches off only after its stock is moved and its open purchase orders are finished.',
      'Delete only a location added by mistake. A deleted location cannot come back.',
      'With no address or phone here, the ones from your shop details are used.'
    ],
    guide: '/help/settings/locations'
  },

  'settings-pos': {
    title: 'How your POS till works',
    icon: 'Receipt',
    summary: 'The ScaleEzy POS is the till at your counter. Every bill made on it reaches Inventory by itself.',
    steps: [
      { b: 'ScaleEzy switches POS on.', t: 'There is no key to make or copy.' },
      { b: 'The owner gets an email.', t: 'They open the link and choose a password and a 4-number PIN.' },
      { b: 'Bills are made on the till.', t: 'Each one takes stock out here and counts in the Day Book.' }
    ],
    good: [
      'Walk-in bills are made only on the till, not in Inventory.',
      'GST on the till\'s bills follows Name, logo and bill details. Set it there once.',
      'To add a counter or turn POS off, contact ScaleEzy.',
      'Bills left out at the till are listed here. Their pieces were not taken off your stock.'
    ],
    guide: '/help/settings/pos-billing-counter'
  },

  'settings-whatsapp': {
    title: 'How WhatsApp works',
    icon: 'MessageCircle',
    summary: 'Link your shop\'s own WhatsApp number once. Bills and purchase orders then go out from it as a PDF.',
    steps: [
      { b: 'Click Link by scanning a QR code.', t: 'A code shows on this screen.' },
      { b: 'Open WhatsApp on the shop\'s phone.', t: 'Tap Linked devices, then Link a device.' },
      { b: 'Point the phone at the code.', t: 'The screen says Linked, with the last four digits of the number.' },
      { b: 'Press Send on WhatsApp on a bill or order.', t: 'It goes to the number saved for that customer or supplier.' }
    ],
    good: [
      'The phone can be off. Open WhatsApp on it every few days, or WhatsApp unlinks it.',
      'A newly linked number sends up to 40 messages a day for two weeks, then up to 200.',
      'One person gets at most 5 messages a day from your number.',
      'The owner can get the Day Book every night as a PDF, from ScaleEzy\'s number.'
    ],
    guide: '/help/settings/whatsapp'
  },

  'settings-shopify': {
    title: 'How Shopify works',
    icon: 'ShoppingBag',
    summary: 'Link your Shopify store. Shopify sales come in as orders, and your products and stock go to Shopify.',
    steps: [
      { b: 'Type your store address.', t: 'It ends in .myshopify.com. Press Connect Shopify.' },
      { b: 'Approve on Shopify.', t: 'Approve everything it asks for. Shopify brings you back here.' },
      { b: 'Pair your locations.', t: 'Next to each Shopify location, choose your matching store.' },
      { b: 'Match or send your products.', t: 'Press Match products by SKU, or Put all products on Shopify.' }
    ],
    good: [
      'ScaleEzy decides. A change made inside Shopify is put back, so make changes here.',
      'The price on Shopify includes GST. Shopify adds no GST of its own.',
      'A sale that could not be placed waits in Waiting orders, with the reason.',
      'A product switched off or deleted here is archived in Shopify, never deleted.'
    ],
    guide: '/help/settings/connect-shopify'
  },

  'settings-websites': {
    title: 'How connected websites work',
    icon: 'Plug',
    summary: 'Link a website your own developer built. It then shows your products, prices, photos and stock from here.',
    steps: [
      { b: 'Click Connect a storefront.', t: 'Type a name and the https address your developer gives you.' },
      { b: 'Tick the stores it sells from.', t: 'Leave all unticked to sell from every store.' },
      { b: 'Press Connect, then Copy the key.', t: 'Send it to your developer in a safe way.' },
      { b: 'Press I have saved it.', t: 'Only after the key is safely stored.' }
    ],
    good: [
      'You see the key only once. If it is lost, press New key. The old key stops working at once.',
      'For a Shopify store, use the Shopify card instead.',
      'WAITING FOR FIRST SYNC means your website has not fetched your catalogue yet.',
      'Pause stops updates for a while. Revoke ends the connection for good.'
    ],
    guide: '/help/settings/connect-website'
  },

  'settings-services': {
    title: 'How APIs and services work',
    icon: 'KeyRound',
    summary: 'See which extra ScaleEzy services are on for your shop, and how much you used this month.',
    good: [
      'There is nothing to set up here. ScaleEzy switches services on and looks after them.',
      'ACTIVE means the service is on for your shop. NOT ACTIVE means it is off.',
      'This month shows how much you used, and the monthly limit if there is one.',
      'Close to the limit? Ask ScaleEzy in Help and support to raise it. The count starts again each month.'
    ],
    guide: '/help/settings/apis-and-services'
  },

  'settings-team': {
    title: 'How your team works',
    icon: 'UserCog',
    summary: 'Give each person their own login and role. Then each person sees only what their job needs.',
    steps: [
      { b: 'Press Add Team Member.', t: 'Type their name and the email they will sign in with.' },
      { b: 'Choose a role.', t: 'The role decides what they can see and do.' },
      { b: 'Press Create Account.', t: 'Auto-generate makes a strong password for you.' },
      { b: 'Share the login.', t: 'Send it by email or WhatsApp, or copy it. Keep the box open until then.' }
    ],
    good: [
      'Someone forgot their password? Click Password on their card to see it or set a new one.',
      'A new password signs the person out on every phone and computer.',
      'When someone leaves, click ACTIVE on their card to switch them off. Their history stays.',
      'You cannot give a role that can do more than your own role.'
    ],
    guide: '/help/settings/add-team-member'
  },

  'settings-roles': {
    title: 'How roles work',
    icon: 'Shield',
    summary: 'A role decides what a person can see and do. Change a role and it changes for everyone who has it.',
    steps: [
      { b: 'Press New role.', t: 'Start from the job that is closest, such as Shop floor or Buyer.' },
      { b: 'Name the role.', t: 'Up to 40 characters. Two roles cannot have the same name.' },
      { b: 'Tick what they may do.', t: 'Stop and think at the red tags: sensitive, and shows what you paid.' },
      { b: 'Press Save role.', t: 'When you edit a role, press Who does this affect? first.' }
    ],
    good: [
      'The owner\'s role, SUPER_ADMIN, cannot be changed. It is your way back in.',
      'A grey tick comes with something else you picked. Untick that, and the grey tick goes too.',
      'A role that people have cannot be deleted. Give them another role first.',
      'A change works within about half a minute. Menus change when people refresh ScaleEzy.'
    ],
    guide: '/help/settings/roles'
  },

  'settings-support': {
    title: 'How Help and support works',
    icon: 'BookOpen',
    summary: 'Raise a ticket from inside ScaleEzy and read the reply here.',
    steps: [
      { b: 'Press New Ticket.', t: 'Type a short subject and choose a category.' },
      { b: 'Choose the priority.', t: 'Use Urgent only when you cannot sell or work at all.' },
      { b: 'Describe the issue.', t: 'Say what you did, what happened, and which store you were in.' },
      { b: 'Press Submit Ticket.', t: 'The reply from Scaleezy Support shows in the same ticket.' }
    ],
    good: [
      'Write the order number, SKU or the exact words of an error. You get an answer faster.',
      'Replying to a Resolved ticket opens it again. For a Closed ticket, raise a new one.',
      'Staff see only their own tickets. The owner sees every ticket from the shop.'
    ],
    guide: '/help/settings/get-support'
  },

  'settings-online-shop': {
    title: 'How your online shop works',
    icon: 'Store',
    summary: 'Your own shop on the web, made from the products you already have in ScaleEzy.',
    steps: [
      { b: 'Claim your web address.', t: 'Type a name such as lakshmi-silks, then click Claim it.' },
      { b: 'Tick the stores that sell online.', t: 'A piece shows only if it has stock in a ticked store.' },
      { b: 'Fill in your seller details.', t: 'The shop will not open without them.' },
      { b: 'Press Save, then Open my shop.', t: 'Nothing is shown to anybody before that.' }
    ],
    good: [
      'Choose the address with care. It cannot be changed while the shop is open.',
      'Photos, prices and offers come from your products and your till. Nothing is added twice.',
      'Close the shop deletes nothing. Opening it again puts everything back.',
      'A piece is missing? Check it is published and has stock in a ticked store.'
    ],
    guide: '/help/online-shop/open-your-shop'
  },

  'settings-payments': {
    title: 'How online payments work',
    icon: 'Wallet',
    summary: 'Connect your own Razorpay account. Customers pay online and the money goes straight to you.',
    steps: [
      { b: 'Copy your keys from Razorpay.', t: 'In Live mode, go to Account & Settings → API Keys → Generate Key.' },
      { b: 'Paste the Key ID and Key Secret.', t: 'Press Save and check. Razorpay checks the keys before they are kept.' },
      { b: 'Add the webhook in Razorpay.', t: 'Copy the Webhook URL and Secret into Razorpay, then press I have added it in Razorpay.' },
      { b: 'Switch on Online in Settings → Online shop.', t: 'You can tick it only when this card says Connected.' }
    ],
    good: [
      'Only the owner can connect, change or remove the Razorpay account.',
      'Keys that start with rzp_test_ are practice keys. They never take a real customer\'s money.',
      'Refund on a payment sends money back to how the customer paid, in 5–7 working days.',
      'UPI QR at the POS till stays off until you switch it on. Razorpay charges about 0.99% a payment.'
    ],
    guide: '/help/online-shop/take-payments-online'
  },

  'settings-loyalty': {
    title: 'How loyalty points work',
    icon: 'Gift',
    summary: 'Customers earn points on what they pay, and spend them at the POS till on a later bill.',
    steps: [
      { b: 'Tick Loyalty points.', t: 'It stays off until you switch it on.' },
      { b: 'Set the rules.', t: 'Points for every ₹100 and what one point is worth. The line under them shows what a bill earns.' },
      { b: 'Tick where customers earn.', t: 'Counter sales, Online shop orders or Shopify orders.' },
      { b: 'Press Save at the bottom.', t: 'Every bill then earns points by itself. Nobody at the counter adds them.' }
    ],
    good: [
      'Points are earned only on money paid, after discounts. Points or store credit spent earn nothing.',
      'Points are used only at the POS till. The cashier types the customer\'s phone number on the bill.',
      'Birthday gift gives points once a year, to customers with a birthday saved on their page.',
      'A return takes back the points it earned. Points used on returned items go back as points.'
    ],
    guide: '/help/customers/loyalty-points'
  },

  'settings-returns': {
    title: 'How return rules work',
    icon: 'RotateCcw',
    summary: 'Set how many days after a sale, and how much money, a salesperson can take back at the counter.',
    steps: [
      { b: 'Fill in Take returns within.', t: 'The number of days after the sale that a salesperson can take a return.' },
      { b: 'Fill in A salesperson may pay back up to.', t: 'The most in ₹ a salesperson can pay back on one return.' },
      { b: 'Press Save.', t: 'You see Saved.' }
    ],
    good: [
      'Take returns within: empty means any time. A salesperson may pay back up to: empty means no limit at this counter, but at the POS till a manager approves every return.',
      'Past either limit, the screen says a manager is needed, and why.',
      'A manager, anyone who can finish returns, can still take the return.',
      'Salespeople take returns from Returns → Take a return.'
    ],
    guide: '/help/returns/take-a-return'
  },

  'settings-fabrics': {
    title: 'How fabric settings work',
    icon: 'Layers',
    summary: 'What your shop sells, and the usual lengths for cloth sold by the metre.',
    steps: [
      { b: 'Check What you sell.', t: 'ScaleEzy sets it for your shop. Fabric settings show only for a shop that sells fabric.' },
      { b: 'Pick the Minimum cut length.', t: 'Cloth is sold in steps of this length, for example 0.25 m. A fabric can have its own on its Edit form.' },
      { b: 'Type the Usual roll length.', t: 'Filled in for new fabric bought in rolls, so "2 rolls" adds that many metres.' },
      { b: 'Type the Quick lengths.', t: 'One-tap lengths in the online shop, for example 1, 2.5, 5.5. Shoppers can also type any length with Other.' }
    ],
    good: [
      'Each setting saves as soon as you pick it or leave the box.',
      'Changing these never changes the stock you hold, only how new cloth is cut and added.',
      'A fabric of its own: open the product, press Edit, and change How it is sold.',
      'To sell fabric when your shop does not yet, contact ScaleEzy.'
    ]
  },

  'settings-low-stock': {
    title: 'How low stock warnings work',
    icon: 'AlertTriangle',
    summary: 'One number for the whole shop: you are warned when a product comes down to it.',
    steps: [
      { b: 'Press 3, 5 or 10.', t: 'Or press Other and type your own number. It saves at once.' },
      { b: 'Or press Never.', t: 'No warnings at all, except for a product given its own number.' },
      { b: 'Give one product its own number.', t: 'Open the product, then Variants, and press Change on the line Low stock warning.' }
    ],
    good: [
      'A product that never had more than the number is not warned about. A saree with one piece just shows Sold out.',
      'Cloth is counted in metres, so its number is in metres too.',
      'Warnings show on the Dashboard and in Inventory as soon as you save.'
    ],
    guide: '/help/settings/low-stock-warning'
  },

  'settings-couriers': {
    title: 'How couriers work',
    icon: 'Truck',
    summary: 'The couriers you send parcels with, when your shop ships orders itself.',
    steps: [
      { b: 'Add your couriers.', t: 'Tap one under Add with one tap, or type any other with its tracking page.' },
      { b: 'Press Make default', t: 'on the one you use most. It comes first when you ship an order.' },
      { b: 'Ship an order.', t: 'On the order, press Ship this order, choose the courier and type the tracking number from the slip.' }
    ],
    good: [
      'Your own delivery person? Tick No tracking number (own delivery).',
      'The order then shows a Track button, and you can send the number to the customer on WhatsApp.',
      'With ScaleEzy Logistics switched on, Logistics books the courier for you and this list is not used.'
    ],
    guide: '/help/orders/ship-yourself'
  }
};
