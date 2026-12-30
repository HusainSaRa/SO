import React, { useMemo, useState } from 'react';
import { Download, RefreshCw, RotateCcw } from 'lucide-react';
import { Country, OrderRow } from '../types';
import { formatMoney, syncReportsToGoogleSheet } from '../services/sheetService';
import { buildAllEightReports, buildMonthlyReport } from '../utils/reportCalculations';

interface ReportsPageProps {
  country: Country;
  orders: OrderRow[];
}

type ReportTabId =
  | 'all'
  | 'customer'
  | 'year'
  | 'country'
  | 'hdpos'
  | 'year_cmp'
  | 'source'
  | 'customer_type'
  | 'shipping_type'
  | 'monthly';

const REPORT_TABS: { id: ReportTabId; label: string }[] = [
  { id: 'all', label: 'All Reports' },
  { id: 'customer', label: '1. Customer Wise' },
  { id: 'year', label: '2. Year Wise' },
  { id: 'country', label: '3. Country Wise' },
  { id: 'hdpos', label: '4. HDPOS Invoice Wise' },
  { id: 'year_cmp', label: '5. Year Comparison' },
  { id: 'source', label: '6. Source Report' },
  { id: 'customer_type', label: '7. Customer Type' },
  { id: 'shipping_type', label: '8. Shipping Type' },
  { id: 'monthly', label: '9. Monthly Report' },
];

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

export const ReportsPage: React.FC<ReportsPageProps> = ({ country, orders }) => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [monthlyYearFilter, setMonthlyYearFilter] = useState('ALL');
  const [activeTab, setActiveTab] = useState<ReportTabId>('all');
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const uniqueStatuses = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      if (o.hdposSaleStatus) set.add(o.hdposSaleStatus);
    });
    return Array.from(set);
  }, [orders]);

  const filteredRows = useMemo(() => {
    return orders.filter((row) => {
      if (statusFilter !== 'ALL' && row.hdposSaleStatus !== statusFilter) return false;
      if (fromDate && row.dateOfInvoice && row.dateOfInvoice < fromDate) return false;
      if (toDate && row.dateOfInvoice && row.dateOfInvoice > toDate) return false;
      return true;
    });
  }, [orders, statusFilter, fromDate, toDate]);

  const reports = useMemo(() => buildAllEightReports(filteredRows, country), [filteredRows, country]);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    reports.uniqueOrders.forEach((ord) => {
      if (ord.year) set.add(ord.year);
    });
    return Array.from(set).sort((a, b) => {
      if (a === 'Unspecified') return 1;
      if (b === 'Unspecified') return -1;
      return b.localeCompare(a);
    });
  }, [reports.uniqueOrders]);

  const effectiveMonthlyYear =
    monthlyYearFilter !== 'ALL' && availableYears.includes(monthlyYearFilter)
      ? monthlyYearFilter
      : 'ALL';

  const monthlyReport = useMemo(
    () => buildMonthlyReport(reports.uniqueOrders, effectiveMonthlyYear),
    [reports.uniqueOrders, effectiveMonthlyYear]
  );

  const monthlyTotals = useMemo(() => {
    return monthlyReport.reduce(
      (acc, r) => {
        acc.totalInvoice += r.totalInvoice;
        acc.totalQtySold += r.totalQtySold;
        acc.totalBeforeShipping += r.totalBeforeShipping;
        acc.shippingCharges += r.shippingCharges;
        acc.totalAfterShipping += r.totalAfterShipping;
        return acc;
      },
      {
        totalInvoice: 0,
        totalQtySold: 0,
        totalBeforeShipping: 0,
        shippingCharges: 0,
        totalAfterShipping: 0,
      }
    );
  }, [monthlyReport]);

  const totals = useMemo(() => {
    return reports.uniqueOrders.reduce(
      (acc, ord) => {
        acc.orders += 1;
        acc.itemRows += ord.itemRows;
        acc.qty += ord.qty;
        acc.beforeShipping += ord.beforeShipping;
        acc.shipping += ord.shippingCharges;
        acc.afterShipping += ord.afterShipping;
        return acc;
      },
      { orders: 0, itemRows: 0, qty: 0, beforeShipping: 0, shipping: 0, afterShipping: 0 }
    );
  }, [reports.uniqueOrders]);

  const dec = country === 'OMAN' ? 3 : 2;
  const fmt = (val: number) => Number(val || 0).toFixed(dec);

  const handleSyncReportsToSheet = async () => {
    setSyncing(true);
    setSyncNotice(null);
    const res = await syncReportsToGoogleSheet();
    setSyncNotice({ ok: res.ok, text: res.message });
    setSyncing(false);
  };

  const showSection = (id: Exclude<ReportTabId, 'all'>) =>
    activeTab === 'all' || activeTab === id;

  return (
    <div className="space-y-5">
      {/* Filter & Google Sheet Report Sync Toolbar */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">From Invoice Date</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">To Invoice Date</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">HDPOS Sale Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="ALL">All Statuses</option>
                {uniqueStatuses.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(fromDate || toDate || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                  setStatusFilter('ALL');
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}

            <button
              type="button"
              onClick={handleSyncReportsToSheet}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-md border border-blue-700 bg-blue-50 px-3.5 py-1.5 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing 9 Reports...' : 'Sync 9 Reports to Google Sheet'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-500">
          <span>
            Viewing <strong className="text-slate-900">{country}</strong> Reports (Unique Order ID aggregation). Saving or syncing updates all 9 combined UAE &amp; OMAN Report sheets and Payment Status.
          </span>
          {syncNotice && (
            <span className={`font-semibold ${syncNotice.ok ? 'text-emerald-700' : 'text-red-700'}`}>
              {syncNotice.text}
            </span>
          )}
        </div>
      </section>

      {/* Single-Row KPI Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500">{country} Unique Invoices</p>
          <p className="mt-1.5 text-3xl font-bold text-slate-900 tabular-nums">{totals.orders}</p>
          <p className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
            {totals.qty} qty sold &middot; {totals.itemRows} line rows
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500">Total Before Shipping</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(totals.beforeShipping, country)}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
            ASP: {formatMoney(totals.qty > 0 ? totals.beforeShipping / totals.qty : 0, country)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500">Shipping Charges</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(totals.shipping, country)}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
            Across {totals.orders} invoices
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500">Total After Shipping</p>
          <p className="mt-1.5 text-2xl font-bold text-blue-700 tabular-nums">
            {formatMoney(totals.afterShipping, country)}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">{country} Login Scope</p>
        </div>
      </section>

      {/* 8 Report Selector Bar */}
      <nav className="flex flex-wrap gap-1.5 rounded-lg border border-slate-200 bg-white p-2">
        {REPORT_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {reports.uniqueOrders.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No {country} records found for the selected report filters.
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. CUSTOMER WISE */}
          {showSection('customer') && (
            <ReportSection
              title="1. Customer Wise Report"
              subtitle="Grouped by Customer Name, Month & Year (Unique Order IDs)"
              onExport={() =>
                downloadCsvFile(
                  `${country}_1_Customer_Wise.csv`,
                  ['REGION', 'CUSTOMER NAME', 'MONTH', 'YEAR', 'TOTAL QTY SOLD', 'TOTAL AMOUNT', 'ASP', 'TOTAL INVOICE COUNT'],
                  reports.customerWise.map((r) => [
                    country,
                    r.customerName,
                    r.month,
                    r.year,
                    r.totalQtySold,
                    fmt(r.totalAmount),
                    fmt(r.asp),
                    r.totalInvoiceCount,
                  ])
                )
              }
            >
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-800 text-xs font-bold text-white">
                    <th className="px-4 py-3 whitespace-nowrap">CUSTOMER NAME</th>
                    <th className="px-4 py-3 whitespace-nowrap">MONTH</th>
                    <th className="px-4 py-3 whitespace-nowrap">YEAR</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL QTY SOLD</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL AMOUNT</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">ASP</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL INVOICE COUNT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reports.customerWise.map((r, i) => (
                    <tr key={`${r.customerName}_${r.month}_${r.year}_${i}`} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.customerName}</td>
                      <td className="px-4 py-2.5 text-slate-700">{r.month}</td>
                      <td className="px-4 py-2.5 text-slate-700 tabular-nums">{r.year}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{r.totalQtySold}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">{formatMoney(r.totalAmount, country)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-700 tabular-nums">{formatMoney(r.asp, country)}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-blue-700 tabular-nums">{r.totalInvoiceCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ReportSection>
          )}

          {/* 2. YEAR WISE */}
          {showSection('year') && (
            <ReportSection
              title="2. Year Wise Report"
              subtitle="Year & Month sales breakdown with shipping and contribution ratio"
              onExport={() =>
                downloadCsvFile(
                  `${country}_2_Year_Wise.csv`,
                  ['REGION', 'YEAR', 'MONTH', 'TOTAL INVOICE', 'TOTAL QTY SOLD', 'TOTAL AMOUNT BEFORE SHIPPING', 'SHIPPING CHARGES', 'TOTAL AMOUNT AFTER SHIPPING', 'ASP', 'CONTRIBUTION RATIO'],
                  reports.yearWise.map((r) => [
                    country,
                    r.year,
                    r.month,
                    r.totalInvoice,
                    r.totalQtySold,
                    fmt(r.totalBeforeShipping),
                    fmt(r.shippingCharges),
                    fmt(r.totalAfterShipping),
                    fmt(r.asp),
                    `${r.contributionRatio.toFixed(2)}%`,
                  ])
                )
              }
            >
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-800 text-xs font-bold text-white">
                    <th className="px-4 py-3 whitespace-nowrap">YEAR</th>
                    <th className="px-4 py-3 whitespace-nowrap">MONTH</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL INVOICE</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL QTY SOLD</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL AMOUNT BEFORE SHIPPING</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">SHIPPING CHARGES</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL AMOUNT AFTER SHIPPING</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">ASP</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">CONTRIBUTION RATIO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reports.yearWise.map((r, i) => (
                    <tr key={`${r.year}_${r.month}_${i}`} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-bold text-slate-900 tabular-nums">{r.year}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-800">{r.month}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-blue-700 tabular-nums">{r.totalInvoice}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{r.totalQtySold}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-800 tabular-nums">{formatMoney(r.totalBeforeShipping, country)}</td>
                      <td className="px-4 py-2.5 text-right text-slate-700 tabular-nums">{formatMoney(r.shippingCharges, country)}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">{formatMoney(r.totalAfterShipping, country)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-700 tabular-nums">{formatMoney(r.asp, country)}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-700 tabular-nums">{r.contributionRatio.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ReportSection>
          )}

          {/* 3. COUNTRY WISE */}
          {showSection('country') && (
            <ReportSection
              title="3. Country Wise Report"
              subtitle="Grouped by Customer Country within current login"
              onExport={() =>
                downloadCsvFile(
                  `${country}_3_Country_Wise.csv`,
                  ['REGION', 'COUNTRY', 'TOTAL INVOICE', 'TOTAL QTY SOLD', 'TOTAL AMOUNT', 'ASP', 'CONTRIBUTION %'],
                  reports.countryWise.map((r) => [
                    country,
                    r.country,
                    r.totalInvoice,
                    r.totalQtySold,
                    fmt(r.totalAmount),
                    fmt(r.asp),
                    `${r.contributionPct.toFixed(2)}%`,
                  ])
                )
              }
            >
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-800 text-xs font-bold text-white">
                    <th className="px-4 py-3 whitespace-nowrap">COUNTRY</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL INVOICE</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL QTY SOLD</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL AMOUNT</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">ASP</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">CONTRIBUTION %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reports.countryWise.map((r) => (
                    <tr key={r.country} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.country}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-blue-700 tabular-nums">{r.totalInvoice}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{r.totalQtySold}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">{formatMoney(r.totalAmount, country)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-700 tabular-nums">{formatMoney(r.asp, country)}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-700 tabular-nums">{r.contributionPct.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ReportSection>
          )}

          {/* 4. HDPOS INVOICE WISE */}
          {showSection('hdpos') && (
            <ReportSection
              title="4. HDPOS Invoice Wise Report"
              subtitle="Consolidated per HDPOS Invoice & Order ID"
              onExport={() =>
                downloadCsvFile(
                  `${country}_4_HDPOS_Invoice_Wise.csv`,
                  ['REGION', 'HDPOS INVOICE', 'MONTH', 'YEAR', 'CUSTOMER NAME', 'TOTAL QTY SOLD', 'TOTAL AMOUNT', 'ASP'],
                  reports.hdposInvoiceWise.map((r) => [
                    country,
                    r.hdposInvoice,
                    r.month,
                    r.year,
                    r.customerName,
                    r.totalQtySold,
                    fmt(r.totalAmount),
                    fmt(r.asp),
                  ])
                )
              }
            >
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-800 text-xs font-bold text-white">
                    <th className="px-4 py-3 whitespace-nowrap">HDPOS INVOICE</th>
                    <th className="px-4 py-3 whitespace-nowrap">MONTH</th>
                    <th className="px-4 py-3 whitespace-nowrap">YEAR</th>
                    <th className="px-4 py-3 whitespace-nowrap">CUSTOMER NAME</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL QTY SOLD</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL AMOUNT</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">ASP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reports.hdposInvoiceWise.map((r, i) => (
                    <tr key={`${r.hdposInvoice}_${i}`} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-bold text-blue-700 tabular-nums">{r.hdposInvoice}</td>
                      <td className="px-4 py-2.5 text-slate-700">{r.month}</td>
                      <td className="px-4 py-2.5 text-slate-700 tabular-nums">{r.year}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.customerName}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{r.totalQtySold}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">{formatMoney(r.totalAmount, country)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-700 tabular-nums">{formatMoney(r.asp, country)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ReportSection>
          )}

          {/* 5. YEAR COMPARISON */}
          {showSection('year_cmp') && (
            <ReportSection
              title="5. Year Comparison Report"
              subtitle="Month-by-Month Qty Sold and Sales Amount"
              onExport={() =>
                downloadCsvFile(
                  `${country}_5_Year_Comparison.csv`,
                  ['REGION', 'MONTH', 'YEAR', 'QTY SOLD', 'SALES AMOUNT'],
                  reports.yearComparison.map((r) => [
                    country,
                    r.month,
                    r.year,
                    r.qtySold,
                    fmt(r.salesAmount),
                  ])
                )
              }
            >
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-800 text-xs font-bold text-white">
                    <th className="px-4 py-3 whitespace-nowrap">MONTH</th>
                    <th className="px-4 py-3 whitespace-nowrap">YEAR</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">QTY SOLD</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">SALES AMOUNT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reports.yearComparison.map((r, i) => (
                    <tr key={`${r.year}_${r.month}_${i}`} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.month}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-700 tabular-nums">{r.year}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{r.qtySold}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-blue-700 tabular-nums">{formatMoney(r.salesAmount, country)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ReportSection>
          )}

          {/* 6. SOURCE REPORT */}
          {showSection('source') && (
            <ReportSection
              title="6. Source Report"
              subtitle="Performance & unit averages by order source (Unique Order ID)"
              onExport={() =>
                downloadCsvFile(
                  `${country}_6_Source_Report.csv`,
                  ['REGION', 'SOURCE', 'TOTAL INVOICE', 'TOTAL QTY', 'TOTAL AMOUNT', 'AVERAGE PER INVOICE', 'AVERAGE PER PIECE PRICE', 'AVERAGE QTY PER INVOICE'],
                  reports.sourceReport.map((r) => [
                    country,
                    r.source,
                    r.totalInvoice,
                    r.totalQty,
                    fmt(r.totalAmount),
                    fmt(r.averagePerInvoice),
                    fmt(r.averagePerPiecePrice),
                    r.averageQtyPerInvoice.toFixed(2),
                  ])
                )
              }
            >
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-800 text-xs font-bold text-white">
                    <th className="px-4 py-3 whitespace-nowrap">SOURCE</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL INVOICE</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL QTY</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL AMOUNT</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">AVERAGE PER INVOICE</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">AVERAGE PER PIECE PRICE</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">AVERAGE QTY PER INVOICE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reports.sourceReport.map((r) => (
                    <tr key={r.source} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.source}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-blue-700 tabular-nums">{r.totalInvoice}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{r.totalQty}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">{formatMoney(r.totalAmount, country)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-800 tabular-nums">{formatMoney(r.averagePerInvoice, country)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-700 tabular-nums">{formatMoney(r.averagePerPiecePrice, country)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-800 tabular-nums">{r.averageQtyPerInvoice.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ReportSection>
          )}

          {/* 7. CUSTOMER TYPE */}
          {showSection('customer_type') && (
            <ReportSection
              title="7. Customer Type Report"
              subtitle="Unique Customer Count, Orders Count, ASP & Customer Shares %"
              onExport={() =>
                downloadCsvFile(
                  `${country}_7_Customer_Type.csv`,
                  ['REGION', 'CUSTOMER TYPE', 'CUSTOMER COUNT', 'ORDERS COUNT', 'TOTAL SOLD QTY', 'TOTAL AMOUNT', 'ASP', 'CUSTOMER SHARES %'],
                  reports.customerTypeReport.map((r) => [
                    country,
                    r.customerType,
                    r.customerCount,
                    r.ordersCount,
                    r.totalSoldQty,
                    fmt(r.totalAmount),
                    fmt(r.asp),
                    `${r.customerSharesPct.toFixed(2)}%`,
                  ])
                )
              }
            >
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-800 text-xs font-bold text-white">
                    <th className="px-4 py-3 whitespace-nowrap">CUSTOMER TYPE</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">CUSTOMER COUNT</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">ORDERS COUNT</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL SOLD QTY</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL AMOUNT</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">ASP</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">CUSTOMER SHARES %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reports.customerTypeReport.map((r) => (
                    <tr key={r.customerType} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.customerType}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">{r.customerCount}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-blue-700 tabular-nums">{r.ordersCount}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{r.totalSoldQty}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">{formatMoney(r.totalAmount, country)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-700 tabular-nums">{formatMoney(r.asp, country)}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-700 tabular-nums">{r.customerSharesPct.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ReportSection>
          )}

          {/* 8. SHIPPING TYPE */}
          {showSection('shipping_type') && (
            <ReportSection
              title="8. Shipping Type Report"
              subtitle="Before Shipping, Shipping Charges & After Shipping by Shipping Type"
              onExport={() =>
                downloadCsvFile(
                  `${country}_8_Shipping_Type.csv`,
                  ['REGION', 'SHIPPING TYPE', 'TOTAL INVOICE', 'TOTAL QTY', 'TOTAL BEFORE SHIPPING', 'SHIPPING CHARGES', 'TOTAL AFTER SHIPPING'],
                  reports.shippingTypeReport.map((r) => [
                    country,
                    r.shippingType,
                    r.totalInvoice,
                    r.totalQty,
                    fmt(r.totalBeforeShipping),
                    fmt(r.shippingCharges),
                    fmt(r.totalAfterShipping),
                  ])
                )
              }
            >
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-800 text-xs font-bold text-white">
                    <th className="px-4 py-3 whitespace-nowrap">SHIPPING TYPE</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL INVOICE</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL QTY</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL BEFORE SHIPPING</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">SHIPPING CHARGES</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL AFTER SHIPPING</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reports.shippingTypeReport.map((r) => (
                    <tr key={r.shippingType} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.shippingType}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-blue-700 tabular-nums">{r.totalInvoice}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{r.totalQty}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-800 tabular-nums">{formatMoney(r.totalBeforeShipping, country)}</td>
                      <td className="px-4 py-2.5 text-right text-slate-700 tabular-nums">{formatMoney(r.shippingCharges, country)}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">{formatMoney(r.totalAfterShipping, country)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ReportSection>
          )}
          {/* 9. MONTHLY REPORT */}
          {showSection('monthly') && (
            <ReportSection
              title="9. Monthly Report"
              subtitle={
                effectiveMonthlyYear === 'ALL'
                  ? 'Month-wise summary across all years (Unique Order IDs)'
                  : `Month-wise summary for Year ${effectiveMonthlyYear} (Unique Order IDs)`
              }
              controls={
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="monthly-report-year"
                    className="text-xs font-semibold text-slate-600 whitespace-nowrap"
                  >
                    Year:
                  </label>
                  <select
                    id="monthly-report-year"
                    value={effectiveMonthlyYear}
                    onChange={(e) => setMonthlyYearFilter(e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="ALL">All Years</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              }
              onExport={() =>
                downloadCsvFile(
                  `${country}_9_Monthly_Report_${effectiveMonthlyYear === 'ALL' ? 'All_Years' : effectiveMonthlyYear}.csv`,
                  [
                    'REGION',
                    'YEAR',
                    'MONTH',
                    'TOTAL INVOICE',
                    'TOTAL QTY SOLD',
                    'TOTAL AMOUNT BEFORE SHIPPING',
                    'SHIPPING CHARGES',
                    'TOTAL AMOUNT AFTER SHIPPING',
                    'ASP',
                    'CONTRIBUTION RATIO',
                  ],
                  monthlyReport.map((r) => [
                    country,
                    effectiveMonthlyYear === 'ALL' ? 'All Years' : effectiveMonthlyYear,
                    r.month,
                    r.totalInvoice,
                    r.totalQtySold,
                    fmt(r.totalBeforeShipping),
                    fmt(r.shippingCharges),
                    fmt(r.totalAfterShipping),
                    fmt(r.asp),
                    `${r.contributionRatio.toFixed(2)}%`,
                  ])
                )
              }
            >
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-800 text-xs font-bold text-white">
                    <th className="px-4 py-3 whitespace-nowrap">MONTH</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL INVOICE</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL QTY SOLD</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL AMOUNT BEFORE SHIPPING</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">SHIPPING CHARGES</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">TOTAL AMOUNT AFTER SHIPPING</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">ASP</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">CONTRIBUTION RATIO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {monthlyReport.map((r) => (
                    <tr key={r.monthNum} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.month}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-blue-700 tabular-nums">{r.totalInvoice}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{r.totalQtySold}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-800 tabular-nums">{formatMoney(r.totalBeforeShipping, country)}</td>
                      <td className="px-4 py-2.5 text-right text-slate-700 tabular-nums">{formatMoney(r.shippingCharges, country)}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">{formatMoney(r.totalAfterShipping, country)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-700 tabular-nums">{formatMoney(r.asp, country)}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-700 tabular-nums">{r.contributionRatio.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
                {monthlyReport.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-100 text-[13px] font-bold text-slate-900">
                      <td className="px-4 py-2.5">TOTAL</td>
                      <td className="px-4 py-2.5 text-right text-blue-700 tabular-nums">{monthlyTotals.totalInvoice}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{monthlyTotals.totalQtySold}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(monthlyTotals.totalBeforeShipping, country)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(monthlyTotals.shippingCharges, country)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(monthlyTotals.totalAfterShipping, country)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatMoney(
                          monthlyTotals.totalQtySold > 0
                            ? monthlyTotals.totalBeforeShipping / monthlyTotals.totalQtySold
                            : 0,
                          country
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right text-emerald-700 tabular-nums">
                        {monthlyTotals.totalAfterShipping > 0 ? '100.00%' : '0.00%'}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </ReportSection>
          )}
        </div>
      )}
    </div>
  );
};

interface ReportSectionProps {
  title: string;
  subtitle: string;
  controls?: React.ReactNode;
  onExport: () => void;
  children: React.ReactNode;
}

const ReportSection: React.FC<ReportSectionProps> = ({ title, subtitle, controls, onExport, children }) => (
  <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
      <div>
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {controls}
        <button
          type="button"
          onClick={onExport}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>
    </div>
    <div className="overflow-x-auto">{children}</div>
  </section>
);
