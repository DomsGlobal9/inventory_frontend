import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateDerivedViews } from '../lib/invalidate';
import { X, Upload, Download, Loader2, AlertTriangle, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { parseImportFile, buildTemplateCsv, isPhotoFile, toCsv } from '../utils/importParse';
import { filesFromDrop } from './BulkPhotosModal';
import { FolderOpen, Image as ImageIcon } from 'lucide-react';
import HowItWorks from './common/HowItWorks';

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

const isHeicName = (n) => /\.(heic|heif)$/i.test(n || '');

export default function ProductImportModal({ isOpen, onClose, onImported, onAddPhotos, onPhotosOnly, onAddMany }) {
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

  if (!isOpen) return null;

  const reset = () => { setFile(null); setRows(null); setPlan(null); setAcceptWarnings(false); setDone(null); setPhotoFiles(new Map()); };
  const addPhotos = (list) => setPhotoFiles(m => {
    const next = new Map(m);
    for (const f of list) if (PHOTO.test(f.name)) next.set(f.name.toLowerCase(), f);
    return next;
  });
  /** Whatever was dropped or chosen: a sheet is read, photos are kept for after the import. */
  const take = (list) => {
    const all = [...(list || [])];
    const photos = all.filter(f => PHOTO.test(f.name));
    const sheet = all.find(f => SHEET.test(f.name));
    if (sheet) accept(sheet).then(() => addPhotos(photos));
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

  const close = () => { reset(); onClose(); };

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
      save(toCsv(cols, d.rows), `my-products-${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success(d.leftOut ? `Downloaded ${d.rows.length} rows. ${d.leftOut} more did not fit: a file takes up to ${d.rows.length}.` : `Downloaded ${d.rows.length} rows. Edit them and import the file back.`);
    } catch (err) {
      toast.error(err?.message || 'Your products could not be downloaded just now.');
    } finally {
      setDownloading(false);
    }
  };

  // Read, then immediately ask the server what it would do. Two steps for the code, one
  // action for the person: they drop a file and see the answer.
  const accept = async (f) => {
    if (!f) return;
    reset();
    setFile(f);
    setBusy(true);
    try {
      const parsed = await parseImportFile(f);
      if (!parsed.length) { toast.error('That file has no rows in it.'); setBusy(false); return; }
      setRows(parsed);
      const res = await api.post('/products/import/validate', { rows: parsed });
      setPlan(res.data);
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
      const res = await api.post('/products/import/apply', { rows, fingerprint: plan.fingerprint });
      const d = res.data;
      toast.success(`Imported ${d.createdProducts} products and ${d.createdVariants + d.updatedVariants} variants`);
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
  const hasWarnings = plan?.warnings?.length > 0;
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
              <HowItWorks title="Import products with photos" id="import-photos" label="How it works, with photos"
                summary="One sheet for the products, one folder for their photos. Both go in together." guide="/help/products/import-products">
                <HowItWorks.H>1. The sheet</HowItWorks.H>
                <HowItWorks.P>One row for each colour and size. Rows of the same new product share a <b>ProductKey</b> you make up (like <b>kanchi-silk</b>). Press <b>Download template</b> to start from an example.</HowItWorks.P>
                <HowItWorks.H>2. Name the photos in the Photos column</HowItWorks.H>
                <HowItWorks.P>Type the photo file names, with commas between them: <b>kanchi-red-1.jpg, kanchi-red-2.jpg</b>. Capital or small letters do not matter. JPG, PNG and WebP photos work. A web link starting with <b>https://</b> works too.</HowItWorks.P>
                <HowItWorks.H>3. Where each photo goes</HowItWorks.H>
                <HowItWorks.Row k="Row with a colour" v="That colour, on every size of it" />
                <HowItWorks.Row k="Product with no colours" v="The whole product, every size" />
                <HowItWorks.Row k="The first photo" v="The main photo, when the product has none yet" />
                <HowItWorks.Row k="The order you type" v="The order customers see" />
                <HowItWorks.Row k="How many" v="Up to 10 names on a row, 20 photos for a colour" last />
                <HowItWorks.P>Name a colour's photos once, on any one of its rows. You do not need to repeat them on every size.</HowItWorks.P>
                <HowItWorks.H>4. Drop the sheet and the photo folder together</HowItWorks.H>
                <HowItWorks.P>Or drop the sheet, then press <b>Add the photo folder</b>. The screen says how many of the named photos it found, and lists the missing ones. Missing photos never stop the import: add them later on the product's <b>Images</b> tab.</HowItWorks.P>
                <HowItWorks.H>5. What happens to each photo</HowItWorks.H>
                <HowItWorks.Row k="Big photo" v="Any size: made smaller before it goes up" />
                <HowItWorks.Row k="Sideways phone photo" v="Turned the right way up" />
                <HowItWorks.Row k="iPhone HEIC photo" v="Save it as JPEG first (on the iPhone: Settings > Camera > Formats > Most Compatible)" />
                <HowItWorks.Row k="Not really a photo" v="Skipped, and named on the screen" />
                <HowItWorks.Row k="Already added" v="Skipped. Importing again never adds a photo twice" />
                <HowItWorks.Row k="Catalog views" v="Start by themselves for a new saree, lehenga, anarkali, sharara or kurti with colours, as on Add product" last />
                <HowItWorks.H>6. Photos for products you already have</HowItWorks.H>
                <HowItWorks.P>Drop the photos alone, with no sheet. Name each one by the product's SKU or product code: <b>KS-104.jpg</b>, or <b>KS-104-red-2.jpg</b> for the second photo of the red one. ScaleEzy shows which product each photo goes to before anything is uploaded. One it cannot match, you pick by hand.</HowItWorks.P>
                <HowItWorks.H>7. To change products you already have</HowItWorks.H>
                <HowItWorks.P>Press <b>Download your products to edit</b>, change prices or add photo names, and import the file back. An empty cell never erases anything. Cloth sold by the metre shows its price per metre.</HowItWorks.P>
              </HowItWorks>
            </div>
          </div>
          <button className="btn-icon" onClick={close} title="Close"><X size={18} /></button>
        </div>

        <div style={{ padding: '24px' }}>
          {!plan && (
            <>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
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
                  {busy ? 'Reading your file…' : (file ? file.name : 'Drop your sheet, your photo folder, or both')}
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

              {/* No sheet: the quick table (Add many), reached from the same place (2 Dec 2026). */}
              {onAddMany && (
                <div className="pim-many">
                  <span><b>No sheet?</b> Photograph your pieces, then fill a quick table.</span>
                  <button type="button" className="btn-secondary" onClick={() => { close(); onAddMany(); }}>Add many products</button>
                </div>
              )}

              {/* The two ways in, one line each: the details are in "How it works, with photos". */}
              <div className="pim-ways">
                <p><b>A sheet</b> adds new products or changes the ones you have. Type each row's photo names in its <b>Photos</b> column, and drop the photo folder with it.</p>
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
              <IssueList items={plan.warnings} tone="var(--accent-warning)" icon={AlertTriangle} title="Worth checking" />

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
          <button className="btn-secondary" onClick={plan ? reset : close} disabled={busy}>
            {plan ? 'Choose another file' : 'Cancel'}
          </button>
          {plan && (
            <button
              className="btn-primary"
              disabled={!plan.canApply || blockedByWarnings || busy}
              onClick={runImport}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: (!plan.canApply || blockedByWarnings) ? 0.5 : 1 }}
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
              {/* Nothing to change, only photos named: say that, not "Import 0 variants" (2 Dec 2026, seen live). */}
              {s.newVariants + s.updatedVariants > 0
                ? `Import ${s.newVariants + s.updatedVariants} ${s.newVariants + s.updatedVariants === 1 ? 'variant' : 'variants'}`
                : namedSet.length > 0 ? 'Add the photos' : 'Nothing to change'}
            </button>
          )}
          </>}
        </div>
      </div>
    </>, document.body)
  );
}
