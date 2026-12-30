import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, RotateCcw, Search } from 'lucide-react';
import { Country, OrderRow } from '../types';
import { formatMoney, updatePaymentStatusForInvoice } from '../services/sheetService';
import {
  isCodPaymentMode,
  PaymentStatusValue,
  resolvePaymentStatus,
} from '../utils/paymentStatus';

interface PaymentStatusPageProps {
  country: Country;
  orders: OrderRow[];
  loading: boolean;
  onOrdersUpdated: (next: OrderRow[]) => void;
}

interface InvoicePaymentSummary {
  invoiceKey: string;
  hdposInvoiceNumber: string;
  orderIds: string[];
  rowIds: string[];
  dateOfInvoice: string;
  customerName: string;
  paymentMode: string;
  deliveryBy: string;
  totalQty: number;
  totalAmount: number;
  rowCount: number;
  isCod: boolean;
  status: PaymentStatusValue;
}

type StatusTab = 'pending' | 'received' | 'all';

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const PaymentStatusPage: React.FC<PaymentStatusPageProps> = ({
  country,
  orders,
  loading,
  onOrdersUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<StatusTab>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [notice, setNotice] = useState<string>('');
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);

  const invoiceSummaries = useMemo<InvoicePaymentSummary[]>(() => {
    const map = new Map<string, InvoicePaymentSummary>();

    for (const row of orders) {
      const rawInv = (row.hdposInvoiceNumber || '').trim();
      const rawOrd = (row.orderId || '').trim();
      const key = rawInv
        ? `INV:${rawInv.toUpperCase()}`
        : `ORD:${(rawOrd || row.id).toUpperCase()}`;

      const rowStatus = resolvePaymentStatus(row.paymentStatus, row.paymentMode);
      const rowAmount = (Number(row.afterDiscountPrice) || 0) + (Number(row.shippingCharges) || 0);
      const existing = map.get(key);

      if (!existing) {
        map.set(key, {
          invoiceKey: key,
          hdposInvoiceNumber: rawInv,
          orderIds: rawOrd ? [rawOrd] : [],
          rowIds: [row.id],
          dateOfInvoice: (row.dateOfInvoice || '').trim(),
          customerName: (row.customerName || '').trim(),
          paymentMode: (row.paymentMode || '').trim(),
          deliveryBy: (row.deliveryBy || '').trim(),
          totalQty: Number(row.qty) || 0,
          totalAmount: rowAmount,
          rowCount: 1,
          isCod: isCodPaymentMode(row.paymentMode),
          status: rowStatus,
        });
      } else {
        existing.rowIds.push(row.id);
        if (rawOrd && !existing.orderIds.includes(rawOrd)) {
          existing.orderIds.push(rawOrd);
        }
        existing.totalQty += Number(row.qty) || 0;
        existing.totalAmount += rowAmount;
        existing.rowCount += 1;
        if (!existing.dateOfInvoice && row.dateOfInvoice) {
          existing.dateOfInvoice = row.dateOfInvoice.trim();
        }
        if (!existing.customerName && row.customerName) {
          existing.customerName = row.customerName.trim();
        }
        if (!existing.paymentMode && row.paymentMode) {
          existing.paymentMode = row.paymentMode.trim();
        }
        if (!existing.deliveryBy && row.deliveryBy) {
          existing.deliveryBy = row.deliveryBy.trim();
        }
        if (isCodPaymentMode(row.paymentMode)) {
          existing.isCod = true;
        }
        // Keep Pending if any line item under this unique invoice is still Pending
        if (rowStatus === 'Pending') {
          existing.status = 'Pending';
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const dateCmp = (b.dateOfInvoice || '').localeCompare(a.dateOfInvoice || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.hdposInvoiceNumber || b.orderIds[0] || '').localeCompare(
        a.hdposInvoiceNumber || a.orderIds[0] || ''
      );
    });
  }, [orders]);

  const counts = useMemo(() => {
    let pendingCount = 0;
    let pendingAmount = 0;
    let receivedCount = 0;
    let receivedAmount = 0;

    for (const inv of invoiceSummaries) {
      if (inv.status === 'Pending') {
        pendingCount += 1;
        pendingAmount += inv.totalAmount;
      } else {
        receivedCount += 1;
        receivedAmount += inv.totalAmount;
      }
    }

    return {
      pendingCount,
      pendingAmount,
      receivedCount,
      receivedAmount,
      allCount: invoiceSummaries.length,
    };
  }, [invoiceSummaries]);

  const visibleInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoiceSummaries.filter((inv) => {
      if (activeTab === 'pending' && inv.status !== 'Pending') return false;
      if (activeTab === 'received' && inv.status !== 'Received') return false;
      if (!q) return true;
      return (
        inv.hdposInvoiceNumber.toLowerCase().includes(q) ||
        inv.orderIds.some((id) => id.toLowerCase().includes(q)) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.paymentMode.toLowerCase().includes(q) ||
        inv.deliveryBy.toLowerCase().includes(q) ||
        inv.dateOfInvoice.toLowerCase().includes(q)
      );
    });
  }, [invoiceSummaries, activeTab, searchQuery]);

  const handleSetStatus = async (inv: InvoicePaymentSummary, nextStatus: PaymentStatusValue) => {
    setUpdatingKey(inv.invoiceKey);
    setNotice('');
    try {
      const updated = await updatePaymentStatusForInvoice(
        country,
        {
          hdposInvoiceNumber: inv.hdposInvoiceNumber,
          orderIds: inv.orderIds,
          rowIds: inv.rowIds,
        },
        nextStatus
      );
      onOrdersUpdated(updated);
      const label = inv.hdposInvoiceNumber || inv.orderIds.join(', ') || 'Invoice';
      setNotice(
        nextStatus === 'Received'
          ? `${label} marked as Received (Rcvd in Data sheet) and removed from Pending list.`
          : `${label} moved back to Pending list.`
      );
    } finally {
      setUpdatingKey(null);
    }
  };

  const dec = country === 'OMAN' ? 3 : 2;
  const handleExportCsv = () => {
    downloadCsvFile(
      `${country}_Payment_Status_${activeTab}.csv`,
      [
        'HDPOS INVOICE NUMBER',
        'ORDER ID',
        'CUSTOMER NAME',
        'DATE OF INVOICE',
        'PAYMENT MODE',
        'DELIVERY BY',
        'QTY',
        'AMOUNT',
        'STATUS',
      ],
      visibleInvoices.map((inv) => [
        inv.hdposInvoiceNumber || '—',
        inv.orderIds.join(' / '),
        inv.customerName || '—',
        inv.dateOfInvoice || '—',
        inv.paymentMode || '—',
        inv.deliveryBy || '—',
        inv.totalQty,
        inv.totalAmount.toFixed(dec),
        inv.status === 'Received' ? 'Received' : 'Pending',
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500">Pending Invoices (COD)</p>
          <p className="mt-1.5 text-3xl font-bold text-red-700 tabular-nums">
            {counts.pendingCount}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">Awaiting payment receipt</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500">Pending Amount</p>
          <p className="mt-1.5 text-2xl font-bold text-red-700 tabular-nums">
            {formatMoney(counts.pendingAmount, country)}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">Across pending COD invoices</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500">Received Invoices</p>
          <p className="mt-1.5 text-3xl font-bold text-emerald-700 tabular-nums">
            {counts.receivedCount}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">Marked Rcvd in Data sheet</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500">Received Amount</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {formatMoney(counts.receivedAmount, country)}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {country} Unique HDPOS Invoices
          </p>
        </div>
      </section>

      {/* Tabs + Search + Export */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`rounded-md px-3.5 py-2 text-xs font-bold transition-colors ${
                activeTab === 'pending'
                  ? 'bg-red-600 text-white'
                  : 'bg-red-50 text-red-700 hover:bg-red-100'
              }`}
            >
              Pending ({counts.pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('received')}
              className={`rounded-md px-3.5 py-2 text-xs font-bold transition-colors ${
                activeTab === 'received'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              Received ({counts.receivedCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`rounded-md px-3.5 py-2 text-xs font-bold transition-colors ${
                activeTab === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Invoices ({counts.allCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search invoice, customer, delivery..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <p className="border-t border-slate-200 pt-2.5 text-xs text-slate-500">
          Unique <strong className="text-slate-800">HDPOS Invoice Numbers</strong> are fetched from the{' '}
          <strong className="text-slate-800">{country} Data</strong> sheet. <strong className="text-red-700">COD</strong> invoices default to{' '}
          <strong className="text-red-700">Pending</strong> until marked Received; all other payment modes default to{' '}
          <strong className="text-emerald-700">Received (Rcvd)</strong>.
        </p>

        {notice && (
          <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              {notice}
            </span>
            <button
              type="button"
              onClick={() => setNotice('')}
              className="text-emerald-700 hover:text-emerald-900 font-bold"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* Invoice Payment Status Table */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="bg-slate-800 text-xs font-bold text-white">
                <th className="px-4 py-3 whitespace-nowrap">HDPOS INVOICE NUMBER</th>
                <th className="px-4 py-3 whitespace-nowrap">CUSTOMER NAME</th>
                <th className="px-4 py-3 whitespace-nowrap">DATE OF INVOICE</th>
                <th className="px-4 py-3 whitespace-nowrap">PAYMENT MODE</th>
                <th className="px-4 py-3 whitespace-nowrap">DELIVERY BY</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">AMOUNT</th>
                <th className="px-4 py-3 whitespace-nowrap">STATUS</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    Loading {country} invoice payment records...
                  </td>
                </tr>
              ) : visibleInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <p className="text-sm font-semibold text-slate-700">
                      {activeTab === 'pending'
                        ? `No pending COD payments in ${country}.`
                        : activeTab === 'received'
                          ? `No received payments found in ${country}.`
                          : `No invoices found matching your search.`}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {activeTab === 'pending'
                        ? 'All COD invoices have been received or no COD orders have been entered yet.'
                        : 'Try clearing your search filter or switching tabs.'}
                    </p>
                  </td>
                </tr>
              ) : (
                visibleInvoices.map((inv) => {
                  const isReceived = inv.status === 'Received';
                  const isBusy = updatingKey === inv.invoiceKey;
                  return (
                    <tr
                      key={inv.invoiceKey}
                      className={
                        isReceived
                          ? 'bg-emerald-50/40 hover:bg-emerald-50/80'
                          : 'bg-red-50/40 hover:bg-red-50/80'
                      }
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-blue-700">
                          {inv.hdposInvoiceNumber || '—'}
                        </div>
                        {inv.orderIds.length > 0 && (
                          <div className="text-[11px] font-medium text-slate-500 tabular-nums">
                            Order: {inv.orderIds.join(', ')}
                            {inv.rowCount > 1 ? ` · ${inv.rowCount} items` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                        {inv.customerName || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {inv.dateOfInvoice || '—'}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">
                        {inv.paymentMode || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {inv.deliveryBy || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMoney(inv.totalAmount, country)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isReceived ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 ring-1 ring-emerald-300/70">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Received
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700 ring-1 ring-red-300/70">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {!isReceived ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSetStatus(inv, 'Received')}
                            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {isBusy ? 'Updating...' : 'Mark Received'}
                          </button>
                        ) : inv.isCod ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSetStatus(inv, 'Pending')}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-red-700 disabled:opacity-60"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Undo Pending
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-emerald-700">Auto Received</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
