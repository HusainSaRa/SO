import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { OrderRow, StockItem, TransferRecord } from '../types';
import {
  clearAllStock,
  deleteStockItem,
  saveStockBatchWithSync,
  saveStockItem,
} from '../services/sheetService';
import { compareStockItems } from '../utils/stockSort';

interface StockPageProps {
  orders: OrderRow[];
  stockItems: StockItem[];
  transfers: TransferRecord[];
  loading: boolean;
  onStockUpdated: (next: StockItem[]) => void;
}

interface ComputedStockRow extends StockItem {
  saleQty: number;
  transferQty: number;
  sih: number;
  isWrong: boolean;
  diffLabel: string;
}

interface StockFormState {
  id: string;
  category: string;
  barcode: string;
  itemName: string;
  modelNumber: string;
  colour: string;
  size: string;
  rack: string;
  shopQty: string;
}

const emptyStockForm = (): StockFormState => ({
  id: '',
  category: '',
  barcode: '',
  itemName: '',
  modelNumber: '',
  colour: '',
  size: '',
  rack: '',
  shopQty: '0',
});

function norm(val: string | undefined | null): string {
  return String(val || '').trim().toUpperCase();
}

function normalizeHeaderKey(header: string): string {
  return String(header || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function lookupStockQty(
  map: Map<string, number>,
  model: string,
  colour: string,
  size: string
): number {
  if (!model) return 0;
  if (colour) {
    return size
      ? map.get(`${model}||${colour}||${size}`) || 0
      : map.get(`${model}||${colour}||*ANY*`) || 0;
  }
  return size
    ? map.get(`${model}||*ALL*||${size}`) || 0
    : map.get(`${model}||*ALL*||*ANY*`) || 0;
}

export const StockPage: React.FC<StockPageProps> = ({
  orders,
  stockItems,
  transfers,
  loading,
  onStockUpdated,
}) => {
  const [search, setSearch] = useState('');
  const [modelFilter, setModelFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [colourFilter, setColourFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OK' | 'WRONG'>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<StockFormState>(emptyStockForm);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [showUntracked, setShowUntracked] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Live UAE sales aggregation by Model Number + Colour + Size (excludes Cancelled & Returned orders)
  const { saleMap, soldCombos } = useMemo(() => {
    const map = new Map<string, number>();
    const comboMap = new Map<
      string,
      { modelNumber: string; colour: string; size: string; qty: number }
    >();

    for (const row of orders) {
      const status = String(row.hdposSaleStatus || '').trim().toLowerCase();
      if (status === 'cancelled' || status === 'returned') continue;

      const model = norm(row.modelNumber);
      if (!model) continue;

      const qty = Number(row.qty) || 0;
      if (qty === 0) continue;

      const colour = norm(row.colour);
      const s1 = norm(row.size);
      const s2 = norm(row.hdposSize);

      map.set(`${model}||*ALL*||*ANY*`, (map.get(`${model}||*ALL*||*ANY*`) || 0) + qty);
      if (colour) {
        map.set(`${model}||${colour}||*ANY*`, (map.get(`${model}||${colour}||*ANY*`) || 0) + qty);
      }

      if (s1) {
        map.set(`${model}||*ALL*||${s1}`, (map.get(`${model}||*ALL*||${s1}`) || 0) + qty);
        if (colour) {
          map.set(`${model}||${colour}||${s1}`, (map.get(`${model}||${colour}||${s1}`) || 0) + qty);
        }
        const comboKey1 = `${model}||${colour}||${s1}`;
        const existing1 = comboMap.get(comboKey1);
        comboMap.set(comboKey1, {
          modelNumber: row.modelNumber.trim(),
          colour: String(row.colour || '').trim(),
          size: row.size.trim(),
          qty: (existing1?.qty || 0) + qty,
        });
      }

      if (s2 && s2 !== s1) {
        map.set(`${model}||*ALL*||${s2}`, (map.get(`${model}||*ALL*||${s2}`) || 0) + qty);
        if (colour) {
          map.set(`${model}||${colour}||${s2}`, (map.get(`${model}||${colour}||${s2}`) || 0) + qty);
        }
        if (!s1) {
          const comboKey2 = `${model}||${colour}||${s2}`;
          const existing2 = comboMap.get(comboKey2);
          comboMap.set(comboKey2, {
            modelNumber: row.modelNumber.trim(),
            colour: String(row.colour || '').trim(),
            size: row.hdposSize.trim(),
            qty: (existing2?.qty || 0) + qty,
          });
        }
      }

      if (!s1 && !s2) {
        map.set(`${model}||*ALL*||`, (map.get(`${model}||*ALL*||`) || 0) + qty);
        if (colour) {
          map.set(`${model}||${colour}||`, (map.get(`${model}||${colour}||`) || 0) + qty);
        }
        const comboKeyEmpty = `${model}||${colour}||`;
        const existingEmpty = comboMap.get(comboKeyEmpty);
        comboMap.set(comboKeyEmpty, {
          modelNumber: row.modelNumber.trim(),
          colour: String(row.colour || '').trim(),
          size: '',
          qty: (existingEmpty?.qty || 0) + qty,
        });
      }
    }

    return {
      saleMap: map,
      soldCombos: Array.from(comboMap.values()).sort(compareStockItems),
    };
  }, [orders]);

  // Live UAE transfers aggregation by Model Number + Colour + Size (excludes Returned & Cancelled transfers)
  const transferMap = useMemo(() => {
    const map = new Map<string, number>();

    for (const tr of transfers) {
      const status = String(tr.status || '').trim().toLowerCase();
      if (status === 'returned' || status === 'cancelled') continue;

      const model = norm(tr.modelNumber);
      if (!model) continue;

      const qty = Number(tr.qty) || 0;
      if (qty === 0) continue;

      const colour = norm(tr.colour);
      const sizeKey = norm(tr.size);

      map.set(`${model}||*ALL*||*ANY*`, (map.get(`${model}||*ALL*||*ANY*`) || 0) + qty);
      if (colour) {
        map.set(`${model}||${colour}||*ANY*`, (map.get(`${model}||${colour}||*ANY*`) || 0) + qty);
      }

      if (sizeKey) {
        map.set(`${model}||*ALL*||${sizeKey}`, (map.get(`${model}||*ALL*||${sizeKey}`) || 0) + qty);
        if (colour) {
          map.set(`${model}||${colour}||${sizeKey}`, (map.get(`${model}||${colour}||${sizeKey}`) || 0) + qty);
        }
      } else {
        map.set(`${model}||*ALL*||`, (map.get(`${model}||*ALL*||`) || 0) + qty);
        if (colour) {
          map.set(`${model}||${colour}||`, (map.get(`${model}||${colour}||`) || 0) + qty);
        }
      }
    }

    return map;
  }, [transfers]);

  const computedRows = useMemo<ComputedStockRow[]>(() => {
    const rows = stockItems.map((item) => {
      const modelKey = norm(item.modelNumber);
      const colourKey = norm(item.colour);
      const sizeKey = norm(item.size);
      const shopQty = Number(item.shopQty) || 0;
      const saleQty = lookupStockQty(saleMap, modelKey, colourKey, sizeKey);
      const transferQty = lookupStockQty(transferMap, modelKey, colourKey, sizeKey);
      const sih = shopQty - saleQty - transferQty;
      const isWrong = sih < 0 || shopQty < 0;
      const diffLabel = isWrong
        ? `WRONG (${sih})`
        : sih > 0
          ? `OK (+${sih})`
          : 'OK (0)';

      return {
        ...item,
        colour: String(item.colour || ''),
        shopQty,
        saleQty,
        transferQty,
        sih,
        isWrong,
        diffLabel,
      };
    });

    return rows.sort(compareStockItems);
  }, [stockItems, saleMap, transferMap]);

  const untrackedSold = useMemo(() => {
    const trackedExact = new Set<string>();
    const trackedModelSizeAnyColour = new Set<string>();
    const trackedModelsWithoutSize = new Set<string>();

    for (const item of stockItems) {
      const m = norm(item.modelNumber);
      const c = norm(item.colour);
      const sz = norm(item.size);
      if (!m) continue;
      if (!sz && !c) {
        trackedModelsWithoutSize.add(m);
      } else if (c) {
        trackedExact.add(`${m}||${c}||${sz}`);
      } else {
        trackedModelSizeAnyColour.add(`${m}||${sz}`);
      }
    }

    return soldCombos.filter((combo) => {
      const m = norm(combo.modelNumber);
      const c = norm(combo.colour);
      const sz = norm(combo.size);
      if (trackedModelsWithoutSize.has(m)) return false;
      if (trackedModelSizeAnyColour.has(`${m}||${sz}`)) return false;
      if (trackedExact.has(`${m}||${c}||${sz}`)) return false;
      return true;
    });
  }, [stockItems, soldCombos]);

  const modelOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of stockItems) {
      const mod = String(item.modelNumber || '').trim();
      if (mod) set.add(mod);
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [stockItems]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of stockItems) {
      if (item.category.trim()) set.add(item.category.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [stockItems]);

  const colourOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of stockItems) {
      const col = String(item.colour || '').trim();
      if (col) set.add(col);
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [stockItems]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return computedRows.filter((row) => {
      if (modelFilter !== 'ALL' && row.modelNumber.trim().toLowerCase() !== modelFilter.toLowerCase()) {
        return false;
      }
      if (categoryFilter !== 'ALL' && row.category.trim() !== categoryFilter) {
        return false;
      }
      if (colourFilter !== 'ALL' && row.colour.trim().toLowerCase() !== colourFilter.toLowerCase()) {
        return false;
      }
      if (statusFilter === 'OK' && row.isWrong) return false;
      if (statusFilter === 'WRONG' && !row.isWrong) return false;
      if (!q) return true;
      return (
        row.category.toLowerCase().includes(q) ||
        row.barcode.toLowerCase().includes(q) ||
        row.itemName.toLowerCase().includes(q) ||
        row.modelNumber.toLowerCase().includes(q) ||
        row.colour.toLowerCase().includes(q) ||
        row.size.toLowerCase().includes(q) ||
        row.rack.toLowerCase().includes(q)
      );
    });
  }, [computedRows, search, modelFilter, categoryFilter, colourFilter, statusFilter]);

  const summary = useMemo(() => {
    let totalShop = 0;
    let totalSale = 0;
    let totalTransfer = 0;
    let totalSih = 0;
    let wrongCount = 0;
    for (const row of filteredRows) {
      totalShop += row.shopQty;
      totalSale += row.saleQty;
      totalTransfer += row.transferQty;
      totalSih += row.sih;
      if (row.isWrong) wrongCount += 1;
    }
    return {
      totalSkus: filteredRows.length,
      totalShop,
      totalSale,
      totalTransfer,
      totalSih,
      wrongCount,
    };
  }, [filteredRows]);

  const handleOpenAdd = (prefill?: { modelNumber?: string; colour?: string; size?: string }) => {
    setForm({
      ...emptyStockForm(),
      modelNumber: prefill?.modelNumber || '',
      colour: prefill?.colour || '',
      size: prefill?.size || '',
    });
    setFormOpen(true);
    setNotice(null);
  };

  const handleEditRow = (row: ComputedStockRow) => {
    setForm({
      id: row.id,
      category: row.category,
      barcode: row.barcode,
      itemName: row.itemName,
      modelNumber: row.modelNumber,
      colour: row.colour || '',
      size: row.size,
      rack: row.rack,
      shopQty: String(row.shopQty),
    });
    setFormOpen(true);
    setNotice(null);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.modelNumber.trim() && !form.barcode.trim() && !form.itemName.trim()) {
      setNotice({
        ok: false,
        text: 'Enter at least Model Number, Barcode, or Item Name before saving.',
      });
      return;
    }

    const modelKey = norm(form.modelNumber);
    const colourKey = norm(form.colour);
    const sizeKey = norm(form.size);
    const saleQty = lookupStockQty(saleMap, modelKey, colourKey, sizeKey);
    const transferQty = lookupStockQty(transferMap, modelKey, colourKey, sizeKey);

    const payload: StockItem & { saleQty?: number; transferQty?: number } = {
      id: form.id || `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category: form.category.trim(),
      barcode: form.barcode.trim(),
      itemName: form.itemName.trim(),
      modelNumber: form.modelNumber.trim(),
      colour: form.colour.trim(),
      size: form.size.trim(),
      rack: form.rack.trim(),
      shopQty: Number(form.shopQty) || 0,
      updatedAt: new Date().toISOString(),
      saleQty,
      transferQty,
    };

    const next = saveStockItem(payload);
    onStockUpdated(next);
    setForm(emptyStockForm());
    setFormOpen(false);
    setNotice({
      ok: true,
      text: `Saved ${payload.modelNumber || payload.itemName || payload.barcode}${payload.colour ? ` · ${payload.colour}` : ''} (Size: ${payload.size || 'Free'}) to Stock & syncing to Google Sheet.`,
    });
  };

  const handleQuickShopQtyChange = (row: ComputedStockRow, newQty: number) => {
    const payload: StockItem & { saleQty?: number; transferQty?: number } = {
      id: row.id,
      category: row.category,
      barcode: row.barcode,
      itemName: row.itemName,
      modelNumber: row.modelNumber,
      colour: row.colour || '',
      size: row.size,
      rack: row.rack,
      shopQty: newQty,
      updatedAt: new Date().toISOString(),
      saleQty: row.saleQty,
      transferQty: row.transferQty,
    };
    const next = saveStockItem(payload);
    onStockUpdated(next);
  };

  const handleDelete = (row: ComputedStockRow) => {
    const next = deleteStockItem(row.id);
    onStockUpdated(next);
    setNotice({
      ok: true,
      text: `Deleted ${row.modelNumber || row.itemName || row.barcode}${row.colour ? ` (${row.colour})` : ''} from Stock.`,
    });
  };

  const handleConfirmClearAll = async () => {
    setClearingAll(true);
    try {
      const res = await clearAllStock();
      onStockUpdated([]);
      setConfirmClearAll(false);
      setNotice({
        ok: true,
        text: res.syncedToSheet
          ? 'All UAE Stock rows cleared from app & Google Sheet UAE_Stock.'
          : `Cleared local UAE Stock rows.${res.message ? ` (${res.message})` : ''}`,
      });
    } finally {
      setClearingAll(false);
    }
  };

  const handleDownloadSample = () => {
    const sampleData = [
      {
        CATEGORY: 'Ladies Jalabiya',
        BARCODE: '89010001',
        ITEMNAME: 'Embroidered Jalabiya',
        'MODEL NUMBER': 'SP-101',
        COLOUR: 'Black',
        SIZE: 'XS',
        RACK: 'R-01',
        'SHOP QTY': 5,
      },
      {
        CATEGORY: 'Ladies Jalabiya',
        BARCODE: '89010002',
        ITEMNAME: 'Embroidered Jalabiya',
        'MODEL NUMBER': 'SP-101',
        COLOUR: 'Black',
        SIZE: 'S',
        RACK: 'R-01',
        'SHOP QTY': 8,
      },
      {
        CATEGORY: 'Ladies Jalabiya',
        BARCODE: '89010003',
        ITEMNAME: 'Embroidered Jalabiya',
        'MODEL NUMBER': 'SP-101',
        COLOUR: 'Maroon',
        SIZE: 'S',
        RACK: 'R-01',
        'SHOP QTY': 6,
      },
      {
        CATEGORY: 'Ladies Abaya',
        BARCODE: '89010004',
        ITEMNAME: 'Classic Crepe Abaya',
        'MODEL NUMBER': 'SP-102',
        COLOUR: 'Navy',
        SIZE: '52',
        RACK: 'R-02',
        'SHOP QTY': 10,
      },
      {
        CATEGORY: 'Ladies Abaya',
        BARCODE: '89010005',
        ITEMNAME: 'Classic Crepe Abaya',
        'MODEL NUMBER': 'SP-102',
        COLOUR: 'Navy',
        SIZE: '54',
        RACK: 'R-02',
        'SHOP QTY': 12,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'UAE_Stock_Template');
    XLSX.writeFile(wb, 'UAE_Stock_Import_Template.xlsx');
  };

  const handleExportExcel = () => {
    const exportData = filteredRows.map((row) => ({
      CATEGORY: row.category,
      BARCODE: row.barcode,
      ITEMNAME: row.itemName,
      'MODEL NUMBER': row.modelNumber,
      COLOUR: row.colour,
      SIZE: row.size,
      RACK: row.rack,
      'SHOP QTY': row.shopQty,
      'SALE QTY': row.saleQty,
      'TRANSFER QTY': row.transferQty,
      SIH: row.sih,
      DIFF: row.diffLabel,
    }));

    if (exportData.length === 0) {
      setNotice({ ok: false, text: 'No stock rows to export.' });
      return;
    }

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'UAE_Stock');
    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `UAE_Stock_${dateStamp}.xlsx`);
    setNotice({ ok: true, text: `Exported ${exportData.length} stock row(s) to Excel.` });
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setNotice(null);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        setNotice({ ok: false, text: 'Excel file has no sheets.' });
        return;
      }

      const sheet = wb.Sheets[firstSheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
      const headerKeywords = new Set([
        'CATEGORY',
        'CATEGROY',
        'CAT',
        'BARCODE',
        'BARCODENO',
        'ITEMNAME',
        'ITEM',
        'PRODUCTNAME',
        'MODELNUMBER',
        'MODELNO',
        'MODEL',
        'COLOUR',
        'COLOR',
        'COL',
        'COLR',
        'SHADE',
        'COLOURNAME',
        'COLORNAME',
        'SIZE',
        'HDPOSSIZE',
        'RACK',
        'SHOPQTY',
        'QTY',
        'QUANTITY',
        'STOCKQTY',
        'STOCK',
        'BALANCE',
      ]);

      let headerRowIndex = 0;
      let bestScore = -1;
      for (let r = 0; r < Math.min(15, matrix.length); r++) {
        const rowCells = Array.isArray(matrix[r]) ? matrix[r] : [];
        let score = 0;
        for (const cell of rowCells) {
          if (headerKeywords.has(normalizeHeaderKey(String(cell || '')))) {
            score += 1;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          headerRowIndex = r;
        }
      }

      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
        range: headerRowIndex,
      });

      if (rawRows.length === 0) {
        setNotice({ ok: false, text: 'Excel sheet is empty.' });
        return;
      }

      const cleanBarToken = (val: string): string => {
        const s = val.trim().toLowerCase();
        if (!s || s === '0' || s === '-' || s === '--' || s === 'na' || s === 'n/a' || s === 'none' || s === 'null' || s === 'nil') {
          return '';
        }
        return s;
      };

      const parseQtyVal = (rawVal: string): number => {
        const cleaned = rawVal.replace(/,/g, '').trim();
        if (!cleaned) return 0;
        const n = Number(cleaned);
        if (Number.isFinite(n)) return n;
        const parsed = parseFloat(cleaned);
        return Number.isFinite(parsed) ? parsed : 0;
      };

      const aggregatedMap = new Map<string, StockItem & { saleQty?: number; transferQty?: number }>();
      const nowIso = new Date().toISOString();
      let validExcelRows = 0;

      for (let i = 0; i < rawRows.length; i++) {
        const raw = rawRows[i];
        const normMap: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(raw)) {
          normMap[normalizeHeaderKey(key)] = val;
        }

        const getField = (...aliases: string[]): string => {
          for (const alias of aliases) {
            const val = normMap[alias];
            if (val !== undefined && val !== null && String(val).trim() !== '') {
              return String(val).trim();
            }
          }
          return '';
        };

        const category = getField('CATEGORY', 'CATEGROY', 'CAT', 'DEPT', 'DEPARTMENT', 'GROUP');
        const barcode = getField('BARCODE', 'BARCODENO', 'BARCODEID', 'EAN', 'UPC', 'CODE', 'SKU');
        const itemName = getField('ITEMNAME', 'ITEM', 'PRODUCTNAME', 'PRODUCT', 'DESCRIPTION', 'DESC', 'NAME');
        const modelNumber = getField('MODELNUMBER', 'MODELNO', 'MODEL', 'STYLE', 'STYLENO', 'DESIGN', 'DESIGNNO', 'ARTICLENO');
        const colour = getField('COLOUR', 'COLOR', 'COL', 'COLR', 'SHADE', 'COLOURNAME', 'COLORNAME', 'COLORWAY');
        const size = getField('SIZE', 'HDPOSSIZE', 'SIZES', 'SZ');
        const rack = getField('RACK', 'RACKNO', 'LOCATION', 'BIN', 'SHELF');
        const shopQtyStr = getField(
          'SHOPQTY',
          'QTY',
          'QUANTITY',
          'OPENINGQTY',
          'STOCKQTY',
          'STOCK',
          'BALANCE',
          'PHYSICALQTY',
          'AVAILABLEQTY',
          'CLOSINGQTY',
          'PCS',
          'TOTALQTY'
        );
        const shopQty = parseQtyVal(shopQtyStr);

        if (!category && !barcode && !itemName && !modelNumber && !colour && !size) continue;
        validExcelRows += 1;

        const barTok = cleanBarToken(barcode);
        const modTok = modelNumber.trim().toLowerCase();
        const colTok = colour.trim().toLowerCase();
        const sizeTok = size.trim().toLowerCase();
        const rackTok = rack.trim().toLowerCase();
        const nameTok = itemName.trim().toLowerCase();
        const variantTok = colTok ? `COL::${colTok}` : `ITEM::${nameTok}`;

        const dedupKey = barTok
          ? `BAR::${barTok}||MOD::${modTok}||${variantTok}||SIZE::${sizeTok}`
          : modTok
            ? `MOD::${modTok}||${variantTok}||SIZE::${sizeTok}||RACK::${rackTok}`
            : `ITEM::${nameTok}||${variantTok}||SIZE::${sizeTok}||RACK::${rackTok}||ROW::${i}`;

        const existingAgg = aggregatedMap.get(dedupKey);
        if (existingAgg) {
          existingAgg.shopQty += shopQty;
          if (!existingAgg.category && category) existingAgg.category = category;
          if (!existingAgg.itemName && itemName) existingAgg.itemName = itemName;
          if (!existingAgg.colour && colour) existingAgg.colour = colour;
          if (!existingAgg.rack && rack) existingAgg.rack = rack;
          if (!existingAgg.barcode && barcode) existingAgg.barcode = barcode;
        } else {
          const modelKey = norm(modelNumber);
          const colourKey = norm(colour);
          const sizeKey = norm(size);
          const saleQty = lookupStockQty(saleMap, modelKey, colourKey, sizeKey);
          const transferQty = lookupStockQty(transferMap, modelKey, colourKey, sizeKey);

          aggregatedMap.set(dedupKey, {
            id: `stk_imp_${Date.now()}_${i}`,
            category,
            barcode,
            itemName,
            modelNumber,
            colour,
            size,
            rack,
            shopQty,
            updatedAt: nowIso,
            saleQty,
            transferQty,
          });
        }
      }

      const parsedItems = Array.from(aggregatedMap.values()).sort(compareStockItems);
      if (parsedItems.length === 0) {
        setNotice({
          ok: false,
          text: 'Could not find matching columns (CATEGORY, BARCODE, ITEMNAME, MODEL NUMBER, COLOUR, SIZE, RACK, SHOP QTY).',
        });
        return;
      }

      const result = await saveStockBatchWithSync(parsedItems);
      onStockUpdated(result.items);
      if (result.syncedToSheet) {
        setNotice({
          ok: true,
          text: `Imported ${validExcelRows} Excel row(s) (${result.addedCount} new, ${result.updatedCount} updated; Total Stock: ${result.items.length}) & synced to Google Sheet UAE_Stock.`,
        });
      } else {
        setNotice({
          ok: false,
          text: `Imported ${validExcelRows} row(s) locally (${result.addedCount} new, ${result.updatedCount} updated), but Google Sheet sync issue: ${result.message || 'Check Apps Script'}`,
        });
      }
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to read Excel file.',
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Top KPI Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total SKUs
          </div>
          <div className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
            {summary.totalSkus}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Shop Qty
          </div>
          <div className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
            {summary.totalShop}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Sale Qty (Orders)
          </div>
          <div className="mt-1 text-xl font-extrabold text-blue-700 tabular-nums">
            {summary.totalSale}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Transfer Qty
          </div>
          <div className="mt-1 text-xl font-extrabold text-amber-700 tabular-nums">
            {summary.totalTransfer}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total SIH
          </div>
          <div
            className={`mt-1 text-xl font-extrabold tabular-nums ${
              summary.totalSih < 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {summary.totalSih}
          </div>
        </div>

        <div
          className={`rounded-lg border px-4 py-3 ${
            summary.wrongCount > 0
              ? 'border-red-200 bg-red-50'
              : 'border-emerald-200 bg-emerald-50'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Diff Alerts
          </div>
          <div
            className={`mt-1 text-xl font-extrabold tabular-nums ${
              summary.wrongCount > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {summary.wrongCount > 0 ? `${summary.wrongCount} Wrong` : 'All OK'}
          </div>
        </div>
      </div>

      {/* Controls & Excel Import / Export Toolbar */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search model, colour, size, barcode, rack..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            {modelOptions.length > 0 && (
              <select
                value={modelFilter}
                onChange={(e) => setModelFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-600 focus:outline-none max-w-[160px]"
              >
                <option value="ALL">All Models</option>
                {modelOptions.map((mod) => (
                  <option key={mod} value={mod}>
                    {mod}
                  </option>
                ))}
              </select>
            )}

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {colourOptions.length > 0 && (
              <select
                value={colourFilter}
                onChange={(e) => setColourFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="ALL">All Colours</option>
                {colourOptions.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'OK' | 'WRONG')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All Status</option>
              <option value="OK">Green (SIH OK)</option>
              <option value="WRONG">Red (Wrong / Minus)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportExcel}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleDownloadSample}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              title="Download Sample Excel Template"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" />
              <span>Sample Excel</span>
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{importing ? 'Importing & Syncing...' : 'Import Excel'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Excel</span>
            </button>
            {stockItems.length > 0 && !confirmClearAll && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                title="Clear all UAE stock rows before re-importing"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}
            {confirmClearAll && (
              <div className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-2.5 py-1">
                <span className="text-[11px] font-bold text-red-800">Delete all stock?</span>
                <button
                  type="button"
                  disabled={clearingAll}
                  onClick={handleConfirmClearAll}
                  className="rounded bg-red-700 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-red-800 disabled:opacity-60"
                >
                  {clearingAll ? 'Clearing...' : 'Yes, Clear'}
                </button>
                <button
                  type="button"
                  disabled={clearingAll}
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => handleOpenAdd()}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Add Stock</span>
            </button>
          </div>
        </div>

        {notice && (
          <div
            className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs font-semibold ${
              notice.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {notice.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{notice.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-current opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Unlisted Sold Models Banner */}
        {untrackedSold.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-amber-900">
                {untrackedSold.length} sold Model + Colour + Size item(s) in UAE Orders are not added in Stock yet.
              </span>
              <button
                type="button"
                onClick={() => setShowUntracked((v) => !v)}
                className="font-bold text-amber-800 underline hover:text-amber-950"
              >
                {showUntracked ? 'Hide List' : 'View & Quick Add'}
              </button>
            </div>
            {showUntracked && (
              <div className="mt-2 flex flex-wrap gap-2">
                {untrackedSold.slice(0, 30).map((u, idx) => (
                  <button
                    key={`${u.modelNumber}_${u.colour}_${u.size}_${idx}`}
                    type="button"
                    onClick={() =>
                      handleOpenAdd({
                        modelNumber: u.modelNumber,
                        colour: u.colour,
                        size: u.size,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-blue-500 hover:bg-blue-50"
                  >
                    <Plus className="h-3 w-3 text-blue-600" />
                    <span>
                      {u.modelNumber}
                      {u.colour ? ` · ${u.colour}` : ''} ({u.size || 'No Size'}) &middot; Sold: {u.qty}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Inline Add / Edit Form */}
        {formOpen && (
          <form
            onSubmit={handleSaveForm}
            className="rounded-md border border-blue-200 bg-blue-50/40 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-blue-900">
                {form.id ? 'Edit Stock Item' : 'Add New Stock Item'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setForm(emptyStockForm());
                }}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Category
                </label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  placeholder="Ladies Jalabiya"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Barcode
                </label>
                <input
                  type="text"
                  value={form.barcode}
                  onChange={(e) => setForm((p) => ({ ...p, barcode: e.target.value }))}
                  placeholder="89010001"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Item Name
                </label>
                <input
                  type="text"
                  value={form.itemName}
                  onChange={(e) => setForm((p) => ({ ...p, itemName: e.target.value }))}
                  placeholder="Item Name"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Model Number *
                </label>
                <input
                  type="text"
                  value={form.modelNumber}
                  onChange={(e) => setForm((p) => ({ ...p, modelNumber: e.target.value }))}
                  placeholder="SP-101"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Colour
                </label>
                <input
                  type="text"
                  value={form.colour}
                  onChange={(e) => setForm((p) => ({ ...p, colour: e.target.value }))}
                  placeholder="Black / Maroon / Navy"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Size
                </label>
                <input
                  type="text"
                  value={form.size}
                  onChange={(e) => setForm((p) => ({ ...p, size: e.target.value }))}
                  placeholder="XS-3XL / 52-60 / 1-6"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 uppercase"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Rack
                </label>
                <input
                  type="text"
                  value={form.rack}
                  onChange={(e) => setForm((p) => ({ ...p, rack: e.target.value }))}
                  placeholder="R-01"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Shop Qty
                </label>
                <input
                  type="number"
                  step={1}
                  value={form.shopQty}
                  onChange={(e) => setForm((p) => ({ ...p, shopQty: e.target.value }))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-blue-800 tabular-nums"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setForm(emptyStockForm());
                }}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-blue-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-800"
              >
                {form.id ? 'Update Stock Item' : 'Save Stock Item'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Main UAE Stock Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-300 bg-blue-50 text-xs font-extrabold text-slate-900">
              <th colSpan={7} className="px-3 py-2 text-right uppercase tracking-wider text-blue-900">
                <span>Subtotal</span>
                <span className="ml-2 text-[11px] font-semibold normal-case text-slate-600">
                  ({summary.totalSkus} SKU{summary.totalSkus === 1 ? '' : 's'})
                </span>
              </th>
              <th className="px-3 py-2 text-center tabular-nums text-slate-900 bg-slate-100/80">
                {summary.totalShop}
              </th>
              <th className="px-3 py-2 text-center tabular-nums text-blue-700 bg-blue-100/60">
                {summary.totalSale}
              </th>
              <th className="px-3 py-2 text-center tabular-nums text-amber-800 bg-amber-100/60">
                {summary.totalTransfer}
              </th>
              <th
                className={`px-3 py-2 text-center tabular-nums ${
                  summary.totalSih < 0
                    ? 'bg-red-100/80 text-red-700'
                    : 'bg-emerald-100/80 text-emerald-700'
                }`}
              >
                {summary.totalSih}
              </th>
              <th className="px-3 py-2 text-center">
                <span
                  className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                    summary.wrongCount > 0
                      ? 'border-red-300 bg-red-100 text-red-800'
                      : 'border-emerald-300 bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {summary.wrongCount > 0 ? `${summary.wrongCount} Wrong` : 'All OK'}
                </span>
              </th>
              <th className="px-3 py-2 text-center text-slate-400">—</th>
            </tr>
            <tr className="bg-slate-900 text-white text-left font-bold uppercase tracking-wider">
              <th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5">Barcode</th>
              <th className="px-3 py-2.5">Item Name</th>
              <th className="px-3 py-2.5">Model Number</th>
              <th className="px-3 py-2.5">Colour</th>
              <th className="px-3 py-2.5 text-center">Size</th>
              <th className="px-3 py-2.5 text-center">Rack</th>
              <th className="px-3 py-2.5 text-center">Shop Qty</th>
              <th className="px-3 py-2.5 text-center">Sale Qty</th>
              <th className="px-3 py-2.5 text-center">Transfer Qty</th>
              <th className="px-3 py-2.5 text-center">SIH</th>
              <th className="px-3 py-2.5 text-center">Diff</th>
              <th className="px-3 py-2.5 text-center w-24">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading && stockItems.length === 0 ? (
              <tr>
                <td colSpan={13} className="px-4 py-10 text-center text-slate-500">
                  Loading UAE Stock...
                </td>
              </tr>
            ) : filteredRows.length === 0 ? (
              <tr>
                <td colSpan={13} className="px-4 py-10 text-center text-slate-500">
                  No stock items found. Click <strong>Add Stock</strong> or <strong>Import Excel</strong> to get started.
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-700">
                    {row.category || '—'}
                  </td>
                  <td className="px-3 py-2 font-medium text-slate-600 tabular-nums">
                    {row.barcode || '—'}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-900">
                    {row.itemName || '—'}
                  </td>
                  <td className="px-3 py-2 font-bold text-slate-900">
                    {row.modelNumber || '—'}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-700">
                    {row.colour || '—'}
                  </td>
                  <td className="px-3 py-2 text-center font-bold text-slate-800 uppercase">
                    {row.size || '—'}
                  </td>
                  <td className="px-3 py-2 text-center font-medium text-slate-700">
                    {row.rack || '—'}
                  </td>
                  <td className="px-3 py-2 text-center tabular-nums">
                    <input
                      type="number"
                      step={1}
                      value={row.shopQty}
                      onChange={(e) =>
                        handleQuickShopQtyChange(row, Number(e.target.value) || 0)
                      }
                      aria-label={`Shop Qty for ${row.modelNumber} ${row.colour} ${row.size}`}
                      className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2 text-center font-bold text-blue-700 tabular-nums">
                    {row.saleQty}
                  </td>
                  <td className="px-3 py-2 text-center font-bold text-amber-700 tabular-nums">
                    {row.transferQty}
                  </td>
                  <td
                    className={`px-3 py-2 text-center font-extrabold tabular-nums ${
                      row.isWrong ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {row.sih}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 text-[11px] font-bold tabular-nums border ${
                        row.isWrong
                          ? 'border-red-300 bg-red-100 text-red-800'
                          : 'border-emerald-300 bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {row.diffLabel}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditRow(row)}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                        title="Edit Stock Item"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row)}
                        className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                        title="Delete Stock Item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
