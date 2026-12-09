import axios from 'axios';
import { api } from '../lib/api';

/**
 * Product image upload.
 *
 * The storage path is decided by the SERVER, not here. This used to build
 * `${clientId}/${productId}/${file}` in the browser and write straight to Supabase with
 * the anon key -- which put the tenant boundary in the client's hands. The anon key
 * carries no identity, so no storage policy could check it either: any client could name
 * another boutique's folder and write into it.
 *
 * Now the flow is:
 *   1. ask the backend to prepare an upload  (it derives the path from the JWT's tenant)
 *   2. PUT the bytes to the signed URL it returns (single-use, scoped to that exact path)
 *   3. register the image, echoing back the path the SERVER generated
 *
 * The frontend never sees or supplies a clientId, which is why uploadImageFile no longer
 * takes one -- and because the signed URL is already fully authorised, the upload is a
 * plain PUT. That removes the last reason for this app to hold Supabase credentials at
 * all: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are no longer needed, so the anon key
 * is no longer published in the JavaScript bundle.
 */
export interface ImageOpts {
  isPrimary?: boolean;
  altText?: string;
  imageType?: 'COVER' | 'GALLERY' | 'RAW_UPLOAD';
  orderIndex?: number;
  /** Which size/colour this photograph is of. Omitted for a shot of the product as a whole. */
  variantId?: string;
  /** True when Try-On made this picture rather than the shop photographing it. */
  generated?: boolean;
  /** The flat-lay a generated view was made from, so "where did this come from" has an answer. */
  generatedFromId?: string;
  /** Which of the four generated views this is. Try-on asks for the front one by name. */
  view?: 'front' | 'left' | 'right';
  /**
   * Which garment piece the shop photographed: the slot on the photos step it came from.
   *
   * Without it the drape and the blouse piece are two indistinguishable photographs, and the
   * four-view job picks whichever came first -- which is how a blouse piece ended up being sent
   * as the saree.
   */
  slot?: 'saree' | 'blouse' | 'full-dress' | 'top' | 'top-front' | 'top-back' | 'bottom';
}

/**
 * Puts the bytes in storage and hands back where they landed, WITHOUT registering them
 * against anything.
 *
 * Split out from uploadImageFile because one photograph of the red saree belongs to every
 * red variant -- red/S, red/M, red/L -- and uploading the same file once per size would
 * send the same bytes over a shop's connection three times and leave three copies in
 * storage. The bytes go up once; registerImage then points as many variants at them as
 * the colour has sizes.
 */
/*
 * A big photograph made smaller before it goes up (27 Nov 2026). Seen live: 2 MB photos took 90 seconds each on a
 * shop's connection (busy with a video call), and the upload was cut off part-way. Only files over 1.5 MB are
 * touched; the longest side stays up to 3000 px at high quality -- plenty for the studio to copy a border or zari --
 * and the smaller file is used only when it really is smaller. Anything the browser cannot redraw goes up as it was.
 */
const SHRINK_ABOVE = 1.5 * 1024 * 1024;
const MAX_SIDE = 3000;
/*
 * Big photos are taken and made smaller, never refused for their size (owner 9 Dec: "it's showing a size limit -- we
 * need to take it and resize"). What storage and the server accept is 15 MB AFTER shrinking, which a 3000 px photo
 * never comes near. Only a file far bigger than any phone or camera photo is turned away before it is opened, so a
 * browser on a phone does not run out of memory redrawing it.
 */
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
export const MAX_PICK_BYTES = 80 * 1024 * 1024;
/** Kept a few MB: a second, smaller pass when the first is still bigger than this. */
const TARGET_BYTES = 4 * 1024 * 1024;
const shrunk = new WeakSet<File>();

/*
 * A JPEG's "turn me" note (EXIF orientation, 2 Dec 2026). A phone camera often stores the picture sideways and adds a
 * note saying how to turn it; browsers obey the note, so it LOOKS upright on every screen -- but anything reading the
 * pixels did not: the catalogue's studio saw a tall saree as wide, took it for a strip of poses and cut it. 1 = upright
 * (or no note), 2-8 = turned/mirrored. Read from the file's first bytes only; anything unreadable counts as 1.
 */
export async function jpegOrientation(file: Blob): Promise<number> {
  try {
    const b = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (b.byteLength < 4 || b.getUint16(0) !== 0xFFD8) return 1;
    let at = 2;
    while (at + 4 <= b.byteLength) {
      const marker = b.getUint16(at), size = b.getUint16(at + 2);
      if ((marker & 0xFF00) !== 0xFF00 || size < 2) return 1;
      if (marker === 0xFFE1 && at + 10 <= b.byteLength && b.getUint32(at + 4) === 0x45786966) {   // "Exif"
        const tiff = at + 10;
        const little = b.getUint16(tiff) === 0x4949;
        const ifd = tiff + b.getUint32(tiff + 4, little);
        if (ifd + 2 > b.byteLength) return 1;
        const n = b.getUint16(ifd, little);
        for (let i = 0; i < n; i++) {
          const e = ifd + 2 + i * 12;
          if (e + 12 > b.byteLength) return 1;
          if (b.getUint16(e, little) === 0x0112) { const v = b.getUint16(e + 8, little); return v >= 1 && v <= 8 ? v : 1; }
        }
        return 1;
      }
      if (marker === 0xFFDA) return 1;   // the picture itself starts: no note before it
      at += 2 + size;
    }
    return 1;
  } catch { return 1; }
}

/*
 * Before upload: a big photo made smaller (27 Nov), and (2 Dec) a JPEG with a "turn me" note redrawn the right way up
 * whatever its size, so the STORED pixels are upright for everything that reads them (the studio, the till, Shopify).
 * createImageBitmap obeys the note; the redrawn file carries none. A turned JPEG stays a JPEG unless it is also big.
 */
/*
 * iPhone HEIC photos (2 Dec 2026). Most browsers cannot show HEIC, so one stored as it is would be a broken photo in the
 * shop. Where this browser CAN read it (Safari on an iPhone), it is turned into a JPEG here, upright; where it cannot
 * (Chrome, Android), it is refused in words with what to do -- never uploaded as HEIC.
 */
export const isHeic = (f: { type?: string; name?: string }) => /hei[cf]/i.test(f?.type || '') || /\.(heic|heif)$/i.test(f?.name || '');
export const HEIC_WORDS = 'is an iPhone HEIC photo, which this browser cannot open. Share it as a JPEG (on the iPhone: Settings > Camera > Formats > Most Compatible), then add it again.';
export async function asJpegIfHeic(file: File): Promise<File> {
  if (!isHeic(file)) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as any);
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob: Blob | null = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
    canvas.width = 0; canvas.height = 0;
    if (!blob || blob.type !== 'image/jpeg' || blob.size < 100) throw new Error('not converted');
    return new File([blob], (file.name || 'photo').replace(/\.[a-z0-9]+$/i, '') + '.jpg', { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    throw new Error(`"${file.name || 'This photo'}" ${HEIC_WORDS}`);
  }
}

export async function shrinkForUpload(file: File): Promise<File> {
  // A HEIC becomes a JPEG here or is refused in words (never stored as HEIC).
  if (shrunk.has(file)) return file;
  if (isHeic(file)) return shrinkForUpload(await asJpegIfHeic(file));
  if (!file?.type?.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  const turned = /jpe?g/i.test(file.type) && (await jpegOrientation(file)) > 1;
  if (!turned && file.size <= SHRINK_ABOVE) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as any);
    const big = file.size > SHRINK_ABOVE;
    const type = big ? 'image/webp' : 'image/jpeg';
    // First pass 3000 px; still over a few MB (a very detailed or noisy photo), a second at 2000 px.
    const draw = async (side: number, q: number): Promise<Blob | null> => {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const out: Blob | null = await new Promise(r => canvas.toBlob(r, type, q));
      canvas.width = 0; canvas.height = 0;
      return out;
    };
    let blob = await draw(MAX_SIDE, big ? 0.9 : 0.92);
    if (blob && blob.size > TARGET_BYTES) blob = (await draw(2000, 0.85)) ?? blob;
    bitmap.close?.();
    if (!blob || blob.type !== type) return file;
    // A shrink that saved nothing is not worth it -- unless the photo had to be turned upright.
    if (!turned && blob.size >= file.size) return file;
    const out = new File([blob], file.name.replace(/\.[a-z0-9]+$/i, '') + (big ? '.webp' : '.jpg'), { type, lastModified: Date.now() });
    shrunk.add(out);
    return out;
  } catch {
    return file;
  }
}

/*
 * A file that is not really a photo (2 Dec 2026): an empty .jpg, a text file renamed .jpg, a half-copied download.
 * It used to go up as it was and sit in the shop as a broken picture. Opened here first; one that cannot be opened is
 * refused in words, before anything is stored. Errors only mean "cannot open" -- a browser without
 * createImageBitmap lets the file through as before.
 */
export const NOT_A_PHOTO = 'could not be opened as a photo. It may be damaged, empty or not really a photo. Open it on your computer or phone to check, then add it again.';
export async function canOpenPhoto(file: Blob): Promise<boolean> {
  if (!file || file.size === 0) return false;
  if (typeof createImageBitmap !== 'function') return true;
  try { const b = await createImageBitmap(file); const ok = b.width > 0 && b.height > 0; b.close?.(); return ok; }
  catch { return false; }
}

export async function putImageBytes(productId: string, original: File) {
  const file = await shrinkForUpload(original);
  if (file.size > MAX_PHOTO_BYTES) throw new Error(`"${original.name || 'This photo'}" is still larger than 15 MB after making it smaller. Save it as a JPEG and add it again.`);
  if (!(await canOpenPhoto(file))) throw new Error(`"${original.name || 'This photo'}" ${NOT_A_PHOTO}`);
  const prepared: any = await api.post(`/products/${productId}/images/upload-url`, { fileName: file.name });
  const { storagePath, signedUrl, publicUrl } = prepared?.data ?? prepared;

  if (!storagePath || !signedUrl) throw new Error('Could not prepare the upload. Please try again.');

  const putResponse = await axios.put(signedUrl, file, {
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    validateStatus: () => true,
    timeout: 120000
  });
  if (putResponse.status < 200 || putResponse.status >= 300) {
    throw new Error(`Failed to upload image to storage (HTTP ${putResponse.status})`);
  }
  return { storagePath, publicUrl, fileName: file.name, fileSize: file.size };
}

/**
 * Records a photograph that is already in storage against a product, and optionally one
 * of its variants.
 *
 * Several rows may share one storagePath -- that is how one photograph of a colour covers
 * every size of it. Deleting a row removes the file from storage only when it was the last
 * row using that path (see the backend's deleteImage), so a shop removing red/M's copy
 * does not blank red/S.
 */
export async function registerImage(
  productId: string,
  stored: { storagePath: string; publicUrl: string; fileName?: string; fileSize?: number },
  opts: ImageOpts = {}
) {
  return api.post(`/products/${productId}/images`, {
    url: stored.publicUrl,
    storagePath: stored.storagePath,
    fileName: stored.fileName,
    fileSize: stored.fileSize,
    altText: opts.altText || stored.fileName,
    isPrimary: opts.isPrimary || false,
    imageType: opts.imageType || 'GALLERY',
    orderIndex: opts.orderIndex ?? 0,
    generated: opts.generated ?? false,
    // Both omitted rather than sent as null: the schema treats a key's absence as "not set",
    // and a null would have to be allowed through validation to mean the same thing.
    ...(opts.generatedFromId ? { generatedFromId: opts.generatedFromId } : {}),
    ...(opts.view ? { view: opts.view } : {}),
    ...(opts.slot ? { slot: opts.slot } : {}),
    ...(opts.variantId ? { variantId: opts.variantId } : {})
  });
}

/**
 * The ordinary one-photograph case: put the bytes up and record them in one go.
 *
 * Kept as the single call most screens want, but built from putImageBytes + registerImage
 * rather than repeating them -- two copies of the upload sequence is two places for the
 * tenant-path rule to drift.
 */
export async function uploadImageFile(productId: string, file: File, opts: ImageOpts = {}) {
  const stored = await putImageBytes(productId, file);
  return registerImage(productId, stored, opts);
}

// Converts a base64 data: URL (e.g. from the Catalog Try-On generator) into a File
// suitable for uploadImageFile.
export function dataUrlToFile(dataUrl: string, filename: string): File {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], filename, { type: mime });
}
