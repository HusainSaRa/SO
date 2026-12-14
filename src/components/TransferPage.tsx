import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { OrderRow, StockItem, TransferRecord } from '../types';
import { deleteTransfer, saveTransfer } from '../services/sheetService';
import { compareStockItems } from '../utils/stockSort';

interface TransferPageProps {
  stockItems: StockItem[];
  orders: OrderRow[];
  transfers: TransferRecord[];
  loading: boolean;
  onTransfersUpdated: (next: TransferRecord[]) => void;
}

type TransferStatus = 'Transferred' | 'Returned' | 'Cancelled';

interface TransferFormState {
  id: string;
  transferNo: string;
  transferDate: string;
  toShop: string;
  barcode: string;
  category: string;
  itemName: string;
  modelNumber: string;
  colour: string;
  size: string;
  qty: string;
  note: string;
  status: TransferStatus;
  createdAt: string;
}

interface StockLiveItem extends StockItem {
  shopQty: number;
  saleQty: number;
  transferQty: number;
  sih: number;
}

interface QtyLimitPopupState {
  enteredQty: number;
  availableQty: number;
  modelNumber: string;
  colour: string;
  size: string;
}

function norm(val: string | undefined | null): string {
  return String(val || '').trim().toUpperCase();
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getPrefixForStatus(status: TransferStatus): 'SO' | 'SOR' | 'SOC' {
  if (status === 'Returned') return 'SOR';
  if (status === 'Cancelled') return 'SOC';
  return 'SO';
}

function suggestNextTransferNo(
  transfers: TransferRecord[],
  status: TransferStatus = 'Transferred',
  excludeId?: string
): string {
  const prefix = getPrefixForStatus(status);
  let maxNum = 0;

  for (const tr of transfers) {
    if (excludeId && tr.id === excludeId) continue;
    const raw = String(tr.transferNo || '').trim().toUpperCase();
    if (!raw) continue;

    let match: RegExpMatchArray | null = null;
    if (prefix === 'SOR') {
      match = raw.match(/^SOR[- ]?(\d+)$/);
    } else if (prefix === 'SOC') {
      match = raw.match(/^SOC[- ]?(\d+)$/);
    } else {
      match = raw.match(/^SO(?!R|C)[- ]?(\d+)$/);
    }

    if (match) {
      const n = Number(match[1]) || 0;
      if (n > maxNum) maxNum = n;
    }
  }

  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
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

export const TransferPage: React.FC<TransferPageProps> = ({
  stockItems,
  orders,
  transfers,
  loading,
  onTransfersUpdated,
}) => {
  const [search, setSearch] = useState('');
  const [shopFilter, setShopFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TransferStatus>('ALL');
  const [formOpen, setFormOpen] = useState(true);
  const [selectedStockId, setSelectedStockId] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [qtyLimitPopup, setQtyLimitPopup] = useState<QtyLimitPopupState | null>(null);

  const qtyInputRef = useRef<HTMLInputElement | null>(null);
  const popupOkBtnRef = useRef<HTMLButtonElement | null>(null);
  const isTransferNoManualRef = useRef(false);

  const [form, setForm] = useState<TransferFormState>(() => ({
    id: '',
    transferNo: suggestNextTransferNo(transfers, 'Transferred'),
    transferDate: getTodayIso(),
    toShop: '',
    barcode: '',
    category: '',
    itemName: '',
    modelNumber: '',
    colour: '',
    size: '',
    qty: '1',
    note: '',
    status: 'Transferred',
    createdAt: '',
  }));

  // Keep transferNo serial synced on initial async load when not manually edited
  useEffect(() => {
    if (!form.id && !isTransferNoManualRef.current) {
      const suggested = suggestNextTransferNo(transfers, form.status);
      setForm((prev) =>
        !prev.id && prev.transferNo !== suggested ? { ...prev, transferNo: suggested } : prev
      );
    }
  }, [transfers, form.id, form.status]);

  useEffect(() => {
    if (qtyLimitPopup) {
      window.setTimeout(() => {
        popupOkBtnRef.current?.focus();
      }, 20);
    }
  }, [qtyLimitPopup]);

  const focusTransferQty = () => {
    window.setTimeout(() => {
      qtyInputRef.current?.focus();
      qtyInputRef.current?.select();
    }, 20);
  };

  // Aggregate active UAE sales and transfers to compute live SIH per Model + Colour + Size
  const saleMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of orders) {
      const st = String(row.hdposSaleStatus || '').trim().toLowerCase();
      if (st === 'cancelled' || st === 'returned') continue;
      const model = norm(row.modelNumber);
      if (!model) continue;
      const qty = Number(row.qty) || 0;
      if (!qty) continue;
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
      }
      if (s2 && s2 !== s1) {
        map.set(`${model}||*ALL*||${s2}`, (map.get(`${model}||*ALL*||${s2}`) || 0) + qty);
        if (colour) {
          map.set(`${model}||${colour}||${s2}`, (map.get(`${model}||${colour}||${s2}`) || 0) + qty);
        }
      }
      if (!s1 && !s2) {
        map.set(`${model}||*ALL*||`, (map.get(`${model}||*ALL*||`) || 0) + qty);
        if (colour) {
          map.set(`${model}||${colour}||`, (map.get(`${model}||${colour}||`) || 0) + qty);
        }
      }
    }
    return map;
  }, [orders]);

  const transferMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const tr of transfers) {
      if (form.id && tr.id === form.id) continue;
      const st = String(tr.status || '').trim().toLowerCase();
      if (st === 'returned' || st === 'cancelled') continue;
      const model = norm(tr.modelNumber);
      if (!model) continue;
      const qty = Number(tr.qty) || 0;
      if (!qty) continue;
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
  }, [transfers, form.id]);

  const stockWithLiveSih = useMemo<StockLiveItem[]>(() => {
    const list = stockItems.map((item) => {
      const m = norm(item.modelNumber);
      const c = norm(item.colour);
      const s = norm(item.size);
      const shopQty = Number(item.shopQty) || 0;
      const saleQty = lookupStockQty(saleMap, m, c, s);
      const transferQty = lookupStockQty(transferMap, m, c, s);
      const sih = shopQty - saleQty - transferQty;
      return {
        ...item,
        colour: String(item.colour || ''),
        shopQty,
        saleQty,
        transferQty,
        sih,
      };
    });
    return list.sort(compareStockItems);
  }, [stockItems, saleMap, transferMap]);

  // Stock matches for the currently typed Model Number (exact first, then partial) — all colours & sizes sorted
  const modelStockSizes = useMemo<StockLiveItem[]>(() => {
    const mKey = norm(form.modelNumber);
    if (!mKey) return [];
    const exact = stockWithLiveSih.filter((s) => norm(s.modelNumber) === mKey);
    if (exact.length > 0) return exact;
    return stockWithLiveSih
      .filter((s) => norm(s.modelNumber).includes(mKey))
      .slice(0, 36);
  }, [stockWithLiveSih, form.modelNumber]);

  const matchedStockPreview = useMemo<StockLiveItem | null>(() => {
    const barcodeKey = norm(form.barcode);
    const modelKey = norm(form.modelNumber);
    const colourKey = norm(form.colour);
    const sizeKey = norm(form.size);
    if (!barcodeKey && !modelKey) return null;

    if (selectedStockId) {
      const byId = stockWithLiveSih.find((s) => s.id === selectedStockId);
      if (
        byId &&
        (!modelKey || norm(byId.modelNumber) === modelKey) &&
        (!colourKey || norm(byId.colour) === colourKey) &&
        (!sizeKey || norm(byId.size) === sizeKey)
      ) {
        return byId;
      }
    }

    if (modelKey && colourKey && sizeKey) {
      const exact = stockWithLiveSih.find(
        (s) =>
          norm(s.modelNumber) === modelKey &&
          norm(s.colour) === colourKey &&
          norm(s.size) === sizeKey
      );
      if (exact) return exact;
    }

    if (modelKey && sizeKey && !colourKey) {
      const sizeMatches = stockWithLiveSih.filter(
        (s) => norm(s.modelNumber) === modelKey && norm(s.size) === sizeKey
      );
      if (sizeMatches.length === 1) return sizeMatches[0];
    }

    if (barcodeKey) {
      const barMatches = stockWithLiveSih.filter(
        (s) =>
          norm(s.barcode) === barcodeKey &&
          (!colourKey || norm(s.colour) === colourKey) &&
          (!sizeKey || norm(s.size) === sizeKey)
      );
      if (barMatches.length === 1) return barMatches[0];
    }

    if (modelKey && !sizeKey && !colourKey) {
      const modelRows = stockWithLiveSih.filter((s) => norm(s.modelNumber) === modelKey);
      if (modelRows.length === 1) return modelRows[0];
    }

    return null;
  }, [stockWithLiveSih, selectedStockId, form.barcode, form.modelNumber, form.colour, form.size]);

  const shopSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const tr of transfers) {
      if (tr.toShop.trim()) set.add(tr.toShop.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [transfers]);

  const modelSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const s of stockItems) {
      if (s.modelNumber.trim()) set.add(s.modelNumber.trim());
    }
    for (const o of orders) {
      if (o.modelNumber.trim()) set.add(o.modelNumber.trim());
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [stockItems, orders]);

  const filteredTransfers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transfers.filter((tr) => {
      if (shopFilter !== 'ALL' && tr.toShop.trim() !== shopFilter) return false;
      if (statusFilter !== 'ALL' && tr.status !== statusFilter) return false;
      if (!q) return true;
      return (
        tr.transferNo.toLowerCase().includes(q) ||
        tr.toShop.toLowerCase().includes(q) ||
        tr.barcode.toLowerCase().includes(q) ||
        tr.category.toLowerCase().includes(q) ||
        tr.itemName.toLowerCase().includes(q) ||
        tr.modelNumber.toLowerCase().includes(q) ||
        String(tr.colour || '').toLowerCase().includes(q) ||
        tr.size.toLowerCase().includes(q) ||
        tr.note.toLowerCase().includes(q)
      );
    });
  }, [transfers, search, shopFilter, statusFilter]);

  const summary = useMemo(() => {
    let activeQty = 0;
    let returnedOrCancelled = 0;
    const shops = new Set<string>();
    for (const tr of filteredTransfers) {
      if (tr.toShop.trim()) shops.add(tr.toShop.trim().toLowerCase());
      if (tr.status === 'Transferred') {
        activeQty += Number(tr.qty) || 0;
      } else {
        returnedOrCancelled += 1;
      }
    }
    return {
      totalRecords: filteredTransfers.length,
      activeQty,
      returnedOrCancelled,
      uniqueShops: shops.size,
    };
  }, [filteredTransfers]);

  const resetForm = (nextTransfers: TransferRecord[] = transfers, nextStatus: TransferStatus = 'Transferred') => {
    isTransferNoManualRef.current = false;
    setSelectedStockId('');
    setForm({
      id: '',
      transferNo: suggestNextTransferNo(nextTransfers, nextStatus),
      transferDate: getTodayIso(),
      toShop: form.toShop,
      barcode: '',
      category: '',
      itemName: '',
      modelNumber: '',
      colour: '',
      size: '',
      qty: '1',
      note: '',
      status: nextStatus,
      createdAt: '',
    });
  };

  const applyStockItem = (item: StockLiveItem, shouldFocusQty = true) => {
    setSelectedStockId(item.id);
    setForm((prev) => ({
      ...prev,
      barcode: item.barcode || '',
      category: item.category || '',
      itemName: item.itemName || '',
      modelNumber: item.modelNumber || prev.modelNumber,
      colour: item.colour || '',
      size: item.size || '',
    }));
    if (shouldFocusQty) {
      focusTransferQty();
    }
  };

  const handleBarcodeChange = (val: string) => {
    const clean = norm(val);
    const matches = clean ? stockWithLiveSih.filter((s) => norm(s.barcode) === clean) : [];
    if (matches.length === 1) {
      const match = matches[0];
      setSelectedStockId(match.id);
      setForm((prev) => ({
        ...prev,
        barcode: val,
        category: match.category,
        itemName: match.itemName,
        modelNumber: match.modelNumber,
        colour: match.colour || '',
        size: match.size,
      }));
      focusTransferQty();
    } else if (matches.length > 1) {
      setSelectedStockId('');
      setForm((prev) => ({
        ...prev,
        barcode: val,
        category: matches[0].category || prev.category,
        itemName: matches[0].itemName || prev.itemName,
        modelNumber: matches[0].modelNumber || prev.modelNumber,
        colour: '',
        size: '',
      }));
    } else {
      setSelectedStockId('');
      setForm((prev) => ({ ...prev, barcode: val }));
    }
  };

  const handleModelChange = (nextModel: string) => {
    const mKey = norm(nextModel);
    if (!mKey) {
      setSelectedStockId('');
      setForm((prev) => ({
        ...prev,
        modelNumber: nextModel,
        colour: '',
        size: '',
        barcode: '',
        category: '',
        itemName: '',
      }));
      return;
    }

    const exactRows = stockWithLiveSih.filter((s) => norm(s.modelNumber) === mKey);
    if (exactRows.length === 1) {
      const only = exactRows[0];
      setSelectedStockId(only.id);
      setForm((prev) => ({
        ...prev,
        modelNumber: only.modelNumber || nextModel,
        colour: only.colour || '',
        size: only.size,
        barcode: only.barcode,
        category: only.category,
        itemName: only.itemName,
      }));
      focusTransferQty();
      return;
    }

    if (exactRows.length > 1) {
      const cKey = norm(form.colour);
      const sKey = norm(form.size);
      const fullMatches =
        cKey && sKey
          ? exactRows.filter((s) => norm(s.colour) === cKey && norm(s.size) === sKey)
          : sKey && !cKey
            ? exactRows.filter((s) => norm(s.size) === sKey)
            : [];

      if (fullMatches.length === 1) {
        const hit = fullMatches[0];
        setSelectedStockId(hit.id);
        setForm((prev) => ({
          ...prev,
          modelNumber: hit.modelNumber || nextModel,
          colour: hit.colour || '',
          size: hit.size,
          barcode: hit.barcode,
          category: hit.category,
          itemName: hit.itemName,
        }));
        focusTransferQty();
      } else {
        setSelectedStockId('');
        setForm((prev) => ({
          ...prev,
          modelNumber: nextModel,
          colour: '',
          size: '',
          barcode: '',
          category: exactRows[0].category || prev.category,
          itemName: exactRows[0].itemName || prev.itemName,
        }));
      }
      return;
    }

    setSelectedStockId('');
    setForm((prev) => ({ ...prev, modelNumber: nextModel }));
  };

  const handleColourChange = (nextColour: string) => {
    const mKey = norm(form.modelNumber);
    const cKey = norm(nextColour);
    const sKey = norm(form.size);

    const exactMatch =
      mKey && cKey && sKey
        ? stockWithLiveSih.find(
            (s) =>
              norm(s.modelNumber) === mKey &&
              norm(s.colour) === cKey &&
              norm(s.size) === sKey
          )
        : mKey && cKey
          ? (() => {
              const colRows = stockWithLiveSih.filter(
                (s) => norm(s.modelNumber) === mKey && norm(s.colour) === cKey
              );
              return colRows.length === 1 ? colRows[0] : undefined;
            })()
          : undefined;

    if (exactMatch) {
      setSelectedStockId(exactMatch.id);
      setForm((prev) => ({
        ...prev,
        colour: exactMatch.colour || nextColour,
        size: exactMatch.size || prev.size,
        barcode: exactMatch.barcode || prev.barcode,
        category: exactMatch.category || prev.category,
        itemName: exactMatch.itemName || prev.itemName,
      }));
      focusTransferQty();
    } else {
      setSelectedStockId('');
      setForm((prev) => ({ ...prev, colour: nextColour }));
    }
  };

  const handleSizeChange = (nextSize: string) => {
    const mKey = norm(form.modelNumber);
    const cKey = norm(form.colour);
    const sKey = norm(nextSize);

    const match =
      mKey && sKey
        ? (() => {
            if (cKey) {
              return stockWithLiveSih.find(
                (s) =>
                  norm(s.modelNumber) === mKey &&
                  norm(s.colour) === cKey &&
                  norm(s.size) === sKey
              );
            }
            const candidates = stockWithLiveSih.filter(
              (s) => norm(s.modelNumber) === mKey && norm(s.size) === sKey
            );
            return candidates.length === 1 ? candidates[0] : undefined;
          })()
        : undefined;

    if (match) {
      setSelectedStockId(match.id);
      setForm((prev) => ({
        ...prev,
        size: match.size || nextSize,
        colour: match.colour || prev.colour,
        barcode: match.barcode || prev.barcode,
        category: match.category || prev.category,
        itemName: match.itemName || prev.itemName,
      }));
      focusTransferQty();
    } else {
      setSelectedStockId('');
      setForm((prev) => ({ ...prev, size: nextSize }));
    }
  };

  const handleFormStatusChange = (nextStatus: TransferStatus) => {
    isTransferNoManualRef.current = false;
    setForm((prev) => {
      const currentNo = prev.transferNo.trim().toUpperCase();
      const isAutoSeries = /^(SO|SOR|SOC|TR)[-\s]?\d+$/i.test(currentNo) || !currentNo;
      return {
        ...prev,
        status: nextStatus,
        transferNo: isAutoSeries
          ? suggestNextTransferNo(transfers, nextStatus, prev.id)
          : prev.transferNo,
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(form.qty) || 0;
    if (!form.toShop.trim()) {
      setNotice({ ok: false, text: 'Enter the destination Shop Name (To Shop).' });
      return;
    }
    if (!form.modelNumber.trim() && !form.barcode.trim()) {
      setNotice({ ok: false, text: 'Search/Select a Model Number or Barcode from Stock.' });
      return;
    }
    if (qtyNum <= 0) {
      setNotice({ ok: false, text: 'Transfer Qty must be greater than 0.' });
      focusTransferQty();
      return;
    }

    if (form.status === 'Transferred' && matchedStockPreview && qtyNum > matchedStockPreview.sih) {
      setQtyLimitPopup({
        enteredQty: qtyNum,
        availableQty: matchedStockPreview.sih,
        modelNumber: matchedStockPreview.modelNumber || form.modelNumber,
        colour: matchedStockPreview.colour || form.colour,
        size: matchedStockPreview.size || form.size,
      });
      return;
    }

    const record: TransferRecord = {
      id: form.id || `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      transferNo: form.transferNo.trim() || suggestNextTransferNo(transfers, form.status, form.id),
      transferDate: form.transferDate || getTodayIso(),
      toShop: form.toShop.trim(),
      barcode: form.barcode.trim(),
      category: form.category.trim(),
      itemName: form.itemName.trim(),
      modelNumber: form.modelNumber.trim(),
      colour: form.colour.trim(),
      size: form.size.trim(),
      qty: qtyNum,
      note: form.note.trim(),
      status: form.status,
      createdAt: form.createdAt || new Date().toISOString(),
    };

    const next = saveTransfer(record);
    onTransfersUpdated(next);
    const isEdit = Boolean(form.id);
    resetForm(next, 'Transferred');
    setNotice({
      ok: true,
      text: isEdit
        ? `Updated ${record.transferNo} (${record.modelNumber}${record.colour ? ` · ${record.colour}` : ''} ${record.size ? `Size ${record.size}` : ''} x${record.qty}) & updated Stock SIH.`
        : `${record.transferNo}: Transferred ${record.qty} pc(s) of ${record.modelNumber}${record.colour ? ` · ${record.colour}` : ''} (${record.size || 'Free'}) to ${record.toShop}. Stock SIH updated.`,
    });
  };

  const handleEdit = (tr: TransferRecord) => {
    isTransferNoManualRef.current = true;
    setSelectedStockId('');
    setForm({
      id: tr.id,
      transferNo: tr.transferNo,
      transferDate: tr.transferDate || getTodayIso(),
      toShop: tr.toShop,
      barcode: tr.barcode,
      category: tr.category,
      itemName: tr.itemName,
      modelNumber: tr.modelNumber,
      colour: tr.colour || '',
      size: tr.size,
      qty: String(tr.qty),
      note: tr.note,
      status: tr.status,
      createdAt: tr.createdAt,
    });
    setFormOpen(true);
    setNotice(null);
  };

  const handleRowStatusChange = (tr: TransferRecord, nextStatus: TransferStatus) => {
    const targetPrefix = getPrefixForStatus(nextStatus);
    const rawNo = String(tr.transferNo || '').trim().toUpperCase();
    const matchesTargetPrefix =
      targetPrefix === 'SOR'
        ? rawNo.startsWith('SOR')
        : targetPrefix === 'SOC'
          ? rawNo.startsWith('SOC')
          : /^SO(?!R|C)/.test(rawNo);

    const updatedTransferNo = matchesTargetPrefix
      ? tr.transferNo
      : suggestNextTransferNo(transfers, nextStatus, tr.id);

    const next = saveTransfer({
      ...tr,
      transferNo: updatedTransferNo,
      status: nextStatus,
    });
    onTransfersUpdated(next);
    setNotice({
      ok: true,
      text:
        nextStatus === 'Transferred'
          ? `${updatedTransferNo} marked Transferred — ${tr.qty} pc(s) deducted from Stock SIH.`
          : `${updatedTransferNo} marked ${nextStatus} — ${tr.qty} pc(s) added back to Stock SIH.`,
    });
  };

  const handleDelete = (tr: TransferRecord) => {
    const next = deleteTransfer(tr.id);
    onTransfersUpdated(next);
    setNotice({
      ok: true,
      text: `Deleted ${tr.transferNo}. ${tr.qty} pc(s) restored to Stock SIH.`,
    });
  };

  const handleExportExcel = () => {
    if (filteredTransfers.length === 0) {
      setNotice({ ok: false, text: 'No transfer records to export.' });
      return;
    }
    const exportData = filteredTransfers.map((tr) => ({
      'TRANSFER NO': tr.transferNo,
      DATE: tr.transferDate,
      'TO SHOP': tr.toShop,
      CATEGORY: tr.category,
      BARCODE: tr.barcode,
      ITEMNAME: tr.itemName,
      'MODEL NUMBER': tr.modelNumber,
      COLOUR: tr.colour || '',
      SIZE: tr.size,
      QTY: tr.qty,
      STATUS: tr.status,
      NOTE: tr.note,
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'UAE_Transfers');
    const dateStamp = getTodayIso();
    XLSX.writeFile(wb, `UAE_Transfers_${dateStamp}.xlsx`);
    setNotice({ ok: true, text: `Exported ${exportData.length} transfer record(s) to Excel.` });
  };

  const qtyNum = Number(form.qty) || 0;
  const previewAfterTransferSih = matchedStockPreview
    ? form.status === 'Transferred'
      ? matchedStockPreview.sih - qtyNum
      : matchedStockPreview.sih
    : null;
  const isQtyOverAvailable =
    form.status === 'Transferred' &&
    Boolean(matchedStockPreview) &&
    qtyNum > (matchedStockPreview?.sih ?? 0);

  return (
    <div className="space-y-4">
      {/* KPI Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Transfers
          </div>
          <div className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
            {summary.totalRecords}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Transferred Qty (SO)
          </div>
          <div className="mt-1 text-xl font-extrabold text-amber-700 tabular-nums">
            {summary.activeQty}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Returned / Cancelled (SOR / SOC)
          </div>
          <div className="mt-1 text-xl font-extrabold text-emerald-700 tabular-nums">
            {summary.returnedOrCancelled}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Destination Shops
          </div>
          <div className="mt-1 text-xl font-extrabold text-blue-700 tabular-nums">
            {summary.uniqueShops}
          </div>
        </div>
      </div>

      {/* Controls & Form Section */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SO/SOR/SOC no, shop, model, colour, barcode..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <select
              value={shopFilter}
              onChange={(e) => setShopFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All Shops</option>
              {shopSuggestions.map((shop) => (
                <option key={shop} value={shop}>
                  {shop}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TransferStatus)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All Status</option>
              <option value="Transferred">Transferred (SO)</option>
              <option value="Returned">Returned (SOR)</option>
              <option value="Cancelled">Cancelled (SOC)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Excel</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (formOpen && !form.id) {
                  setFormOpen(false);
                } else {
                  resetForm();
                  setFormOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>{formOpen && !form.id ? 'Hide Form' : 'New Transfer'}</span>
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

        {/* Transfer Entry Form */}
        {formOpen && (
          <form
            onSubmit={handleSubmit}
            className="rounded-md border border-blue-200 bg-blue-50/40 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-blue-900">
                {form.id ? `Edit Transfer (${form.transferNo})` : 'Transfer Stock to Another Shop'}
              </h3>

              <div className="flex items-center gap-2">
                <select
                  value={selectedStockId}
                  onChange={(e) => {
                    const picked = stockWithLiveSih.find((s) => s.id === e.target.value);
                    if (picked) {
                      applyStockItem(picked, true);
                    } else {
                      setSelectedStockId('');
                    }
                  }}
                  className="rounded border border-blue-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 max-w-sm"
                >
                  <option value="">Quick Pick from UAE Stock...</option>
                  {stockWithLiveSih.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.modelNumber || s.barcode}
                      {s.colour ? ` · ${s.colour}` : ''} ({s.size || 'Free'}) — {s.itemName || s.category || 'Item'} [Avail: {s.sih}]
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setFormOpen(false);
                  }}
                  className="text-slate-500 hover:text-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Transfer No (SO / SOR / SOC)
                </label>
                <input
                  type="text"
                  value={form.transferNo}
                  onChange={(e) => {
                    isTransferNoManualRef.current = true;
                    setForm((p) => ({ ...p, transferNo: e.target.value }));
                  }}
                  placeholder="SO-0001"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 tabular-nums uppercase"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Date
                </label>
                <input
                  type="date"
                  value={form.transferDate}
                  onChange={(e) => setForm((p) => ({ ...p, transferDate: e.target.value }))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  To Shop *
                </label>
                <input
                  type="text"
                  list="transfer-shop-options"
                  value={form.toShop}
                  onChange={(e) => setForm((p) => ({ ...p, toShop: e.target.value }))}
                  placeholder="e.g. Dubai Mall / Sharjah Shop"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                />
                <datalist id="transfer-shop-options">
                  {shopSuggestions.map((shop) => (
                    <option key={shop} value={shop} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Model Search (Auto-Fetch Stock) *
                </label>
                <input
                  type="text"
                  list="transfer-model-options"
                  value={form.modelNumber}
                  onChange={(e) => handleModelChange(e.target.value)}
                  placeholder="Type Model No (e.g. SP-101)"
                  className="w-full rounded border border-blue-400 bg-white px-2.5 py-1.5 text-xs font-bold text-blue-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <datalist id="transfer-model-options">
                  {modelSuggestions.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Status
                </label>
                <select
                  value={form.status}
                  onChange={(e) => handleFormStatusChange(e.target.value as TransferStatus)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                >
                  <option value="Transferred">Transferred (SO — Minus Stock)</option>
                  <option value="Returned">Returned (SOR — Add Back)</option>
                  <option value="Cancelled">Cancelled (SOC — Add Back)</option>
                </select>
              </div>
            </div>

            {/* Available Colours, Sizes & Qty from UAE Stock for searched Model */}
            {form.modelNumber.trim() && (
              <div className="rounded border border-slate-200 bg-white p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                    <PackageCheck className="h-4 w-4 text-blue-700" />
                    <span>
                      Available Colours &amp; Sizes for &ldquo;{form.modelNumber.trim()}&rdquo;
                    </span>
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    Click a Colour + Size card to auto-fill details
                  </span>
                </div>

                {modelStockSizes.length === 0 ? (
                  <p className="text-xs font-medium text-amber-700">
                    No matching items found in UAE Stock for this Model Number. You can still enter fields manually.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto pr-1">
                    {modelStockSizes.map((s) => {
                      const isSelected =
                        matchedStockPreview?.id === s.id ||
                        (norm(form.modelNumber) === norm(s.modelNumber) &&
                          norm(form.colour) === norm(s.colour) &&
                          norm(form.size) === norm(s.size));
                      const outOfStock = s.sih <= 0;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => applyStockItem(s, true)}
                          className={`rounded border px-3 py-1.5 text-left text-xs transition-colors ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-600/20'
                              : outOfStock
                                ? 'border-red-200 bg-red-50/50 hover:bg-red-50'
                                : 'border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-slate-900">
                              {s.modelNumber}
                              {s.colour ? ` · ${s.colour}` : ''}
                              {' · '}
                              <span className="uppercase">Size {s.size || 'Free'}</span>
                            </span>
                            <span
                              className={`font-extrabold tabular-nums ${
                                outOfStock ? 'text-red-700' : 'text-emerald-700'
                              }`}
                            >
                              Avail: {s.sih}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-600">
                            {s.itemName || s.category || 'Item'}
                            {s.barcode ? ` · Barcode: ${s.barcode}` : ''}
                            {s.rack ? ` · Rack: ${s.rack}` : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Colour
                </label>
                <input
                  type="text"
                  value={form.colour}
                  onChange={(e) => handleColourChange(e.target.value)}
                  placeholder="Auto / Black / Maroon"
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
                  onChange={(e) => handleSizeChange(e.target.value)}
                  placeholder="Auto / XS-3XL / 52-60"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 uppercase"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Barcode (Auto-Fetch)
                </label>
                <input
                  type="text"
                  value={form.barcode}
                  onChange={(e) => handleBarcodeChange(e.target.value)}
                  placeholder="Auto / Scan barcode"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Category
                </label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  placeholder="Auto-fetched Category"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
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
                  placeholder="Auto-fetched Item Name"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Transfer Qty *
                </label>
                <input
                  ref={qtyInputRef}
                  type="number"
                  min={1}
                  step={1}
                  value={form.qty}
                  onChange={(e) => setForm((p) => ({ ...p, qty: e.target.value }))}
                  className={`w-full rounded border px-2.5 py-1.5 text-xs font-extrabold tabular-nums focus:outline-none focus:ring-2 ${
                    isQtyOverAvailable
                      ? 'border-red-500 bg-red-50 text-red-800 focus:ring-red-500/20'
                      : 'border-slate-300 bg-white text-amber-800 focus:border-blue-600 focus:ring-blue-600/20'
                  }`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Note / Requested By
                </label>
                <input
                  type="text"
                  value={form.note}
                  onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                  placeholder="Optional remark"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                />
              </div>
            </div>

            {/* Live Stock Impact Preview */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {matchedStockPreview ? (
                <div
                  className={`flex flex-wrap items-center gap-3 rounded border px-3 py-1.5 text-xs ${
                    isQtyOverAvailable
                      ? 'border-red-300 bg-red-50 text-red-900'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <span className="font-semibold text-slate-600">
                    Shop Qty: <strong className="text-slate-900 tabular-nums">{matchedStockPreview.shopQty}</strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="font-semibold text-slate-600">
                    Sale: <strong className="text-blue-700 tabular-nums">{matchedStockPreview.saleQty}</strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="font-semibold text-slate-600">
                    Other Transfers: <strong className="text-amber-700 tabular-nums">{matchedStockPreview.transferQty}</strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <span className="text-slate-800">
                      Available SIH: <span className="tabular-nums">{matchedStockPreview.sih}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                    <span
                      className={`tabular-nums ${
                        (previewAfterTransferSih ?? 0) < 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      After Transfer SIH: {previewAfterTransferSih}
                    </span>
                  </span>
                </div>
              ) : (
                <span className="text-xs text-slate-500">
                  Type a Model Number or Barcode to auto-fetch available colours, sizes &amp; stock SIH.
                </span>
              )}

              <div className="flex items-center gap-2 ml-auto">
                {form.id && (
                  <button
                    type="button"
                    onClick={() => resetForm()}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  className="rounded-md bg-blue-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-800"
                >
                  {form.id ? 'Update Transfer' : 'Transfer & Deduct Stock'}
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Transfers Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-900 text-white text-left font-bold uppercase tracking-wider">
              <th className="px-3 py-2.5">Transfer No</th>
              <th className="px-3 py-2.5">Date</th>
              <th className="px-3 py-2.5">To Shop</th>
              <th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5">Barcode</th>
              <th className="px-3 py-2.5">Item Name</th>
              <th className="px-3 py-2.5">Model Number</th>
              <th className="px-3 py-2.5">Colour</th>
              <th className="px-3 py-2.5 text-center">Size</th>
              <th className="px-3 py-2.5 text-center">Qty</th>
              <th className="px-3 py-2.5 text-center">Status</th>
              <th className="px-3 py-2.5">Note</th>
              <th className="px-3 py-2.5 text-center w-24">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading && transfers.length === 0 ? (
              <tr>
                <td colSpan={13} className="px-4 py-10 text-center text-slate-500">
                  Loading UAE Transfers...
                </td>
              </tr>
            ) : filteredTransfers.length === 0 ? (
              <tr>
                <td colSpan={13} className="px-4 py-10 text-center text-slate-500">
                  No stock transfers recorded yet. Fill the form above to transfer stock to another shop.
                </td>
              </tr>
            ) : (
              filteredTransfers.map((tr) => (
                <tr key={tr.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {tr.transferNo || '—'}
                  </td>
                  <td className="px-3 py-2 font-medium text-slate-600 tabular-nums whitespace-nowrap">
                    {tr.transferDate || '—'}
                  </td>
                  <td className="px-3 py-2 font-bold text-blue-800 whitespace-nowrap">
                    {tr.toShop || '—'}
                  </td>
                  <td className="px-3 py-2 font-medium text-slate-700">
                    {tr.category || '—'}
                  </td>
                  <td className="px-3 py-2 font-medium text-slate-600 tabular-nums">
                    {tr.barcode || '—'}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-900">
                    {tr.itemName || '—'}
                  </td>
                  <td className="px-3 py-2 font-bold text-slate-900">
                    {tr.modelNumber || '—'}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-700">
                    {tr.colour || '—'}
                  </td>
                  <td className="px-3 py-2 text-center font-bold text-slate-800 uppercase">
                    {tr.size || '—'}
                  </td>
                  <td className="px-3 py-2 text-center font-extrabold text-amber-700 tabular-nums">
                    {tr.qty}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <select
                      value={tr.status}
                      onChange={(e) => handleRowStatusChange(tr, e.target.value as TransferStatus)}
                      className={`rounded border px-2 py-0.5 text-[11px] font-bold focus:outline-none ${
                        tr.status === 'Transferred'
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : tr.status === 'Returned'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-slate-300 bg-slate-100 text-slate-700'
                      }`}
                    >
                      <option value="Transferred">Transferred (SO)</option>
                      <option value="Returned">Returned (SOR)</option>
                      <option value="Cancelled">Cancelled (SOC)</option>
                    </select>
                  </td>
                  <td className="px-3 py-2 text-slate-600 max-w-[180px] truncate" title={tr.note}>
                    {tr.note || '—'}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEdit(tr)}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                        title="Edit Transfer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(tr)}
                        className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                        title="Delete Transfer & Restore Stock"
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

      {/* More Than Available Qty Popup Modal */}
      {qtyLimitPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qty-limit-title"
        >
          <div className="w-full max-w-md rounded-lg border border-red-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="rounded-md bg-red-100 p-2 text-red-700 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 id="qty-limit-title" className="text-base font-extrabold text-red-900">
                  More Than Available Qty
                </h3>
                <p className="text-xs font-medium text-slate-700 leading-relaxed">
                  Entered Transfer Qty (<strong>{qtyLimitPopup.enteredQty}</strong>) is more than Available Stock Qty (<strong>{qtyLimitPopup.availableQty}</strong>) for{' '}
                  <strong>
                    {qtyLimitPopup.modelNumber}
                    {qtyLimitPopup.colour ? ` · ${qtyLimitPopup.colour}` : ''}
                    {qtyLimitPopup.size ? ` · Size ${qtyLimitPopup.size}` : ''}
                  </strong>
                  .
                </p>
                <p className="text-xs font-semibold text-red-700">
                  Please enter a Transfer Qty less than or equal to {Math.max(0, qtyLimitPopup.availableQty)}.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                ref={popupOkBtnRef}
                type="button"
                onClick={() => {
                  setQtyLimitPopup(null);
                  focusTransferQty();
                }}
                className="rounded-md bg-red-700 px-4 py-2 text-xs font-bold text-white hover:bg-red-800 focus:outline-none focus:ring-2 focus:ring-red-600"
              >
                OK — Go to Transfer Qty
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
