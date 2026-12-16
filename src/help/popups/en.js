/**
 * The words of the "How it works" pop-ups that have their own layout (16 Dec 2026, owner: "all how it works also should
 * be in all langs"): photos, import with photos, Google, "More about it", Add many, How GST works, service or product.
 * The page pop-ups (help/pageHelp) are separate; these are the rest.
 *
 * Each pop-up: { title, summary?, blocks, words? }. A block is one of
 *   { h }        a heading            { p }     a paragraph
 *   { r: [k, v] } a row (k, then v in bold; the last row of a group has no line under it)
 *   { note }     small print          { slot }  something the screen puts there itself (the GST calculator, a folder tree)
 * and may carry `if: 'flag'` or `if: '!flag'`: shown only when the screen says so (on Shopify, a saree, fabrics on).
 * **Bold** marks words in bold. Screen and button names stay in English in every language.
 *
 * help/popups/i18n/<lang>.js has the same pop-ups in the same shape; a translated pop-up is used only when its blocks
 * match these one for one (same kinds, same `if`s), so a half-done translation never shows. PLAN-help/robot/
 * check-popup-translations.mjs checks that, and that every number in a block is kept.
 */
export default {
  photos: {
    title: 'Your product photos',
    blocks: [
      { h: '1. Changing a photo' },
      { p: 'Tap **...** on a photo. You can make it the main photo, turn it, hide it from your shop or delete it. Tap the photo itself to see it big.' },
      { h: '2. Turning a photo that came out sideways' },
      { p: 'Tap **...**, then **Turn it**. Each tap is a quarter turn to the right, and it saves by itself. It shows turned everywhere: here, in your online shop, on Shopify and at the till. Only your own photos can be turned.', if: 'onShopify' },
      { p: 'Tap **...**, then **Turn it**. Each tap is a quarter turn to the right, and it saves by itself. It shows turned everywhere: here, in your online shop and at the till. Only your own photos can be turned.', if: '!onShopify' },
      { h: '3. Which photos customers see' },
      { p: 'Every photo except the faded ones marked **Not in your shop**. Those are kept for the photo studio to work from. To show one, tap **...**, then **Show it in your shop**.' },
      { h: '4. A photo for each colour' },
      { p: 'Add photos under the colour they show, so a customer who picks Red sees the red one. A photo added to a colour is used for every size of it, and is shown here once. Photos under "Not tied to a colour" show for every colour.' },
      { p: 'Saree: on the photo of the pallu, tap **...**, then **This shows the pallu**. The catalog photos then copy the real pallu instead of guessing. One pallu photo per colour.', if: 'saree' }
    ]
  },

  'import-photos': {
    title: 'Import products with photos',
    summary: 'One sheet for the products, one folder for their photos. Both go in together.',
    blocks: [
      { h: '1. The sheet' },
      { p: 'One row for each colour and size. Rows of the same new product share a **ProductKey** you make up (like **kanchi-silk**). Press **Download template** to start from an example.' },
      { h: '2. Name the photos in the Photos column' },
      { p: 'Type the photo file names, with commas between them: **kanchi-red-1.jpg, kanchi-red-2.jpg**. Capital or small letters do not matter. JPG, PNG and WebP photos work. A web link starting with **https://** works too.' },
      { h: '3. Where each photo goes' },
      { r: ['Row with a colour', 'That colour, on every size of it'] },
      { r: ['Product with no colours', 'The whole product, every size'] },
      { r: ['The first photo', 'The main photo, when the product has none yet'] },
      { r: ['The order you type', 'The order customers see'] },
      { r: ['How many', 'Up to 10 names on a row, 20 photos for a colour'] },
      { p: 'Name a colour\'s photos once, on any one of its rows. You do not need to repeat them on every size.' },
      { h: '4. Drop the sheet and the photo folder together' },
      { p: 'Or drop the sheet, then press **Add the photo folder**. The screen says how many of the named photos it found, and lists the missing ones. Missing photos never stop the import: add them later on the product\'s **Images** tab.' },
      { h: '5. What happens to each photo' },
      { r: ['Big photo', 'Any size: made smaller before it goes up'] },
      { r: ['Sideways phone photo', 'Turned the right way up'] },
      { r: ['iPhone HEIC photo', 'Save it as JPEG first (on the iPhone: Settings > Camera > Formats > Most Compatible)'] },
      { r: ['Not really a photo', 'Skipped, and named on the screen'] },
      { r: ['Already added', 'Skipped. Importing again never adds a photo twice'] },
      { r: ['Catalog views', 'Start by themselves for a new saree, lehenga, anarkali, sharara or kurti with colours, as on Add product'] },
      { h: '6. Photos for products you already have' },
      { p: 'Drop the photos alone, with no sheet. Name each one by the product\'s SKU or product code: **KS-104.jpg**, or **KS-104-red-2.jpg** for the second photo of the red one. ScaleEzy shows which product each photo goes to before anything is uploaded. One it cannot match, you pick by hand.' },
      { h: '7. To change products you already have' },
      { p: 'Press **Download your products to edit**, change prices or add photo names, and import the file back. An empty cell never erases anything. Cloth sold by the metre shows its price per metre.' }
    ]
  },

  google: {
    title: 'Your product on Google',
    blocks: [
      { p: 'Google shows your product with a **title** (the blue link), a **description** (the lines under it), and the price and stock.' },
      { p: 'You do not have to do anything: both are made from the product\'s details (dress type, fabric, work, colour, occasion, price) and stay up to date by themselves.' },
      { p: 'Type your own only if you want different words. **Search words** are what people type in Google, like "pattu saree" or "bridal saree Hyderabad".' },
      { p: '**Fill it for me** takes your own words away and goes back to the ones made from the details.' }
    ]
  },

  'more-details': {
    title: 'Describing a product',
    blocks: [
      { h: '1. Three things that sound alike, but are not' },
      { r: ['Fabric', 'What it is made of: Pure silk, Cotton, Georgette'] },
      { r: ['Craft / work', 'What was done to the cloth: Zari, Embroidery, Block print'] },
      { r: ['Saree type', 'The famous name a buyer asks for: Kanchipuram, Banarasi, Gadwal'] },
      { p: 'Example: a **Kanchipuram** saree (saree type) in **pure silk** (fabric) with **zari work** (craft).' },
      { h: '2. Occasion: choose all that fit' },
      { p: 'A bridal silk saree can be **Wedding**, **Bridal** and **Festive** at once. Tap each one that fits; tap again to take it off.' },
      { h: '3. Pattern, border and blouse' },
      { r: ['Pattern', 'The design on it: Floral, Paisley, Butta, Checks'] },
      { r: ['Border (sarees)', 'Zari border, Temple border, Contrast border'] },
      { r: ['Blouse (sarees)', 'Blouse piece, stitched blouse, or none'] },
      { h: 'Fabric details', if: 'fabrics' },
      { r: ['Weaving', 'Handloom, Powerloom, Korvai, Ikat, Jamdani'], if: 'fabrics' },
      { r: ['Zari', 'Pure (real silver, gold-coated), Tested (copper), Half-fine, Imitation'], if: 'fabrics' },
      { r: ['Pallu (sarees)', 'Rich, Running, Contrast, Self, Zari'], if: 'fabrics' },
      { r: ['Silk Mark / Handloom Mark', 'The number on the label, so a buyer can check it is genuine'], if: 'fabrics' },
      { p: 'These lists are in **Settings → Catalogue → Fabric details**. Add your own words there, or disable the ones you never use.', if: 'fabrics' },
      { h: '4. All of it is optional' },
      { p: 'Leave anything you do not know. You can fill it in later from the product\'s **Edit details**.' },
      { h: '5. Something missing from a list?' },
      { p: 'Go to **Settings → Catalogue** and add it under Occasions, Saree types, Patterns, Borders or Blouse. It shows here straight away, at the end of the list.' }
    ]
  },

  'add-many': {
    title: 'Add many products',
    summary: 'Photos first, then a quick table, then add them all at once.',
    blocks: [
      { h: '1. Drop the photos' },
      { p: 'Photograph each piece, then drop all the photos here, or choose them from your phone. Photos named alike (**kanchi-red-1.jpg**, **kanchi-red-2.jpg**) become one product. Camera photos (**IMG_2041.jpg**…) are grouped by the time you took them: a gap of over a minute starts the next piece.' },
      { h: 'Best: a folder for each product' },
      { p: 'Make one folder for each product, named the way customers should see it. Inside it, make one folder for each colour, with that colour\'s photos. Then drop the folder that holds them all, or press **Choose a folder**.' },
      { slot: 'tree' },
      { r: ['Product folder', 'One product, named from the folder'] },
      { r: ['- 12500 at the end', 'Fills the price'] },
      { r: ['Colour folder', 'One colour, with its own photos'] },
      { r: ['Photos straight in', 'The product has no colours (or they go on every colour)'] },
      { r: ['Up to 10 photos', 'For each colour. Add more on the product later'] },
      { p: 'Wrong group? Drag a photo onto another product, or tap **Move** on it.' },
      { h: '2. Fill the table' },
      { r: ['Same for all', 'Fills every ticked row at once'] },
      { r: ['↓ in a box', 'Copies that value to every row below'] },
      { r: ['Paste', 'Rows from Excel, or lines like “Kanchi silk saree, ₹12,500” from WhatsApp'] },
      { r: ['Sizes', 'Empty is Free Size. Type S, M, L for three sizes'] },
      { r: ['Stock', 'Pieces you have of each size'] },
      { h: '3. Add them' },
      { p: 'ScaleEzy checks first. One that looks like a product you already have is left out unless you choose **Add anyway**. Then the products are made, their photos go up, and for sarees, lehengas, anarkalis, shararas and kurtis the three catalog views start by themselves. Words for Google are made from each product\'s details.' }
    ]
  },

  gst: {
    title: 'How GST works on your products',
    blocks: [
      { h: '1. The price you type is what the customer pays' },
      { p: 'GST is already inside it. Nothing is added on top at the counter or online. The bill shows how much of the price is GST.' },
      { h: '2. Which GST' },
      { r: ['Saree, fabric, dress material', '5% at any price'] },
      { r: ['Stitched piece (kurti, blouse, lehenga, kids wear) priced ₹2,625 or less', '5%'] },
      { r: ['Stitched piece priced above ₹2,625', '18%'] },
      { p: 'The bill checks **each piece**, after any discount: three kurtis at ₹2,000 are 5% each. A set sold as one item (lehenga + choli + dupatta) counts as one piece.' },
      { h: '3. Try a price' },
      { slot: 'calc' },
      { h: '4. Want to keep a certain amount?' },
      { p: 'Multiply what you want to keep: × 1.05 for 5%, × 1.18 for 18%. To keep ₹2,000 on a saree, type ₹2,100. To keep ₹3,000 on a stitched lehenga, type ₹3,540.' },
      { h: '5. The ₹2,500 line for stitched pieces' },
      { r: ['Tag ₹2,600 → 5%', 'you keep ₹2,476'] },
      { r: ['Tag ₹2,700 → 18%', 'you keep ₹2,288'] },
      { r: ['Tag ₹2,950 → 18%', 'you keep ₹2,500'] },
      { p: 'Between ₹2,626 and ₹2,949 you keep less than at ₹2,625. The app warns you when you type such a price.' },
      { h: '6. A discount can change it' },
      { p: 'The bill looks at what one stitched piece sells for **after** its discounts. A lehenga at ₹2,700 is 18%; with ₹200 off it sells for ₹2,500 and is 5%. An offer on the whole bill is shared out over the items first. Sarees and fabric stay at 5%.' },
      { h: '7. When does GST show on bills?' },
      { p: 'Only once your shop is set as **GST registered (Regular)** with its GSTIN, in Settings → Your shop → Name, logo and bill details. A shop that is not registered, or on the composition scheme, charges no GST on its bills.' },
      { note: 'This is general guidance. For a product you are unsure about, ask your accountant which GST applies.' }
    ],
    // The calculator's own words. {rate}, {price}, {keep} are filled in by the screen.
    words: {
      price: 'Price on the tag ₹',
      priceLabel: 'Price on the tag',
      asSaree: 'As a saree or fabric (5%)',
      asStitched: 'As a stitched piece ({rate}%)',
      pays: 'Customer pays',
      gst: 'GST',
      keep: 'You keep',
      typeOne: 'Type a price to see the split.',
      trap: 'At {price} this stitched piece pays 18% GST, so you keep only {keep}. At ₹2,625 it pays 5% and you keep ₹2,500 -- more for you, and cheaper for the customer. Price it at ₹2,625 or less, or at ₹2,950 or more.',
      guide: 'Read the full guide: GST, simply'
    }
  },

  service: {
    title: 'A service or a product?',
    blocks: [
      { h: '1. A service is work you charge for, not a piece on a shelf' },
      { p: 'Fall and pico, blouse stitching, alterations, embroidery work, saree pre-pleating. Tick **"This is a service"** only for these.' },
      { p: 'A saree, a kurti, a dupatta, cloth -- anything you keep and count -- is a **product**. Leave the box unticked.' },
      { h: '2. What changes when it is ticked' },
      { r: ['Stock', 'Not counted at all'] },
      { r: ['Inventory list', 'Not shown (nothing to count)'] },
      { r: ['Adding or removing stock', 'Not allowed (it says so)'] },
      { r: ['The till (POS)', 'Sold like any item, never "out of stock"'] },
      { r: ['Your online shop', 'Can be ordered, never "sold out"'] },
      { r: ['Shopify', 'Not sent'] },
      { h: '3. Example' },
      { p: '"Fall and pico" at ₹150 as a service: the till bills ₹150 each time, every day, with no stock to add. A saree sold with it is two lines on the bill: the saree (from stock) and fall and pico (the service).' },
      { h: '4. Ticked it by mistake?' },
      { p: 'Open the product, Edit details, untick **"This is a service"** and save. It becomes a product with stock again, showing 0 in stock until you add some. Its photos, price and details all stay.' },
      { h: '5. GST on a service' },
      { p: 'Choose "Other" under GST and pick the rate. Stitching and tailoring work is usually 5%; ask your accountant for the exact rate and code (it starts with 99 for a service).' }
    ]
  }
};
