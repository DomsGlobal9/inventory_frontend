/*
 * The photos one colour holds on Add product, in the order they are saved and shown: [{ file, slot }].
 *
 * One list for the preview and for publishing, so the preview is what will really be saved. The garment itself comes
 * first (10 Dec 2026: the boxes were read in the order they were FILLED, so a shop that added the pallu before the saree
 * got a close-up of the pallu as the product's main photo). Close-ups come last: never the main photo while there is
 * a photo of the garment.
 *
 * Each file once (13 Nov 2026): a photo in a box AND in the extras was saved twice and showed twice in the shop. The one
 * in a box is kept. Same name, size and time taken = the same file.
 */
const ORDER = ['saree', 'full-dress', 'top', 'top-front', 'top-back', null, 'bottom', 'blouse', 'pallu', 'border', 'work'];
const place = (slot) => { const i = ORDER.indexOf(slot ?? null); return i < 0 ? ORDER.indexOf(null) : i; };
const same = (a, b) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

export const SLOT_LABEL = {
  saree: 'Saree', blouse: 'Blouse', pallu: 'Pallu', border: 'Border', work: 'Work',
  'full-dress': 'Full outfit', top: 'Top', 'top-front': 'Top', 'top-back': 'Top, back', bottom: 'Bottom'
};

export function uploadsOf(set) {
  const source = set?.sourceFiles;
  const all = [
    ...(Array.isArray(source) ? source.map(file => ({ file, slot: null })) : Object.entries(source || {}).map(([slot, file]) => ({ file, slot }))),
    // Marked Border or Work by the shop (10 Dec 2026), else plain.
    ...(set?.extraFiles || []).map((file, i) => ({ file, slot: set.extraSlots?.[i] ?? null }))
  ].filter(u => u.file instanceof File);
  return all.filter((u, i) => all.findIndex(o => same(o.file, u.file)) === i).sort((a, b) => place(a.slot) - place(b.slot));
}
