const GARMENT_SIZE_ORDER: Record<string, number> = {
  XXS: 10,
  '2XS': 10,
  XS: 20,
  S: 30,
  SMALL: 30,
  M: 40,
  MED: 40,
  MEDIUM: 40,
  L: 50,
  LARGE: 50,
  XL: 60,
  XXL: 70,
  '2XL': 70,
  XXXL: 80,
  '3XL': 80,
  XXXXL: 90,
  '4XL': 90,
  XXXXXL: 100,
  '5XL': 100,
  XXXXXXL: 110,
  '6XL': 110,
  '7XL': 120,
  '8XL': 130,
};

const FREE_SIZE_TOKENS = new Set([
  'FREE',
  'FREESIZE',
  'FREE SIZE',
  'ONE SIZE',
  'ONESIZE',
  'OS',
  'FS',
]);

function normalizeSizeToken(size: string | undefined | null): string {
  return String(size || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/^(\d)\s+XL$/, '$1XL');
}

function getSizeSortKey(size: string | undefined | null): {
  tier: number;
  numVal: number;
  text: string;
} {
  const token = normalizeSizeToken(size);
  if (!token) {
    return { tier: 99, numVal: Number.MAX_SAFE_INTEGER, text: '' };
  }

  const compact = token.replace(/\s+/g, '');
  if (GARMENT_SIZE_ORDER[compact] !== undefined) {
    return { tier: 0, numVal: GARMENT_SIZE_ORDER[compact], text: compact };
  }

  if (/^\d+(\.\d+)?$/.test(compact)) {
    return { tier: 1, numVal: Number(compact), text: compact };
  }

  if (FREE_SIZE_TOKENS.has(token) || FREE_SIZE_TOKENS.has(compact)) {
    return { tier: 3, numVal: 0, text: token };
  }

  return { tier: 2, numVal: 0, text: token };
}

export function compareSizeValues(
  aSize: string | undefined | null,
  bSize: string | undefined | null
): number {
  const a = getSizeSortKey(aSize);
  const b = getSizeSortKey(bSize);

  if (a.tier !== b.tier) {
    return a.tier - b.tier;
  }
  if (a.numVal !== b.numVal) {
    return a.numVal - b.numVal;
  }
  return a.text.localeCompare(b.text, undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

function compareTextEmptyLast(
  aVal: string | undefined | null,
  bVal: string | undefined | null
): number {
  const a = String(aVal || '').trim();
  const b = String(bVal || '').trim();
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

export function compareStockItems<
  T extends {
    modelNumber?: string;
    colour?: string;
    size?: string;
    rack?: string;
    barcode?: string;
    itemName?: string;
  },
>(a: T, b: T): number {
  const modelCmp = compareTextEmptyLast(a.modelNumber, b.modelNumber);
  if (modelCmp !== 0) return modelCmp;

  const colourCmp = compareTextEmptyLast(a.colour, b.colour);
  if (colourCmp !== 0) return colourCmp;

  const sizeCmp = compareSizeValues(a.size, b.size);
  if (sizeCmp !== 0) return sizeCmp;

  const nameCmp = compareTextEmptyLast(a.itemName, b.itemName);
  if (nameCmp !== 0) return nameCmp;

  const rackCmp = compareTextEmptyLast(a.rack, b.rack);
  if (rackCmp !== 0) return rackCmp;

  return compareTextEmptyLast(a.barcode, b.barcode);
}
