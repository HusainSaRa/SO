import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FilePlus2,
  History,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CommercialInvoiceItem,
  CommercialInvoiceRecord,
  OrderRow,
} from '../types';
import {
  DEFAULT_BRAND_LOGO,
  fetchCommercialInvoices,
  saveCommercialInvoice,
} from '../services/sheetService';

interface CommercialInvoicePageProps {
  orders: OrderRow[];
}

function createPresetItems(): CommercialInvoiceItem[] {
  return [
    {
      id: 'item_jalabiya',
      description: 'Ladies Jalabiya',
      countryOfOrigin: 'IND',
      hsCode: '62044300',
      uom: 'PCS',
      pcs: 0,
      price: 0,
      amount: 0,
      netWeight: 0,
      grossWeight: 0,
      hidden: false,
    },
    {
      id: 'item_abaya',
      description: 'Ladies Abaya',
      countryOfOrigin: 'IND',
      hsCode: '62044300',
      uom: 'PCS',
      pcs: 0,
      price: 0,
      amount: 0,
      netWeight: 0,
      grossWeight: 0,
      hidden: false,
    },
    {
      id: 'item_scarf',
      description: 'Ladies Scarf',
      countryOfOrigin: 'IND',
      hsCode: '62149000',
      uom: 'PCS',
      pcs: 0,
      price: 0,
      amount: 0,
      netWeight: 0,
      grossWeight: 0,
      hidden: false,
    },
  ];
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatCommercialDate(raw: string): string {
  if (!raw) return '—';
  const parsed = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatPriceDisplay(val: number): string {
  const num = Number(val) || 0;
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

function formatWeightSingle(val: number): string {
  const num = Number(val) || 0;
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function convertChunkUnder1000(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  if (n < 100) {
    const ten = Math.floor(n / 10);
    const rem = n % 10;
    return rem > 0 ? `${TENS[ten]}-${ONES[rem]}` : TENS[ten];
  }
  const hundred = Math.floor(n / 100);
  const rem = n % 100;
  return rem > 0
    ? `${ONES[hundred]} Hundred ${convertChunkUnder1000(rem)}`
    : `${ONES[hundred]} Hundred`;
}

function integerToWords(num: number): string {
  if (num === 0) return 'Zero';
  const scales = ['', 'Thousand', 'Million', 'Billion'];
  let n = Math.floor(num);
  let scaleIndex = 0;
  const parts: string[] = [];

  while (n > 0 && scaleIndex < scales.length) {
    const chunk = n % 1000;
    if (chunk > 0) {
      const chunkWords = convertChunkUnder1000(chunk);
      parts.unshift(scales[scaleIndex] ? `${chunkWords} ${scales[scaleIndex]}` : chunkWords);
    }
    n = Math.floor(n / 1000);
    scaleIndex += 1;
  }

  return parts.join(' ').trim();
}

function numberToAedWords(amount: number): string {
  const safe = Math.max(0, Number(amount) || 0);
  const totalFils = Math.round(safe * 100);
  const dirhams = Math.floor(totalFils / 100);
  const fils = totalFils % 100;

  const dirhamWords = `${integerToWords(dirhams)} AED`;
  if (fils > 0) {
    return `${dirhamWords} and ${integerToWords(fils)} Fils ONLY`;
  }
  return `${dirhamWords} ONLY`;
}

export const CommercialInvoicePage: React.FC<CommercialInvoicePageProps> = ({ orders }) => {
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayIso);
  const [customerName, setCustomerName] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerCountry, setCustomerCountry] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [modeOfShipment, setModeOfShipment] = useState('By Road');
  const [purposeOfSending, setPurposeOfSending] = useState('Online Purchase');
  const [awb, setAwb] = useState('');
  const [boxLength, setBoxLength] = useState('');
  const [boxWidth, setBoxWidth] = useState('');
  const [boxHeight, setBoxHeight] = useState('');
  const [applyVat, setApplyVat] = useState(false);
  const [autoHideZeroQty, setAutoHideZeroQty] = useState(true);
  const [presetItems, setPresetItems] = useState<CommercialInvoiceItem[]>(createPresetItems);
  const [invoiceItems, setInvoiceItems] = useState<CommercialInvoiceItem[]>([]);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  const [fetchStatus, setFetchStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [saveNotice, setSaveNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [savedList, setSavedList] = useState<CommercialInvoiceRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  useEffect(() => {
    let mounted = true;
    fetchCommercialInvoices().then((records) => {
      if (mounted) setSavedList(records);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Distinct HDPOS Invoice numbers available in UAE Data
  const hdposSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const row of orders) {
      const inv = (row.hdposInvoiceNumber || '').trim();
      if (inv && !seen.has(inv.toLowerCase())) {
        seen.add(inv.toLowerCase());
        list.push(inv);
      }
    }
    return list;
  }, [orders]);

  const applyLookupFromHdpos = (rawInvNo: string) => {
    const clean = rawInvNo.trim().toLowerCase();
    if (!clean) {
      setFetchStatus(null);
      return;
    }

    const matches = orders.filter(
      (o) => (o.hdposInvoiceNumber || '').trim().toLowerCase() === clean
    );

    if (matches.length === 0) {
      setFetchStatus({
        ok: false,
        text: 'HDPOS Invoice not found in UAE Data — enter customer details manually.',
      });
      return;
    }

    const first = matches[0];
    setCustomerName(first.customerName || '');
    setCustomerAddress(first.customerAddress || '');
    setCustomerCountry(first.customerCountry || 'UAE');
    setMobileNumber(first.mobileNumber || '');
    if (first.dateOfInvoice) {
      setInvoiceDate(first.dateOfInvoice);
    }

    setFetchStatus({
      ok: true,
      text: `Auto-fetched ${first.customerName || 'customer'} (${matches.length} order item${matches.length > 1 ? 's' : ''}).`,
    });
  };

  const handleInvoiceNumberChange = (val: string) => {
    setInvoiceNumber(val);
    setSaveNotice(null);
    const clean = val.trim().toLowerCase();
    if (!clean) {
      setFetchStatus(null);
      return;
    }
    const exactMatch = orders.some(
      (o) => (o.hdposInvoiceNumber || '').trim().toLowerCase() === clean
    );
    if (exactMatch) {
      applyLookupFromHdpos(val);
    } else {
      setFetchStatus(null);
    }
  };

  const updatePresetField = <K extends keyof CommercialInvoiceItem>(
    id: string,
    field: K,
    value: CommercialInvoiceItem[K]
  ) => {
    setPresetItems((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, [field]: value };
        if (field === 'pcs' || field === 'price') {
          const pcsNum = Number(field === 'pcs' ? value : next.pcs) || 0;
          const priceNum = Number(field === 'price' ? value : next.price) || 0;
          next.amount = Number((pcsNum * priceNum).toFixed(2));
        }
        return next;
      })
    );
  };

  const togglePresetHidden = (id: string) => {
    setPresetItems((prev) =>
      prev.map((row) => (row.id === id ? { ...row, hidden: !row.hidden } : row))
    );
  };

  const handleAddRowToInvoice = useCallback(
    (targetRowId?: string) => {
      const targetRow = targetRowId
        ? presetItems.find((r) => r.id === targetRowId)
        : undefined;

      const rowsToAdd =
        targetRow && !targetRow.hidden && (Number(targetRow.pcs) || 0) > 0
          ? [targetRow]
          : presetItems.filter((r) => !r.hidden && (Number(r.pcs) || 0) > 0);

      if (targetRow && targetRow.hidden) {
        setSaveNotice({
          ok: false,
          text: `"${targetRow.description}" is hidden. Click Hidden to show it first.`,
        });
        return;
      }

      if (rowsToAdd.length === 0) {
        setSaveNotice({
          ok: false,
          text: targetRow
            ? `Enter PCS (Qty) for "${targetRow.description}" before adding.`
            : 'Enter PCS (Qty) in any description row before clicking Add or pressing F2.',
        });
        return;
      }

      const addedIds = new Set(rowsToAdd.map((r) => r.id));
      const newInvoiceRows: CommercialInvoiceItem[] = rowsToAdd.map((row, index) => {
        const pcsNum = Number(row.pcs) || 0;
        const priceNum = Number(row.price) || 0;
        return {
          ...row,
          id: `comm_row_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
          pcs: pcsNum,
          price: priceNum,
          amount: Number((pcsNum * priceNum).toFixed(2)),
          netWeight: Number(row.netWeight) || 0,
          grossWeight: Number(row.grossWeight) || 0,
          hidden: false,
        };
      });

      setInvoiceItems((prev) => [...prev, ...newInvoiceRows]);
      setPresetItems((prev) =>
        prev.map((row) =>
          addedIds.has(row.id)
            ? { ...row, pcs: 0, price: 0, amount: 0, netWeight: 0, grossWeight: 0 }
            : row
        )
      );

      setSaveNotice({
        ok: true,
        text: `Added ${newInvoiceRows.map((r) => `${r.description} (${r.pcs} PCS @ ${formatPriceDisplay(r.price)} AED)`).join(', ')} to invoice. Fill next price & Add / F2 if needed.`,
      });
    },
    [presetItems]
  );

  const addHandlerRef = useRef(handleAddRowToInvoice);
  addHandlerRef.current = handleAddRowToInvoice;

  const activePresetIdRef = useRef(activePresetId);
  activePresetIdRef.current = activePresetId;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        addHandlerRef.current(activePresetIdRef.current || undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleInvoiceItemHidden = (id: string) => {
    setInvoiceItems((prev) =>
      prev.map((row) => (row.id === id ? { ...row, hidden: !row.hidden } : row))
    );
  };

  const removeInvoiceItem = (id: string) => {
    setInvoiceItems((prev) => prev.filter((row) => row.id !== id));
  };

  const visibleItems = useMemo(() => {
    return invoiceItems.filter((row) => {
      if (row.hidden) return false;
      if (autoHideZeroQty && (Number(row.pcs) || 0) <= 0) return false;
      return true;
    });
  }, [invoiceItems, autoHideZeroQty]);

  const totals = useMemo(() => {
    const totalPcs = visibleItems.reduce((sum, r) => sum + (Number(r.pcs) || 0), 0);
    const subTotal = Number(
      visibleItems.reduce((sum, r) => sum + (Number(r.amount) || 0), 0).toFixed(2)
    );
    const vatAmount = applyVat ? Number((subTotal * 0.05).toFixed(2)) : 0;
    const grandTotal = Number((subTotal + vatAmount).toFixed(2));
    const totalNetWeight = Number(
      visibleItems.reduce((sum, r) => sum + (Number(r.netWeight) || 0), 0).toFixed(2)
    );
    const totalGrossWeight = Number(
      visibleItems.reduce((sum, r) => sum + (Number(r.grossWeight) || 0), 0).toFixed(2)
    );
    const amountInWords = numberToAedWords(grandTotal);

    return {
      totalPcs,
      subTotal,
      vatAmount,
      grandTotal,
      totalNetWeight,
      totalGrossWeight,
      amountInWords,
    };
  }, [visibleItems, applyVat]);

  const resetForNewInvoice = () => {
    setInvoiceNumber('');
    setInvoiceDate(todayIso());
    setCustomerName('');
    setCustomerAddress('');
    setCustomerCountry('');
    setMobileNumber('');
    setModeOfShipment('By Road');
    setPurposeOfSending('Online Purchase');
    setAwb('');
    setBoxLength('');
    setBoxWidth('');
    setBoxHeight('');
    setApplyVat(false);
    setAutoHideZeroQty(true);
    setPresetItems(createPresetItems());
    setInvoiceItems([]);
    setActivePresetId(null);
    setFetchStatus(null);
  };

  const handleLoadSaved = (rec: CommercialInvoiceRecord) => {
    setInvoiceNumber(rec.invoiceNumber);
    setInvoiceDate(rec.invoiceDate || todayIso());
    setCustomerName(rec.customerName || '');
    setCustomerAddress(rec.customerAddress || '');
    setCustomerCountry(rec.customerCountry || '');
    setMobileNumber(rec.mobileNumber || '');
    setModeOfShipment(rec.modeOfShipment || 'By Road');
    setPurposeOfSending(rec.purposeOfSending || 'Online Purchase');
    setAwb(rec.awb || '');
    setBoxLength(rec.length || '');
    setBoxWidth(rec.width || '');
    setBoxHeight(rec.height || '');
    setApplyVat(Boolean(rec.applyVat));
    setPresetItems(createPresetItems());
    setInvoiceItems(Array.isArray(rec.items) ? rec.items : []);
    setFetchStatus({ ok: true, text: `Loaded saved Commercial Invoice ${rec.invoiceNumber}.` });
    setSaveNotice(null);
  };

  const handleSubmitAndPrint = () => {
    const cleanInv = invoiceNumber.trim();
    if (!cleanInv) {
      setSaveNotice({ ok: false, text: 'Please enter HDPOS Invoice Number before submitting.' });
      return;
    }

    // If user entered PCS in preset table without clicking Add yet, include those rows automatically
    const pendingPresetRows = presetItems
      .filter((r) => !r.hidden && (Number(r.pcs) || 0) > 0)
      .map((r, idx) => ({
        ...r,
        id: `comm_row_${Date.now()}_${idx}`,
        amount: Number(((Number(r.pcs) || 0) * (Number(r.price) || 0)).toFixed(2)),
        hidden: false,
      }));

    const effectiveAllItems =
      invoiceItems.length > 0 ? invoiceItems : pendingPresetRows;
    const effectiveVisible = effectiveAllItems.filter((row) => {
      if (row.hidden) return false;
      if (autoHideZeroQty && (Number(row.pcs) || 0) <= 0) return false;
      return true;
    });

    if (effectiveVisible.length === 0) {
      setSaveNotice({
        ok: false,
        text: 'Add at least one description row (click Add or press F2) before submitting.',
      });
      return;
    }

    if (invoiceItems.length === 0 && pendingPresetRows.length > 0) {
      setInvoiceItems(pendingPresetRows);
      setPresetItems((prev) =>
        prev.map((row) => ({
          ...row,
          pcs: 0,
          price: 0,
          amount: 0,
          netWeight: 0,
          grossWeight: 0,
        }))
      );
    }

    const totalPcs = effectiveVisible.reduce((sum, r) => sum + (Number(r.pcs) || 0), 0);
    const subTotal = Number(
      effectiveVisible.reduce((sum, r) => sum + (Number(r.amount) || 0), 0).toFixed(2)
    );
    const vatAmount = applyVat ? Number((subTotal * 0.05).toFixed(2)) : 0;
    const grandTotal = Number((subTotal + vatAmount).toFixed(2));
    const totalNetWeight = Number(
      effectiveVisible.reduce((sum, r) => sum + (Number(r.netWeight) || 0), 0).toFixed(2)
    );
    const totalGrossWeight = Number(
      effectiveVisible.reduce((sum, r) => sum + (Number(r.grossWeight) || 0), 0).toFixed(2)
    );
    const amountInWords = numberToAedWords(grandTotal);

    const record: CommercialInvoiceRecord = {
      id: `comm_${Date.now()}`,
      invoiceNumber: cleanInv,
      invoiceDate,
      customerName: customerName.trim(),
      customerAddress: customerAddress.trim(),
      customerCountry: customerCountry.trim(),
      mobileNumber: mobileNumber.trim(),
      modeOfShipment: modeOfShipment.trim() || 'By Road',
      purposeOfSending: purposeOfSending.trim() || 'Online Purchase',
      applyVat,
      items: effectiveAllItems,
      totalPcs,
      subTotal,
      vatAmount,
      grandTotal,
      totalNetWeight,
      totalGrossWeight,
      amountInWords,
      awb: awb.trim(),
      length: boxLength.trim(),
      width: boxWidth.trim(),
      height: boxHeight.trim(),
      savedAt: new Date().toISOString(),
    };

    setSaveNotice({ ok: true, text: `Saving ${cleanInv} to Google Sheet & opening print...` });

    saveCommercialInvoice(record)
      .then((res) => {
        setSavedList(res.records);
        setSaveNotice({
          ok: res.savedToSheet,
          text: `${res.message} Ready for next invoice.`,
        });
      })
      .catch((err) => {
        setSaveNotice({
          ok: false,
          text: err instanceof Error ? err.message : 'Unable to save Commercial Invoice.',
        });
      });

    const handleAfterPrint = () => {
      resetForNewInvoice();
    };
    window.addEventListener('afterprint', handleAfterPrint, { once: true });

    setTimeout(() => {
      window.print();
    }, 50);
  };

  const addressDisplayLines = useMemo(() => {
    const raw = customerAddress.trim();
    if (!raw) return [];
    if (raw.includes('\n')) {
      return raw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [customerAddress]);

  const filteredSavedList = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return savedList;
    return savedList.filter(
      (r) =>
        r.invoiceNumber.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.mobileNumber.toLowerCase().includes(q) ||
        r.customerCountry.toLowerCase().includes(q) ||
        (r.awb || '').toLowerCase().includes(q)
    );
  }, [savedList, historySearch]);

  const minTableRows = 5;
  const emptyFillerRows = Math.max(0, minTableRows - visibleItems.length);

  return (
    <div className="space-y-5 print:space-y-0">
      {/* Editor Controls (Hidden in Print) */}
      <section className="no-print rounded-lg border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              UAE Commercial Invoice Generator
            </h2>
            <p className="text-xs text-slate-500">
              Enter HDPOS Invoice Number to auto-fetch Customer Name, Date, Country &amp; Mobile from UAE Data, fill quantities/weights, then Submit &amp; Print.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <History className="h-3.5 w-3.5 text-slate-600" />
              <span>Saved Invoices ({savedList.length})</span>
            </button>
            <button
              type="button"
              onClick={resetForNewInvoice}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>New / Clear</span>
            </button>
          </div>
        </div>

        {/* Collapsible Saved Commercial Invoices Drawer */}
        {showHistory && (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                Saved UAE Commercial Invoices (click to load &amp; reprint)
              </span>
              <div className="relative w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search invoice, customer..."
                  className="w-full rounded border border-slate-300 bg-white py-1 pl-8 pr-2 text-xs text-slate-900"
                />
              </div>
            </div>
            {filteredSavedList.length === 0 ? (
              <p className="text-xs text-slate-500">No saved commercial invoices yet.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 max-h-48 overflow-y-auto">
                {filteredSavedList.map((rec) => (
                  <button
                    key={rec.id || rec.invoiceNumber}
                    type="button"
                    onClick={() => handleLoadSaved(rec)}
                    className="rounded border border-slate-200 bg-white p-2.5 text-left hover:border-blue-500 hover:bg-blue-50/40"
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-red-700 tabular-nums">{rec.invoiceNumber}</span>
                      <span className="text-slate-900 tabular-nums">
                        {Number(rec.grandTotal || 0).toFixed(2)} AED
                      </span>
                    </div>
                    <div className="mt-1 truncate text-xs font-medium text-slate-700">
                      {rec.customerName || '—'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {formatCommercialDate(rec.invoiceDate)} &middot; {rec.customerCountry || '—'}
                      {rec.awb ? ` · AWB: ${rec.awb}` : ''}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Top Input Grid: HDPOS Lookup + Manual Fields */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Invoice Number (HDPOS) *
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                list="hdpos-invoice-options"
                value={invoiceNumber}
                onChange={(e) => handleInvoiceNumberChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    applyLookupFromHdpos(invoiceNumber);
                  }
                }}
                placeholder="e.g. SO-I01994"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-red-700 placeholder:font-normal placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="button"
                onClick={() => applyLookupFromHdpos(invoiceNumber)}
                className="rounded-md border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 shrink-0"
              >
                Fetch
              </button>
            </div>
            <datalist id="hdpos-invoice-options">
              {hdposSuggestions.map((inv) => (
                <option key={inv} value={inv} />
              ))}
            </datalist>
            {fetchStatus && (
              <p
                className={`mt-1 text-[11px] font-medium ${
                  fetchStatus.ok ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {fetchStatus.text}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Invoice Date
            </label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Mode of Shipment
            </label>
            <input
              type="text"
              list="shipment-mode-options"
              value={modeOfShipment}
              onChange={(e) => setModeOfShipment(e.target.value)}
              placeholder="By Road"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <datalist id="shipment-mode-options">
              <option value="By Road" />
              <option value="By Air" />
              <option value="By Sea" />
              <option value="By Courier" />
            </datalist>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Purpose of Sending
            </label>
            <input
              type="text"
              value={purposeOfSending}
              onChange={(e) => setPurposeOfSending(e.target.value)}
              placeholder="Online Purchase"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Customer Name
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Auto-fetched or manual"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Country
            </label>
            <input
              type="text"
              value={customerCountry}
              onChange={(e) => setCustomerCountry(e.target.value)}
              placeholder="e.g. Qatar"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Mobile Number
            </label>
            <input
              type="text"
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              placeholder="+974..."
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="md:col-span-3 lg:col-span-1">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Customer Address (one line per comma/enter)
            </label>
            <textarea
              rows={2}
              value={customerAddress}
              onChange={(e) => setCustomerAddress(e.target.value)}
              placeholder="Area - 52, Street - 650, House No - 94, City - Doha"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        {/* Record-Only Tracking & Box Dimensions (Saved to Google Sheet — Not Printed on Commercial Invoice) */}
        <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Shipment Record Details (Google Sheet Only — Not Printed on Invoice)
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                AWB
              </label>
              <input
                type="text"
                value={awb}
                onChange={(e) => setAwb(e.target.value)}
                placeholder="Enter AWB number"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Length
              </label>
              <input
                type="text"
                value={boxLength}
                onChange={(e) => setBoxLength(e.target.value)}
                placeholder="e.g. 40"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Width
              </label>
              <input
                type="text"
                value={boxWidth}
                onChange={(e) => setBoxWidth(e.target.value)}
                placeholder="e.g. 30"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Height
              </label>
              <input
                type="text"
                value={boxHeight}
                onChange={(e) => setBoxHeight(e.target.value)}
                placeholder="e.g. 20"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>
        </div>

        {/* 3 Preset Description Items Table */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Description Items (Fill PCS, Price &amp; Weights, then click Add or press F2 — repeat for different prices)
            </h3>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={autoHideZeroQty}
                  onChange={(e) => setAutoHideZeroQty(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Hide rows without Qty (PCS = 0)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={applyVat}
                  onChange={(e) => setApplyVat(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Apply 5% VAT (Unchecked = 0.00)</span>
              </label>
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <th className="px-2.5 py-2 text-left">Description</th>
                  <th className="px-2 py-2 text-center w-20">Origin</th>
                  <th className="px-2 py-2 text-center w-24">HS Code</th>
                  <th className="px-2 py-2 text-center w-16">UOM</th>
                  <th className="px-2 py-2 text-center w-20">PCS (Qty)</th>
                  <th className="px-2 py-2 text-center w-24">Price (AED)</th>
                  <th className="px-2 py-2 text-center w-24">Amount (AED)</th>
                  <th className="px-2 py-2 text-center w-24">Net Wt (KG)</th>
                  <th className="px-2 py-2 text-center w-24">Gross Wt (KG)</th>
                  <th className="px-2 py-2 text-center w-24">Show / Hide</th>
                  <th className="px-2 py-2 text-center w-28">Add (F2)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {presetItems.map((row) => {
                  const isActiveRow = activePresetId === row.id;
                  return (
                    <tr
                      key={row.id}
                      onFocusCapture={() => setActivePresetId(row.id)}
                      className={
                        row.hidden
                          ? 'bg-slate-50/80 opacity-50'
                          : isActiveRow
                            ? 'bg-blue-50/40'
                            : 'bg-white'
                      }
                    >
                      <td className="px-2.5 py-1.5 font-semibold text-slate-900">
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) => updatePresetField(row.id, 'description', e.target.value)}
                          className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-900"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          value={row.countryOfOrigin}
                          onChange={(e) =>
                            updatePresetField(row.id, 'countryOfOrigin', e.target.value)
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 text-center text-xs"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          value={row.hsCode}
                          onChange={(e) => updatePresetField(row.id, 'hsCode', e.target.value)}
                          className="w-full rounded border border-slate-200 px-2 py-1 text-center text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          value={row.uom}
                          onChange={(e) => updatePresetField(row.id, 'uom', e.target.value)}
                          className="w-full rounded border border-slate-200 px-2 py-1 text-center text-xs"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={row.pcs || ''}
                          onChange={(e) =>
                            updatePresetField(row.id, 'pcs', Number(e.target.value) || 0)
                          }
                          placeholder="0"
                          className="w-full rounded border border-slate-300 px-2 py-1 text-center text-xs font-bold text-blue-800 tabular-nums"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={row.price || ''}
                          onChange={(e) =>
                            updatePresetField(row.id, 'price', Number(e.target.value) || 0)
                          }
                          placeholder="0"
                          className="w-full rounded border border-slate-300 px-2 py-1 text-center text-xs font-semibold tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-center font-bold text-slate-900 tabular-nums">
                        {Number(row.amount || 0).toFixed(2)}
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={row.netWeight || ''}
                          onChange={(e) =>
                            updatePresetField(row.id, 'netWeight', Number(e.target.value) || 0)
                          }
                          placeholder="0"
                          className="w-full rounded border border-slate-200 px-2 py-1 text-center text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={row.grossWeight || ''}
                          onChange={(e) =>
                            updatePresetField(row.id, 'grossWeight', Number(e.target.value) || 0)
                          }
                          placeholder="0"
                          className="w-full rounded border border-slate-200 px-2 py-1 text-center text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => togglePresetHidden(row.id)}
                          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold border ${
                            row.hidden
                              ? 'border-slate-300 bg-slate-200 text-slate-700'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {row.hidden ? (
                            <>
                              <EyeOff className="h-3 w-3" />
                              <span>Hidden</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3 w-3" />
                              <span>Hide</span>
                            </>
                          )}
                        </button>
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          disabled={row.hidden}
                          onClick={() => handleAddRowToInvoice(row.id)}
                          className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap"
                          title="Add this row to invoice below (F2)"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add (F2)</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Added Invoice Rows List (Editable / Hide / Remove before print) */}
          {invoiceItems.length > 0 && (
            <div className="rounded-md border border-blue-200 bg-blue-50/40 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-900">
                  Added Rows in Invoice Below ({visibleItems.length} visible / {invoiceItems.length} total)
                </span>
                <button
                  type="button"
                  onClick={() => setInvoiceItems([])}
                  className="text-[11px] font-semibold text-red-700 hover:underline"
                >
                  Clear All Rows
                </button>
              </div>
              <div className="divide-y divide-blue-100 rounded border border-blue-200 bg-white text-xs">
                {invoiceItems.map((row, idx) => (
                  <div
                    key={row.id}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 ${
                      row.hidden ? 'opacity-50 bg-slate-50' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-3 tabular-nums">
                      <span className="font-bold text-slate-500">#{idx + 1}</span>
                      <span className="font-bold text-slate-900">{row.description}</span>
                      <span className="text-slate-600">
                        {row.pcs} {row.uom} &times; {formatPriceDisplay(row.price)} AED ={' '}
                        <strong className="text-slate-900">{Number(row.amount || 0).toFixed(2)} AED</strong>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Net: {formatWeightSingle(row.netWeight)} KG &middot; Gross: {Number(row.grossWeight || 0).toFixed(1)} KG
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleInvoiceItemHidden(row.id)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {row.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        <span>{row.hidden ? 'Hidden' : 'Hide'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeInvoiceItem(row.id)}
                        className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                        title="Remove row from invoice"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Submit & Print Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <div className="text-xs">
            {saveNotice ? (
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  saveNotice.ok ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {saveNotice.ok && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                <span>{saveNotice.text}</span>
              </span>
            ) : (
              <span className="text-slate-500">
                Visible rows on invoice: <strong className="text-slate-800">{visibleItems.length}</strong> &middot; Grand Total:{' '}
                <strong className="text-slate-900 tabular-nums">{totals.grandTotal.toFixed(2)} AED</strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetForNewInvoice}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>Ready New Invoice</span>
            </button>
            <button
              type="button"
              onClick={handleSubmitAndPrint}
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2 text-xs font-bold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Printer className="h-4 w-4" />
              <span>Submit, Save to Sheet &amp; Print</span>
            </button>
          </div>
        </div>
      </section>

      {/* EXACT COMMERCIAL INVOICE PRINTABLE DOCUMENT */}
      <div className="overflow-x-auto print:overflow-visible">
        <article className="commercial-print-sheet min-w-[900px] print:min-w-0 print:w-full max-w-[980px] mx-auto bg-white text-[#0a0a0a] border border-slate-300 print:border-0 p-5 print:p-2 shadow-sm font-serif">
          {/* Top Bilingual Company Header */}
          <div className="grid grid-cols-12 items-start gap-2 pb-2">
            {/* Left English Address */}
            <div className="col-span-5 text-left leading-tight">
              <h2 className="text-[19px] font-extrabold tracking-tight text-[#15803d]">
                SARA PLAZA TRADING CO. L.L.C.
              </h2>
              <p className="mt-0.5 text-[12px] font-bold text-[#0a0a0a]">
                Tel. : +971-4-2250882
              </p>
              <p className="text-[11px] font-bold text-[#0a0a0a]">
                Fax : +971-4-2252881, P.O. Box : 172616
              </p>
              <p className="text-[11px] font-bold text-[#0a0a0a]">
                #207 - Zarooni Building
              </p>
              <p className="text-[11px] font-bold text-[#0a0a0a]">
                Near Dubai City Of Gold, Deira, Dubai-U.A.E.
              </p>
              <p className="text-[11px] font-bold text-[#0a0a0a]">
                E-mail : Sales@saraplazaonline.com
              </p>
              <p className="text-[11px] font-bold text-[#0a0a0a]">
                Website : www.SaraArabia.com
              </p>
            </div>

            {/* Center Sara Logo */}
            <div className="col-span-2 flex justify-center items-start pt-0.5">
              <img
                src={DEFAULT_BRAND_LOGO}
                alt="Sara Logo"
                className="h-[82px] w-[72px] object-contain"
              />
            </div>

            {/* Right Arabic Address */}
            <div className="col-span-5 text-right leading-tight" dir="rtl">
              <h2 className="text-[19px] font-extrabold text-[#15803d]">
                شركة سارة بلازا للتجارة (ذ.م.م.)
              </h2>
              <p className="mt-0.5 text-[12px] font-bold text-[#0a0a0a]">
                هاتف : ٩٧١-٤-٢٢٥٠٨٨٢+
              </p>
              <p className="text-[11px] font-bold text-[#0a0a0a]">
                فاكس : ٩٧١-٤-٢٢٨٠٨٨١+، ص.ب : ١٧٢٦١٦
              </p>
              <p className="text-[11px] font-bold text-[#0a0a0a]">
                #٢٠٧، بناية الزرعوني
              </p>
              <p className="text-[11px] font-bold text-[#0a0a0a]">
                قرب دبي مدينة الذهب، ديرة - دبي - ا.ع.م.
              </p>
              <p className="text-[11px] font-bold text-[#0a0a0a]">
                البريد الإلكتروني : Sales@saraplazaonline.com
              </p>
              <p className="text-[11px] font-bold text-[#0a0a0a]">
                الموقع : www.SaraArabia.com
              </p>
            </div>
          </div>

          {/* Commercial Invoice Double-Line Title Banner */}
          <div className="border-y-[3px] border-double border-[#0a0a0a] py-0.5 text-center">
            <h3 className="text-[13px] font-extrabold text-[#0a0a0a]">
              Commercial Invoice
            </h3>
          </div>

          {/* Customer Box + Invoice Metadata Boxes */}
          <div className="mt-4 grid grid-cols-12 gap-5 items-stretch px-4">
            {/* Left Customer Details Double-Border Box */}
            <div className="col-span-5 border-[3px] border-double border-[#0a0a0a] flex flex-col">
              <div className="border-b border-dashed border-[#6b7280] px-3 py-1.5 text-center text-[13px] font-bold text-[#0a0a0a]">
                {customerName || '—'}
              </div>
              <div className="flex-1 px-3 py-2 text-center text-[12.5px] font-bold leading-snug text-[#0a0a0a] flex flex-col justify-center">
                {addressDisplayLines.map((line, idx) => (
                  <p key={idx}>{line}</p>
                ))}
                {customerCountry && <p>Country - {customerCountry}</p>}
                {mobileNumber && <p className="tabular-nums">Mobile - {mobileNumber}</p>}
                {!addressDisplayLines.length && !customerCountry && !mobileNumber && (
                  <p className="text-slate-400 font-normal">Customer details</p>
                )}
              </div>
            </div>

            <div className="col-span-1" />

            {/* Right Invoice Number / Date / Mode of Shipment */}
            <div className="col-span-6 grid grid-cols-2 gap-6">
              {/* Labels Column */}
              <div className="border-[3px] border-double border-[#0a0a0a] flex flex-col text-[12.5px] font-bold text-[#0a0a0a]">
                <div className="border-b border-dashed border-[#6b7280] px-2 py-2.5 text-center">
                  Invoice Number:
                </div>
                <div className="flex-1 border-b border-[#0a0a0a] px-2 py-5 text-center flex items-center justify-center">
                  Invoice Date:
                </div>
                <div className="px-2 py-1.5 text-center">
                  Mode of Shipment:
                </div>
              </div>

              {/* Values Column */}
              <div className="border-[3px] border-double border-[#0a0a0a] flex flex-col text-[12.5px] font-bold">
                <div className="border-b border-dashed border-[#6b7280] px-2 py-2.5 text-center text-[14px] font-extrabold text-[#dc2626] tabular-nums">
                  {invoiceNumber || '—'}
                </div>
                <div className="flex-1 border-b border-[#0a0a0a] px-2 py-5 text-center text-[#0a0a0a] flex items-center justify-center tabular-nums">
                  {formatCommercialDate(invoiceDate)}
                </div>
                <div className="px-2 py-1.5 text-center text-[#0a0a0a]">
                  {modeOfShipment || 'By Road'}
                </div>
              </div>
            </div>
          </div>

          {/* Main 10-Column Items Table */}
          <div className="mt-10">
            <table className="w-full border-collapse border-[3px] border-double border-[#0a0a0a] text-[12px] text-[#0a0a0a]">
              <thead>
                <tr className="border-b-[2px] border-[#0a0a0a] text-center font-bold leading-tight">
                  <th className="w-10 border-r border-dashed border-[#6b7280] px-1 py-1.5">
                    S.No.
                  </th>
                  <th className="border-r border-dashed border-[#6b7280] px-2 py-1.5">
                    Description
                  </th>
                  <th className="w-16 border-r border-dashed border-[#6b7280] px-1 py-1.5">
                    Country of Origin
                  </th>
                  <th className="w-20 border-r border-dashed border-[#6b7280] px-1 py-1.5">
                    HS Code
                  </th>
                  <th className="w-12 border-r border-dashed border-[#6b7280] px-1 py-1.5">
                    UOM
                  </th>
                  <th className="w-12 border-r border-dashed border-[#6b7280] px-1 py-1.5">
                    PCS
                  </th>
                  <th className="w-20 border-r border-dashed border-[#6b7280] px-1 py-1.5">
                    Price (AED)
                  </th>
                  <th className="w-20 border-r border-dashed border-[#6b7280] px-1 py-1.5">
                    Amount (AED)
                  </th>
                  <th className="w-20 border-r border-dashed border-[#6b7280] px-1 py-1.5">
                    Net Weight (KG)
                  </th>
                  <th className="w-20 px-1 py-1.5">
                    Gross Weight (KG)
                  </th>
                </tr>
              </thead>
              <tbody className="font-bold text-center tabular-nums">
                {visibleItems.map((item, idx) => (
                  <tr key={item.id} className="border-b border-dashed border-[#6b7280]">
                    <td className="border-r border-dashed border-[#6b7280] py-1.5 px-1">
                      {idx + 1}
                    </td>
                    <td className="border-r border-dashed border-[#6b7280] py-1.5 px-2">
                      {item.description}
                    </td>
                    <td className="border-r border-dashed border-[#6b7280] py-1.5 px-1">
                      {item.countryOfOrigin}
                    </td>
                    <td className="border-r border-dashed border-[#6b7280] py-1.5 px-1">
                      {item.hsCode}
                    </td>
                    <td className="border-r border-dashed border-[#6b7280] py-1.5 px-1">
                      {item.uom}
                    </td>
                    <td className="border-r border-dashed border-[#6b7280] py-1.5 px-1">
                      {item.pcs}
                    </td>
                    <td className="border-r border-dashed border-[#6b7280] py-1.5 px-1">
                      {formatPriceDisplay(item.price)}
                    </td>
                    <td className="border-r border-dashed border-[#6b7280] py-1.5 px-1">
                      {Number(item.amount || 0).toFixed(2)}
                    </td>
                    <td className="border-r border-dashed border-[#6b7280] py-1.5 px-1">
                      {formatWeightSingle(item.netWeight)}
                    </td>
                    <td className="py-1.5 px-1">
                      {Number(item.grossWeight || 0).toFixed(1)}
                    </td>
                  </tr>
                ))}

                {Array.from({ length: emptyFillerRows }).map((_, idx) => (
                  <tr
                    key={`comm_empty_${idx}`}
                    className="h-[24px] border-b border-dashed border-[#6b7280]"
                  >
                    <td className="border-r border-dashed border-[#6b7280]" />
                    <td className="border-r border-dashed border-[#6b7280]" />
                    <td className="border-r border-dashed border-[#6b7280]" />
                    <td className="border-r border-dashed border-[#6b7280]" />
                    <td className="border-r border-dashed border-[#6b7280]" />
                    <td className="border-r border-dashed border-[#6b7280]" />
                    <td className="border-r border-dashed border-[#6b7280]" />
                    <td className="border-r border-dashed border-[#6b7280]" />
                    <td className="border-r border-dashed border-[#6b7280]" />
                    <td />
                  </tr>
                ))}

                {/* Total Row */}
                <tr className="border-t border-[#0a0a0a]">
                  <td className="border-r border-dashed border-[#6b7280] py-1" />
                  <td className="border-r border-dashed border-[#6b7280] py-1" />
                  <td className="border-r border-dashed border-[#6b7280] py-1" />
                  <td className="border-r border-dashed border-[#6b7280] py-1" />
                  <td className="border-r border-dashed border-[#6b7280] py-1 px-1">
                    Total
                  </td>
                  <td className="border-r border-dashed border-[#6b7280] py-1 px-1">
                    {totals.totalPcs}
                  </td>
                  <td className="border-r border-dashed border-[#6b7280] py-1 px-1">
                    PCS
                  </td>
                  <td className="border-r border-dashed border-[#6b7280] py-1" />
                  <td className="border-r border-dashed border-[#6b7280] py-1 px-1">
                    {totals.totalNetWeight.toFixed(2)}
                  </td>
                  <td className="py-1 px-1">
                    {totals.totalGrossWeight.toFixed(2)}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Amount in Words + Sub Total / VAT 5% / Grand Total Summary */}
            <div className="grid grid-cols-10 border-x-[3px] border-b-[3px] border-double border-[#0a0a0a] text-[12px] font-bold text-[#0a0a0a]">
              {/* Left: Amount in Words (cols 1-6) */}
              <div className="col-span-6 border-r-[2px] border-[#0a0a0a] flex flex-col">
                <div className="border-b border-dashed border-[#6b7280] px-2 py-1 text-center">
                  Amount in Words:
                </div>
                <div className="flex-1 px-3 py-2 text-center flex items-center justify-center">
                  {totals.amountInWords}
                </div>
              </div>

              {/* Right: Totals Box (cols 7-10) */}
              <div className="col-span-4 grid grid-cols-2">
                <div className="border-r border-dashed border-[#6b7280] flex flex-col text-center">
                  <div className="border-b border-dashed border-[#6b7280] py-1 px-2">
                    Sub Total
                  </div>
                  <div className="border-b border-dashed border-[#6b7280] py-1 px-2">
                    VAT 5%
                  </div>
                  <div className="py-1 px-2">
                    Grand Total
                  </div>
                </div>
                <div className="flex flex-col text-center tabular-nums">
                  <div className="border-b border-dashed border-[#6b7280] py-1 px-2">
                    {totals.subTotal.toFixed(2)}
                  </div>
                  <div className="border-b border-dashed border-[#6b7280] py-1 px-2">
                    {totals.vatAmount.toFixed(2)}
                  </div>
                  <div className="py-1 px-2 font-extrabold">
                    {totals.grandTotal.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Declaration & Signatures */}
          <div className="mt-2 space-y-4 text-[11px] font-bold text-[#0a0a0a]">
            <p>Received the abovementioned items in good order &amp; condition.</p>

            <p className="text-[12.5px] pt-1">
              Purpose of Sending:{' '}
              <span className="underline">{purposeOfSending || 'Online Purchase'}</span>
            </p>

            <p className="pt-4 text-center text-[12.5px] font-extrabold">
              For Sara Plaza Trading Co LLC
            </p>

            <div className="pt-3 space-y-4 text-[11.5px]">
              <div>
                Received by:{' '}
                <span className="inline-block w-36 border-b border-[#0a0a0a]" />
              </div>
              <div className="flex items-center gap-24">
                <div>
                  Date :{' '}
                  <span className="inline-block w-44 border-b border-[#0a0a0a]" />
                </div>
                <div>
                  Signature :{' '}
                  <span className="inline-block w-48 border-b border-[#0a0a0a]" />
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
};
