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
  location: 'locationCode'
};

const NUMERIC = new Set(['basePrice', 'quantity', 'costPrice', 'sellingPrice', 'reorderLevel']);

/**
 * Photo links: one "Photos" cell with several links (separated by spaces, commas, semicolons or new
 * lines), or one link per column as Photo1..Photo5 / Image1..Image5. Both end up as row.photos.
 */
const PHOTO_LIST = new Set(['photos', 'photo', 'photolinks', 'photolink', 'images', 'image', 'imagelinks', 'imageurls', 'photourls']);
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

function toRow(raw, index) {
  const row = { rowNumber: index + 2 }; // +2: one for the header, one because people count from 1
  for (const [key, value] of Object.entries(raw)) {
    const head = normaliseHeader(key);
    // A leading ' is how a downloaded sheet keeps "=..." or "+..." from running as a formula (csvCell): dropped again here.
    const v = typeof value === 'string' ? value.trim().replace(/^'(?=[=+\-@])/, '') : value;
    if (PHOTO_LIST.has(head) || PHOTO_ONE.test(head)) {
      if (v !== '' && v !== null && v !== undefined) row.photos = [...(row.photos || []), ...splitLinks(v)];
      continue;
    }
    const field = COLUMN_MAP[head];
    if (!field) continue;
    // An empty cell is not a value. It must reach the server as absent rather than as "",
    // because absent means "leave this alone" and "" would be a change.
    if (v === '' || v === null || v === undefined) continue;
    if (NUMERIC.has(field)) {
      const n = Number(String(v).replace(/[, ₹]/g, ''));
      // "twelve" used to be dropped here, and an absent number means "leave this alone" -- so
      // twelve pieces simply never arrived, with nothing on screen to say so. It is kept as the
      // text it is, and refused by name when the rows are checked.
      row[field] = Number.isFinite(n) ? n : String(v);
    } else {
      row[field] = String(v);
    }
  }
  return row;
}

const isBlank = (row) => Object.keys(row).filter(k => k !== 'rowNumber').length === 0;

/** The reader's complaint, said about the person's file rather than in the library's words. */
function readerProblem(e) {
  // The reader counts data rows from 0; the sheet shows the header as row 1.
  const row = (e.row ?? 0) + 2;
  if (e.code === 'MissingQuotes' || e.code === 'InvalidQuotes') {
    return `Row ${row} has a quote mark (") that is never closed. Fix that cell and choose the file again.`;
  }
  if (e.code === 'TooFewFields' || e.code === 'TooManyFields') {
    return `Row ${row} has ${e.code === 'TooFewFields' ? 'fewer' : 'more'} columns than the heading row. Check for a missing or extra comma on that row.`;
  }
  return `Row ${row} of this file could not be read. Save it again as CSV (or Excel) and choose it again.`;
}

export async function parseImportFile(file) {
  const name = String(file?.name || '').toLowerCase();
  const isExcel = name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.xlsm');

  let raw;
  if (isExcel) {
    // Loaded on demand: the spreadsheet reader is large, and most sessions never import.
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    if (!sheet) throw new Error('That spreadsheet has no sheets in it.');
    raw = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  } else {
    const Papa = (await import('papaparse')).default;
    const text = (await file.text()).replace(/^﻿/, '');
    // An empty file used to reach the reader, which answered in its own words ("Unable to
    // auto-detect delimiting character") about "row 2" of a file with no rows.
    if (!text.trim()) throw new Error('That file is empty. Choose the file with your products in it.');
    const result = Papa.parse(text, { header: true, skipEmptyLines: true });
    // Not guessing the separator is only a problem the reader reports, not one in the file: a
    // one-column sheet has no separator to find, and its rows were still read.
    const problems = (result.errors || []).filter(e => e.code !== 'UndetectableDelimiter');
    if (problems.length) throw new Error(readerProblem(problems[0]));
    raw = result.data;
  }

  // Trailing blank lines are normal in a hand-edited sheet and are not an error.
  return raw.map(toRow).filter(r => !isBlank(r));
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
