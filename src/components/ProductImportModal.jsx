import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateDerivedViews } from '../lib/invalidate';
import { X, Upload, Download, Loader2, AlertTriangle, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { readImportFile, buildTemplateCsv, isPhotoFile, toCsv, rowsToCsv, withoutCategory } from '../utils/importParse';
import { photosOntoRows, localPhotos, matchToProducts, isDriveFolder } from '../utils/importPhotos';
import { filesFromDrop } from './BulkPhotosModal';
import { FolderOpen, Image as ImageIcon, Link2 } from 'lucide-react';
import HowItWorks from './common/HowItWorks';
import { useLocationContext } from '../contexts/LocationContext';
import { todayInIndia } from '../lib/dates.js';

const SHEET = /\.(csv|xlsx|xls|xlsm)$/i;
const PHOTO = /\.(jpe?g|png|webp)$/i;

/**
 * Bringing a whole catalogue in from one file.
 *
 * The shape of this screen is the point: a file is read, and then NOTHING happens until the
 * merchant has seen what it would do and pressed the button. The preview is not a courtesy
 * -- it is the thing that makes re-uploading safe, and the "unchanged" line is how somebody
 * learns that re-uploading is safe.
 */

const Stat = ({ label, products, variants, tone }) => (
  <div style={{ flex: '1 1 120px', minWidth: 0, padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-light)' }}>
    <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: '6px' }}>{label}</div>
    <div style={{ fontSize: '20px', fontWeight: 700, color: tone || 'var(--text-primary)', lineHeight: 1.1 }}>
      {variants}
    </div>
    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
      {variants === 1 ? 'variant' : 'variants'}{products != null ? ` · ${products} ${products === 1 ? 'product' : 'products'}` : ''}
    </div>
  </div>
);

const IssueList = ({ items, tone, icon: Icon, title, limit = 8 }) => {
  if (!items?.length) return null;
  return (
    <div style={{ marginTop: '16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: tone, fontSize: '13px', fontWeight: 600 }}>
        <Icon size={15} /> {title} ({items.length})
      </div>
      <div style={{ maxHeight: '170px', overflowY: 'auto', border: '1px solid var(--border-light)', borderRadius: '8px' }}>
        {items.slice(0, limit).map((it, i) => (
          <div key={i} style={{ padding: '8px 12px', borderBottom: i === Math.min(items.length, limit) - 1 ? 'none' : '1px solid var(--border-light)', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <span style={{ color: tone, fontWeight: 600 }}>
              {it.rowNumber ? `Row ${it.rowNumber}` : 'This file'}
            </span>{' — '}{it.message}
          </div>
        ))}
        {items.length > limit && (
          <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--text-muted)' }}>
            …and {items.length - limit} more. Fix these first; the rest are often the same mistake.
          </div>
        )}
      </div>
    </div>
  );
};

const WHO = [['WOMEN', 'Women'], ['MEN', 'Men'], ['KIDS', 'Kids'], ['UNISEX', 'Everyone']];
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A Google Drive folder of photos: paste its link, and each photo goes on the row (or the product) it is named for. */
function DriveBox({ busy, onRead, hint, link, setLink }) {
  return (
    <form className="pim-drive" onSubmit={(e) => { e.preventDefault(); if (!busy) onRead(link.trim()); }}>
      <label htmlFor="pim-drive-link">Photos in Google Drive</label>
      <div>
        <input id="pim-drive-link" className="input-field" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste the folder link" autoComplete="off" />
        <button type="submit" className="btn-secondary" disabled={busy || !link.trim()}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />} Get the photos</button>
      </div>
      <p>{hint}</p>
    </form>
  );
}

const isHeicName = (n) => /\.(heic|heif)$/i.test(n || '');

export default function ProductImportModal({ isOpen, onClose, onImported, onAddPhotos, onPhotosOnly, onAddMany }) {
  // New stock goes to the row's own store (its Location column), else the store being worked in (18 Dec 2026).
  const { currentLocation } = useLocationContext();
  const queryClient = useQueryClient();
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState(null);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [acceptWarnings, setAcceptWarnings] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  /** What the import did, kept on screen so the next step (photos) can be offered. */
  const [done, setDone] = useState(null);
  const inputRef = useRef(null);
  /*
   * The photos that go with the sheet (2 Dec 2026, owner: "importing products and images should be done together").
   * The sheet's Photos column names them (KS-104-1.jpg); they are dropped in with the sheet, or added with the button,
   * and uploaded onto their product and colour straight after the import. File name (lower case) -> the photo.
   */
  const [photoFiles, setPhotoFiles] = useState(() => new Map());
  const folderRef = useRef(null), photosRef = useRef(null);
  const startFolderRef = useRef(null), startPhotosRef = useRef(null);   // before a sheet: a folder or photos
  // With the other hooks, above `if (!isOpen) return null` -- a hook below it crashed the window on opening.
  const [downloading, setDownloading] = useState(false);
  /** What the sheet said that the person should know: { unread, barcode, barcodeDiffers }. */
  const [about, setAbout] = useState(null);
  const [whoFor, setWhoFor] = useState(0);          // new products that do not say who they are for
  const [notes, setNotes] = useState([]);           // found here, shown with the server's warnings
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveLink, setDriveLink] = useState('');   // kept when a sheet is chosen after it was pasted
  const [placed, setPlaced] = useState(null);       // { used, left: [names], tooMany, from }
  const [driveOnly, setDriveOnly] = useState(null); // Drive photos with no sheet: { links, photos, products, left }

  if (!isOpen) return null;

  const reset = () => { setFile(null); setRows(null); setPlan(null); setAcceptWarnings(false); setDone(null); setPhotoFiles(new Map()); setAbout(null); setWhoFor(0); setNotes([]); setPlaced(null); setDriveOnly(null); };
  /** Asks the server what these rows would do. Every change to the rows (photos found, who they are for) asks again. */
  const checkRows = async (next) => {
    setRows(next); setAcceptWarnings(false);
    const missing = withoutCategory(next);
    setWhoFor(new Set(missing.map(r => r.productKey)).size);
    if (missing.length) { setPlan(null); return; }
    const res = await api.post('/products/import/validate', { rows: next, locationId: currentLocation?.id || undefined });
    setPlan(res.data);
  };
  /** Photos onto the rows they are named for: by the sheet's Photos column, by SKU, or by the folder they are in. */
  const place = async (current, found, from) => {
    const r = photosOntoRows(current, found);
    setPlaced({ used: r.used, left: r.left.map(f => (f.folder ? `${f.folder}/${f.name}` : f.name)), tooMany: r.tooMany, from });
    await checkRows(r.rows);
  };
  const addPhotos = async (list, current = rows) => {
    const found = localPhotos(list.filter(f => PHOTO.test(f.name)));
    if (!found.length) return;
    setPhotoFiles(m => new Map([...m, ...found.map(f => [f.use.toLowerCase(), f.file])]));
    if (!current) return;
    setBusy(true);
    try { await place(current, found, 'here'); } catch (err) { toast.error(err?.message || 'The photos could not be checked. Try again.'); } finally { setBusy(false); }
  };
  const chooseWho = async (who) => {
    setBusy(true);
    const need = new Set(withoutCategory(rows));
    try { await checkRows(rows.map(r => (need.has(r) ? { ...r, category: who } : r))); } catch (err) { toast.error(err?.message || 'The sheet could not be checked. Try again.'); } finally { setBusy(false); }
  };
  const readDrive = async (link) => {
    toast.dismiss();   // an earlier "that folder is private" no longer applies
    setDriveBusy(true);
    try {
      const { data: d } = await api.post('/product-photos/drive-folder', { url: link });
      if (!d.files.length) { toast.error(d.notPhotos ? 'There are no photos in that folder, only other files.' : 'That folder is empty.'); return; }
      if (d.tooMany) toast('That folder is very big: the first 1,000 photos were read. Do the rest from a second folder.', { duration: 8000 });
      if (rows) { await place(rows, d.files.map(f => ({ ...f, use: f.url })), 'drive'); return; }
      // No sheet: photos for products already here, by SKU or product code. Shown first, added only on the button.
      const names = d.files.map(f => ({ ...f, name: f.name.replace(/\.(heic|heif)$/i, '.jpg') }));   // Google hands an iPhone photo over as a JPEG
      const { files: hit } = await matchToProducts(names, async n => (await api.post('/product-photos/match', { names: n })).data);
      const sets = new Map(); const left = [];
      hit.forEach((m, i) => {
        if (m?.status !== 'MATCHED') { left.push(d.files[i].folder ? `${d.files[i].folder}/${d.files[i].name}` : d.files[i].name); return; }
        const k = `${m.productId}|${m.colour ?? ''}`;
        const s = sets.get(k) ?? { productId: m.productId, colour: m.colour, list: [], files: [], variantIds: m.variantIds, already: [], productTitle: m.productTitle, productStatus: m.productStatus, hasPhotos: m.hasPhotos, dressType: m.dressType, leftOut: 0 };
        s.list.push({ url: d.files[i].url, name: d.files[i].name, at: m.position ?? 0 });
        sets.set(k, s);
      });
      const links = [...sets.values()].map(({ list, ...s }) => {
        const urls = list.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name, undefined, { numeric: true })).map(x => x.url);
        return { ...s, urls: urls.slice(0, 20), leftOut: Math.max(0, urls.length - 20) };
      });
      setDriveOnly({ links, photos: links.reduce((n, s) => n + s.urls.length, 0), products: new Set(links.map(s => s.productId)).size, left });
    } catch (err) {
      toast.error(err?.message || 'That folder could not be read just now. Try again.', { duration: 9000 });
    } finally { setDriveBusy(false); }
  };
  /** Cells holding a whole Drive folder ("one folder for each saree"): the photos inside take its place. */
  const openFolders = async (list) => {
    const links = [...new Set(list.flatMap(r => (r.photos || []).filter(isDriveFolder)))];
    if (!links.length) return { list, said: [] };
    const got = new Map();
    for (let i = 0; i < links.length; i += 25) {
      const { data } = await api.post('/product-photos/drive-folder', { urls: links.slice(i, i + 25) });
      for (const f of data.folders) got.set(f.url, f);
    }
    const said = [];
    const next = list.map(r => {
      if (!r.photos?.some(isDriveFolder)) return r;
      const photos = r.photos.flatMap(p => {
        const f = isDriveFolder(p) ? got.get(p) : null;
        if (!f) return [p];
        if (f.error || !f.files.length) { said.push({ rowNumber: r.rowNumber, message: f.error || 'The Google Drive folder on this row has no photos in it.' }); return []; }
        return [...f.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map(x => x.url);
      });
      if (photos.length > 10) said.push({ rowNumber: r.rowNumber, message: `${photos.length} photos for this row. The first 10 are used.` });
      return { ...r, photos: photos.slice(0, 10) };
    });
    return { list: next, said };
  };
  /** Whatever was dropped or chosen: a sheet is read, photos are kept for after the import. */
  const take = (list) => {
    const all = [...(list || [])];
    const photos = all.filter(f => PHOTO.test(f.name));
    const sheet = all.find(f => SHEET.test(f.name));
    if (sheet) accept(sheet, photos);
    // Photos with no sheet, before any sheet was read: photos for products you already have (the old "Add photos"
    // button, now part of this one -- 2 Dec 2026). They are matched by SKU or product code in the photo step.
    else if (photos.length && !rows && onPhotosOnly) { const keep = all.filter(f => !/\.(txt|csv|xlsx?|xlsm)$/i.test(f.name)); reset(); onPhotosOnly(keep); }
    else if (photos.length) addPhotos(photos);
    else if (all.some(f => isHeicName(f.name))) toast.error('These are iPhone HEIC photos. Save them as JPEGs first (on the iPhone: Settings > Camera > Formats > Most Compatible), then add them again.', { duration: 8000 });
    else if (all.length) toast.error('That is not a sheet (.xlsx or .csv) or photos (JPG, PNG, WebP).');
  };
  // The photos the sheet names, and which of them are here.
  const named = (rows || []).flatMap(r => (r.photos || []).filter(isPhotoFile));
  const namedSet = [...new Set(named.map(n => n.toLowerCase()))];
  const missing = namedSet.filter(n => !photoFiles.has(n));

  const close = () => { reset(); setDriveLink(''); onClose(); };

  const save = (text, name) => {
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const downloadTemplate = () => save(buildTemplateCsv(), 'product-import-template.csv');
  /*
   * The shop's own products in this window's layout (2 Dec 2026), to edit and bring back: the Products page's Export
   * is a list for reading and could not be imported again. One row per size and colour, ProductCode and SKU filled.
   */
  const downloadMine = async () => {
    setDownloading(true);
    try {
      const res = await api.get('/products/import/export');
      const d = res.data;
      if (!d?.rows?.length) { toast('There are no products to download yet.'); return; }
      const cols = ['ProductCode', 'ProductKey', 'Title', 'Category', 'DressType', 'Fabric', 'Craft', 'Brand', 'BasePrice', 'SKU', 'Size', 'Color', 'CostPrice', 'SellingPrice', 'ReorderLevel', 'Photos'];
      save(toCsv(cols, d.rows), `my-products-${todayInIndia()}.csv`);
      toast.success(d.leftOut ? `Downloaded ${d.rows.length} rows. ${d.leftOut} more did not fit: a file takes up to ${d.rows.length}.` : `Downloaded ${d.rows.length} rows. Edit them and import the file back.`);
    } catch (err) {
      toast.error(err?.message || 'Your products could not be downloaded just now.');
    } finally {
      setDownloading(false);
    }
  };

  // Read, then immediately ask the server what it would do. Two steps for the code, one
  // action for the person: they drop a file and see the answer.
  const accept = async (f, photos = []) => {
    if (!f) return;
    reset();
    setFile(f);
    setBusy(true);
    try {
      const read = await readImportFile(f);
      if (!read.rows.length) { toast.error('That file has no rows in it.'); setFile(null); return; }
      setAbout(read);
      const { list, said } = await openFolders(read.rows);
      if (read.barcodeDiffers) said.push({ rowNumber: 0, message: `Your sheet has a "${read.barcode}" column that is different from the SKU on ${count(read.barcodeDiffers, 'row')}. It is not brought in: ScaleEzy makes its own barcode, and reads your old stickers by the SKU. If your old stickers carry the ${read.barcode} number, copy that column into the SKU column first, then choose the file again.` });
      setNotes(said);
      if (photos.length) await addPhotos(photos, list); else await checkRows(list);
    } catch (err) {
      toast.error(err?.message || 'Could not read that file.');
      setFile(null);
    } finally {
      setBusy(false);
    }
  };

  const runImport = async () => {
    setBusy(true);
    try {
      const res = await api.post('/products/import/apply', { rows, fingerprint: plan.fingerprint, locationId: currentLocation?.id || undefined });
      const d = res.data;
      toast.success(`Imported ${d.createdProducts} ${d.createdProducts === 1 ? 'product' : 'products'} and ${d.createdVariants + d.updatedVariants} ${d.createdVariants + d.updatedVariants === 1 ? 'variant' : 'variants'}`);
      // Stock, values and alerts all moved: the bell and Stock alerts are re-checked on the
      // server, and every screen that shows them asks again.
      invalidateDerivedViews(queryClient);
      onImported?.();
      // The sheet had photo links: straight on to adding them, with progress. Otherwise new drafts
      // are offered their photos; an update-only file just closes as before.
      if (onAddPhotos && d.photoLinks?.length) { const files = photoFiles; reset(); onAddPhotos(d.photoLinks, files); return; }
      if (onAddPhotos && d.createdProducts > 0) { setDone(d); return; }
      close();
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'The import could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const s = plan?.summary;
  const warnings = [...notes, ...(plan?.warnings ?? [])];
  const hasWarnings = warnings.length > 0;
  const linked = (rows || []).reduce((n, r) => n + (r.photos || []).filter(p => /^https?:/i.test(p)).length, 0);
  const blockedByWarnings = hasWarnings && !acceptWarnings;

  return (
    createPortal(<>
      <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', zIndex: 1000 }} />
      <div data-sheet data-sheet-fixed role="dialog" aria-modal="true" aria-label="Import products and photos" style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
        width: '680px', maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto',
        background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '16px', zIndex: 1000
      }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--text-primary)' }}>Import products &amp; photos</h2>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
              Add or update your products and their photos. Nothing is saved until you say so.
            </p>
            {/* Where each photo goes, written down (2 Dec 2026, owner: "write how it works or instructions for imgs
                placement"). Every rule here is what the import and the upload step really do -- checked on sphl. */}
            <div style={{ marginTop: '8px' }}>
              {/* Words in help/popups (every language). */}
              <HowItWorks id="import-photos" popup="import-photos" label="How it works, with photos" guide="/help/products/import-products" />
            </div>
          </div>
          <button className="btn-icon" onClick={close} title="Close"><X size={18} /></button>
        </div>

        <div style={{ padding: '24px' }}>
          {!plan && whoFor > 0 && (
            <div className="pim-who" role="group" aria-labelledby="pim-who-q">
              <h3 id="pim-who-q">Who {whoFor === 1 ? 'is this product' : `are these ${whoFor} products`} for?</h3>
              <p>Your sheet does not say. Choose one for all of them; you can change any product later.</p>
              <div>{WHO.map(([key, label]) => <button key={key} type="button" className="btn-secondary" disabled={busy} onClick={() => chooseWho(key)}>{label}</button>)}</div>
            </div>
          )}

          {!plan && driveOnly && (
            <div className="pim-who">
              <h3>{driveOnly.photos ? `${count(driveOnly.photos, 'photo')} for ${count(driveOnly.products, 'product')}` : 'No photo matched a product'}</h3>
              <p>{driveOnly.photos ? 'Each photo goes on the product and colour it is named for. Photos already added are skipped.' : 'Name each photo by the SKU or product code, like KS-104-1.jpg, or put a piece\'s photos in a folder named by its SKU. Adding new products? Choose your sheet first, then paste this link again.'}</p>
              {driveOnly.left.length > 0 && driveOnly.photos > 0 && <p>{count(driveOnly.left.length, 'photo')} matched no product: {driveOnly.left.slice(0, 6).join(', ')}{driveOnly.left.length > 6 ? `, and ${driveOnly.left.length - 6} more` : ''}.</p>}
            </div>
          )}

          {!plan && !whoFor && !driveOnly && (
            <>
              <div className="pim-downs" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
                <button className="btn-secondary" onClick={downloadTemplate} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Download size={15} /> Download template
                </button>
                <button className="btn-secondary" onClick={downloadMine} disabled={downloading} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {downloading ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Download your products to edit
                </button>
              </div>

              <div
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={async (e) => { e.preventDefault(); setDragOver(false); take(await filesFromDrop(e.dataTransfer)); }}
                style={{
                  border: dragOver ? '2px solid var(--accent-gold)' : '1px dashed var(--border-focus)',
                  background: dragOver ? 'rgba(212,175,55,0.08)' : 'var(--bg-input)',
                  borderRadius: '12px', padding: '36px 20px', textAlign: 'center', cursor: 'pointer'
                }}
              >
                {busy ? <Loader2 size={30} className="animate-spin" color="var(--text-secondary)" />
                      : <FileSpreadsheet size={30} color="var(--text-secondary)" />}
                <div style={{ marginTop: '12px', fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {busy ? 'Reading your file…' : (file ? file.name : <><span className="on-mouse">Drop your sheet, your photo folder, or both</span><span className="on-touch">Choose your sheet, your photos, or both</span></>)}
                </div>
                <div style={{ marginTop: '4px', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Sheet: .xlsx or .csv · Photos: JPG, PNG or WebP
                </div>
                <div className="pim-choose" onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="btn-secondary" onClick={() => inputRef.current?.click()}><FileSpreadsheet size={14} /> Choose a sheet</button>
                  <button type="button" className="btn-secondary" onClick={() => startFolderRef.current?.click()}><FolderOpen size={14} /> Choose a photo folder</button>
                  <button type="button" className="btn-secondary" onClick={() => startPhotosRef.current?.click()}><ImageIcon size={14} /> Choose photos</button>
                </div>
                <input
                  ref={inputRef} type="file" accept=".csv,.xlsx,.xls,.xlsm"
                  style={{ display: 'none' }}
                  onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ''; }}
                />
                <input ref={startFolderRef} type="file" multiple webkitdirectory="" directory="" style={{ display: 'none' }}
                  onChange={(e) => { take([...(e.target.files || [])]); e.target.value = ''; }} />
                <input ref={startPhotosRef} type="file" multiple accept="image/jpeg,image/png,image/webp,.heic,.heif" style={{ display: 'none' }}
                  onChange={(e) => { take([...(e.target.files || [])]); e.target.value = ''; }} />
              </div>

              <DriveBox link={driveLink} setLink={setDriveLink} busy={driveBusy} onRead={readDrive} hint="For products you already have. Adding new products? Choose your sheet first; this box is on the next screen too." />

              {/* No sheet: the quick table (Add many), reached from the same place (2 Dec 2026). */}
              {onAddMany && (
                <div className="pim-many">
                  <span><b>No sheet?</b> Photograph your pieces, then fill a quick table.</span>
                  <button type="button" className="btn-secondary" onClick={() => { close(); onAddMany(); }}>Add many products</button>
                </div>
              )}

              {/* The two ways in, one line each: the details are in "How it works, with photos". */}
              <div className="pim-ways">
                <p><b>A sheet</b> adds new products or changes the ones you have. A sheet from your old software works too. Your old SKUs are kept, so your old stickers still scan, here and at the POS till.</p>
                <p><b>Photos alone</b> go on the products you already have. Name each photo by the SKU or product code, like <b>KS-104-1.jpg</b> or <b>KS-104-red-2.jpg</b>.</p>
              </div>
            </>
          )}

          {done && (
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <CheckCircle2 size={22} color="var(--accent-success)" style={{ flex: '0 0 auto', marginTop: '2px' }} />
              <div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {done.createdProducts} new {done.createdProducts === 1 ? 'product is' : 'products are'} in, as drafts.
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Add their photos next: choose a folder of photos named by SKU or product code (like KS-104.jpg),
                  and they are matched for you. Then publish the ones with photos.
                </p>
              </div>
            </div>
          )}

          {plan && !done && (
            <>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <Stat label="New" products={s.newProducts} variants={s.newVariants} tone="var(--accent-success)" />
                <Stat label="Update" products={s.updatedProducts} variants={s.updatedVariants} tone="var(--accent-gold)" />
                <Stat label="Unchanged" products={null} variants={s.unchangedVariants} />
              </div>

              <DriveBox link={driveLink} setLink={setDriveLink} busy={driveBusy || busy} onRead={readDrive} hint={<>Photos named by SKU (<b>KS-104-1.jpg</b>), or in a folder named by SKU, go on their rows. Share the folder as "Anyone with the link".</>} />
              {(placed || linked > 0) && (
                <div className="pim-placed" role="status">
                  {placed && <p><b>{placed.used ? `${count(placed.used, 'photo')} found a row.` : 'No photo found its row.'}</b>
                    {placed.left.length > 0 && <> {count(placed.left.length, 'photo')} matched no row: {placed.left.slice(0, 5).join(', ')}{placed.left.length > 5 ? `, and ${placed.left.length - 5} more` : ''}. Name {placed.left.length === 1 ? 'it by its' : 'them by their'} SKU to place {placed.left.length === 1 ? 'it' : 'them'}.</>}
                    {placed.tooMany > 0 && <> {count(placed.tooMany, 'photo')} left out: a row takes 10.</>}</p>}
                  {linked > 0 && <p>{count(linked, 'photo link')} in this sheet. They are fetched straight after the import. <button type="button" className="bp-link" onClick={() => save(rowsToCsv(rows), `${(file?.name || 'products').replace(/\.[^.]+$/, '')}-with-photos.csv`)}>Download the sheet with the links</button></p>}
                </div>
              )}

              {namedSet.length > 0 && (
                <div style={{ marginTop: '16px', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--border-light)', background: 'var(--bg-input)', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={{ color: missing.length ? 'var(--accent-warning)' : 'var(--accent-success)', fontWeight: 600 }}>
                      {missing.length === 0
                        ? (namedSet.length === 1 ? 'The photo named in your sheet is here. It uploads straight after the import.' : `All ${namedSet.length} photos named in your sheet are here. They upload straight after the import.`)
                        : `${namedSet.length - missing.length} of ${namedSet.length} photos named in your sheet are here.`}
                    </span>
                    <span style={{ display: 'flex', gap: '8px' }}>
                      <button className="btn-secondary" onClick={() => folderRef.current?.click()} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 10px' }}><FolderOpen size={14} /> Add the photo folder</button>
                      <button className="btn-secondary" onClick={() => photosRef.current?.click()} style={{ fontSize: '12px', padding: '6px 10px' }}>Choose photos</button>
                    </span>
                  </div>
                  {missing.length > 0 && <div style={{ marginTop: '6px' }}>Missing: {missing.slice(0, 6).join(', ')}{missing.length > 6 ? `, and ${missing.length - 6} more` : ''}. You can import now and add them later from the product.</div>}
                  <input ref={folderRef} type="file" multiple webkitdirectory="" directory="" style={{ display: 'none' }} onChange={(e) => { addPhotos([...(e.target.files || [])]); e.target.value = ''; }} />
                  <input ref={photosRef} type="file" multiple accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={(e) => { addPhotos([...(e.target.files || [])]); e.target.value = ''; }} />
                </div>
              )}

              <IssueList items={plan.errors} tone="var(--accent-danger)" icon={AlertTriangle} title="Must be fixed" />
              <IssueList items={warnings} tone="var(--accent-warning)" icon={AlertTriangle} title="Worth checking" />
              {about?.unread?.length > 0 && <p className="pim-unread">Not used from your sheet: {about.unread.slice(0, 12).join(', ')}{about.unread.length > 12 ? `, and ${about.unread.length - 12} more` : ''}.</p>}
              {plan.stockTo?.length ? <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-secondary)' }} data-stock-to>New stock goes to <b>{plan.stockTo.join(', ')}</b>.</p> : null}

              {plan.canApply && hasWarnings && (
                <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', marginTop: '14px', fontSize: '13px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={acceptWarnings} onChange={(e) => setAcceptWarnings(e.target.checked)} style={{ marginTop: '2px' }} />
                  <span>I have read the warnings above and want to import anyway.</span>
                </label>
              )}

              {plan.canApply && !hasWarnings && (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '16px', color: 'var(--accent-success)', fontSize: '13px' }}>
                  <CheckCircle2 size={16} /> Nothing to fix. Ready to import.
                </div>
              )}
            </>
          )}
        </div>

        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
          {done ? <>
            <button className="btn-secondary" onClick={close}>Later</button>
            <button className="btn-primary" onClick={() => { reset(); onAddPhotos([]); }} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              Add their photos now
            </button>
          </> : <>
          <button className="btn-secondary" onClick={plan || whoFor || driveOnly ? reset : close} disabled={busy}>
            {plan || whoFor ? 'Choose another file' : driveOnly ? 'Back' : 'Cancel'}
          </button>
          {!plan && driveOnly?.photos > 0 && onAddPhotos && (
            <button className="btn-primary" onClick={() => { const l = driveOnly.links; reset(); onAddPhotos(l); }}>Add {count(driveOnly.photos, 'photo')}</button>
          )}
          {plan && (
            <button
              className="btn-primary"
              disabled={!plan.canApply || blockedByWarnings || busy}
              onClick={runImport}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: (!plan.canApply || blockedByWarnings) ? 0.5 : 1 }}
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
              {/* Nothing to change, only photos named: say that, not "Import 0 variants" (2 Dec 2026, seen live). */}
              {plan.errors?.length > 0 ? 'Fix your sheet first' : s.newVariants + s.updatedVariants > 0
                ? `Import ${s.newVariants + s.updatedVariants} ${s.newVariants + s.updatedVariants === 1 ? 'variant' : 'variants'}`
                : s.updatedProducts > 0 ? 'Save the changes' : namedSet.length > 0 || linked > 0 ? 'Add the photos' : 'Nothing to change'}
            </button>
          )}
          </>}
        </div>
      </div>
    </>, document.body)
  );
}
