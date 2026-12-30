import {
  CommercialInvoiceRecord,
  Country,
  Credential,
  Customer,
  InvoiceRecord,
  OrderRow,
  SessionUser,
  StockItem,
  TransferRecord,
} from '../types';
import { PaymentStatusValue, resolvePaymentStatus } from '../utils/paymentStatus';

const STORAGE_KEYS = {
  SCRIPT_URL: 'gulfsheet_gas_url',
  CREDENTIALS: 'gulfsheet_credentials',
  CUSTOMERS: 'gulfsheet_customers',
  ORDERS: 'gulfsheet_orders',
  INVOICES: 'gulfsheet_invoices',
  COMMERCIAL_INVOICES: 'gulfsheet_commercial_invoices',
  STOCK: 'gulfsheet_uae_stock',
  TRANSFERS: 'gulfsheet_uae_transfers',
  SESSION: 'gulfsheet_session',
  COUNTRY_OPTIONS: 'gulfsheet_country_options',
  SOURCE_OPTIONS: 'gulfsheet_source_options',
  BRAND_LOGO: 'gulfsheet_brand_logo_v2',
  BRAND_QR: 'gulfsheet_brand_qr_v2',
  OMAN_INVOICE_DRAFTS: 'gulfsheet_oman_invoice_drafts',
};

const DEFAULT_COUNTRY_OPTIONS = [
  'UAE',
  'OMAN',
  'Saudi Arabia',
  'Kuwait',
  'Qatar',
  'Bahrain',
  'India',
];

const DEFAULT_SOURCE_OPTIONS = [
  'WhatsApp',
  'Instagram',
  'Website',
  'Store Walk-in',
  'Referral',
  'Marketplace',
];

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore localStorage quota overflow so large imports still complete in memory & Google Sheet
  }
}

const DEFAULT_SCRIPT_URL = (import.meta.env.VITE_GOOGLE_SCRIPT_URL || '').trim();
const DISCONNECTED_SENTINEL = '__DISCONNECTED__';

export function getSavedScriptUrl(): string {
  const stored = localStorage.getItem(STORAGE_KEYS.SCRIPT_URL);
  if (stored === DISCONNECTED_SENTINEL) return '';
  return stored || DEFAULT_SCRIPT_URL;
}

export function saveScriptUrl(url: string): void {
  const trimmed = url.trim();
  if (trimmed) {
    localStorage.setItem(STORAGE_KEYS.SCRIPT_URL, trimmed);
  } else if (DEFAULT_SCRIPT_URL) {
    localStorage.setItem(STORAGE_KEYS.SCRIPT_URL, DISCONNECTED_SENTINEL);
  } else {
    localStorage.removeItem(STORAGE_KEYS.SCRIPT_URL);
  }
}

export function getSavedSession(): SessionUser | null {
  return readStorage<SessionUser | null>(STORAGE_KEYS.SESSION, null);
}

export function saveSession(user: SessionUser | null): void {
  if (user) {
    writeStorage(STORAGE_KEYS.SESSION, user);
  } else {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
  }
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\s+/g, '').trim();
}

export interface GasSyncStatus {
  pendingCount: number;
  lastError: string;
}

type SyncListener = (status: GasSyncStatus) => void;
const syncListeners = new Set<SyncListener>();
let pendingSyncCount = 0;
let lastSyncError = '';
let gasWriteQueue: Promise<void> = Promise.resolve();

function notifySyncListeners() {
  const snapshot: GasSyncStatus = {
    pendingCount: pendingSyncCount,
    lastError: lastSyncError,
  };
  syncListeners.forEach((listener) => listener(snapshot));
}

export function subscribeSyncStatus(listener: SyncListener): () => void {
  syncListeners.add(listener);
  listener({ pendingCount: pendingSyncCount, lastError: lastSyncError });
  return () => {
    syncListeners.delete(listener);
  };
}

export function clearLastSyncError(): void {
  lastSyncError = '';
  notifySyncListeners();
}

function enqueueGasWrite(task: () => Promise<void>): void {
  pendingSyncCount += 1;
  lastSyncError = '';
  notifySyncListeners();

  gasWriteQueue = gasWriteQueue
    .then(task)
    .catch((err) => {
      lastSyncError = err instanceof Error ? err.message : 'Google Sheet sync failed.';
    })
    .finally(() => {
      pendingSyncCount = Math.max(0, pendingSyncCount - 1);
      notifySyncListeners();
    });
}

async function callGas<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const url = getSavedScriptUrl();
  if (!url) {
    throw new Error('Google Apps Script Web App URL is not configured.');
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({ action, ...payload }),
  });

  if (!response.ok) {
    throw new Error(`Apps Script HTTP ${response.status}`);
  }

  const result = await response.json();
  if (!result.ok) {
    throw new Error(result.error || 'Apps Script returned an error.');
  }
  return result as T;
}

export async function testGasConnection(urlToTest: string): Promise<{ ok: boolean; spreadsheetName?: string; error?: string }> {
  try {
    const response = await fetch(urlToTest.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ping' }),
    });
    if (!response.ok) {
      return { ok: false, error: `HTTP ${response.status}` };
    }
    const data = await response.json();
    if (!data.ok) {
      return { ok: false, error: data.error || 'Connection failed' };
    }
    return { ok: true, spreadsheetName: data.spreadsheetName };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function fetchCredentials(): Promise<Credential[]> {
  if (getSavedScriptUrl()) {
    const res = await callGas<{ ok: boolean; data: Credential[] }>('getCredentials');
    writeStorage(STORAGE_KEYS.CREDENTIALS, res.data);
    return res.data;
  }
  return readStorage<Credential[]>(STORAGE_KEYS.CREDENTIALS, []);
}

export async function saveCredential(cred: Credential): Promise<Credential[]> {
  const current = readStorage<Credential[]>(STORAGE_KEYS.CREDENTIALS, []);
  const idx = current.findIndex((c) => c.id === cred.id || c.sNo === cred.sNo);
  const updated = idx >= 0
    ? current.map((c, i) => (i === idx ? cred : c))
    : [...current, cred];
  writeStorage(STORAGE_KEYS.CREDENTIALS, updated);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      const res = await callGas<{ ok: boolean; data: Credential[] }>('saveCredential', { payload: cred });
      if (pendingSyncCount <= 1 && Array.isArray(res.data)) {
        writeStorage(STORAGE_KEYS.CREDENTIALS, res.data);
      }
    });
  }

  return updated;
}

export async function deleteCredential(cred: Credential): Promise<Credential[]> {
  const current = readStorage<Credential[]>(STORAGE_KEYS.CREDENTIALS, []);
  const updated = current.filter((c) => c.id !== cred.id);
  writeStorage(STORAGE_KEYS.CREDENTIALS, updated);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      const res = await callGas<{ ok: boolean; data: Credential[] }>('deleteCredential', {
        payload: { sNo: cred.sNo, userName: cred.userName },
      });
      if (pendingSyncCount <= 1 && Array.isArray(res.data)) {
        writeStorage(STORAGE_KEYS.CREDENTIALS, res.data);
      }
    });
  }

  return updated;
}

export async function authenticateUser(
  userName: string,
  password: string,
  country: Country
): Promise<{ ok: boolean; user?: SessionUser; error?: string }> {
  if (getSavedScriptUrl()) {
    try {
      const res = await callGas<{ ok: boolean; user?: SessionUser; error?: string }>('login', {
        payload: { userName, password, country },
      });
      return res;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Sign-in failed' };
    }
  }

  const creds = readStorage<Credential[]>(STORAGE_KEYS.CREDENTIALS, []);
  const match = creds.find(
    (c) =>
      c.userName.trim().toLowerCase() === userName.trim().toLowerCase() &&
      c.password === password &&
      c.country === country
  );

  if (!match) {
    return { ok: false, error: 'Invalid User Name, Password, or Country selection.' };
  }
  if (match.status !== 'Active') {
    return { ok: false, error: 'This credential is marked Inactive.' };
  }
  return { ok: true, user: { userName: match.userName, country: match.country } };
}

export async function fetchCustomers(country: Country): Promise<Customer[]> {
  if (getSavedScriptUrl()) {
    const res = await callGas<{ ok: boolean; data: Customer[] }>('getCustomers', { country });
    const all = readStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
    const otherCountries = all.filter((c) => c.sheetCountry !== country);
    writeStorage(STORAGE_KEYS.CUSTOMERS, [...otherCountries, ...res.data]);
    return res.data;
  }

  const all = readStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
  return all.filter((c) => c.sheetCountry === country);
}

export async function lookupCustomerByMobile(country: Country, mobileNumber: string): Promise<Customer | null> {
  const clean = normalizePhone(mobileNumber);
  if (!clean) return null;

  // Instant local lookup first (customers are preloaded on login)
  const all = readStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
  const localMatch =
    all.find(
      (c) => c.sheetCountry === country && normalizePhone(c.mobileNumber) === clean
    ) || null;
  if (localMatch) {
    return localMatch;
  }

  if (getSavedScriptUrl()) {
    const res = await callGas<{ ok: boolean; data: Customer | null }>('lookupCustomer', {
      country,
      mobileNumber: clean,
    });
    if (res.data) {
      writeStorage(STORAGE_KEYS.CUSTOMERS, [...all, res.data]);
    }
    return res.data;
  }

  return null;
}

export async function saveCustomer(country: Country, customer: Customer): Promise<Customer> {
  const normalizedCustomer: Customer = {
    ...customer,
    sheetCountry: country,
  };

  const all = readStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
  const clean = normalizePhone(normalizedCustomer.mobileNumber);
  const idx = all.findIndex(
    (c) => c.sheetCountry === country && normalizePhone(c.mobileNumber) === clean
  );
  const updated = idx >= 0
    ? all.map((c, i) => (i === idx ? normalizedCustomer : c))
    : [...all, normalizedCustomer];
  writeStorage(STORAGE_KEYS.CUSTOMERS, updated);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      await callGas<{ ok: boolean; data: Customer }>('saveCustomer', {
        country,
        payload: normalizedCustomer,
      });
    });
  }

  return normalizedCustomer;
}

function normalizeOrderRow(row: OrderRow): OrderRow {
  return {
    ...row,
    paymentStatus: resolvePaymentStatus(row.paymentStatus, row.paymentMode),
  };
}

export async function fetchOrders(country: Country): Promise<OrderRow[]> {
  if (getSavedScriptUrl()) {
    const res = await callGas<{ ok: boolean; data: OrderRow[] }>('getOrders', { country });
    const normalized = (Array.isArray(res.data) ? res.data : []).map(normalizeOrderRow);
    const all = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);
    const otherCountries = all.filter((o) => o.sheetCountry !== country);
    writeStorage(STORAGE_KEYS.ORDERS, [...otherCountries, ...normalized]);
    return normalized;
  }

  const all = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);
  return all.filter((o) => o.sheetCountry === country).map(normalizeOrderRow);
}

export async function saveOrder(country: Country, order: OrderRow): Promise<OrderRow[]> {
  const scopedOrder: OrderRow = normalizeOrderRow({
    ...order,
    sheetCountry: country,
  });

  const all = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);
  const idx = all.findIndex(
    (o) =>
      o.sheetCountry === country &&
      (o.id === scopedOrder.id ||
        (Number(o.sNo) === Number(scopedOrder.sNo) && o.orderId === scopedOrder.orderId))
  );
  const updatedAll = idx >= 0
    ? all.map((o, i) => (i === idx ? scopedOrder : o))
    : [...all, scopedOrder];
  writeStorage(STORAGE_KEYS.ORDERS, updatedAll);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      const res = await callGas<{ ok: boolean; data: OrderRow[] }>('saveOrder', {
        country,
        payload: scopedOrder,
      });
      if (pendingSyncCount <= 1 && Array.isArray(res.data)) {
        const latest = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);
        const otherCountries = latest.filter((o) => o.sheetCountry !== country);
        writeStorage(STORAGE_KEYS.ORDERS, [...otherCountries, ...res.data.map(normalizeOrderRow)]);
      }
    });
  }

  return updatedAll
    .filter((o) => o.sheetCountry === country)
    .map(normalizeOrderRow)
    .sort((a, b) => Number(a.sNo) - Number(b.sNo));
}

export async function saveOrdersBatch(country: Country, ordersList: OrderRow[]): Promise<OrderRow[]> {
  const scopedList: OrderRow[] = ordersList.map((o) =>
    normalizeOrderRow({
      ...o,
      sheetCountry: country,
    })
  );

  const all = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);
  let updatedAll = [...all];
  for (const item of scopedList) {
    const idx = updatedAll.findIndex(
      (o) =>
        o.sheetCountry === country &&
        (o.id === item.id || (Number(o.sNo) === Number(item.sNo) && o.orderId === item.orderId))
    );
    if (idx >= 0) {
      updatedAll = updatedAll.map((o, i) => (i === idx ? item : o));
    } else {
      updatedAll.push(item);
    }
  }
  writeStorage(STORAGE_KEYS.ORDERS, updatedAll);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      try {
        const res = await callGas<{ ok: boolean; data: OrderRow[] }>('saveOrdersBatch', {
          country,
          payload: scopedList,
        });
        if (pendingSyncCount <= 1 && Array.isArray(res.data)) {
          const latest = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);
          const otherCountries = latest.filter((o) => o.sheetCountry !== country);
          writeStorage(STORAGE_KEYS.ORDERS, [...otherCountries, ...res.data.map(normalizeOrderRow)]);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('Unknown POST action')) {
          for (const item of scopedList) {
            await callGas<{ ok: boolean; data: OrderRow[] }>('saveOrder', {
              country,
              payload: item,
            });
          }
          return;
        }
        throw err;
      }
    });
  }

  return updatedAll
    .filter((o) => o.sheetCountry === country)
    .map(normalizeOrderRow)
    .sort((a, b) => Number(a.sNo) - Number(b.sNo));
}

export async function updatePaymentStatusForInvoice(
  country: Country,
  match: { hdposInvoiceNumber: string; orderIds: string[]; rowIds: string[] },
  nextStatus: PaymentStatusValue
): Promise<OrderRow[]> {
  const cleanInv = (match.hdposInvoiceNumber || '').trim().toUpperCase();
  const orderIdSet = new Set(match.orderIds.map((id) => id.trim().toUpperCase()).filter(Boolean));
  const rowIdSet = new Set(match.rowIds);

  const all = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);
  const updatedAll = all.map((o) => {
    if (o.sheetCountry !== country) return o;
    const rowInv = (o.hdposInvoiceNumber || '').trim().toUpperCase();
    const rowOrd = (o.orderId || '').trim().toUpperCase();
    const isMatch = cleanInv
      ? rowInv === cleanInv
      : rowIdSet.has(o.id) || (rowOrd && orderIdSet.has(rowOrd));
    return isMatch ? { ...o, paymentStatus: nextStatus } : o;
  });
  writeStorage(STORAGE_KEYS.ORDERS, updatedAll);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      try {
        const res = await callGas<{ ok: boolean; data: OrderRow[] }>('updatePaymentStatus', {
          country,
          payload: {
            hdposInvoiceNumber: match.hdposInvoiceNumber.trim(),
            orderIds: match.orderIds,
            paymentStatus: nextStatus,
          },
        });
        if (pendingSyncCount <= 1 && Array.isArray(res.data)) {
          const latest = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);
          const otherCountries = latest.filter((o) => o.sheetCountry !== country);
          writeStorage(STORAGE_KEYS.ORDERS, [...otherCountries, ...res.data.map(normalizeOrderRow)]);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('Unknown POST action')) {
          throw new Error(
            'Payment status saved locally. Update Code.gs (New Version) in Apps Script to sync PAYMENT STATUS column.'
          );
        }
        throw err;
      }
    });
  }

  return updatedAll
    .filter((o) => o.sheetCountry === country)
    .map(normalizeOrderRow)
    .sort((a, b) => Number(a.sNo) - Number(b.sNo));
}

export async function saveInvoiceRecord(
  country: Country,
  invoice: InvoiceRecord
): Promise<{ savedToSheet: boolean; sheetName?: string; needsRedeploy?: boolean; message: string }> {
  const scopedInvoice: InvoiceRecord = {
    ...invoice,
    sheetCountry: country,
  };

  const existing = readStorage<InvoiceRecord[]>(STORAGE_KEYS.INVOICES, []);
  const idx = existing.findIndex(
    (inv) =>
      inv.sheetCountry === country &&
      inv.invoiceNumber.trim() === scopedInvoice.invoiceNumber.trim() &&
      inv.orderId.trim() === scopedInvoice.orderId.trim()
  );
  const updated = idx >= 0
    ? existing.map((inv, i) => (i === idx ? scopedInvoice : inv))
    : [...existing, scopedInvoice];
  writeStorage(STORAGE_KEYS.INVOICES, updated);

  if (!getSavedScriptUrl()) {
    return {
      savedToSheet: false,
      message: 'Saved locally only. Connect Google Script URL to save into Google Sheets.',
    };
  }

  try {
    const res = await callGas<{ ok: boolean; data?: { sheetName?: string } }>('saveInvoice', {
      country,
      payload: scopedInvoice,
    });
    const sheetName = res.data?.sheetName || `${country}_Invoices`;
    return {
      savedToSheet: true,
      sheetName,
      message: `Saved to Google Sheet tab "${sheetName}".`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to save invoice to Google Sheet.';
    if (msg.includes('Unknown POST action')) {
      return {
        savedToSheet: false,
        needsRedeploy: true,
        message:
          'Please update Code.gs in Google Apps Script and deploy a New Version so the Invoices sheet tab is created.',
      };
    }
    return {
      savedToSheet: false,
      message: msg,
    };
  }
}

export async function syncLocalWorkspaceToGas(): Promise<{ counts: { credentials: number; customers: number; orders: number } }> {
  const credentials = readStorage<Credential[]>(STORAGE_KEYS.CREDENTIALS, []);
  const customers = readStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
  const orders = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);

  await callGas<{ ok: boolean }>('syncAll', {
    payload: { credentials, customers, orders },
  });

  return {
    counts: {
      credentials: credentials.length,
      customers: customers.length,
      orders: orders.length,
    },
  };
}

export async function syncReportsToGoogleSheet(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!getSavedScriptUrl()) {
    return {
      ok: false,
      message: 'Connect Google Script URL first to sync all 9 reports & Payment Status to Google Sheets.',
    };
  }
  try {
    await callGas<{ ok: boolean; data?: { syncedReports?: number } }>('syncReports');
    return {
      ok: true,
      message: 'All 9 combined UAE & OMAN reports (incl. Monthly) & Payment Status synced to Google Sheets.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to sync reports.';
    if (msg.includes('Unknown POST action')) {
      return {
        ok: false,
        message: 'Update Code.gs in Google Apps Script and deploy a New Version to create the 9 Report tabs & Payment Status.',
      };
    }
    return {
      ok: false,
      message: msg,
    };
  }
}

export function getCountryOptions(): string[] {
  return readStorage<string[]>(STORAGE_KEYS.COUNTRY_OPTIONS, DEFAULT_COUNTRY_OPTIONS);
}

export function addCountryOption(value: string): string[] {
  const clean = value.trim();
  const current = getCountryOptions();
  if (!clean || current.some((o) => o.toLowerCase() === clean.toLowerCase())) {
    return current;
  }
  const next = [...current, clean];
  writeStorage(STORAGE_KEYS.COUNTRY_OPTIONS, next);
  return next;
}

export function getSourceOptions(): string[] {
  return readStorage<string[]>(STORAGE_KEYS.SOURCE_OPTIONS, DEFAULT_SOURCE_OPTIONS);
}

export function addSourceOption(value: string): string[] {
  const clean = value.trim();
  const current = getSourceOptions();
  if (!clean || current.some((o) => o.toLowerCase() === clean.toLowerCase())) {
    return current;
  }
  const next = [...current, clean];
  writeStorage(STORAGE_KEYS.SOURCE_OPTIONS, next);
  return next;
}

export async function deleteOrder(country: Country, order: OrderRow): Promise<OrderRow[]> {
  const all = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);
  const updatedAll = all.filter(
    (o) =>
      !(
        o.sheetCountry === country &&
        (o.id === order.id || (Number(o.sNo) === Number(order.sNo) && o.orderId === order.orderId))
      )
  );
  writeStorage(STORAGE_KEYS.ORDERS, updatedAll);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      const res = await callGas<{ ok: boolean; data: OrderRow[] }>('deleteOrder', {
        country,
        payload: { sNo: order.sNo, orderId: order.orderId },
      });
      if (pendingSyncCount <= 1 && Array.isArray(res.data)) {
        const latest = readStorage<OrderRow[]>(STORAGE_KEYS.ORDERS, []);
        const otherCountries = latest.filter((o) => o.sheetCountry !== country);
        writeStorage(STORAGE_KEYS.ORDERS, [...otherCountries, ...res.data]);
      }
    });
  }

  return updatedAll
    .filter((o) => o.sheetCountry === country)
    .sort((a, b) => Number(a.sNo) - Number(b.sNo));
}

export function getCurrencyForCountry(country: Country): string {
  return country === 'OMAN' ? 'OMR' : 'AED';
}

export function formatMoney(amount: number, country: Country): string {
  const decimals = country === 'OMAN' ? 3 : 2;
  const currency = getCurrencyForCountry(country);
  return `${currency} ${Number(amount || 0).toFixed(decimals)}`;
}

export const DEFAULT_BRAND_LOGO = '/assets/aistudio/Picture1_1b6d32c3.png';
export const DEFAULT_BRAND_QR = '/assets/aistudio/Picture2_6e27b192.jpg';

export function getBrandLogo(): string {
  return DEFAULT_BRAND_LOGO;
}

export function saveBrandLogo(dataUrl: string): void {
  if (dataUrl) {
    localStorage.setItem(STORAGE_KEYS.BRAND_LOGO, dataUrl);
  } else {
    localStorage.removeItem(STORAGE_KEYS.BRAND_LOGO);
  }
}

export function getBrandQr(): string {
  return DEFAULT_BRAND_QR;
}

export function saveBrandQr(dataUrl: string): void {
  if (dataUrl) {
    localStorage.setItem(STORAGE_KEYS.BRAND_QR, dataUrl);
  } else {
    localStorage.removeItem(STORAGE_KEYS.BRAND_QR);
  }
}

export async function fetchBrandAssets(): Promise<{
  logo: string;
  qr: string;
  needsRedeploy?: boolean;
}> {
  return { logo: DEFAULT_BRAND_LOGO, qr: DEFAULT_BRAND_QR };
}

export async function saveBrandAssetToSheet(
  key: 'logo' | 'qr',
  value: string
): Promise<{ savedToSheet: boolean; needsRedeploy?: boolean; message: string }> {
  if (key === 'logo') saveBrandLogo(value);
  if (key === 'qr') saveBrandQr(value);

  if (!getSavedScriptUrl()) {
    return {
      savedToSheet: false,
      message: `${key === 'logo' ? 'Logo' : 'QR Code'} saved locally.`,
    };
  }

  try {
    await callGas<{ ok: boolean }>('saveBrandAsset', {
      payload: { key, value },
    });
    return {
      savedToSheet: true,
      message: `${key === 'logo' ? 'Logo' : 'QR Code'} saved to Google Sheet for all PCs.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to save image to Google Sheet.';
    if (msg.includes('Unknown POST action')) {
      return {
        savedToSheet: false,
        needsRedeploy: true,
        message: 'Saved locally. Update Code.gs (New Version) in Apps Script to sync Logo/QR across all PCs.',
      };
    }
    return { savedToSheet: false, message: msg };
  }
}

export interface OmanInvoiceEdits {
  nearAddress: string;
  shopCodes: Record<string, string>;
  alterationDetails: Record<string, string>;
}

export function getOmanInvoiceEdits(orderKey: string): OmanInvoiceEdits {
  const all = readStorage<Record<string, OmanInvoiceEdits>>(STORAGE_KEYS.OMAN_INVOICE_DRAFTS, {});
  return (
    all[orderKey] || {
      nearAddress: '',
      shopCodes: {},
      alterationDetails: {},
    }
  );
}

export function saveOmanInvoiceEdits(orderKey: string, edits: OmanInvoiceEdits): void {
  const all = readStorage<Record<string, OmanInvoiceEdits>>(STORAGE_KEYS.OMAN_INVOICE_DRAFTS, {});
  all[orderKey] = edits;
  writeStorage(STORAGE_KEYS.OMAN_INVOICE_DRAFTS, all);
}

export async function fetchCommercialInvoices(): Promise<CommercialInvoiceRecord[]> {
  if (getSavedScriptUrl()) {
    try {
      const res = await callGas<{ ok: boolean; data: CommercialInvoiceRecord[] }>('getCommercialInvoices');
      if (Array.isArray(res.data)) {
        writeStorage(STORAGE_KEYS.COMMERCIAL_INVOICES, res.data);
        return res.data;
      }
    } catch {
      // Fallback to local storage if Code.gs hasn't been redeployed yet
    }
  }
  return readStorage<CommercialInvoiceRecord[]>(STORAGE_KEYS.COMMERCIAL_INVOICES, []);
}

export async function saveCommercialInvoice(
  record: CommercialInvoiceRecord
): Promise<{
  records: CommercialInvoiceRecord[];
  savedToSheet: boolean;
  needsRedeploy?: boolean;
  message: string;
}> {
  const existing = readStorage<CommercialInvoiceRecord[]>(STORAGE_KEYS.COMMERCIAL_INVOICES, []);
  const cleanNo = record.invoiceNumber.trim().toLowerCase();
  const idx = existing.findIndex((r) => r.invoiceNumber.trim().toLowerCase() === cleanNo);
  const updated =
    idx >= 0
      ? existing.map((r, i) => (i === idx ? record : r))
      : [record, ...existing];
  writeStorage(STORAGE_KEYS.COMMERCIAL_INVOICES, updated);

  if (!getSavedScriptUrl()) {
    return {
      records: updated,
      savedToSheet: false,
      message: 'Saved locally only. Connect Google Script URL to save into Google Sheets.',
    };
  }

  try {
    const res = await callGas<{ ok: boolean; data?: { sheetName?: string } }>('saveCommercialInvoice', {
      payload: record,
    });
    const sheetName = res.data?.sheetName || 'UAE_Commercial_Invoices';
    return {
      records: updated,
      savedToSheet: true,
      message: `Saved to Google Sheet tab "${sheetName}".`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to save commercial invoice to Google Sheet.';
    if (msg.includes('Unknown POST action')) {
      return {
        records: updated,
        savedToSheet: false,
        needsRedeploy: true,
        message: 'Saved locally. Update Code.gs (New Version) in Apps Script to create "UAE_Commercial_Invoices" tab.',
      };
    }
    return {
      records: updated,
      savedToSheet: false,
      message: msg,
    };
  }
}

export async function fetchStock(): Promise<StockItem[]> {
  if (getSavedScriptUrl()) {
    try {
      const res = await callGas<{ ok: boolean; data: StockItem[] }>('getStock');
      if (Array.isArray(res.data)) {
        const normalized = res.data.map((item) => ({
          ...item,
          colour: String(item.colour || ''),
        }));
        writeStorage(STORAGE_KEYS.STOCK, normalized);
        return normalized;
      }
    } catch {
      // Fallback to local storage if Code.gs hasn't been redeployed yet
    }
  }
  return readStorage<StockItem[]>(STORAGE_KEYS.STOCK, []).map((item) => ({
    ...item,
    colour: String(item.colour || ''),
  }));
}

function cleanBarcodeToken(val: string | undefined | null): string {
  const s = String(val || '').trim().toLowerCase();
  if (!s || s === '0' || s === '-' || s === '--' || s === 'na' || s === 'n/a' || s === 'none' || s === 'null' || s === 'nil') {
    return '';
  }
  return s;
}

function mergeStockItemsLocal(
  existing: StockItem[],
  items: Array<StockItem & { saleQty?: number; transferQty?: number }>
): { updated: StockItem[]; addedCount: number; updatedCount: number } {
  const updated = existing.map((item) => ({
    ...item,
    colour: String(item.colour || ''),
  }));
  const idxById = new Map<string, number>();
  const idxByBarSize = new Map<string, number>();
  const idxByModelSizeRack = new Map<string, number>();

  const indexRow = (idx: number, row: StockItem) => {
    const rId = (row.id || '').trim();
    const rBar = cleanBarcodeToken(row.barcode);
    const rMod = (row.modelNumber || '').trim().toLowerCase();
    const rCol = (row.colour || '').trim().toLowerCase();
    const rSize = (row.size || '').trim().toLowerCase();
    const rRack = (row.rack || '').trim().toLowerCase();
    const rName = (row.itemName || '').trim().toLowerCase();
    const variant = rCol ? `c:${rCol}` : `n:${rName}`;

    if (rId) idxById.set(rId, idx);
    if (rBar) idxByBarSize.set(`${rBar}||${variant}||${rSize}`, idx);
    if (rMod) idxByModelSizeRack.set(`${rMod}||${variant}||${rSize}||${rRack}`, idx);
  };

  for (let i = 0; i < updated.length; i++) {
    indexRow(i, updated[i]);
  }

  let addedCount = 0;
  let updatedCount = 0;

  for (let k = 0; k < items.length; k++) {
    const incoming = items[k];
    const inId = (incoming.id || '').trim();
    const inBar = cleanBarcodeToken(incoming.barcode);
    const inMod = (incoming.modelNumber || '').trim().toLowerCase();
    const inCol = (incoming.colour || '').trim().toLowerCase();
    const inSize = (incoming.size || '').trim().toLowerCase();
    const inRack = (incoming.rack || '').trim().toLowerCase();
    const inName = (incoming.itemName || '').trim().toLowerCase();
    const inVariant = inCol ? `c:${inCol}` : `n:${inName}`;

    let foundIdx = -1;
    if (inId && idxById.has(inId)) {
      foundIdx = idxById.get(inId)!;
    } else if (inBar && idxByBarSize.has(`${inBar}||${inVariant}||${inSize}`)) {
      const candidateIdx = idxByBarSize.get(`${inBar}||${inVariant}||${inSize}`)!;
      const exMod = (updated[candidateIdx].modelNumber || '').trim().toLowerCase();
      if (!inMod || !exMod || exMod === inMod) {
        foundIdx = candidateIdx;
      }
    }

    if (foundIdx < 0 && inMod && idxByModelSizeRack.has(`${inMod}||${inVariant}||${inSize}||${inRack}`)) {
      const candidateIdx2 = idxByModelSizeRack.get(`${inMod}||${inVariant}||${inSize}||${inRack}`)!;
      const exBar2 = cleanBarcodeToken(updated[candidateIdx2].barcode);
      if (!inBar || !exBar2 || inBar === exBar2) {
        foundIdx = candidateIdx2;
      }
    }

    const normalized: StockItem = {
      id:
        foundIdx >= 0
          ? updated[foundIdx].id
          : incoming.id || `stk_${Date.now()}_${k}_${Math.random().toString(36).slice(2, 6)}`,
      category: (incoming.category || '').trim(),
      barcode: (incoming.barcode || '').trim(),
      itemName: (incoming.itemName || '').trim(),
      modelNumber: (incoming.modelNumber || '').trim(),
      colour: (incoming.colour || '').trim(),
      size: (incoming.size || '').trim(),
      rack: (incoming.rack || '').trim(),
      shopQty: Number(incoming.shopQty) || 0,
      updatedAt: incoming.updatedAt || new Date().toISOString(),
    };

    if (foundIdx >= 0) {
      updated[foundIdx] = normalized;
      indexRow(foundIdx, normalized);
      updatedCount += 1;
    } else {
      const newIdx = updated.length;
      updated.push(normalized);
      indexRow(newIdx, normalized);
      addedCount += 1;
    }
  }

  return { updated, addedCount, updatedCount };
}

async function syncStockChunksToGas(
  items: Array<StockItem & { saleQty?: number; transferQty?: number }>
): Promise<StockItem[] | null> {
  const CHUNK_SIZE = 700;
  let finalData: StockItem[] | null = null;
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    const isLast = i + CHUNK_SIZE >= items.length;
    const res = await callGas<{ ok: boolean; data: StockItem[] | { count: number } }>('saveStockBatch', {
      payload: chunk,
      options: isLast ? undefined : { skipReadBack: true },
    });
    if (isLast && Array.isArray(res.data)) {
      finalData = res.data.map((item) => ({
        ...item,
        colour: String(item.colour || ''),
      }));
    }
  }
  return finalData;
}

export function saveStockItem(item: StockItem & { saleQty?: number; transferQty?: number }): StockItem[] {
  return saveStockBatch([item]);
}

export function saveStockBatch(items: Array<StockItem & { saleQty?: number; transferQty?: number }>): StockItem[] {
  const existing = readStorage<StockItem[]>(STORAGE_KEYS.STOCK, []);
  const { updated } = mergeStockItemsLocal(existing, items);
  writeStorage(STORAGE_KEYS.STOCK, updated);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      try {
        const resData = await syncStockChunksToGas(items);
        if (pendingSyncCount <= 1 && Array.isArray(resData)) {
          writeStorage(STORAGE_KEYS.STOCK, resData);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('Unknown POST action')) {
          throw new Error('Stock saved locally. Update Code.gs (New Version) in Apps Script to sync UAE_Stock tab.');
        }
        throw err;
      }
    });
  }

  return updated;
}

export async function saveStockBatchWithSync(
  items: Array<StockItem & { saleQty?: number; transferQty?: number }>
): Promise<{
  items: StockItem[];
  addedCount: number;
  updatedCount: number;
  syncedToSheet: boolean;
  message?: string;
}> {
  const existing = readStorage<StockItem[]>(STORAGE_KEYS.STOCK, []);
  const { updated, addedCount, updatedCount } = mergeStockItemsLocal(existing, items);
  writeStorage(STORAGE_KEYS.STOCK, updated);

  if (!getSavedScriptUrl()) {
    return {
      items: updated,
      addedCount,
      updatedCount,
      syncedToSheet: false,
      message: 'Saved locally only. Connect Google Script URL to sync UAE_Stock tab.',
    };
  }

  try {
    const resData = await syncStockChunksToGas(items);
    if (Array.isArray(resData)) {
      writeStorage(STORAGE_KEYS.STOCK, resData);
      return {
        items: resData,
        addedCount,
        updatedCount,
        syncedToSheet: true,
      };
    }
    return {
      items: updated,
      addedCount,
      updatedCount,
      syncedToSheet: true,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to sync stock to Google Sheet.';
    if (msg.includes('Unknown POST action')) {
      return {
        items: updated,
        addedCount,
        updatedCount,
        syncedToSheet: false,
        message: 'Saved locally. Update Code.gs (New Version) in Apps Script to sync UAE_Stock tab.',
      };
    }
    return {
      items: updated,
      addedCount,
      updatedCount,
      syncedToSheet: false,
      message: msg,
    };
  }
}

export function deleteStockItem(id: string): StockItem[] {
  const existing = readStorage<StockItem[]>(STORAGE_KEYS.STOCK, []);
  const updated = existing.filter((s) => s.id !== id);
  writeStorage(STORAGE_KEYS.STOCK, updated);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      try {
        await callGas<{ ok: boolean; data: StockItem[] }>('deleteStockItem', {
          payload: { id },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('Unknown POST action')) {
          return;
        }
        throw err;
      }
    });
  }

  return updated;
}

export async function clearAllStock(): Promise<{ syncedToSheet: boolean; message?: string }> {
  writeStorage(STORAGE_KEYS.STOCK, []);

  if (!getSavedScriptUrl()) {
    return { syncedToSheet: false, message: 'Cleared local stock.' };
  }

  try {
    await callGas<{ ok: boolean; data: StockItem[] }>('clearStock');
    return { syncedToSheet: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to clear Google Sheet stock.';
    return { syncedToSheet: false, message: msg };
  }
}

export async function fetchTransfers(): Promise<TransferRecord[]> {
  if (getSavedScriptUrl()) {
    try {
      const res = await callGas<{ ok: boolean; data: TransferRecord[] }>('getTransfers');
      if (Array.isArray(res.data)) {
        const normalized = res.data.map((tr) => ({
          ...tr,
          colour: String(tr.colour || ''),
        }));
        writeStorage(STORAGE_KEYS.TRANSFERS, normalized);
        return normalized;
      }
    } catch {
      // Fallback to local storage if Code.gs hasn't been redeployed yet
    }
  }
  return readStorage<TransferRecord[]>(STORAGE_KEYS.TRANSFERS, []).map((tr) => ({
    ...tr,
    colour: String(tr.colour || ''),
  }));
}

export function saveTransfer(record: TransferRecord): TransferRecord[] {
  const existing = readStorage<TransferRecord[]>(STORAGE_KEYS.TRANSFERS, []);
  const normalized: TransferRecord = {
    ...record,
    id: record.id || `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    transferNo: (record.transferNo || '').trim(),
    transferDate: (record.transferDate || '').trim(),
    toShop: (record.toShop || '').trim(),
    barcode: (record.barcode || '').trim(),
    category: (record.category || '').trim(),
    itemName: (record.itemName || '').trim(),
    modelNumber: (record.modelNumber || '').trim(),
    colour: (record.colour || '').trim(),
    size: (record.size || '').trim(),
    qty: Number(record.qty) || 0,
    note: (record.note || '').trim(),
    status: record.status || 'Transferred',
    createdAt: record.createdAt || new Date().toISOString(),
  };

  const idx = existing.findIndex((t) => t.id === normalized.id);
  const updated =
    idx >= 0
      ? existing.map((t, i) => (i === idx ? normalized : t))
      : [normalized, ...existing];
  writeStorage(STORAGE_KEYS.TRANSFERS, updated);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      try {
        const res = await callGas<{ ok: boolean; data: TransferRecord[] }>('saveTransfer', {
          payload: normalized,
        });
        if (pendingSyncCount <= 1 && Array.isArray(res.data)) {
          writeStorage(STORAGE_KEYS.TRANSFERS, res.data);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('Unknown POST action')) {
          throw new Error('Transfer saved locally. Update Code.gs (New Version) in Apps Script to sync UAE_Transfers tab.');
        }
        throw err;
      }
    });
  }

  return updated;
}

export function saveTransfersBatch(records: TransferRecord[]): TransferRecord[] {
  if (records.length === 0) {
    return readStorage<TransferRecord[]>(STORAGE_KEYS.TRANSFERS, []);
  }
  if (records.length === 1) {
    return saveTransfer(records[0]);
  }

  const existing = readStorage<TransferRecord[]>(STORAGE_KEYS.TRANSFERS, []);
  const nowIso = new Date().toISOString();
  const normalizedList: TransferRecord[] = records.map((record, i) => ({
    ...record,
    id: record.id || `tr_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
    transferNo: (record.transferNo || '').trim(),
    transferDate: (record.transferDate || '').trim(),
    toShop: (record.toShop || '').trim(),
    barcode: (record.barcode || '').trim(),
    category: (record.category || '').trim(),
    itemName: (record.itemName || '').trim(),
    modelNumber: (record.modelNumber || '').trim(),
    colour: (record.colour || '').trim(),
    size: (record.size || '').trim(),
    qty: Number(record.qty) || 0,
    note: (record.note || '').trim(),
    status: record.status || 'Transferred',
    createdAt: record.createdAt || nowIso,
  }));

  let updated = [...existing];
  const toPrepend: TransferRecord[] = [];
  for (const item of normalizedList) {
    const idx = updated.findIndex((t) => t.id === item.id);
    if (idx >= 0) {
      updated = updated.map((t, i) => (i === idx ? item : t));
    } else {
      toPrepend.push(item);
    }
  }
  updated = [...toPrepend, ...updated];
  writeStorage(STORAGE_KEYS.TRANSFERS, updated);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      try {
        const res = await callGas<{ ok: boolean; data: TransferRecord[] }>('saveTransfersBatch', {
          payload: normalizedList,
        });
        if (pendingSyncCount <= 1 && Array.isArray(res.data)) {
          writeStorage(STORAGE_KEYS.TRANSFERS, res.data);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('Unknown POST action')) {
          for (const item of normalizedList) {
            await callGas<{ ok: boolean; data: TransferRecord[] }>('saveTransfer', {
              payload: item,
            });
          }
          return;
        }
        throw err;
      }
    });
  }

  return updated;
}

export function deleteTransfer(id: string): TransferRecord[] {
  const existing = readStorage<TransferRecord[]>(STORAGE_KEYS.TRANSFERS, []);
  const updated = existing.filter((t) => t.id !== id);
  writeStorage(STORAGE_KEYS.TRANSFERS, updated);

  if (getSavedScriptUrl()) {
    enqueueGasWrite(async () => {
      try {
        const res = await callGas<{ ok: boolean; data: TransferRecord[] }>('deleteTransfer', {
          payload: { id },
        });
        if (pendingSyncCount <= 1 && Array.isArray(res.data)) {
          writeStorage(STORAGE_KEYS.TRANSFERS, res.data);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('Unknown POST action')) {
          throw new Error('Transfer deleted locally. Update Code.gs (New Version) in Apps Script to sync UAE_Transfers tab.');
        }
        throw err;
      }
    });
  }

  return updated;
}
