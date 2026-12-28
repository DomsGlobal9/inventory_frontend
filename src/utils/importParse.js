/**
 * One row model, whichever file the merchant used.
 *
 * A shop keeps its catalogue in Excel; the app has always spoken CSV. Rather than build two
 * import systems, both formats are turned into the same list of rows here, at the very edge,
 * and nothing downstream ever learns which one it was.
 *
 * Parsing happens in the browser because that is where the existing bulk update already
 * parses its CSV, and because it keeps file uploads out of the API entirely -- the server
 * receives rows, not bytes.
 */

/** Spreadsheet headings are written by people. "Base Price", "baseprice" and "BASE_PRICE" are one column. */
const normaliseHeader = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const COLUMN_MAP = {
  productcode: 'productCode',
  productkey: 'productKey',
  sku: 'sku',
  title: 'title',
  productname: 'title',
  description: 'description',
  category: 'category',
  dresstype: 'dressType',
  fabric: 'fabric',
  craft: 'craft',
  occasion: 'occasion',
  occasions: 'occasion',
  brand: 'brand',
  baseprice: 'basePrice',
  size: 'size',
  color: 'color',
  colour: 'color',
  quantity: 'quantity',
  qty: 'quantity',
  costprice: 'costPrice',
  cost: 'costPrice',
  sellingprice: 'sellingPrice',
  reorderlevel: 'reorderLevel',
  location: 'locationCode',
  // What other shop software calls the same things (28 Dec 2026): Shopify, WooCommerce, Vyapar, Tally, Zoho, Marg...
  // A shop moving here brings the file that software gives, not our template.
  handle: 'productKey', parentsku: 'productKey', parent: 'productKey', stylecode: 'productKey', styleno: 'productKey',
  variantsku: 'sku', itemcode: 'sku', itemsku: 'sku', skucode: 'sku', productsku: 'sku', articleno: 'sku', articlecode: 'sku', designno: 'sku', code: 'sku',
  name: 'title', itemname: 'title', item: 'title', product: 'title', producttitle: 'title', particulars: 'title', itemdescription: 'title',
  bodyhtml: 'description', shortdescription: 'description', productdescription: 'description',
  gender: 'category', for: 'category', type: 'dressType', producttype: 'dressType', categories: 'dressType', itemgroup: 'dressType', itemcategory: 'dressType', group: 'dressType', productcategory: 'dressType',
  material: 'fabric', vendor: 'brand', brandname: 'brand', brands: 'brand', shade: 'color', colourname: 'color', colorname: 'color',
  stock: 'quantity', openingstock: 'quantity', currentstock: 'quantity', closingstock: 'quantity', stockquantity: 'quantity', openingqty: 'quantity', stockqty: 'quantity',
  closingqty: 'quantity', availableqty: 'quantity', variantinventoryqty: 'quantity', stockonhand: 'quantity', openingstockquantity: 'quantity', inventory: 'quantity', pieces: 'quantity', pcs: 'quantity',
  purchaseprice: 'costPrice', purchaserate: 'costPrice', buyingprice: 'costPrice', costperitem: 'costPrice', landingcost: 'costPrice',
  price: 'basePrice', variantprice: 'basePrice', saleprice: 'basePrice', regularprice: 'basePrice', salesprice: 'basePrice', salerate: 'basePrice', salesrate: 'basePrice', rate: 'basePrice', retailprice: 'basePrice',
  mrp: 'mrp', lowstockamount: 'reorderLevel', minstock: 'reorderLevel', minimumstock: 'reorderLevel', reorderpoint: 'reorderLevel', minstockquantity: 'reorderLevel',
  store: 'locationCode', warehouse: 'locationCode', godown: 'locationCode', branch: 'locationCode',
  option1name: 'option1Name', option1value: 'option1Value', option2name: 'option2Name', option2value: 'option2Value', option3name: 'option3Name', option3value: 'option3Value',
  attribute1name: 'option1Name', attribute1values: 'option1Value', attribute2name: 'option2Name', attribute2values: 'option2Value'
};
/** Our own column names win when a sheet has both ("Price" beside "BasePrice"). */
const OWN = new Set(['productcode', 'productkey', 'sku', 'title', 'description', 'category', 'dresstype', 'fabric', 'craft', 'occasion', 'brand', 'baseprice', 'size', 'color', 'colour', 'quantity', 'costprice', 'sellingprice', 'reorderlevel', 'location']);

const NUMERIC = new Set(['mrp', 'basePrice', 'quantity', 'costPrice', 'sellingPrice', 'reorderLevel']);

/**
 * Photo links: one "Photos" cell with several links (separated by spaces, commas, semicolons or new
 * lines), or one link per column as Photo1..Photo5 / Image1..Image5. Both end up as row.photos.
 */
const PHOTO_LIST = new Set(['photos', 'photo', 'photolinks', 'photolink', 'images', 'image', 'imagelinks', 'imageurls', 'photourls', 'imagesrc', 'variantimage', 'imageurl', 'photourl', 'imagelink']);
const PHOTO_ONE = /^(photo|image|picture)\d{1,2}$/;
/*
 * A cell of photos: web links, or (2 Dec 2026) the file names of photos dropped in with the sheet. Split on commas,
 * semicolons and new lines; a part holding links is split on spaces too, but a file name keeps its spaces
 * ("IMG 2041.jpg" is one photo). A name keeps only its last part: a folder path is the computer's, not the photo's.
 */
const splitLinks = (v) => String(v).split(/[,;\n\r]+/).map(x => x.trim()).filter(Boolean)
  .flatMap(part => (/:\/\//.test(part) ? part.split(/\s+/) : [part.split(/[\\/]/).pop().trim()]))
  .filter(Boolean);
/** A photo's file name, not a link (the server checks the same). */
export const isPhotoFile = (s) => /\.(jpe?g|png|webp)$/i.test(s) && !/^https?:/i.test(s);

/** "Rs. 1,250/-", "₹1,250.00", "INR 1250" and "1250" are one price. */
const toNumber = (v) => Number(String(v).replace(/^\s*(rs\.?|inr|₹)\s*/i, '').replace(/\/-\s*$/, '').replace(/[, ₹]/g, ''));

/** WooCommerce's Type column says what kind of ROW it is, not what the garment is. */
const WOO = /^(simple|variable|variation|grouped|external)$/i;

function toRow(raw, rowNumber) {
  const row = { rowNumber };
  const own = new Set();
  for (const [key, value] of Object.entries(raw)) {
    const head = normaliseHeader(key);
    // A leading ' is how a downloaded sheet keeps "=..." or "+..." from running as a formula (csvCell): dropped again here.
    const v = typeof value === 'string' ? value.trim().replace(/^'(?=[=+\-@])/, '') : value;
    if (PHOTO_LIST.has(head) || PHOTO_ONE.test(head)) {
      if (v !== '' && v !== null && v !== undefined) row.photos = [...(row.photos || []), ...splitLinks(v)];
      continue;
    }
    if (head === 'type' && WOO.test(v)) { row.woo = v.toLowerCase(); continue; }
    const field = COLUMN_MAP[head];
    if (!field) continue;
    // An empty cell is not a value. It must reach the server as absent rather than as "",
    // because absent means "leave this alone" and "" would be a change.
    if (v === '' || v === null || v === undefined) continue;
    if (row[field] !== undefined && (own.has(field) || !OWN.has(head))) continue;
    if (OWN.has(head)) own.add(field);
    if (NUMERIC.has(field)) {
      const n = toNumber(v);
      // "twelve" used to be dropped here, and an absent number means "leave this alone" -- so
      // twelve pieces simply never arrived, with nothing on screen to say so. It is kept as the
      // text it is, and refused by name when the rows are checked.
      row[field] = Number.isFinite(n) ? n : String(v);
    } else {
      row[field] = field === 'dressType' && !OWN.has(head) ? one(String(v)) : String(v);
    }
  }
  return row;
}

const isBlank = (row) => Object.keys(row).filter(k => k !== 'rowNumber').length === 0;
const low = (v) => String(v ?? '').trim().toLowerCase();

/** Who a piece is for, from the words other software uses. */
const FOR = [
  ['WOMEN', /^(women|woman|womens|women's|ladies|lady|female)$/i], ['MEN', /^(men|man|mens|men's|gents|male)$/i],
  ['KIDS', /^(kids?|children|child|boys?|girls?|baby|infants?)$/i], ['UNISEX', /^unisex$/i]
];
const FOR_GARMENT = [
  ['KIDS', /\b(kids?|girls?|boys?|baby|children'?s?)\b/i],
  ['MEN', /\b(men'?s?|gents)\b/i],
  ['WOMEN', /\b(saree?s?|sari|lehengas?|kurtis?|blouses?|dupattas?|salwars?|anarkalis?|shararas?|half sarees?|langa|pavadai)\b/i],
  ['MEN', /\b(sherwanis?|dhotis?|veshtis?|lungis?)\b/i]
];
/** "Sarees" is a shelf's name for the thing the app calls Saree. Only garments we know: "Jeans" stays "Jeans". */
const one = (s) => s.replace(/\b(sari|sarees|saris)\b/i, 'Saree')
  .replace(/\b(kurti|lehenga|blouse|dupatta|gown|kurta|shirt|salwar|anarkali|sharara|sherwani|suit|skirt|stole|shawl|top|petticoat|legging|fabric)s$/i, '$1');

/**
 * A sheet from another software, made whole (28 Dec 2026). Every guess here is one a person can see in the preview:
 *   - no ProductKey: rows with the same name and different sizes or colours are one product, any other row is its own;
 *   - "Sarees" under Category is what the piece is, not who it is for;
 *   - a piece with a SKU and no size or colour is Free Size;
 *   - Shopify writes the name once and the rest of its rows empty, with photos on rows of their own.
 * Rows with a ProductCode or a ProductKey of the shop's own are left exactly as they were typed.
 */
export function completeRows(rows) {
  const out = [];
  const firstOf = new Map(), optionNames = new Map(), wooParent = new Map();
  for (const given of rows) {
    const r = { ...given };
    // WooCommerce: "variable" is the product on a row of its own, its "variation" rows the pieces, named "Kurti - Red, M".
    const woo = r.woo; delete r.woo;
    if (woo === 'variable' && r.sku) { wooParent.set(low(r.sku), r); continue; }
    if (woo === 'variation' && wooParent.has(low(r.productKey))) {
      const p = wooParent.get(low(r.productKey));
      r.title = p.title ?? r.title;
      for (const f of ['description', 'category', 'dressType', 'brand', 'fabric']) if (r[f] === undefined && p[f] !== undefined) r[f] = p[f];
      if (!firstOf.has(low(r.productKey)) && !r.photos?.length && p.photos) r.photos = p.photos;
    }
    const key = low(r.productKey);
    // Shopify's options: named on the product's first row only.
    const names = [1, 2, 3].map(i => r[`option${i}Name`]);
    if (key && names.some(Boolean)) optionNames.set(key, names);
    const opt = names.some(Boolean) ? names : (optionNames.get(key) ?? []);
    [1, 2, 3].forEach((i) => {
      const name = low(opt[i - 1]), value = r[`option${i}Value`];
      if (value && !/^default title$/i.test(value)) {
        if (/colou?r|shade/.test(name)) r.color ??= value;
        else if (/size/.test(name)) r.size ??= value;
      }
      delete r[`option${i}Name`]; delete r[`option${i}Value`];
    });
    if (r.description) r.description = r.description.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    if (r.basePrice === undefined && r.sellingPrice === undefined && !r.productCode && r.mrp !== undefined) r.basePrice = r.mrp;
    delete r.mrp;
    // A row that only carries another photo of the product above it.
    const first = key ? firstOf.get(key) : null;
    if (first && r.photos?.length && !r.sku && !r.size && !r.color && !r.title && !r.productCode) {
      first.photos = [...(first.photos || []), ...r.photos.filter(p => !(first.photos || []).includes(p))].slice(0, 10);
      continue;
    }
    if (key && !first) firstOf.set(key, r);
    out.push(r);
  }

  // Rows no key groups: by name when their sizes and colours differ, else each by its own SKU.
  const loose = out.filter(r => !r.productCode && !r.productKey && (r.title || r.sku));
  const byTitle = new Map();
  for (const r of loose) if (r.title && (r.size || r.color)) byTitle.set(low(r.title), [...(byTitle.get(low(r.title)) ?? []), r]);
  for (const r of loose) {
    const same = byTitle.get(low(r.title)) ?? [];
    const pairs = new Set(same.map(x => `${low(x.size)}|${low(x.color)}`));
    r.productKey = same.includes(r) && pairs.size === same.length ? r.title : (r.sku || r.title);
    r.autoKey = true;
  }

  const base = new Map();
  for (const r of out) {
    if (r.productCode) continue;
    if (r.category) {
      const who = FOR.find(([, re]) => re.test(r.category.trim()))?.[0];
      if (who) r.category = who;
      else { r.dressType ??= one(r.category.trim()); delete r.category; }
    }
    r.category ??= FOR_GARMENT.find(([, re]) => re.test(`${r.dressType ?? ''} ${r.title ?? ''}`))?.[0];
    if (!r.category) delete r.category;
    if (r.sku && !r.size && !r.color) r.size = 'Free Size';
    // One product, one BasePrice; a size or colour typed at another price keeps its own.
    const k = low(r.productKey);
    if (typeof r.basePrice === 'number') {
      if (!base.has(k)) base.set(k, r.basePrice);
      else if (base.get(k) !== r.basePrice && r.sellingPrice === undefined) r.sellingPrice = r.basePrice;
    }
  }
  return out;
}

/** New products that do not say who they are for: the person chooses once, for all of them. */
export const withoutCategory = (rows) => {
  const said = new Set(rows.filter(r => r.category).map(r => low(r.productKey)));
  return rows.filter(r => !r.productCode && r.productKey && r.title && !said.has(low(r.productKey)));
};

/** The reader's complaint, said about the person's file rather than in the library's words. */
function readerProblem(e, skipped) {
  // The reader counts data rows from 0; the sheet shows the header as row 1.
  const row = (e.row ?? 0) + 2 + skipped;
  if (e.code === 'MissingQuotes' || e.code === 'InvalidQuotes') {
    return `Row ${row} has a quote mark (") that is never closed. Fix that cell and choose the file again.`;
  }
  if (e.code === 'TooFewFields' || e.code === 'TooManyFields') {
    return `Row ${row} has ${e.code === 'TooFewFields' ? 'fewer' : 'more'} columns than the heading row. Check for a missing or extra comma on that row.`;
  }
  return `Row ${row} of this file could not be read. Save it again as CSV (or Excel) and choose it again.`;
}

const known = (h) => { const n = normaliseHeader(h); return !!COLUMN_MAP[n] || PHOTO_LIST.has(n) || PHOTO_ONE.test(n); };
/** The heading row: the first, or (a report with the shop's name on top) the first of the top 15 with two columns we know. */
const headingAt = (lines) => {
  const hits = lines.slice(0, 15).map(cells => cells.filter(known).length);
  if (hits[0] >= 2) return 0;
  const i = hits.findIndex(n => n >= 2);
  return i < 0 ? 0 : i;
};
/** Codes keep what the sheet shows: a cell showing 00412 holds the number 412, and the old sticker says 00412. */
const CODES = new Set(['sku', 'productCode', 'productKey', 'size']);

/** The rows of a sheet, and what the person should know about it: headings nobody here reads, a barcode column. */
export async function readImportFile(file) {
  const name = String(file?.name || '').toLowerCase();
  const isExcel = /\.(xlsx|xls|xlsm)$/.test(name);

  let raw, headings, numbers;
  if (isExcel) {
    // Loaded on demand: the spreadsheet reader is large, and most sessions never import.
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    let wb;
    try { wb = XLSX.read(buf, { type: 'array' }); } catch { throw new Error('This Excel file could not be opened. If it has a password, remove it, save the file, and choose it again.'); }
    // The first sheet with anything in it: some software puts an empty or a notes sheet in front.
    const sheets = wb.SheetNames.map(n => wb.Sheets[n]).filter(s => s?.['!ref']);
    if (!sheets.length) throw new Error('That spreadsheet has no sheets in it.');
    const grid = (s, opts) => XLSX.utils.sheet_to_json(s, { header: 1, defval: '', blankrows: true, ...opts });
    const sheet = sheets.find(s => { const g = grid(s); return (g[headingAt(g)] ?? []).filter(known).length >= 2; }) ?? sheets[0];
    const cells = grid(sheet), shown = grid(sheet, { raw: false });
    const at = headingAt(cells), top = XLSX.utils.decode_range(sheet['!ref']).s.r;
    headings = (cells[at] ?? []).map(String);
    raw = []; numbers = [];
    for (let i = at + 1; i < cells.length; i++) {
      const o = {};
      headings.forEach((h, c) => {
        let v = cells[i][c];
        const text = String(shown[i]?.[c] ?? '');
        if (typeof v === 'number' && CODES.has(COLUMN_MAP[normaliseHeader(h)]) && /^\d+$/.test(text) && Number(text) === v) v = text;
        if (h && (o[h] === undefined || o[h] === '')) o[h] = v;
      });
      raw.push(o); numbers.push(top + i + 1);
    }
  } else {
    const Papa = (await import('papaparse')).default;
    const text = (await file.text()).replace(/^﻿/, '');
    // An empty file used to reach the reader, which answered in its own words ("Unable to
    // auto-detect delimiting character") about "row 2" of a file with no rows.
    if (!text.trim()) throw new Error('That file is empty. Choose the file with your products in it.');
    const lines = text.split(/\r\n|\n|\r/);
    const at = headingAt(Papa.parse(lines.slice(0, 15).join('\n')).data);
    const result = Papa.parse(at ? lines.slice(at).join('\n') : text, { header: true, skipEmptyLines: true });
    // Not guessing the separator is only a problem the reader reports, not one in the file: a
    // one-column sheet has no separator to find, and its rows were still read.
    const problems = (result.errors || []).filter(e => e.code !== 'UndetectableDelimiter');
    if (problems.length) throw new Error(readerProblem(problems[0], at));
    raw = result.data; headings = result.meta.fields ?? [];
    numbers = raw.map((_, i) => at + i + 2);
  }

  const filled = headings.filter(h => String(h).trim() && raw.some(r => String(r[h] ?? '').trim()));
  if (headings.length && !headings.some(known)) {
    throw new Error(`None of this sheet's headings are ones we know (${filled.slice(0, 4).join(', ')}). The first row should be headings like SKU, Title, Size, Color, Quantity and Price. Press "Download template" to see them.`);
  }
  const barcode = filled.find(h => /^(barcode|ean|upc|gtin|variantbarcode|itembarcode|barcodeno|barcodenumber)$/.test(normaliseHeader(h)));
  // Trailing blank lines are normal in a hand-edited sheet and are not an error.
  const rows = completeRows(raw.map((r, i) => toRow(r, numbers[i])).filter(r => !isBlank(r)));
  // Its barcodes differ from its SKUs: the old stickers may hold the barcode number, which the SKU would not find.
  const skuHead = headings.find(h => COLUMN_MAP[normaliseHeader(h)] === 'sku');
  const barcodeDiffers = barcode ? raw.filter(r => String(r[barcode] ?? '').trim() && low(r[barcode]) !== low(skuHead ? r[skuHead] : '')).length : 0;
  // An MRP beside a selling price is not kept either: said, like every heading nobody here reads.
  const mrpOnly = !headings.some(h => ['basePrice', 'sellingPrice'].includes(COLUMN_MAP[normaliseHeader(h)]) && filled.includes(h));
  return { rows, unread: filled.filter(h => (!known(h) && h !== barcode) || (COLUMN_MAP[normaliseHeader(h)] === 'mrp' && !mrpOnly)), barcode: barcode ?? null, barcodeDiffers };
}

export const parseImportFile = async (file) => (await readImportFile(file)).rows;

/** The rows as a sheet again, with the photo links found for them: to keep, or to change and import later. */
export function rowsToCsv(rows) {
  const cols = [['ProductCode', 'productCode'], ['ProductKey', 'productKey'], ['Title', 'title'], ['Description', 'description'], ['Category', 'category'], ['DressType', 'dressType'],
    ['Fabric', 'fabric'], ['Craft', 'craft'], ['Occasion', 'occasion'], ['Brand', 'brand'], ['BasePrice', 'basePrice'], ['SKU', 'sku'], ['Size', 'size'], ['Color', 'color'],
    ['Quantity', 'quantity'], ['CostPrice', 'costPrice'], ['SellingPrice', 'sellingPrice'], ['ReorderLevel', 'reorderLevel'], ['Location', 'locationCode']]
    .filter(([, f]) => rows.some(r => r[f] !== undefined));
  const names = [...cols.map(c => c[0]), 'Photos'];
  return toCsv(names, rows.map(r => ({ ...Object.fromEntries(cols.map(([h, f]) => [h, r[f]])), Photos: (r.photos ?? []).join(', ') })));
}

/** The columns, in the order the template writes them. */
export const TEMPLATE_COLUMNS = [
  'ProductCode', 'ProductKey', 'Title', 'Category', 'DressType', 'Fabric', 'Brand',
  'BasePrice', 'SKU', 'Size', 'Color', 'Quantity', 'CostPrice', 'SellingPrice', 'ReorderLevel', 'Photos'
];

/**
 * A template with two worked examples rather than an empty grid.
 *
 * The first two rows are one saree in two colours sharing a ProductKey; the third is a
 * different product. Somebody who has never seen this file learns the ProductKey idea from
 * looking at it, which no amount of help text achieves.
 */
/*
 * A CSV cell, safe (2 Dec 2026): quoted when it holds a comma, a quote or a new line (a title like "Saree, red border"
 * broke its row), and a value that starts like a formula (= + - @) prefixed with ' so a spreadsheet shows it rather
 * than running it. Numbers are left as numbers.
 */
export const csvCell = (v) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Rows (objects) to a CSV Excel opens correctly: a byte-order mark so Indian text and the rupee sign show. */
export const toCsv = (columns, rows) => '\uFEFF' + [columns.map(csvCell).join(','), ...rows.map(r => columns.map(c => csvCell(r[c])).join(','))].join('\r\n');

export function buildTemplateCsv() {
  const example = [
    // Photos is optional: the photos' file names (drop the folder with the sheet), or web links (https://...).
    ['', 'kanchi-silk', 'Kanchipuram Silk Saree', 'WOMEN', 'Saree', 'Silk', '', '12500', '', 'Free Size', 'Red', '4', '8000', '', '5', 'kanchi-red-1.jpg, kanchi-red-2.jpg'],
    ['', 'kanchi-silk', '', '', '', '', '', '', '', 'Free Size', 'Blue', '3', '8000', '', '5', 'kanchi-blue-1.jpg'],
    ['', 'mysore-crepe', 'Mysore Crepe Saree', 'WOMEN', 'Saree', 'Crepe', '', '6500', '', 'Free Size', 'Green', '6', '4200', '', '5', '']
  ];
  return toCsv(TEMPLATE_COLUMNS, example.map(r => Object.fromEntries(TEMPLATE_COLUMNS.map((c, i) => [c, r[i]]))));
}
