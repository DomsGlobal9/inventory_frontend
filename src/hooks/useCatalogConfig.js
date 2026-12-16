import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export function useCatalogConfig() {
  return useQuery({
    queryKey: ['catalog-config'],
    queryFn: async () => {
      const res = await api.get('/catalog/config');
      return res.data; // { SIZE: [...], COLOR: [...], CATEGORY: [...], ... }
    },
    staleTime: 1000 * 60 * 60,      // 1 hour - rarely changes
    gcTime:    1000 * 60 * 60 * 24, // Keep in memory for a day
  });
}

export function useCatalogData() {
  const { data, isLoading, isError } = useCatalogConfig();

  const sizes = data?.SIZE?.map(s => s.value) ?? [];

  /**
   * Sizes grouped by the category they belong to.
   *
   * The wizard showed one flat size list to every product, so a Kids garment offered
   * XS to XXL -- children's clothes are sold by age, and the seeded list had no way to say so.
   * DRESS_TYPE has been category-scoped in this same table since the beginning
   * (Saree@WOMEN, Lehenga@WOMEN); sizes simply never were.
   *
   * Items with no category land under `null` and act as the fallback, which keeps this
   * correct both before the category-scoped sizes are seeded and for any client who has
   * never tagged theirs.
   */
  const sizesByCategory = (data?.SIZE ?? []).reduce((acc, item) => {
    const cat = item.category || null;
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item.value);
    return acc;
  }, {});

  /** The sizes to offer for one category, falling back to the untagged list. */
  const sizesFor = (category) => {
    const scoped = sizesByCategory[category];
    if (scoped && scoped.length > 0) return scoped;
    return sizesByCategory[null] ?? sizes;
  };

  const colors = data?.COLOR?.map(c => ({
    code:   c.value,
    name:   c.label,
    value:  c.metadata?.hex ?? '#808080',
    shades: c.metadata?.shades ?? [],
  })) ?? [];

  const materials = data?.MATERIAL?.map(m => m.label) ?? [];

  const designTypes = data?.DESIGN_TYPE?.map(d => d.label) ?? [];

  // More about a product (30 Nov 2026): Settings -> Catalogue lists.
  const occasions = data?.OCCASION?.map(d => d.label) ?? [];
  const weaves = data?.WEAVE?.map(d => d.label) ?? [];
  const patterns = data?.PATTERN?.map(d => d.label) ?? [];
  const borders = data?.BORDER?.map(d => d.label) ?? [];
  const blouses = data?.BLOUSE?.map(d => d.label) ?? [];
  // Fabric details (16 Dec 2026): lists a shop that sells fabric is given (Settings -> Catalogue -> Fabric details).
  const weavings = data?.WEAVING?.map(d => d.label) ?? [];
  const borderWidths = data?.BORDER_WIDTH?.map(d => d.label) ?? [];
  const pallus = data?.PALLU?.map(d => d.label) ?? [];
  const zaris = data?.ZARI?.map(d => d.label) ?? [];
  const zariColours = data?.ZARI_COLOUR?.map(d => d.label) ?? [];
  /** The types of one kind (a Border: Temple, Korvai...), the shop's own included. */
  const kindTypesFor = (kind) => (data?.KIND_TYPE ?? []).filter(d => d.category === kind).map(d => d.label);
  /** A saved choice ({ key, text }) as its words: the shop's list first (its renames), then the words kept with it. */
  const fabricLabel = (type, choice, category = null) => {
    if (!choice || typeof choice !== 'object') return choice ?? null;
    const row = (data?.[type] ?? []).find(d => d.value === choice.key && (category == null || d.category === category));
    return row?.label ?? choice.text ?? String(choice.key ?? '').replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase());
  };

  const productTypes = data?.PRODUCT_TYPE?.map(p => ({
    value: p.value,
    label: p.label,
  })) ?? [];

  const categories = data?.CATEGORY?.map(c => c.value) ?? [];

  const dressByCategory = (data?.DRESS_TYPE ?? []).reduce((acc, item) => {
    const cat = item.category || 'WOMEN';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item.label);
    return acc;
  }, {});

  return {
    isLoading,
    isError,
    sizes,
    sizesByCategory,
    sizesFor,
    colors,
    materials,
    designTypes, occasions, weaves, patterns, borders, blouses,
    weavings, borderWidths, pallus, zaris, zariColours, kindTypesFor, fabricLabel,
    productTypes,
    categories,
    dressByCategory,
  };
}
