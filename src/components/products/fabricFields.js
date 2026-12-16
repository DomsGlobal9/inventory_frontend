/**
 * The fabric details a shop that sells fabric fills in on a product (16 Dec 2026), beside "More about it".
 * The server matches the words against the shop's lists (backend lib/fabric-details.ts); here the form keeps words.
 *
 * for: 'saree' only on a saree; 'cloth' on a saree or any fabric. list: the catalogue list (Settings -> Catalogue).
 * Material, saree type, border, pattern, work and occasions are the product's own fields already, so not here.
 */
export const FABRIC_FIELDS = [
  { key: 'weaving', label: 'Weaving', list: 'weavings', type: 'WEAVING', for: 'cloth', placeholder: 'e.g. Handloom' },
  { key: 'zari', label: 'Zari', list: 'zaris', type: 'ZARI', for: 'cloth', placeholder: 'e.g. Pure zari' },
  { key: 'zariColour', label: 'Zari colour', list: 'zariColours', type: 'ZARI_COLOUR', for: 'cloth', placeholder: 'e.g. Gold' },
  { key: 'pallu', label: 'Pallu', list: 'pallus', type: 'PALLU', for: 'saree', placeholder: 'e.g. Rich pallu' },
  { key: 'borderWidth', label: 'Border width', list: 'borderWidths', type: 'BORDER_WIDTH', for: 'saree', placeholder: 'e.g. Broad' },
  { key: 'sareeLengthM', label: 'Saree length (m)', number: { min: 1, max: 12 }, for: 'saree', placeholder: 'e.g. 5.5' },
  { key: 'blouseLengthM', label: 'Blouse piece (m)', number: { min: 0.1, max: 3 }, for: 'saree', placeholder: 'e.g. 0.8' },
  { key: 'silkMarkNo', label: 'Silk Mark number', text: 40, for: 'cloth', placeholder: 'On the Silk Mark tag' },
  { key: 'handloomMarkNo', label: 'Handloom Mark number', text: 40, for: 'cloth', placeholder: 'On the Handloom Mark' }
];

export const fieldsFor = ({ isSaree, isFabric }) => FABRIC_FIELDS.filter(f => (f.for === 'saree' ? isSaree : isSaree || isFabric));

/** A product's saved details as the form's words (a list choice -> its label; numbers and numbers-as-text kept). */
export function detailsToForm(saved, fabricLabel) {
  const out = {};
  if (!saved || typeof saved !== 'object') return out;
  for (const f of FABRIC_FIELDS) {
    const v = saved[f.key];
    if (v == null) continue;
    out[f.key] = f.type ? fabricLabel(f.type, v) : String(v);
  }
  return out;
}

/** A length typed in the form that the server would refuse, in words; null when it is fine or empty. */
export function lengthProblem(f, v) {
  if (!f.number || v == null || String(v).trim() === '') return null;
  const n = Number(String(v).trim());
  return /^\s*\d+(\.\d+)?\s*$/.test(String(v)) && n >= f.number.min && n <= f.number.max ? null : `${f.label.replace(' (m)', '')} is between ${f.number.min} and ${f.number.max} m.`;
}

/** The form's details for the server: every field shown is sent, an empty one as null (which clears it). */
export function detailsToPayload(form, shown) {
  const out = {};
  for (const f of shown) {
    const v = form?.[f.key];
    const empty = v == null || String(v).trim() === '';
    out[f.key] = empty ? null : f.number ? Number(String(v).trim()) : String(v).trim();
  }
  return out;
}

/** The details in one line for the folded row: "Pure zari · Rich pallu · 5.5 m". */
export const detailsSummary = (form, shown) => shown.map(f => {
  const v = form?.[f.key];
  if (v == null || String(v).trim() === '') return null;
  return f.number ? `${v} m${f.key === 'blouseLengthM' ? ' blouse' : ''}` : f.text ? `${f.label}: ${v}` : v;
}).filter(Boolean);
