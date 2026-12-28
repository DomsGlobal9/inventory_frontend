/**
 * Photos onto the rows of a sheet, by their names (28 Dec 2026): a folder on the computer or a Google Drive folder,
 * for a sheet whose Photos column is empty -- which is every sheet another software gives. The rule is the one photos
 * alone already follow (backend product-photos match): KS-104.jpg, KS-104-2.jpg, KS-104-red-2.jpg. Two more, for
 * folders: a folder named by the SKU holds that piece's photos, and one named by the colour inside it that colour's.
 */
const PICTURE = /\.(jpe?g|png|webp|heic|heif)$/i;
/** One spelling: lower case, spaces and underscores as hyphens. A "/" in a SKU cannot be in a file name: a hyphen too. */
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/[\s_/\\]+/g, '-').replace(/-{2,}/g, '-').replace(/^-|-$/g, '');

const MOST = 10;

/**
 * files: [{ name, folder, use }] -- `use` is what goes in the row: the file's name, or its link.
 * Returns new rows with their photos, and the files no row was found for.
 */
export function photosOntoRows(rows, files) {
  const bySku = new Map(), byProduct = new Map();
  rows.forEach((r, i) => {
    if (r.sku) bySku.set(norm(r.sku), i);
    for (const k of [r.productCode, r.productKey]) if (k) byProduct.set(norm(k), [...(byProduct.get(norm(k)) ?? []), i]);
  });
  const colourRow = (idxs, word) => idxs.find(i => rows[i].color && norm(rows[i].color) === word);
  const productOf = (i) => byProduct.get(norm(rows[i].productCode || rows[i].productKey)) ?? [i];

  /** The row a stem names: a SKU, a product, or either with a colour after it. */
  const find = (stem) => {
    if (bySku.has(stem)) return bySku.get(stem);
    if (byProduct.has(stem)) return byProduct.get(stem)[0];
    const parts = stem.split('-');
    for (let n = parts.length - 1; n >= 1; n--) {
      const code = parts.slice(0, n).join('-'), word = parts.slice(n).join('-');
      const idxs = bySku.has(code) ? productOf(bySku.get(code)) : byProduct.get(code);
      const hit = idxs && colourRow(idxs, word);
      if (hit !== undefined) return hit;
    }
    return undefined;
  };
  const place = (f) => {
    const stem = norm(f.name.replace(PICTURE, ''));
    const whole = find(stem);
    if (whole !== undefined) return { row: whole, at: 0 };
    const m = /^(.*?)-?\(?(\d{1,2})\)?$/.exec(stem);
    if (m?.[1]) { const row = find(norm(m[1])); if (row !== undefined) return { row, at: Number(m[2]) }; }
    // By the folder it is in, the closest first: KS-104/Red/1.jpg, KS-104/front.jpg.
    const dirs = String(f.folder ?? '').split('/').filter(Boolean).map(norm);
    const at = Number(/(\d+)$/.exec(stem)?.[1] ?? 0);
    for (let i = dirs.length - 1; i >= 0; i--) {
      const row = find(dirs[i]) ?? (i > 0 ? find(`${dirs[i - 1]}-${dirs[i]}`) : undefined);
      if (row !== undefined) return { row, at };
    }
    return null;
  };

  // Names typed in the sheet are the shop's own word on where a photo goes: they are filled, never moved.
  const typed = new Map();
  rows.forEach((r, i) => (r.photos ?? []).forEach((p, n) => { if (!/^https?:/i.test(p)) typed.set(p.toLowerCase(), [...(typed.get(p.toLowerCase()) ?? []), [i, n]]); }));

  const out = rows.map(r => (r.photos ? { ...r, photos: [...r.photos] } : { ...r }));
  const add = new Map(), left = [];
  let used = 0, tooMany = 0;
  for (const f of files) {
    const named = typed.get(f.name.toLowerCase());
    if (named) { for (const [i, n] of named) out[i].photos[n] = f.use; used++; continue; }
    const hit = place(f);
    // A row that names its own photos keeps exactly those.
    if (!hit) { left.push(f); continue; }
    if ((rows[hit.row].photos ?? []).length) { if (!rows[hit.row].photos.includes(f.use)) left.push(f); continue; }
    add.set(hit.row, [...(add.get(hit.row) ?? []), { ...f, at: hit.at }]);
  }
  for (const [i, list] of add) {
    list.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name, undefined, { numeric: true }));
    out[i].photos = list.slice(0, MOST).map(f => f.use);
    used += Math.min(MOST, list.length); tooMany += Math.max(0, list.length - MOST);
  }
  return { rows: out, used, left, tooMany };
}

const FOLDER_LINK = /^https:\/\/drive\.google\.com\/(drive\/(u\/\d+\/)?folders\/|folderview|open\?)/i;
export const isDriveFolder = (s) => FOLDER_LINK.test(String(s ?? '').trim());

/** A photo from this computer with the folder it sat in ("Photos/KS-104/1.jpg"), as photosOntoRows wants it. */
export function localPhotos(files) {
  const all = files.filter(f => PICTURE.test(f.name));
  const count = new Map();
  for (const f of all) count.set(f.name.toLowerCase(), (count.get(f.name.toLowerCase()) ?? 0) + 1);
  return all.map(f => {
    const path = String(f.relPath || f.webkitRelativePath || '').replace(/^\//, '').split('/');
    const folder = path.slice(0, -1);
    // "1.jpg" in every folder: named by its folder too, or one would stand in for all the others.
    const use = count.get(f.name.toLowerCase()) > 1 && folder.length ? `${folder.slice(-2).join('-')}-${f.name}`.replace(/[\\/:*?"<>|]/g, '-') : f.name;
    return { name: f.name, folder: folder.join('/'), use, file: use === f.name ? f : new File([f], use, { type: f.type, lastModified: f.lastModified }) };
  });
}

/**
 * Which product already in the shop each photo is for. The name first; then, for folders named by SKU, the folder
 * with the name. `ask(names)` is the server's match, which knows every SKU and code of the shop.
 */
export async function matchToProducts(files, ask) {
  const dirs = (f) => String(f.folder ?? '').split('/').filter(Boolean);
  const tries = [
    f => f.name,
    f => dirs(f).length ? `${dirs(f).at(-1)}-${f.name}` : null,
    f => dirs(f).length > 1 ? `${dirs(f).slice(-2).join('-')}-${f.name}` : null,
    f => dirs(f).length ? `${dirs(f).at(-1)}.jpg` : null,
    f => dirs(f).length > 1 ? `${dirs(f).slice(-2).join('-')}.jpg` : null
  ];
  const found = files.map(() => null);
  let withoutPhotos = [];
  for (const [n, name] of tries.entries()) {
    const todo = files.map((f, i) => ({ i, name: found[i]?.status === 'MATCHED' || found[i]?.status === 'NOT_A_PHOTO' ? null : name(f) })).filter(x => x.name);
    if (!todo.length) continue;
    const r = await ask(todo.map(x => x.name));
    if (n === 0) withoutPhotos = r.withoutPhotos ?? [];
    todo.forEach((x, k) => { const m = r.files[k]; if (n === 0 || m.status === 'MATCHED') found[x.i] = { ...m, name: files[x.i].name }; });
  }
  const got = new Set(found.filter(m => m?.status === 'MATCHED').map(m => m.productId));
  return { files: found, withoutPhotos: withoutPhotos.filter(p => !got.has(p.id)) };
}
