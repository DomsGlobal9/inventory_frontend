import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, FolderOpen, Images, Plus, X, ArrowDown, Loader2, AlertTriangle, CheckCircle2, Trash2, MoveRight } from 'lucide-react';
import Select from '../components/common/Select';
import HowItWorks from '../components/common/HowItWorks';
import BulkPhotosModal, { filesFromDrop } from '../components/BulkPhotosModal';
import { api } from '../lib/api';
import { invalidateDerivedViews } from '../lib/invalidate';
import { useCatalogData } from '../hooks/useCatalogConfig';
import { isHeic, asJpegIfHeic } from '../services/image.service';
import { resolveTryOnCategory } from '../lib/photoSets';
import { usePermission } from '../hooks/usePermission';

/*
 * Add many products (2 Dec 2026; the mockup the owner saw: "drop photos, fill a quick table with shortcuts, then add
 * them all at once").
 *
 *   1. Drop photos     -- grouped into products: by name (kanchi-red-1, kanchi-red-2) or, for camera names
 *                         (IMG_2041...), by the time they were taken. A wrong group is fixed by moving a photo.
 *   2. Fill the table  -- one row per product. "Same for all" fills the ticked rows; the arrow copies a cell down;
 *                         rows pasted from Excel or WhatsApp land in the table.
 *   3. Add them        -- the server checks first (the same import engine as a sheet: same rules, same "you already
 *                         have one called ..." guard), then the products are made and their photos go up, the
 *                         catalog views start, and (if chosen) they are published.
 *
 * Nothing here is a second way of making products: the rows become import rows, so a sheet and this table can never
 * disagree about what a product is.
 */

const PHOTO = /\.(jpe?g|png|webp)$/i;
// Any photo is made smaller before it goes up (9 Dec); only a file far bigger than any camera photo is refused here.
const MAX_BYTES = 80 * 1024 * 1024;
const MAX_PHOTOS = 400;
const MAX_ROWS = 200;
/** Photos one colour takes in one go (the import's limit for one row). */
const PER_COLOUR = 10;
const CAMERA = /^(img|dsc|dscn|dcim|pxl|mvimg|photo|image|whatsapp image|wa|screenshot|p)[\s_-]*\d/i;
const CATEGORIES = ['WOMEN', 'MEN', 'KIDS', 'UNISEX'];

let seq = 0;
const nextId = () => `r${++seq}`;
const titleCase = (s) => s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase());
const stemOf = (name) => name.replace(/\.[^.]+$/, '').replace(/[\s_\-()]*\d{1,3}\)?$/, '').replace(/[\s_\-]+$/, '').trim().toLowerCase();
const money = (v) => { const n = Number(String(v ?? '').replace(/[,\s₹]|rs\.?/gi, '')); return Number.isFinite(n) ? n : NaN; };
// colours + setOf: a product read from folders, several colours each with its own photos (setOf: photo -> colour).
const blankRow = (over = {}) => ({ id: nextId(), photos: [], colours: [], setOf: new Map(), name: '', type: '', fabric: '', colour: '', sizes: '', price: '', stock: '', occasion: '', category: 'WOMEN', ticked: true, ...over });

/** The first bytes of a JPEG, PNG or WebP: quick enough for hundreds of photos, and catches empty or fake files. */
async function looksLikePhoto(f) {
  if (!f || f.size < 64) return false;
  try {
    const b = new Uint8Array(await f.slice(0, 12).arrayBuffer());
    const jpeg = b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
    const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47;
    const webp = b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
    return jpeg || png || webp;
  } catch { return false; }
}

/*
 * Folders (2 Dec 2026, owner: "if per product a folder, and in that folder the variants"). The way shop owners
 * already sort photos:
 *   New stock/                       <- the folder that holds everything: left out
 *     Kanchi Silk Saree - 12500/     <- a product: its name (and a price at the end, if written)
 *       Red/  1.jpg 2.jpg            <- a colour: its own photos
 *       Green/ 1.jpg
 *     Cotton Kurti/  a.jpg b.jpg     <- photos straight in: a product with no colours
 * One product folder with colour folders inside, dropped alone, is that one product. A plain folder of loose photos
 * (a phone's camera folder) is NOT one product: it is grouped by name and time as before -- and only when that comes
 * out as a single product does it take the folder's name. Hidden and __MACOSX folders are junk.
 */
const COLOUR_WORDS = ['red', 'maroon', 'wine', 'burgundy', 'pink', 'rani', 'magenta', 'peach', 'coral', 'orange', 'rust', 'mustard', 'yellow', 'gold', 'golden',
  'cream', 'beige', 'ivory', 'off white', 'white', 'silver', 'grey', 'gray', 'black', 'brown', 'coffee', 'tan', 'green', 'olive', 'mint', 'lime', 'parrot',
  'bottle green', 'emerald', 'teal', 'turquoise', 'sea green', 'blue', 'navy', 'sky', 'royal blue', 'ink blue', 'purple', 'violet', 'lavender', 'lilac',
  'mauve', 'onion', 'copper', 'bronze', 'multi', 'multicolour', 'multicolor'];
/** "Red", "Rani Pink", "light green", "navy blue" -- a colour word, maybe with a shade word before it. */
const isColourWord = (n) => {
  const s = String(n).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!s || s.length > 30) return false;
  const words = s.replace(/^(light|dark|deep|pale|bright|baby|rani|dusty|mid|pastel)\s+/, '');
  return COLOUR_WORDS.includes(s) || COLOUR_WORDS.includes(words) || COLOUR_WORDS.some(c => words.endsWith(' ' + c) && words.split(' ').length <= 3);
};
const dirsOf = (f) => String(f.relPath || f.webkitRelativePath || '').replace(/\\/g, '/').split('/').filter(Boolean).slice(0, -1);
const junkDir = (d) => /^\./.test(d) || /^__MACOSX$/i.test(d);
const cleanName = (s) => String(s).replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
/** "Kanchi Silk Saree - 12500", "Kurti ₹1,299" -> name + price. A bare small number ("Saree 2") is part of the name. */
export function nameAndPrice(folder) {
  const s = cleanName(folder);
  const m = s.match(/^(.*?\S)[\s\-–,|@:]*(₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:\/-|rs)?$/i);
  if (m) {
    const n = money(m[3]);
    if (Number.isFinite(n) && (m[2] || n >= 50) && !/\d$/.test(m[1])) return { name: m[1].replace(/[\s\-–,|@:]+$/, ''), price: String(n) };
  }
  return { name: s, price: '' };
}

/** Photos into products: by folders where there are folders; by name, or by time for camera names, where not. */
export function groupPhotos(files, colourNames = []) {
  const items = files.map(f => ({ f, dirs: dirsOf(f) })).filter(x => !x.dirs.some(junkDir));
  if (!items.some(x => x.dirs.length)) return groupLoose(items.map(x => x.f));
  // The folder(s) that hold everything are left out.
  let common = items[0].dirs.slice();
  for (const x of items) { let i = 0; while (i < common.length && i < x.dirs.length && common[i].toLowerCase() === x.dirs[i].toLowerCase()) i++; common = common.slice(0, i); }
  let rest = items.map(x => ({ f: x.f, dirs: x.dirs.slice(common.length) }));
  // A colour folder: one of the shop's colours, or a colour word anyone would recognise (the shop's list may not have
  // loaded yet, or not have "Rani pink"). Only its NAME is checked; the shop's spelling wins when it has one.
  const canon = (n) => colourNames.find(c => c.toLowerCase() === cleanName(n).toLowerCase())
    ?? (isColourWord(n) ? titleCase(cleanName(n)) : undefined);
  const level1 = [...new Set(rest.filter(x => x.dirs.length).map(x => x.dirs[0]))];
  // One product folder dropped alone, its colours inside: the last holding folder IS the product.
  if (common.length && level1.length && level1.every(d => canon(d))) rest = rest.map(x => ({ f: x.f, dirs: [common[common.length - 1], ...x.dirs] }));
  // A plain folder of loose photos: grouped as loose photos; one group only -> it takes the folder's name.
  if (!rest.some(x => x.dirs.length)) {
    const g = groupLoose(rest.map(x => x.f));
    if (g.length === 1 && common.length) { const np = nameAndPrice(common[common.length - 1]); g[0].guess = np.name; g[0].price = np.price; }
    return g;
  }
  const loose = [], products = new Map();
  for (const x of rest) {
    if (!x.dirs.length) { loose.push(x.f); continue; }
    const key = cleanName(x.dirs[0]).toLowerCase();
    if (!products.has(key)) products.set(key, { folder: x.dirs[0], files: [], setOf: new Map(), colours: [] });
    const g = products.get(key);
    g.files.push(x.f);
    if (x.dirs[1]) {
      const c = canon(x.dirs[1]) ?? titleCase(cleanName(x.dirs[1]));
      g.setOf.set(x.f, c);
      if (!g.colours.includes(c)) g.colours.push(c);
    }
  }
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
  const out = [...products.values()]
    .sort((a, b) => a.folder.localeCompare(b.folder, undefined, { numeric: true }))
    .map(g => { const np = nameAndPrice(g.folder); return { guess: np.name, price: np.price, files: g.files.sort(byName), colours: g.colours, setOf: g.setOf }; });
  return [...out, ...groupLoose(loose)];
}

/** Loose photos: by name where the names say, by time where they are camera names. */
function groupLoose(files) {
  const named = [], camera = [];
  for (const f of files) (CAMERA.test(f.name) ? camera : named).push(f);
  const groups = [];
  // By name: "kanchi-red-1.jpg" and "kanchi-red-2.jpg" are one product.
  const byStem = new Map();
  for (const f of [...named].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
    const k = stemOf(f.name) || f.name.toLowerCase();
    if (!byStem.has(k)) byStem.set(k, []);
    byStem.get(k).push(f);
  }
  for (const [k, fs] of byStem) groups.push({ guess: titleCase(k), files: fs });
  // By time: a gap of over a minute starts the next piece. Copies with no real times (all within 2 seconds) are
  // one product each -- better than one product of everything; moving a photo fixes either.
  const cam = [...camera].sort((a, b) => (a.lastModified - b.lastModified) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  const spread = cam.length ? cam[cam.length - 1].lastModified - cam[0].lastModified : 0;
  let cur = null;
  cam.forEach((f, i) => {
    const gap = i ? f.lastModified - cam[i - 1].lastModified : Infinity;
    if (!cur || spread < 2000 || gap > 60000) { cur = { guess: '', files: [] }; groups.push(cur); }
    cur.files.push(f);
  });
  return groups;
}

/** Text pasted into the table: Excel (tabs) or WhatsApp lines ("Kanchi silk saree, ₹12,500"). */
export function readPasted(text) {
  const lines = String(text).replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.some(l => l.includes('\t'))) return { grid: lines.map(l => l.split('\t').map(c => c.trim())) };
  return {
    items: lines.map(l => {
      const m = l.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:\/-|rs|rupees)?\s*$/i);
      const price = m ? money(m[1]) : NaN;
      const name = (m ? l.slice(0, m.index) : l).replace(/[\s,:;\-–|@]+$/, '').replace(/^[\s\-•*\d.)]+(?=\D)/, '').trim();
      return { name, price: Number.isFinite(price) && price > 0 ? String(price) : '' };
    }).filter(x => x.name || x.price)
  };
}

const COLS = ['name', 'type', 'fabric', 'colour', 'sizes', 'price', 'stock'];

export default function AddMany() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { colors, materials, occasions, dressByCategory } = useCatalogData();
  const { can } = usePermission();
  const canViews = can('tryon:generate');
  const [step, setStep] = useState(1);
  const [rows, setRows] = useState([]);
  const [same, setSame] = useState({ category: '', type: '', fabric: '', occasion: '', sizes: '' });
  const [reading, setReading] = useState(false);
  const [refused, setRefused] = useState([]);   // [{ name, why }]
  const [moving, setMoving] = useState(null);   // { from, idx }
  const [dragging, setDragging] = useState(null);
  const [checking, setChecking] = useState(false);
  const [plan, setPlan] = useState(null);       // { summary, errors, warnings, rowsOut, rowOf }
  const [skip, setSkip] = useState(() => new Set()); // product row ids left out (look like one you have)
  const [publishNow, setPublishNow] = useState(false);
  const [adding, setAdding] = useState(false);
  const [photosFor, setPhotosFor] = useState(null);  // { links, files } once the products are made
  const [added, setAdded] = useState(null);
  const folderRef = useRef(null), photosRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);

  // Leaving with typed rows that are not added yet asks first.
  // Also while the photos are still going up after Add: leaving then would lose them.
  const dirty = (rows.length > 0 && !added) || !!photosFor;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Thumbnails, one URL per photo, released when the photos change.
  const allPhotos = useMemo(() => rows.flatMap(r => r.photos), [rows]);
  const urls = useMemo(() => new Map(allPhotos.map(f => [f, URL.createObjectURL(f)])), [allPhotos]);
  useEffect(() => () => urls.forEach(u => URL.revokeObjectURL(u)), [urls]);

  const types = (cat) => dressByCategory[cat || 'WOMEN'] ?? [];
  const colourNames = colors.map(c => c.name);
  // "silk-green-1.jpg" -> Green: a colour the shop has, as a whole word of the photo's name.
  const colourFrom = (guess) => (guess ? colourNames.find(c => new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(guess)) : '') || '';
  // Photos dropped before the colour list loaded: guessed again once it is here, only where nobody chose a colour.
  useEffect(() => {
    if (!colourNames.length) return;
    setRows(rs => rs.some(r => r.guess && !r.colour && !r.colourChosen && colourFrom(r.guess))
      ? rs.map(r => (r.guess && !r.colour && !r.colourChosen ? { ...r, colour: colourFrom(r.guess) } : r)) : rs);
  }, [colourNames.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------- 1. photos ---------------- */
  const takePhotos = async (list) => {
    const got = [...(list || [])];
    if (!got.length) return;
    setReading(true);
    const ok = [], no = [];
    for (const f of got) {
      if (/^\./.test(f.name) || /thumbs\.db$/i.test(f.name)) continue;
      if (f.size > MAX_BYTES) { no.push({ name: f.name, why: `${(f.size / 1048576).toFixed(0)} MB is far bigger than a photo. Save it as a JPEG and add it again.` }); continue; }
      if (isHeic(f)) {
        try { const j = await asJpegIfHeic(f); const jf = new File([j], j.name, { type: j.type, lastModified: f.lastModified }); try { Object.defineProperty(jf, 'relPath', { value: f.relPath || f.webkitRelativePath || '' }); } catch { /* no folders */ } ok.push(jf); }
        catch (e) { no.push({ name: f.name, why: 'An iPhone HEIC photo this browser cannot open. Save it as a JPEG (on the iPhone: Settings > Camera > Formats > Most Compatible).' }); }
        continue;
      }
      if (!PHOTO.test(f.name) && !/^image\/(jpeg|png|webp)$/.test(f.type)) { no.push({ name: f.name, why: 'Not a JPG, PNG or WebP photo.' }); continue; }
      // Checked now, not at upload: an empty or fake ".jpg" would otherwise show in the preview as a photo.
      if (!(await looksLikePhoto(f))) { no.push({ name: f.name, why: 'Empty, damaged or not really a photo. Open it to check, then add it again.' }); continue; }
      ok.push(f);
    }
    // The same photo dropped twice (the folder again, or a photo already in a group) is kept once.
    const seen = new Set(allPhotos.map(f => `${f.name}|${f.size}|${f.lastModified}`));
    const twice = [];
    for (let i = ok.length - 1; i >= 0; i--) {
      const k = `${ok[i].name}|${ok[i].size}|${ok[i].lastModified}`;
      if (seen.has(k)) { twice.push(ok[i].name); ok.splice(i, 1); } else seen.add(k);
    }
    if (twice.length) no.push({ name: twice.length === 1 ? twice[0] : `${twice.length} photos`, why: 'Already added, so not added twice.' });
    const room = MAX_PHOTOS - allPhotos.length;
    if (ok.length > room) { no.push({ name: `${ok.length - room} more`, why: `Up to ${MAX_PHOTOS} photos at a time.` }); ok.length = Math.max(0, room); }
    const groups = groupPhotos(ok, colourNames);
    // The guess is kept on the row, so it can be made again if the colour list arrives after the photos.
    setRows(rs => [...rs, ...groups.map(g => blankRow({ photos: g.files, name: g.guess, guess: g.guess, price: g.price || '', colours: g.colours || [], setOf: g.setOf || new Map(), colour: g.colours?.length ? '' : colourFrom(g.guess) }))].slice(0, MAX_ROWS));
    setRefused(r => [...r, ...no]);
    setReading(false);
  };

  const movePhoto = (fromId, idx, toId) => {
    setRows(rs => {
      const from = rs.find(r => r.id === fromId); const f = from?.photos[idx];
      if (!f) return rs;
      // Out of its colour too; in the new product it is a photo of the whole piece.
      const without = (r) => { const m = new Map(r.setOf); m.delete(f); return { ...r, photos: r.photos.filter((_, i) => i !== idx), setOf: m }; };
      let next = rs.map(r => r.id === fromId ? without(r) : r);
      if (toId === 'new') next = [...next, blankRow({ photos: [f] })];
      else next = next.map(r => r.id === toId ? { ...r, photos: [...r.photos, f] } : r);
      // A product left with no photos and nothing typed goes away.
      return next.filter(r => r.photos.length || r.name || r.price);
    });
    setMoving(null);
  };
  const removePhoto = (rowId, idx) => setRows(rs => rs.map(r => {
    if (r.id !== rowId) return r;
    const m = new Map(r.setOf); m.delete(r.photos[idx]);
    return { ...r, photos: r.photos.filter((_, i) => i !== idx), setOf: m };
  }).filter(r => r.photos.length || r.name || r.price));

  /* ---------------- 2. table ---------------- */
  const set = (id, key, value) => setRows(rs => rs.map(r => r.id === id ? { ...r, [key]: value } : r));
  const copyDown = (id, key) => setRows(rs => { const i = rs.findIndex(r => r.id === id); const v = rs[i][key]; return rs.map((r, k) => k > i ? { ...r, [key]: v, ...(key === 'category' ? { type: '' } : {}), ...(key === 'colour' ? { colourChosen: true } : {}) } : r); });
  const ticked = rows.filter(r => r.ticked);
  const applySame = () => {
    const pick = Object.fromEntries(Object.entries(same).filter(([, v]) => v));
    if (!Object.keys(pick).length) { toast.error('Choose something under "Same for all" first.'); return; }
    setRows(rs => rs.map(r => r.ticked ? { ...r, ...pick } : r));
    toast.success(`Filled ${ticked.length} ${ticked.length === 1 ? 'row' : 'rows'}.`);
  };
  const onPaste = (e, id, key) => {
    const text = e.clipboardData?.getData('text') ?? '';
    if (!/[\n\t]/.test(text.trim())) return;   // one value: an ordinary paste
    e.preventDefault();
    const p = readPasted(text);
    const lines = (p.grid || p.items).length;
    const start = rows.findIndex(r => r.id === id);
    const fits = Math.max(0, MAX_ROWS - start);
    if (lines > fits) toast.error(`Only ${fits} of the ${lines} lines fit: up to ${MAX_ROWS} products at a time. Add these, then paste the rest.`, { duration: 8000 });
    setRows(rs => {
      const out = [...rs]; let i = out.findIndex(r => r.id === id);
      const ensure = (k) => { while (out.length <= k && out.length < MAX_ROWS) out.push(blankRow()); return k < out.length; };
      if (p.grid) {
        const start = COLS.indexOf(key);
        p.grid.forEach((cells, n) => { if (!ensure(i + n)) return; const r = { ...out[i + n] }; cells.forEach((c, j) => { const col = COLS[start + j]; if (col && c) r[col] = c; }); out[i + n] = r; });
      } else {
        p.items.forEach((it, n) => { if (!ensure(i + n)) return; out[i + n] = { ...out[i + n], ...(it.name ? { name: it.name } : {}), ...(it.price ? { price: it.price } : {}) }; });
      }
      return out;
    });
    if (lines <= fits) toast.success('Pasted into the table.');
  };

  const problemsOf = (r) => {
    const p = [];
    if (!r.name.trim()) p.push('a name');
    else if (r.name.trim().length > 200) p.push(`a shorter name (${r.name.trim().length} letters, up to 200)`);
    const n = money(r.price); if (!(n > 0)) p.push('a price');
    if (r.stock !== '' && !(Number.isInteger(Number(r.stock)) && Number(r.stock) >= 0)) p.push('stock as a whole number');
    return p;
  };
  const withProblems = rows.filter(r => problemsOf(r).length);

  /* ---------------- 3. add ---------------- */
  // Every photo gets a name no other photo has (two folders can both hold IMG_0001.jpg).
  const buildImport = (keep) => {
    const used = new Set(); const files = new Map(); const out = []; const rowOf = new Map();
    let n = 2;
    for (const r of keep) {
      const names = r.photos.map(f => {
        const ext = (f.name.match(/\.(jpe?g|png|webp)$/i)?.[0] || (f.type === 'image/png' ? '.png' : f.type === 'image/webp' ? '.webp' : '.jpg')).toLowerCase();
        let base = f.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|,;]+/g, '-').slice(0, 150) || 'photo';
        let name = base + ext, k = 2;
        while (used.has(name.toLowerCase())) name = `${base}-${k++}${ext}`;
        used.add(name.toLowerCase()); files.set(name.toLowerCase(), f);
        return name;
      });
      const nameOf = new Map(r.photos.map((f, i) => [f, names[i]]));
      const sizes = r.sizes.split(/[,;/]+/).map(s => s.trim()).filter(Boolean);
      const list = sizes.length ? sizes : ['Free Size'];
      // Colours from folders: each colour its own photos (+ photos straight in the product folder, shared by all).
      // Otherwise the row's one colour (or none) with all its photos. Up to PER_COLOUR photos each (the import's limit).
      const sets = r.colours?.length
        ? r.colours.map(c => ({ colour: c, photos: [...r.photos.filter(f => r.setOf.get(f) === c), ...r.photos.filter(f => !r.setOf.has(f))] }))
        : [{ colour: r.colour || '', photos: r.photos }];
      for (const set of sets) {
        const photoNames = set.photos.slice(0, PER_COLOUR).map(f => nameOf.get(f));
        list.forEach((size, i) => {
          rowOf.set(n, r.id);
          out.push({
            rowNumber: n++, productKey: `am-${r.id}`, title: r.name.trim(), category: r.category || 'WOMEN',
            ...(r.type ? { dressType: r.type } : {}), ...(r.fabric ? { fabric: r.fabric } : {}), ...(r.occasion ? { occasion: r.occasion } : {}),
            basePrice: money(r.price), size, ...(set.colour ? { color: set.colour } : {}),
            ...(r.stock !== '' ? { quantity: Number(r.stock) } : {}),
            ...(i === 0 && photoNames.length ? { photos: photoNames } : {})
          });
        });
      }
    }
    return { out, files, rowOf };
  };

  const [tried, setTried] = useState(false);
  const check = async () => {
    setTried(true);
    if (!rows.length) { toast.error('Add a product first.'); return; }
    if (withProblems.length) { toast.error(`${withProblems.length} ${withProblems.length === 1 ? 'row needs' : 'rows need'} more: see the red rows.`); return; }
    setChecking(true);
    try {
      const { out, rowOf } = buildImport(rows);
      const res = await api.post('/products/import/validate', { rows: out });
      const d = res.data;
      const dupes = new Set((d.warnings || []).filter(w => /already have a product called/i.test(w.message)).map(w => rowOf.get(w.rowNumber)).filter(Boolean));
      setSkip(dupes);
      setPlan({ ...d, rowOf });
      setStep(3);
    } catch (e) {
      toast.error(e?.message || 'Your products could not be checked just now. Try again.');
    } finally { setChecking(false); }
  };

  // One add at a time: a quick second press (before the button greys out) must not make every product twice.
  const addingNow = useRef(false);
  const add = async () => {
    if (addingNow.current || added) return;
    const keep = rows.filter(r => !skip.has(r.id));
    if (!keep.length) { toast.error('Every product is left out. Choose "Add anyway" on one, or go back.'); return; }
    addingNow.current = true;
    setAdding(true);
    try {
      const { out, files } = buildImport(keep);
      // Checked again with only the products being added: the server imports exactly what it was shown.
      const v = await api.post('/products/import/validate', { rows: out });
      if (v.data?.errors?.length) { setPlan(p => ({ ...p, errors: v.data.errors })); toast.error('Something needs fixing first.'); return; }
      const res = await api.post('/products/import/apply', { rows: out, fingerprint: v.data.fingerprint });
      const d = res.data;
      invalidateDerivedViews(queryClient);
      setAdded({ products: d.createdProducts, productIds: d.productIds || [] });
      toast.success(`${d.createdProducts} ${d.createdProducts === 1 ? 'product' : 'products'} added${publishNow ? '' : ' as drafts'}.`);
      if (d.photoLinks?.length) setPhotosFor({ links: d.photoLinks, files });
      else if (publishNow && d.productIds?.length) toast('Products with no photo stay as drafts: a customer needs a photo to buy.', { duration: 7000 });
    } catch (e) {
      toast.error(e?.message || 'The products could not be added just now. Try again.');
    } finally { setAdding(false); addingNow.current = false; }
  };

  // "Change" on a preview card: back to that row of the table, its name box ready.
  const editRow = (id) => {
    setStep(2);
    setTimeout(() => { const el = document.querySelector(`[data-row="${id}"]`); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.querySelector('input:not([type="checkbox"])')?.focus({ preventScroll: true }); }, 60);
  };

  /* ---------------- screens ---------------- */
  // The import speaks of sheet rows and SKUs; here it is a product's sizes and colours.
  const say = (msg) => {
    const twice = /already has a "(.+?)" row in this file/.exec(msg);
    if (twice) return `${twice[1].replace(/\s*\/\s*/g, ', ')} is typed twice in Sizes. Type each size once.`;
    return msg.replace(/ProductKey/g, 'name').replace(/this file/g, 'this table');
  };
  const errorsByRow = useMemo(() => {
    const m = new Map();
    for (const e of plan?.errors || []) { const id = plan.rowOf.get(e.rowNumber); if (id) m.set(id, [...new Set([...(m.get(id) || []), say(e.message)])]); }
    return m;
  }, [plan]); // eslint-disable-line react-hooks/exhaustive-deps

  const head = (
    <div className="am-head">
      <button type="button" className="btn-icon" aria-label="Back to Products" onClick={() => navigate('/products')}><ArrowLeft size={18} /></button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="page-title-row"><h1 className="am-title">Add many products</h1>
          <HowItWorks title="Add many products" id="add-many" summary="Photos first, then a quick table, then add them all at once." guide="/help/products/import-products#add-many-products-from-photos">
            <HowItWorks.H>1. Drop the photos</HowItWorks.H>
            <HowItWorks.P>Photograph each piece, then drop all the photos here, or choose them from your phone. Photos named alike (<b>kanchi-red-1.jpg</b>, <b>kanchi-red-2.jpg</b>) become one product. Camera photos (<b>IMG_2041.jpg</b>…) are grouped by the time you took them: a gap of over a minute starts the next piece.</HowItWorks.P>
            <HowItWorks.H>Best: a folder for each product</HowItWorks.H>
            <HowItWorks.P>Make one folder for each product, named the way customers should see it. Inside it, make one folder for each colour, with that colour's photos. Then drop the folder that holds them all, or press <b>Choose a folder</b>.</HowItWorks.P>
            <pre className="am-tree" aria-label="An example of folders">{`New stock/
  Kanchi Silk Saree - 12500/
    Red/     1.jpg  2.jpg
    Green/   1.jpg
  Cotton Kurti/
    front.jpg  back.jpg`}</pre>
            <HowItWorks.Row k="Product folder" v="One product, named from the folder" />
            <HowItWorks.Row k="- 12500 at the end" v="Fills the price" />
            <HowItWorks.Row k="Colour folder" v="One colour, with its own photos" />
            <HowItWorks.Row k="Photos straight in" v="The product has no colours (or they go on every colour)" />
            <HowItWorks.Row k="Up to 10 photos" v="For each colour. Add more on the product later" last />
            <HowItWorks.P>Wrong group? Drag a photo onto another product, or tap <b>Move</b> on it.</HowItWorks.P>
            <HowItWorks.H>2. Fill the table</HowItWorks.H>
            <HowItWorks.Row k="Same for all" v="Fills every ticked row at once" />
            <HowItWorks.Row k="↓ in a box" v="Copies that value to every row below" />
            <HowItWorks.Row k="Paste" v="Rows from Excel, or lines like “Kanchi silk saree, ₹12,500” from WhatsApp" />
            <HowItWorks.Row k="Sizes" v="Empty is Free Size. Type S, M, L for three sizes" />
            <HowItWorks.Row k="Stock" v="Pieces you have of each size" last />
            <HowItWorks.H>3. Add them</HowItWorks.H>
            <HowItWorks.P>ScaleEzy checks first. One that looks like a product you already have is left out unless you choose <b>Add anyway</b>. Then the products are made, their photos go up, and for sarees, lehengas, anarkalis, shararas and kurtis the three catalog views start by themselves. Words for Google are made from each product's details.</HowItWorks.P>
          </HowItWorks>
        </div>
        <p className="am-sub">Photos first, then a quick table, then add them all at once.</p>
      </div>
    </div>
  );

  const stepper = (
    <ol className="am-steps" aria-label="Steps">
      {['Drop photos', 'Fill the table', 'Add them'].map((t, i) => (
        <li key={t} aria-current={step === i + 1 ? 'step' : undefined} className={step === i + 1 ? 'on' : step > i + 1 ? 'done' : ''}>
          <button type="button" disabled={added || (i + 1 > step && !(i === 1 && rows.length))} onClick={() => setStep(i + 1)}>{i + 1} · {t}</button>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="am-page">
      {head}
      {stepper}

      {step === 1 && (
        <section>
          <div
            className={`am-drop${dragOver ? ' over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={async (e) => { e.preventDefault(); setDragOver(false); takePhotos(await filesFromDrop(e.dataTransfer)); }}
          >
            {reading ? <Loader2 size={28} className="animate-spin" /> : <Images size={28} />}
            <div className="am-drop-t">Drop a folder or photos here</div>
            <div className="am-drop-s">JPG, PNG or WebP, any size (big ones are made smaller) · iPhone photos are turned into JPEG where your browser can</div>
            <div className="am-drop-tip">Best: one folder for each product, a folder for each colour inside it. The folder names become the names and colours.</div>
            <div className="pim-choose">
              <button type="button" className="btn-secondary" onClick={() => folderRef.current?.click()}><FolderOpen size={14} /> Choose a folder</button>
              <button type="button" className="btn-secondary" onClick={() => photosRef.current?.click()}><Images size={14} /> Choose photos</button>
            </div>
            <input ref={folderRef} type="file" multiple webkitdirectory="" directory="" hidden onChange={(e) => { takePhotos([...(e.target.files || [])]); e.target.value = ''; }} />
            <input ref={photosRef} type="file" multiple accept="image/jpeg,image/png,image/webp,.heic,.heif" hidden onChange={(e) => { takePhotos([...(e.target.files || [])]); e.target.value = ''; }} />
          </div>

          {refused.length > 0 && (
            <div className="am-note warn" role="alert">
              <AlertTriangle size={15} />
              <span>
                <b>{refused.length === 1 ? 'One file was left out' : `${refused.length} files were left out`}</b>
                <ul className="am-list">
                  {refused.slice(0, 6).map((r, i) => <li key={i}><b>{r.name}</b>: {r.why}</li>)}
                  {refused.length > 6 && <li>and {refused.length - 6} more</li>}
                </ul>
              </span>
              <button type="button" className="am-x" aria-label="Close" onClick={() => setRefused([])}><X size={14} /></button>
            </div>
          )}

          {rows.length > 0 && (
            <>
              <p className="am-count"><b>{allPhotos.length} {allPhotos.length === 1 ? 'photo' : 'photos'}</b> · grouped into <b>{rows.length} {rows.length === 1 ? 'product' : 'products'}</b>. Wrong group? Drag a photo onto another product, or tap <b>Move</b>.</p>
              <div className="am-groups">
                {rows.map((r, gi) => (
                  <div key={r.id} className={`am-group${dragging && dragging.from !== r.id ? ' target' : ''}`}
                    onDragOver={(e) => { if (dragging) e.preventDefault(); }}
                    onDrop={(e) => { e.preventDefault(); if (dragging && dragging.from !== r.id) movePhoto(dragging.from, dragging.idx, r.id); setDragging(null); }}>
                    <div className="am-group-h"><b>{r.name || `Product ${gi + 1}`}{r.price ? ` · ₹${money(r.price).toLocaleString('en-IN')}` : ''}</b><span>{r.colours?.length ? `${r.colours.join(', ')} · ` : ''}{r.photos.length} {r.photos.length === 1 ? 'photo' : 'photos'}</span></div>
                    <div className="am-thumbs">
                      {r.photos.map((f, i) => (
                        <figure key={i} className="am-thumb" draggable onDragStart={() => setDragging({ from: r.id, idx: i })} onDragEnd={() => setDragging(null)}>
                          <img src={urls.get(f)} alt={f.name} loading="lazy" />
                          {r.setOf?.get(f) && <span className="am-thumb-colour">{r.setOf.get(f)}</span>}
                          <figcaption>
                            <button type="button" onClick={() => setMoving(moving?.from === r.id && moving?.idx === i ? null : { from: r.id, idx: i })}><MoveRight size={12} /> Move</button>
                            <button type="button" aria-label={`Remove ${f.name}`} onClick={() => removePhoto(r.id, i)}><X size={12} /></button>
                          </figcaption>
                          {moving?.from === r.id && moving?.idx === i && (
                            <div className="am-move" role="menu">
                              {rows.filter(x => x.id !== r.id).map((x) => <button type="button" role="menuitem" key={x.id} onClick={() => movePhoto(r.id, i, x.id)}>{x.name || `Product ${rows.indexOf(x) + 1}`}</button>)}
                              <button type="button" role="menuitem" onClick={() => movePhoto(r.id, i, 'new')}><Plus size={12} /> A new product</button>
                            </div>
                          )}
                        </figure>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="am-foot">
            {rows.length === 0
              ? <button type="button" className="btn-secondary" onClick={() => { setRows([blankRow(), blankRow(), blankRow()]); setStep(2); }}>No photos yet: just type them</button>
              : <button type="button" className="btn-primary" onClick={() => setStep(2)}>Next: fill the table</button>}
          </div>
        </section>
      )}

      {step === 2 && (
        <section>
          <div className="am-same">
            <div className="am-same-h"><b>Same for all</b> <span>{ticked.length} ticked</span></div>
            <div className="am-same-f">
              <Select value={same.category} onChange={(e) => setSame(s => ({ ...s, category: e.target.value, type: '' }))} aria-label="Same for all: category">
                <option value="">Category</option>{CATEGORIES.map(c => <option key={c} value={c}>{c[0] + c.slice(1).toLowerCase()}</option>)}
              </Select>
              <Select value={same.type} onChange={(e) => setSame(s => ({ ...s, type: e.target.value }))} aria-label="Same for all: type">
                <option value="">Type</option>{types(same.category).map(t => <option key={t} value={t}>{t}</option>)}
              </Select>
              {materials.length > 0
                ? <Select value={same.fabric} onChange={(e) => setSame(s => ({ ...s, fabric: e.target.value }))} aria-label="Same for all: fabric"><option value="">Fabric</option>{materials.map(t => <option key={t} value={t}>{t}</option>)}</Select>
                : <input className="input-field" placeholder="Fabric" value={same.fabric} onChange={(e) => setSame(s => ({ ...s, fabric: e.target.value }))} aria-label="Same for all: fabric" />}
              {occasions.length > 0 && <Select value={same.occasion} onChange={(e) => setSame(s => ({ ...s, occasion: e.target.value }))} aria-label="Same for all: occasion"><option value="">Occasion</option>{occasions.map(t => <option key={t} value={t}>{t}</option>)}</Select>}
              <input className="input-field" placeholder="Sizes (Free Size, or S, M, L)" value={same.sizes} onChange={(e) => setSame(s => ({ ...s, sizes: e.target.value }))} aria-label="Same for all: sizes" list={undefined} />
              <button type="button" className="btn-primary" onClick={applySame} disabled={!ticked.length}>Fill {ticked.length} {ticked.length === 1 ? 'row' : 'rows'}</button>
            </div>
          </div>

          <div className="am-table" role="table" aria-label="Products to add">
            <div className="am-tr am-th" role="row">
              <span role="columnheader"><input type="checkbox" aria-label="Tick all" checked={rows.length > 0 && ticked.length === rows.length} onChange={(e) => setRows(rs => rs.map(r => ({ ...r, ticked: e.target.checked })))} /></span>
              <span role="columnheader">Photos</span><span role="columnheader">Name</span><span role="columnheader">Type</span><span role="columnheader">Fabric</span>
              <span role="columnheader">Colour</span><span role="columnheader">Sizes</span><span role="columnheader">Price ₹</span><span role="columnheader">Stock</span><span />
            </div>
            {rows.map((r) => {
              // Red only after "check" was pressed: a name taken from the photo is not a mistake to shout about.
              const p = problemsOf(r); const bad = p.length > 0 && tried;
              const cell = (key, input, label) => (
                // A div, not a label: a label hands every click on it to its first button -- the copy-down arrow.
                <div className="am-td" data-label={label}>
                  {input}
                  {rows[rows.length - 1].id !== r.id && <button type="button" className="am-down" title="Copy to the rows below" aria-label={`Copy ${label} to the rows below`} onClick={() => copyDown(r.id, key)}><ArrowDown size={12} /></button>}
                </div>
              );
              const text = (key, label, extra = {}) => cell(key, <input className="input-field" value={r[key]} aria-label={label} onChange={(e) => set(r.id, key, e.target.value)} onPaste={(e) => onPaste(e, r.id, key)} {...extra} />, label);
              return (
                <div key={r.id} data-row={r.id} className={`am-tr${bad ? ' bad' : ''}${skip.has(r.id) ? ' skipped' : ''}`} role="row">
                  <span className="am-td am-tick"><input type="checkbox" aria-label={`Tick ${r.name || 'this row'}`} checked={r.ticked} onChange={(e) => set(r.id, 'ticked', e.target.checked)} /></span>
                  <span className="am-td am-ph">{r.photos[0] ? <img src={urls.get(r.photos[0])} alt="" /> : <span className="am-noph">No photo</span>}{r.photos.length > 1 && <i>+{r.photos.length - 1}</i>}</span>
                  {text('name', 'Name', { placeholder: 'Kanchi silk saree' })}
                  {cell('type', <Select value={r.type} onChange={(e) => set(r.id, 'type', e.target.value)} aria-label="Type"><option value="">—</option>{types(r.category).map(t => <option key={t} value={t}>{t}</option>)}</Select>, 'Type')}
                  {materials.length > 0
                    ? cell('fabric', <Select value={r.fabric} onChange={(e) => set(r.id, 'fabric', e.target.value)} aria-label="Fabric"><option value="">—</option>{materials.map(t => <option key={t} value={t}>{t}</option>)}</Select>, 'Fabric')
                    : text('fabric', 'Fabric')}
                  {r.colours?.length
                    ? <div className="am-td" data-label="Colour"><div className="am-colours" title="From the colour folders">{r.colours.join(', ')}</div></div>
                    : cell('colour', <Select value={r.colour} onChange={(e) => setRows(rs => rs.map(x => x.id === r.id ? { ...x, colour: e.target.value, colourChosen: true } : x))} aria-label="Colour"><option value="">No colour</option>{colourNames.map(t => <option key={t} value={t}>{t}</option>)}</Select>, 'Colour')}
                  {text('sizes', 'Sizes', { placeholder: 'Free Size' })}
                  {text('price', 'Price ₹', { inputMode: 'decimal', placeholder: '0' })}
                  {text('stock', 'Stock', { inputMode: 'numeric', placeholder: '0' })}
                  <span className="am-td am-del"><button type="button" className="btn-icon" aria-label={`Remove ${r.name || 'this row'}`} onClick={() => setRows(rs => rs.filter(x => x.id !== r.id))}><Trash2 size={15} /></button></span>
                  {(bad || errorsByRow.get(r.id)) && <div className="am-why">{bad ? `Needs ${p.join(' and ')}.` : ''} {(errorsByRow.get(r.id) || []).join(' ')}</div>}
                  {r.occasion && <div className="am-meta">{r.category[0] + r.category.slice(1).toLowerCase()} · {r.occasion}</div>}
                </div>
              );
            })}
          </div>
          <p className="am-tip">Paste rows from Excel, or lines like “Kanchi silk saree, ₹12,500” from WhatsApp, straight into a Name box.</p>

          <div className="am-foot">
            <button type="button" className="btn-secondary" onClick={() => setRows(rs => rs.length < MAX_ROWS ? [...rs, blankRow()] : rs)}><Plus size={14} /> Add a row</button>
            <span style={{ flex: 1 }} />
            <button type="button" className="btn-secondary" onClick={() => setStep(1)}>Back</button>
            <button type="button" className="btn-primary" onClick={check} disabled={checking || !rows.length}>{checking ? <Loader2 size={15} className="animate-spin" /> : null} Next: check them</button>
          </div>
        </section>
      )}

      {step === 3 && plan && (
        <section>
          {!added && (() => {
            const keep = rows.filter(r => !skip.has(r.id));
            const photos = keep.reduce((n, r) => n + r.photos.length, 0);
            const dupes = rows.filter(r => (plan.warnings || []).some(w => /already have a product called/i.test(w.message) && plan.rowOf.get(w.rowNumber) === r.id));
            return (
              <>
                <div className="am-stats">
                  <div><span>Ready to add</span><b>{keep.length}</b></div>
                  <div className={dupes.length ? 'warn' : ''}><span>Looks like one you have</span><b>{dupes.length}</b></div>
                  <div><span>Photos</span><b>{photos}</b></div>
                </div>
                {plan.errors?.length > 0 && (
                  <div className="am-note bad" role="alert"><AlertTriangle size={15} /> <span>{plan.errors.length} {plan.errors.length === 1 ? 'thing needs' : 'things need'} fixing first. Go back to the table: the rows are marked in red.</span></div>
                )}

                {/* Every product, as it will be, before anything is saved (2 Dec 2026, owner: "everything should be
                    checked before publish -- preview"). Each card says in words what will happen to it. */}
                <h2 className="am-h2">Check each one</h2>
                <div className="am-cards">
                  {rows.map(r => {
                    const isDupe = dupes.includes(r), skipped = skip.has(r.id);
                    const errs = errorsByRow.get(r.id) || [];
                    // The server's warnings, in this page's words (it speaks of sheets and ProductKeys).
                    const twin = (plan.warnings || []).some(w => plan.rowOf.get(w.rowNumber) === r.id && /is created twice by this file/.test(w.message))
                      || rows.some(x => x.id !== r.id && x.name.trim().toLowerCase() === r.name.trim().toLowerCase() && r.name.trim());
                    const sizes = r.sizes.split(/[,;/]+/).map(s => s.trim()).filter(Boolean);
                    const studio = !!resolveTryOnCategory(r.type);
                    const notes = [];
                    if (skipped) notes.push(['warn', 'Skipped: you already have a product with this name.']);
                    else {
                      for (const e of errs) notes.push(['bad', e]);
                      if (twin) notes.push(['warn', 'Another product here has the same name. They will be two separate products: rename one if they are different.']);
                      if (r.photos.length) notes.push(publishNow ? ['ok', `Goes on sale with ${r.photos.length} ${r.photos.length === 1 ? 'photo' : 'photos'}.`] : ['info', `Saved as a draft with ${r.photos.length} ${r.photos.length === 1 ? 'photo' : 'photos'}.`]);
                      else notes.push(['warn', publishNow ? 'Stays a draft: it has no photo yet.' : 'No photo yet. Add one before you publish it.']);
                      const cols = r.colours?.length ? r.colours : (r.colour ? [r.colour] : []);
                      const own = (c) => r.photos.filter(f => r.setOf?.get(f) === c).length + r.photos.filter(f => !r.setOf?.has(f)).length;
                      const bare = r.colours?.length ? r.colours.filter(c => own(c) === 0) : [];
                      for (const c of bare) notes.push(['warn', `${c} has no photo of its own yet.`]);
                      const many = r.colours?.length ? r.colours.filter(c => own(c) > PER_COLOUR) : (r.photos.length > PER_COLOUR ? [r.colour || 'this product'] : []);
                      for (const c of many) notes.push(['info', `Only the first ${PER_COLOUR} photos of ${c} are added. Add the rest on the product later.`]);
                      const viewed = cols.filter(c => !bare.includes(c));
                      if (studio && viewed.length && r.photos.length && canViews) notes.push(['ok', `The 3 catalog views of the ${viewed.join(' and ')} ${viewed.length === 1 ? 'one' : 'ones'} will be made.`]);
                      else if (studio && r.photos.length && !cols.length) notes.push(['info', 'No colour chosen, so no catalog views.']);
                      if (!r.type) notes.push(['info', 'No type: customers who filter by type will not find it.']);
                      if (r.stock === '' || Number(r.stock) === 0) notes.push(['info', 'No stock yet: it shows as sold out.']);
                    }
                    return (
                      <article key={r.id} className={`am-card${skipped ? ' skipped' : ''}${errs.length ? ' bad' : ''}`}>
                        <div className="am-card-ph">
                          {r.photos[0] ? <img src={urls.get(r.photos[0])} alt={r.name} /> : <span>No photo</span>}
                          {r.photos.length > 1 && (
                            <div className="am-card-strip">{r.photos.slice(1, 4).map((f, i) => <img key={i} src={urls.get(f)} alt="" />)}{r.photos.length > 4 && <i>+{r.photos.length - 4}</i>}</div>
                          )}
                        </div>
                        <div className="am-card-b">
                          <h3>{r.name || 'No name'}</h3>
                          <p className="am-card-price">{money(r.price) > 0 ? `₹${money(r.price).toLocaleString('en-IN')}` : 'No price'}</p>
                          <dl>
                            <dt>Type</dt><dd>{r.type || '—'}{r.fabric ? ` · ${r.fabric}` : ''}</dd>
                            <dt>{r.colours?.length > 1 ? 'Colours' : 'Colour'}</dt><dd>{r.colours?.length ? r.colours.join(', ') : (r.colour || 'No colour')}</dd>
                            <dt>Sizes</dt><dd>{(sizes.length ? sizes : ['Free Size']).join(', ')}{r.stock !== '' ? ` · ${r.stock} each` : ''}</dd>
                            {r.occasion && <><dt>Occasion</dt><dd>{r.occasion}</dd></>}
                          </dl>
                          <ul className="am-card-notes">{notes.map(([k, t], i) => <li key={i} className={k}>{t}</li>)}</ul>
                          {isDupe && (
                            <div className="am-dupe">
                              <span><b>{r.name}</b>{money(r.price) > 0 ? `, ₹${money(r.price).toLocaleString('en-IN')}` : ''} matches a product already in your shop.</span>
                              <span className="am-seg" role="group" aria-label={`${r.name}: skip or add`}>
                                <button type="button" aria-pressed={skipped} onClick={() => setSkip(s => new Set([...s, r.id]))}>Skip it</button>
                                <button type="button" aria-pressed={!skipped} onClick={() => setSkip(s => { const n = new Set(s); n.delete(r.id); return n; })}>Add anyway</button>
                              </span>
                            </div>
                          )}
                          <button type="button" className="am-edit" onClick={() => editRow(r.id)}>Change</button>
                        </div>
                      </article>
                    );
                  })}
                </div>
                <p className="am-tip">Words for Google are made for each one from its details. You can change them on any product later.</p>
                <h2 className="am-h2">When should they go on sale?</h2>
                <div className="am-when" role="radiogroup" aria-label="When to put them on sale">
                  <button type="button" role="radio" aria-checked={!publishNow} onClick={() => setPublishNow(false)}><b>Save as drafts</b><span>Check them, then publish</span></button>
                  <button type="button" role="radio" aria-checked={publishNow} onClick={() => setPublishNow(true)}><b>Publish now</b><span>The ones with a photo go on sale</span></button>
                </div>
                <div className="am-foot">
                  <button type="button" className="btn-secondary" onClick={() => setStep(2)}>Back to the table</button>
                  <span style={{ flex: 1 }} />
                  <button type="button" className="btn-primary" onClick={add} disabled={adding || !keep.length || plan.errors?.length > 0}>
                    {adding ? <Loader2 size={15} className="animate-spin" /> : null} Add {keep.length} {keep.length === 1 ? 'product' : 'products'}
                  </button>
                </div>
              </>
            );
          })()}
          {added && (
            <div className="am-done">
              <CheckCircle2 size={22} color="var(--accent-success)" />
              <div>
                <b>{added.products} {added.products === 1 ? 'product is' : 'products are'} in{publishNow ? '' : ', as drafts'}.</b>
                <p>Their photos are added in the window that opened. The catalog views start by themselves for sarees, lehengas, anarkalis, shararas and kurtis.</p>
                <div className="am-foot" style={{ marginTop: 10 }}>
                  <button type="button" className="btn-secondary" onClick={() => { setRows([]); setPlan(null); setAdded(null); setSkip(new Set()); setRefused([]); setStep(1); }}>Add more</button>
                  <button type="button" className="btn-primary" onClick={() => navigate('/products')}>See them in Products</button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      <BulkPhotosModal
        isOpen={!!photosFor}
        photoLinks={photosFor?.links || []}
        sheetFiles={photosFor?.files || null}
        autoPublish={publishNow}
        onClose={() => setPhotosFor(null)}
        onDone={() => invalidateDerivedViews(queryClient)}
      />
    </div>
  );
}
