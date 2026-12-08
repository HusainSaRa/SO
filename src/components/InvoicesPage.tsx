import React, { useEffect, useMemo, useState } from 'react';
import { Globe, ImagePlus, Mail, Phone, Printer, QrCode, Search } from 'lucide-react';
import { Country, OrderRow } from '../types';
import {
  fetchBrandAssets,
  formatMoney,
  getBrandLogo,
  getBrandQr,
  getOmanInvoiceEdits,
  OmanInvoiceEdits,
  saveBrandAssetToSheet,
  saveInvoiceRecord,
  saveOmanInvoiceEdits,
  saveOrdersBatch,
} from '../services/sheetService';
import { OmanInvoiceTemplate } from './OmanInvoiceTemplate';

interface InvoicesPageProps {
  country: Country;
  orders: OrderRow[];
  selectedOrderId?: string | null;
  onOrdersUpdated: (next: OrderRow[]) => void;
}

interface InvoiceGroup {
  key: string;
  invoiceNumber: string;
  orderId: string;
  dateOfInvoice: string;
  customerName: string;
  mobileNumber: string;
  customerAddress: string;
  customerCountry: string;
  customerEmailId: string;
  customerType: string;
  source: string;
  salesExecutive: string;
  hdposSaleStatus: string;
  shippingType: string;
  shippingCharges: number;
  paymentMode: string;
  deliveryBy: string;
  items: OrderRow[];
  totalQty: number;
  grossBeforeDiscount: number;
  discountTotal: number;
  netItemsTotal: number;
  taxableTotal: number;
  vatTotal: number;
  grandTotal: number;
}

function formatLongInvoiceDate(raw: string): string {
  if (!raw) return '—';
  const parsed = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatNum(val: number, country: Country): string {
  const decimals = country === 'OMAN' ? 3 : 2;
  return Number(val || 0).toFixed(decimals);
}

function formatInvoiceCurrency(val: number, country: Country): string {
  const formatted = formatNum(val, country);
  return country === 'OMAN' ? `${formatted} OMR` : `${formatted} د.إ.`;
}

function compressImageForSheet(file: File, maxDim = 260): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const png = canvas.toDataURL('image/png');
        if (png.length <= 42000) {
          resolve(png);
          return;
        }
        const webp = canvas.toDataURL('image/webp', 0.82);
        if (webp.length <= 42000) {
          resolve(webp);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export const InvoicesPage: React.FC<InvoicesPageProps> = ({
  country,
  orders,
  selectedOrderId,
  onOrdersUpdated,
}) => {
  const [search, setSearch] = useState('');
  const [activeKey, setActiveKey] = useState<string>('');
  const [savingPrint, setSavingPrint] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [logoUrl, setLogoUrl] = useState<string>(() => getBrandLogo());
  const [qrUrl, setQrUrl] = useState<string>(() => getBrandQr());
  const [omanEdits, setOmanEdits] = useState<OmanInvoiceEdits>({
    nearAddress: '',
    shopCodes: {},
    alterationDetails: {},
  });

  useEffect(() => {
    let mounted = true;
    fetchBrandAssets().then((assets) => {
      if (!mounted) return;
      if (assets.logo) setLogoUrl(assets.logo);
      if (assets.qr) setQrUrl(assets.qr);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const invoiceGroups = useMemo<InvoiceGroup[]>(() => {
    const map = new Map<string, OrderRow[]>();
    for (const row of orders) {
      const key = (row.orderId || row.hdposInvoiceNumber || row.id).trim();
      const existing = map.get(key) || [];
      existing.push(row);
      map.set(key, existing);
    }

    return Array.from(map.entries()).map(([key, items]) => {
      const sortedItems = [...items].sort((a, b) => Number(a.sNo) - Number(b.sNo));
      const first = sortedItems[0];
      const totalQty = sortedItems.reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
      const grossBeforeDiscount = sortedItems.reduce(
        (sum, i) => sum + (Number(i.qty) || 0) * (Number(i.price) || 0),
        0
      );
      const discountTotal = sortedItems.reduce((sum, i) => sum + (Number(i.discount) || 0), 0);
      const netItemsTotal = sortedItems.reduce(
        (sum, i) => sum + (Number(i.afterDiscountPrice) || 0),
        0
      );
      const shippingCharges = sortedItems.reduce(
        (sum, i) => sum + (Number(i.shippingCharges) || 0),
        0
      );
      const taxableTotal = netItemsTotal / 1.05;
      const vatTotal = netItemsTotal - taxableTotal;

      return {
        key,
        invoiceNumber: first.hdposInvoiceNumber || `INV-${first.orderId}`,
        orderId: first.orderId,
        dateOfInvoice: first.dateOfInvoice,
        customerName: first.customerName,
        mobileNumber: first.mobileNumber,
        customerAddress: first.customerAddress,
        customerCountry: first.customerCountry || country,
        customerEmailId: first.customerEmailId,
        customerType: first.customerType,
        source: first.source,
        salesExecutive: first.salesExecutive,
        hdposSaleStatus: first.hdposSaleStatus,
        shippingType: first.shippingType || 'Flat rate',
        shippingCharges,
        paymentMode: first.paymentMode,
        deliveryBy: first.deliveryBy,
        items: sortedItems,
        totalQty,
        grossBeforeDiscount,
        discountTotal,
        netItemsTotal,
        taxableTotal,
        vatTotal,
        grandTotal: netItemsTotal + shippingCharges,
      };
    });
  }, [orders, country]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return invoiceGroups;
    return invoiceGroups.filter(
      (inv) =>
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.orderId.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.mobileNumber.toLowerCase().includes(q)
    );
  }, [invoiceGroups, search]);

  useEffect(() => {
    if (selectedOrderId) {
      const match = invoiceGroups.find((g) => g.items.some((i) => i.id === selectedOrderId));
      if (match) {
        setActiveKey(match.key);
        return;
      }
    }
    if (filteredInvoices.length > 0 && !filteredInvoices.some((g) => g.key === activeKey)) {
      setActiveKey(filteredInvoices[0].key);
    }
  }, [selectedOrderId, invoiceGroups, filteredInvoices, activeKey]);

  const activeInvoice = useMemo(
    () => filteredInvoices.find((g) => g.key === activeKey) || filteredInvoices[0] || null,
    [filteredInvoices, activeKey]
  );

  useEffect(() => {
    if (country === 'OMAN' && activeInvoice) {
      setOmanEdits(getOmanInvoiceEdits(`OMAN_${activeInvoice.orderId}`));
    }
  }, [country, activeInvoice]);

  const handleOmanEditsChange = (next: OmanInvoiceEdits) => {
    setOmanEdits(next);
    if (activeInvoice) {
      saveOmanInvoiceEdits(`OMAN_${activeInvoice.orderId}`, next);
    }
  };

  const handleSaveAndPrint = async () => {
    if (!activeInvoice) return;
    setSavingPrint(true);
    setSaveNotice(null);
    try {
      const updatedOrders = await saveOrdersBatch(country, activeInvoice.items);
      onOrdersUpdated(updatedOrders);

      const addressWithNear =
        country === 'OMAN' && omanEdits.nearAddress.trim()
          ? `${activeInvoice.customerAddress}${activeInvoice.customerAddress ? ' | Near: ' : 'Near: '}${omanEdits.nearAddress.trim()}`
          : activeInvoice.customerAddress;

      const invResult = await saveInvoiceRecord(country, {
        sheetCountry: country,
        invoiceNumber: activeInvoice.invoiceNumber,
        orderId: activeInvoice.orderId,
        dateOfInvoice: activeInvoice.dateOfInvoice,
        mobileNumber: activeInvoice.mobileNumber,
        customerName: activeInvoice.customerName,
        customerAddress: addressWithNear,
        customerCountry: activeInvoice.customerCountry,
        customerEmailId: activeInvoice.customerEmailId,
        salesExecutive: activeInvoice.salesExecutive,
        paymentMode: activeInvoice.paymentMode,
        deliveryFrom: activeInvoice.deliveryBy || country,
        totalQty: activeInvoice.totalQty,
        grossBeforeDiscount: Number(activeInvoice.grossBeforeDiscount.toFixed(3)),
        discountTotal: Number(activeInvoice.discountTotal.toFixed(3)),
        taxableTotal: Number(activeInvoice.taxableTotal.toFixed(3)),
        vatTotal: Number(activeInvoice.vatTotal.toFixed(3)),
        shippingType: activeInvoice.shippingType,
        shippingCharges: Number(activeInvoice.shippingCharges.toFixed(3)),
        grandTotal: Number(activeInvoice.grandTotal.toFixed(3)),
        hdposSaleStatus: activeInvoice.hdposSaleStatus || 'Invoiced',
      });

      setSaveNotice({
        ok: invResult.savedToSheet,
        text: invResult.message,
      });
    } catch (err) {
      setSaveNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to save to sheet before printing.',
      });
    } finally {
      setSavingPrint(false);
      setTimeout(() => {
        window.print();
      }, 100);
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageForSheet(file, 240);
    setLogoUrl(dataUrl);
    const res = await saveBrandAssetToSheet('logo', dataUrl);
    setSaveNotice({ ok: res.savedToSheet, text: res.message });
  };

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageForSheet(file, 240);
    setQrUrl(dataUrl);
    const res = await saveBrandAssetToSheet('qr', dataUrl);
    setSaveNotice({ ok: res.savedToSheet, text: res.message });
  };

  if (orders.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          No {country} Invoices Available
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Add order rows in the {country} Data page to generate and print {country} invoices.
        </p>
      </div>
    );
  }

  const minRows = 12;
  const fillerCount = activeInvoice ? Math.max(0, minRows - activeInvoice.items.length) : 0;
  const showOneTimeUploads = country === 'OMAN' ? !logoUrl : !logoUrl || !qrUrl;

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Invoice Selector List */}
      <aside className="no-print xl:col-span-3 rounded-lg border border-slate-200 bg-white flex flex-col max-h-[calc(100vh-10rem)]">
        <div className="border-b border-slate-700 bg-slate-800 px-4 py-3 text-white rounded-t-lg">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">{country} Invoices</h2>
            <span className="text-xs font-semibold text-slate-300 tabular-nums">
              {filteredInvoices.length} orders
            </span>
          </div>
        </div>

        <div className="border-b border-slate-200 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order ID, invoice, mobile..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
          {filteredInvoices.map((inv) => {
            const selected = activeInvoice?.key === inv.key;
            return (
              <button
                key={inv.key}
                type="button"
                onClick={() => {
                  setActiveKey(inv.key);
                  setSaveNotice(null);
                }}
                className={`w-full px-4 py-3 text-left transition-colors ${
                  selected ? 'bg-blue-50' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-700 tabular-nums">
                    {inv.orderId}
                  </span>
                  <span className="text-xs font-bold text-slate-900 tabular-nums">
                    {formatMoney(inv.grandTotal, country)}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-600">
                  <span className="truncate font-medium">{inv.customerName || 'Customer'}</span>
                  <span className="tabular-nums shrink-0">{inv.dateOfInvoice || '—'}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  {inv.invoiceNumber} &middot; {inv.mobileNumber}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Sara Plaza Tax Invoice Template */}
      <div className="xl:col-span-9">
        {activeInvoice ? (
          <div className="space-y-3">
            {/* Invoice Action & One-Time Setup Bar */}
            <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span>
                  Order <span className="font-bold text-slate-900 tabular-nums">{activeInvoice.orderId}</span>
                  <span className="mx-2">&middot;</span>
                  <span>{country} Tax Invoice</span>
                  <span className="mx-2">&middot;</span>
                  <span className="tabular-nums">{activeInvoice.items.length} item(s)</span>
                </span>
                {saveNotice && (
                  <span
                    className={`font-semibold ${
                      saveNotice.ok ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {saveNotice.text}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {showOneTimeUploads && (
                  <>
                    {!logoUrl && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <ImagePlus className="h-3.5 w-3.5 text-blue-700" />
                        <span>Add Logo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadLogo}
                          className="hidden"
                        />
                      </label>
                    )}
                    {country === 'UAE' && !qrUrl && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <QrCode className="h-3.5 w-3.5 text-blue-700" />
                        <span>Add QR Code</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadQr}
                          className="hidden"
                        />
                      </label>
                    )}
                  </>
                )}

                <button
                  type="button"
                  disabled={savingPrint}
                  onClick={handleSaveAndPrint}
                  className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {savingPrint ? 'Saving & Opening Print...' : 'Save & Print Tax Invoice'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              {country === 'OMAN' ? (
                <OmanInvoiceTemplate
                  invoice={activeInvoice}
                  logoUrl={logoUrl}
                  edits={omanEdits}
                  onChangeEdits={handleOmanEditsChange}
                />
              ) : (
                <article className="min-w-[940px] border border-[#0b274d] bg-white text-[#0b274d] shadow-sm flex">
                {/* LEFT DARK NAVY SIDEBAR */}
                <div className="w-[188px] shrink-0 bg-[#02193c] text-white flex flex-col justify-between border-r border-[#0b274d]">
                  <div>
                    {/* Top Mint Header Strip + Hanging White Logo Pill */}
                    <div className="h-3.5 bg-[#cbe5d4]" />
                    <div className="flex justify-center -mt-2">
                      <div className="w-[82px] min-h-[76px] rounded-b-full bg-white px-3 pt-2 pb-3 shadow-md flex flex-col items-center justify-center">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt="Sara Online Store Logo"
                            className="h-14 w-14 object-contain"
                          />
                        ) : (
                          <>
                            <svg viewBox="0 0 64 56" className="h-11 w-12" aria-label="Sara Logo">
                              <defs>
                                <linearGradient id="saraGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                  <stop offset="0%" stopColor="#16a34a" />
                                  <stop offset="55%" stopColor="#0284c7" />
                                  <stop offset="100%" stopColor="#1e3a8a" />
                                </linearGradient>
                              </defs>
                              <path
                                d="M42 10c-8-5-22-3-22 7 0 11 24 8 24 20 0 10-14 14-26 9"
                                fill="none"
                                stroke="url(#saraGrad)"
                                strokeWidth="5.5"
                                strokeLinecap="round"
                              />
                              <circle cx="42" cy="11" r="2.8" fill="#16a34a" />
                            </svg>
                            <span className="mt-0.5 text-[15px] font-semibold tracking-wide text-[#0284c7] italic leading-none">
                              sara
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Company Name & TRN */}
                    <div className="px-3 pt-4 text-center">
                      <h2 className="text-[19px] font-bold tracking-wide text-white leading-tight font-serif">
                        SARA PLAZA
                      </h2>
                      <p className="mt-0.5 text-[13px] font-medium tracking-wide text-slate-100 font-serif">
                        TRADING CO LLC
                      </p>
                      <p className="mt-1 text-[9.5px] font-bold tracking-wider text-slate-200 tabular-nums">
                        TRN : 100225373800003
                      </p>
                    </div>

                    {/* Country Flags Strip */}
                    <div className="mx-3 mt-4 border-t border-slate-500/70 pt-2.5">
                      <div className="grid grid-cols-4 gap-1.5 px-1">
                        <svg viewBox="0 0 36 22" className="h-3.5 w-full border border-white/20">
                          <rect width="36" height="7.3" fill="#00732f" />
                          <rect y="7.3" width="36" height="7.4" fill="#ffffff" />
                          <rect y="14.7" width="36" height="7.3" fill="#000000" />
                          <rect width="9" height="22" fill="#ff0000" />
                        </svg>
                        <svg viewBox="0 0 36 22" className="h-3.5 w-full border border-white/20">
                          <rect width="36" height="7.3" fill="#ffffff" />
                          <rect y="7.3" width="36" height="7.4" fill="#db161b" />
                          <rect y="14.7" width="36" height="7.3" fill="#008000" />
                          <rect width="10" height="22" fill="#db161b" />
                        </svg>
                        <svg viewBox="0 0 36 22" className="h-3.5 w-full border border-white/20">
                          <rect width="36" height="22" fill="#006c35" />
                          <rect x="8" y="9" width="20" height="2.5" fill="#ffffff" />
                          <rect x="10" y="14" width="16" height="1.5" fill="#ffffff" />
                        </svg>
                        <svg viewBox="0 0 36 22" className="h-3.5 w-full border border-white/20">
                          <rect width="36" height="7.3" fill="#007a3d" />
                          <rect y="7.3" width="36" height="7.4" fill="#ffffff" />
                          <rect y="14.7" width="36" height="7.3" fill="#ce1126" />
                          <polygon points="0,0 10,6 10,16 0,22" fill="#000000" />
                        </svg>
                      </div>
                      <p className="mt-1 border-t border-slate-400/60 pt-1 text-center text-[8.5px] font-semibold tracking-wide text-slate-200">
                        UAE | OMAN | SAUDIA | KUWAIT
                      </p>
                    </div>

                    {/* Store Address */}
                    <div className="px-3 pt-3 text-center text-[11px] font-semibold leading-snug text-white font-serif">
                      <p>207, Al Zaarouni Building,</p>
                      <p>Opp Police Parking, Gold</p>
                      <p>Souq Gate No. 2, Deira, Dubai</p>
                    </div>

                    {/* Contact Info */}
                    <div className="px-3 pt-4 space-y-2 text-[10px] font-semibold text-white">
                      <div className="flex items-center gap-2">
                        <Globe className="h-3.5 w-3.5 shrink-0 text-slate-200" />
                        <span>www.saraarabia.com</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-slate-200" />
                        <span className="break-all leading-tight">
                          saraarabia.ecommerce@gmail.com
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-200" />
                        <span className="tabular-nums">+971554426610</span>
                      </div>
                    </div>

                    {/* QR Code & Social Row */}
                    <div className="px-3 pt-4 flex items-center gap-2.5">
                      <div className="space-y-2 text-[10px] text-slate-200">
                        <div className="h-4 w-4 rounded border border-white/70 flex items-center justify-center text-[8px] font-bold">
                          IG
                        </div>
                        <div className="h-4 w-4 rounded-full border border-white/70 flex items-center justify-center text-[8px] font-bold">
                          f
                        </div>
                        <div className="h-4 w-4 rounded border border-white/70 flex items-center justify-center text-[7px] font-bold">
                          YT
                        </div>
                      </div>
                      <div className="rounded bg-white p-1.5">
                        {qrUrl ? (
                          <img
                            src={qrUrl}
                            alt="Store QR Code"
                            className="h-[74px] w-[74px] object-contain"
                          />
                        ) : (
                          <svg viewBox="0 0 60 60" className="h-[74px] w-[74px]" aria-label="Sara Arabia QR">
                            <rect width="60" height="60" fill="#ffffff" />
                            <rect x="3" y="3" width="14" height="14" fill="none" stroke="#0d9488" strokeWidth="3" />
                            <rect x="7" y="7" width="6" height="6" fill="#0d9488" />
                            <rect x="43" y="3" width="14" height="14" fill="none" stroke="#0d9488" strokeWidth="3" />
                            <rect x="47" y="7" width="6" height="6" fill="#0d9488" />
                            <rect x="3" y="43" width="14" height="14" fill="none" stroke="#0d9488" strokeWidth="3" />
                            <rect x="7" y="47" width="6" height="6" fill="#0d9488" />
                            <g fill="#0284c7" opacity="0.85">
                              <rect x="21" y="5" width="3" height="3" />
                              <rect x="27" y="5" width="3" height="3" />
                              <rect x="33" y="8" width="3" height="3" />
                              <rect x="21" y="11" width="6" height="3" />
                              <rect x="30" y="14" width="6" height="3" />
                              <rect x="5" y="21" width="3" height="6" />
                              <rect x="11" y="24" width="6" height="3" />
                              <rect x="45" y="21" width="3" height="6" />
                              <rect x="51" y="24" width="6" height="3" />
                              <rect x="5" y="33" width="6" height="3" />
                              <rect x="14" y="33" width="3" height="6" />
                              <rect x="45" y="33" width="6" height="3" />
                              <rect x="54" y="36" width="3" height="6" />
                              <rect x="21" y="45" width="3" height="6" />
                              <rect x="27" y="48" width="6" height="3" />
                              <rect x="36" y="45" width="3" height="6" />
                              <rect x="45" y="45" width="6" height="3" />
                              <rect x="51" y="51" width="6" height="6" />
                              <rect x="24" y="54" width="9" height="3" />
                            </g>
                            <rect x="22" y="22" width="16" height="16" rx="4" fill="#ffffff" stroke="#0d9488" strokeWidth="2" />
                            <circle cx="30" cy="30" r="3.5" fill="none" stroke="#0d9488" strokeWidth="1.8" />
                            <circle cx="34" cy="26" r="1" fill="#0d9488" />
                          </svg>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Thank You Card */}
                  <div className="p-2.5 mt-4">
                    <div className="border-2 border-white bg-[#02193c] p-2.5 text-center">
                      <p className="text-[17px] italic font-serif text-white leading-none">
                        Thank You
                      </p>
                      <p className="mt-1.5 text-[7.5px] tracking-[0.16em] text-slate-200 font-semibold">
                        FOR YOUR PURCHASE
                      </p>
                      <p className="mt-2 text-[9px] italic text-slate-200 leading-tight font-serif">
                        We know the world is full of choices. Thank you for choosing us!
                      </p>
                    </div>
                  </div>
                </div>

                {/* RIGHT INVOICE DOCUMENT CANVAS */}
                <div className="flex-1 p-4 flex flex-col justify-between bg-white">
                  <div>
                    <div className="text-center">
                      <h3 className="text-[12px] font-bold tracking-wider text-[#0b274d] font-serif">
                        TAX INVOICE
                      </h3>
                    </div>

                    <div className="mt-2 flex items-start justify-between gap-4">
                      {/* Larger & Bolder Customer Details Block */}
                      <div className="border border-[#2c5270] bg-slate-50/70 px-4 py-3 min-w-[300px] max-w-[430px] space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#0b274d]/80">
                          Customer Details
                        </p>
                        <p className="text-[16px] font-extrabold text-[#0b274d] leading-snug">
                          {activeInvoice.customerName || '—'}
                        </p>
                        <p className="text-[14px] font-bold text-[#0b274d] tabular-nums">
                          Mobile: {activeInvoice.mobileNumber || '—'}
                        </p>
                        {activeInvoice.customerAddress && (
                          <p className="text-[13px] font-bold text-slate-900 leading-snug">
                            {activeInvoice.customerAddress}
                          </p>
                        )}
                        <p className="text-[12.5px] font-bold text-slate-800">
                          {activeInvoice.customerCountry}
                          {activeInvoice.customerEmailId
                            ? ` · ${activeInvoice.customerEmailId}`
                            : ''}
                        </p>
                      </div>

                      {/* Top Right Order ID & Metadata Boxes */}
                      <div className="w-[330px] shrink-0 space-y-2.5">
                        <table className="w-full border-collapse border border-[#2c5270] text-[11px]">
                          <tbody>
                            <tr>
                              <td className="w-[105px] border-r border-dashed border-[#7aa0b8] bg-[#f4fbf6] px-2.5 py-2 text-center italic font-semibold text-[#0b274d]">
                                ORDER ID :
                              </td>
                              <td className="px-2.5 py-2 text-center text-[13px] font-bold text-[#0b274d] tabular-nums">
                                {activeInvoice.orderId}
                              </td>
                            </tr>
                          </tbody>
                        </table>

                        <table className="w-full border-collapse border border-[#2c5270] text-[11px]">
                          <tbody>
                            <tr className="border-b border-dashed border-[#7aa0b8]">
                              <td className="w-[105px] border-r border-dashed border-[#7aa0b8] px-2.5 py-1 text-center font-bold text-[#0b274d]">
                                DATE :
                              </td>
                              <td className="px-2.5 py-1 text-center font-semibold text-[#0b274d]">
                                {formatLongInvoiceDate(activeInvoice.dateOfInvoice)}
                              </td>
                            </tr>
                            <tr className="border-b border-dashed border-[#7aa0b8]">
                              <td className="border-r border-dashed border-[#7aa0b8] px-2.5 py-1 text-center font-bold text-[#0b274d]">
                                INVOICE NO :
                              </td>
                              <td className="px-2.5 py-1 text-center font-bold text-[#0b274d] tabular-nums">
                                {activeInvoice.invoiceNumber}
                              </td>
                            </tr>
                            <tr className="border-b border-dashed border-[#7aa0b8]">
                              <td className="border-r border-dashed border-[#7aa0b8] px-2.5 py-1 text-center font-bold text-[#0b274d]">
                                Payment Mode :
                              </td>
                              <td className="px-2.5 py-1 text-center font-bold text-[#0b274d]">
                                {activeInvoice.paymentMode || '—'}
                              </td>
                            </tr>
                            <tr className="border-b border-dashed border-[#7aa0b8]">
                              <td className="border-r border-dashed border-[#7aa0b8] px-2.5 py-1 text-center font-bold text-[#0b274d]">
                                Delivery From :
                              </td>
                              <td className="px-2.5 py-1 text-center font-semibold text-[#0b274d]">
                                {activeInvoice.deliveryBy || country}
                              </td>
                            </tr>
                            <tr className="bg-[#ffff00]">
                              <td className="border-r border-dashed border-[#7aa0b8] px-2.5 py-1 text-center font-bold text-[#c00000]">
                                Sales Executive :
                              </td>
                              <td className="px-2.5 py-1 text-center font-bold text-[#c00000] underline">
                                {activeInvoice.salesExecutive || '—'}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Line Items Table (Mint Green Header + Arabic Subheader) */}
                    <div className="mt-5">
                      <table className="w-full border-collapse border border-[#1e4b3c] text-[11px]">
                        <thead>
                          <tr className="bg-[#b6e2c6] text-[#0b274d] font-bold text-center leading-tight">
                            <th className="border border-[#4c7a69] px-1.5 py-1.5 w-9">SR No</th>
                            <th className="border border-[#4c7a69] px-2 py-1.5 min-w-[115px]">
                              Description
                            </th>
                            <th className="border border-[#4c7a69] px-1.5 py-1.5 w-12">Size</th>
                            <th className="border border-[#4c7a69] px-1.5 py-1.5 w-16">Colour</th>
                            <th className="border border-[#4c7a69] px-1.5 py-1.5 w-10">QTY</th>
                            <th className="border border-[#4c7a69] px-1.5 py-1.5">
                              UNIT PRICE
                              <div className="text-[9px] font-semibold">(Before Disc)</div>
                            </th>
                            <th className="border border-[#4c7a69] px-1.5 py-1.5">DISCOUNT</th>
                            <th className="border border-[#4c7a69] px-1.5 py-1.5">
                              DISCOUNT
                              <div className="text-[9px] font-semibold">%</div>
                            </th>
                            <th className="border border-[#4c7a69] px-1.5 py-1.5">
                              UNIT PRICE
                              <div className="text-[9px] font-semibold">(After Disc)</div>
                            </th>
                            <th className="border border-[#4c7a69] px-1.5 py-1.5">
                              Taxable
                              <div className="text-[9px] font-semibold">Value</div>
                            </th>
                            <th className="border border-[#4c7a69] px-1.5 py-1.5 w-10">
                              Vat
                              <div className="text-[9px] font-semibold">%</div>
                            </th>
                            <th className="border border-[#4c7a69] px-1.5 py-1.5">
                              VAT
                              <div className="text-[9px] font-semibold">Amount</div>
                            </th>
                            <th className="border border-[#4c7a69] px-2 py-1.5">
                              TOTAL AMOUNT
                              <div className="text-[9px] font-semibold">( Inc VAT )</div>
                            </th>
                          </tr>
                          <tr className="bg-white text-[10px] font-semibold text-[#0b274d] text-center">
                            <th className="border border-[#4c7a69] py-0.5">رقم س</th>
                            <th className="border border-[#4c7a69] py-0.5">التفاصيل</th>
                            <th className="border border-[#4c7a69] py-0.5">مقاس</th>
                            <th className="border border-[#4c7a69] py-0.5">لون</th>
                            <th className="border border-[#4c7a69] py-0.5">الكمية</th>
                            <th className="border border-[#4c7a69] py-0.5">السعر قبل خصم</th>
                            <th className="border border-[#4c7a69] py-0.5">تخفيض</th>
                            <th className="border border-[#4c7a69] py-0.5">تخفيض %</th>
                            <th className="border border-[#4c7a69] py-0.5">السعر بعد الخصم</th>
                            <th className="border border-[#4c7a69] py-0.5">السعر بعد خصم</th>
                            <th className="border border-[#4c7a69] py-0.5">ضريبة</th>
                            <th className="border border-[#4c7a69] py-0.5">ضريبة</th>
                            <th className="border border-[#4c7a69] py-0.5">المبلغ الإجمالي</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeInvoice.items.map((item, idx) => {
                            const qty = Number(item.qty) || 1;
                            const unitPrice = Number(item.price) || 0;
                            const discount = Number(item.discount) || 0;
                            const lineGross = qty * unitPrice;
                            const discountPct =
                              discount > 0 && lineGross > 0
                                ? `${((discount / lineGross) * 100).toFixed(1)}%`
                                : '';
                            const lineTotal = Number(item.afterDiscountPrice) || 0;
                            const unitAfterDisc = qty > 0 ? lineTotal / qty : lineTotal;
                            const taxable = lineTotal / 1.05;
                            const vatAmt = lineTotal - taxable;

                            return (
                              <tr
                                key={item.id}
                                className="text-center text-[12px] font-bold text-[#0b274d] tabular-nums"
                              >
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  {idx + 1}
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-2">
                                  {item.modelNumber || '—'}
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  {item.size || item.hdposSize || ''}
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  {item.colour || ''}
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  {qty}
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  {formatNum(unitPrice, country)}
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  {discount > 0 ? formatNum(discount, country) : ''}
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  {discountPct}
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  {formatNum(unitAfterDisc, country)}
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  {formatNum(taxable, country)}
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  5%
                                </td>
                                <td className="border-r border-b border-dashed border-[#6d9486] py-1 px-1.5">
                                  {formatNum(vatAmt, country)}
                                </td>
                                <td className="border-b border-dashed border-[#6d9486] py-1 px-2">
                                  {formatInvoiceCurrency(lineTotal, country)}
                                </td>
                              </tr>
                            );
                          })}

                          {Array.from({ length: fillerCount }).map((_, idx) => (
                            <tr key={`empty_${idx}`} className="h-[19px]">
                              {Array.from({ length: 13 }).map((__, colIdx) => (
                                <td
                                  key={colIdx}
                                  className={`${
                                    colIdx < 12 ? 'border-r' : ''
                                  } border-b border-dashed border-[#7aa093]`}
                                />
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Shipping Charge Strip */}
                    <div className="mt-3 flex items-center justify-between gap-4 text-[11.5px] font-bold">
                      <div className="border border-[#2c5270] px-3 py-1 text-[#0b274d]">
                        Shipping charge / رسوم الشحن :
                      </div>
                      <div className="border border-[#2c5270] px-4 py-1 text-[#c00000] tabular-nums">
                        {formatNum(activeInvoice.shippingCharges, country)}
                      </div>
                      <div className="border border-[#2c5270] px-4 py-1 text-[#c00000] tabular-nums">
                        {formatNum(activeInvoice.netItemsTotal, country)} via{' '}
                        {activeInvoice.shippingType || 'Flat rate'}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Summary Section */}
                  <div className="mt-5 grid grid-cols-12 gap-5 items-start">
                    {/* Left: VAT Details + Return Policy */}
                    <div className="col-span-5">
                      <p className="text-center text-[10.5px] font-bold text-[#c00000] tabular-nums">
                        VAT Details - 100225373800003
                      </p>
                      <table className="mt-1 w-full border-collapse border border-[#2c5270] text-[11px] text-center">
                        <thead>
                          <tr className="border-b border-dashed border-[#7aa0b8] font-semibold text-[#0b274d]">
                            <th className="border-r border-dashed border-[#7aa0b8] py-1 px-2">VAT</th>
                            <th className="border-r border-dashed border-[#7aa0b8] py-1 px-2">Amount</th>
                            <th className="py-1 px-2">Vat Amount</th>
                          </tr>
                        </thead>
                        <tbody className="font-bold text-[#0b274d] tabular-nums">
                          <tr className="border-b border-dashed border-[#7aa0b8]">
                            <td className="border-r border-dashed border-[#7aa0b8] py-1.5 px-2">5%</td>
                            <td className="border-r border-dashed border-[#7aa0b8] py-1.5 px-2">
                              {formatNum(activeInvoice.taxableTotal, country)}
                            </td>
                            <td className="py-1.5 px-2">
                              {formatNum(activeInvoice.vatTotal, country)}
                            </td>
                          </tr>
                          <tr>
                            <td className="border-r border-dashed border-[#7aa0b8] py-1.5 px-2 text-[10px]">
                              Net Amount
                            </td>
                            <td className="border-r border-dashed border-[#7aa0b8] py-1.5 px-2">
                              {formatNum(activeInvoice.taxableTotal, country)}
                            </td>
                            <td className="py-1.5 px-2">
                              {formatNum(activeInvoice.vatTotal, country)}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="mt-3 space-y-0.5 text-[9.5px] font-medium text-[#c00000] underline leading-tight">
                        <p>* We offer refund or exchange within the first 15 days of your purchase.</p>
                        <p>* Item must be unused and in the same condition that you received it.</p>
                        <p>* The item must be in the original packaging.</p>
                        <p>* To complete your return, we require a receipt or proof of purchase.</p>
                      </div>
                    </div>

                    {/* Right: Totals + GRAND TOTAL */}
                    <div className="col-span-7 space-y-4">
                      <table className="w-full border-collapse border border-[#2c5270] text-[12px]">
                        <tbody>
                          <tr className="border-b border-dashed border-[#7aa0b8]">
                            <td className="w-[58%] border-r border-dashed border-[#7aa0b8] py-1 px-3 text-center font-bold text-[#8b0000]">
                              QTY / إجمالي الكمية :
                            </td>
                            <td className="py-1 px-3 text-center font-bold text-[#8b0000] tabular-nums">
                              {activeInvoice.totalQty}
                            </td>
                          </tr>
                          <tr className="border-b border-dashed border-[#7aa0b8]">
                            <td className="border-r border-dashed border-[#7aa0b8] py-1 px-3 text-center font-bold text-[#0b274d]">
                              SUBTOTAL / المجموع الفرعي :
                            </td>
                            <td className="py-1 px-3 text-center font-bold text-[#0b274d] tabular-nums">
                              {formatNum(activeInvoice.grossBeforeDiscount, country)}
                            </td>
                          </tr>
                          <tr className="border-b border-dashed border-[#7aa0b8]">
                            <td className="border-r border-dashed border-[#7aa0b8] py-1 px-3 text-center font-bold text-[#0b274d]">
                              DISCOUNT / تخفيض :
                            </td>
                            <td className="py-1 px-3 text-center font-bold text-[#0b274d] tabular-nums">
                              {activeInvoice.discountTotal > 0
                                ? formatNum(activeInvoice.discountTotal, country)
                                : '-'}
                            </td>
                          </tr>
                          <tr>
                            <td className="border-r border-dashed border-[#7aa0b8] py-1.5 px-3 text-center font-bold text-[#0b274d]">
                              VAT / ضريبة :
                            </td>
                            <td className="py-1.5 px-3 text-center font-bold text-[#0b274d] tabular-nums">
                              {formatNum(activeInvoice.vatTotal, country)}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <table className="w-full border-collapse border border-[#2c5270]">
                        <tbody>
                          <tr className="bg-[#ffff00]">
                            <td className="w-[65%] border-r border-dashed border-[#7aa0b8] py-1.5 px-4 text-center text-[20px] font-bold text-[#dc2626] tracking-wide font-serif">
                              GRAND TOTAL
                            </td>
                            <td className="py-1.5 px-4 text-center text-[20px] font-bold text-[#dc2626] tabular-nums">
                              {formatInvoiceCurrency(activeInvoice.grandTotal, country)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
                </article>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Select an invoice from the list to preview and print.
          </div>
        )}
      </div>
    </div>
  );
};
