export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * GulfSheet Order & Invoice Ledger — Google Apps Script Backend
 * Maintains Credentials, UAE & OMAN Customers, and UAE & OMAN Data in Google Sheets.
 *
 * SETUP:
 * 1. Open a Google Sheet -> Extensions -> Apps Script
 * 2. Paste this entire code into Code.gs and Save
 * 3. Click Deploy -> New deployment -> Type: Web app
 * 4. Execute as: Me | Who has access: Anyone
 * 5. Copy the Web App URL and paste it in the app's Google Script Settings
 */

const SHEET_CREDENTIALS = 'Credentials';
const SHEET_UAE_CUSTOMERS = 'UAE_Customers';
const SHEET_OMAN_CUSTOMERS = 'OMAN_Customers';
const SHEET_UAE_DATA = 'UAE_Data';
const SHEET_OMAN_DATA = 'OMAN_Data';
const SHEET_UAE_INVOICES = 'UAE_Invoices';
const SHEET_OMAN_INVOICES = 'OMAN_Invoices';
const SHEET_REPORT_CUSTOMER = 'Report_Customer_Wise';
const SHEET_REPORT_YEAR = 'Report_Year_Wise';
const SHEET_REPORT_COUNTRY = 'Report_Country_Wise';
const SHEET_REPORT_HDPOS = 'Report_HDPOS_Invoice_Wise';
const SHEET_REPORT_YEAR_CMP = 'Report_Year_Comparison';
const SHEET_REPORT_SOURCE = 'Report_Source';
const SHEET_REPORT_CUST_TYPE = 'Report_Customer_Type';
const SHEET_REPORT_SHIP_TYPE = 'Report_Shipping_Type';
const SHEET_REPORT_MONTHLY = 'Report_Monthly';
const SHEET_PAYMENT_STATUS = 'Payment_Status';
const SHEET_UAE_COMMERCIAL_INVOICES = 'UAE_Commercial_Invoices';
const SHEET_UAE_STOCK = 'UAE_Stock';
const SHEET_UAE_TRANSFERS = 'UAE_Transfers';
const SHEET_BRAND_SETTINGS = 'BrandSettings';

const CREDENTIAL_HEADERS = [
  'S.NO',
  'USER NAME',
  'COUNTRY',
  'PASSWORD',
  'STATUS',
];

const CUSTOMER_HEADERS = [
  'MOBILE NUMBER',
  'CUSTOMER NAME',
  'CUSTOMER ADDRESS',
  'CUSTOMER COUNTRY',
  'CUSTOMER EMAIL ID',
  'CUSTOMER TYPE',
  'SOURCE',
];

const DATA_HEADERS = [
  'MOBILE NUMBER',
  'ORDER ID',
  'S.NO',
  'MODEL NUMBER',
  'SIZE',
  'HDPOS SIZE',
  'COLOUR',
  'QTY',
  'PRICE',
  'DISCOUNT',
  'AFTER DISCOUNT PRICE',
  'CUSTOMER NAME',
  'CUSTOMER ADDRESS',
  'CUSTOMER COUNTRY',
  'CUSTOMER EMAIL ID',
  'DATE OF INVOICE',
  'HDPOS INVOICE NUMBER',
  'SALES EXECUTIVE',
  'HDPOS SALE STATUS',
  'SOURCE',
  'CUSTOMER TYPE',
  'SHIPPING TYPE',
  'SHIPPING CHARGES',
  'PAYMENT MODE',
  'DELIVERY BY',
  'PAYMENT STATUS',
];

const INVOICE_HEADERS = [
  'INVOICE NO',
  'ORDER ID',
  'DATE OF INVOICE',
  'MOBILE NUMBER',
  'CUSTOMER NAME',
  'CUSTOMER ADDRESS',
  'CUSTOMER COUNTRY',
  'CUSTOMER EMAIL ID',
  'SALES EXECUTIVE',
  'PAYMENT MODE',
  'DELIVERY FROM',
  'TOTAL QTY',
  'SUBTOTAL (BEFORE DISC)',
  'DISCOUNT',
  'TAXABLE VALUE',
  'VAT (5%)',
  'SHIPPING TYPE',
  'SHIPPING CHARGES',
  'GRAND TOTAL',
  'STATUS',
  'SAVED AT',
];

const REPORT_CUSTOMER_HEADERS = ['REGION', 'CUSTOMER NAME', 'MONTH', 'YEAR', 'TOTAL QTY SOLD', 'TOTAL AMOUNT', 'ASP', 'TOTAL INVOICE COUNT'];
const REPORT_YEAR_HEADERS = ['REGION', 'YEAR', 'MONTH', 'TOTAL INVOICE', 'TOTAL QTY SOLD', 'TOTAL AMOUNT BEFORE SHIPPING', 'SHIPPING CHARGES', 'TOTAL AMOUNT AFTER SHIPPING', 'ASP', 'CONTRIBUTION RATIO'];
const REPORT_COUNTRY_HEADERS = ['REGION', 'COUNTRY', 'TOTAL INVOICE', 'TOTAL QTY SOLD', 'TOTAL AMOUNT', 'ASP', 'CONTRIBUTION %'];
const REPORT_HDPOS_HEADERS = ['REGION', 'HDPOS INVOICE', 'MONTH', 'YEAR', 'CUSTOMER NAME', 'TOTAL QTY SOLD', 'TOTAL AMOUNT', 'ASP'];
const REPORT_YEAR_CMP_HEADERS = ['REGION', 'MONTH', 'YEAR', 'QTY SOLD', 'SALES AMOUNT'];
const REPORT_SOURCE_HEADERS = ['REGION', 'SOURCE', 'TOTAL INVOICE', 'TOTAL QTY', 'TOTAL AMOUNT', 'AVERAGE PER INVOICE', 'AVERAGE PER PIECE PRICE', 'AVERAGE QTY PER INVOICE'];
const REPORT_CUST_TYPE_HEADERS = ['REGION', 'CUSTOMER TYPE', 'CUSTOMER COUNT', 'ORDERS COUNT', 'TOTAL SOLD QTY', 'TOTAL AMOUNT', 'ASP', 'CUSTOMER SHARES %'];
const REPORT_SHIP_TYPE_HEADERS = ['REGION', 'SHIPPING TYPE', 'TOTAL INVOICE', 'TOTAL QTY', 'TOTAL BEFORE SHIPPING', 'SHIPPING CHARGES', 'TOTAL AFTER SHIPPING'];
const REPORT_MONTHLY_HEADERS = ['REGION', 'YEAR', 'MONTH', 'TOTAL INVOICE', 'TOTAL QTY SOLD', 'TOTAL AMOUNT BEFORE SHIPPING', 'SHIPPING CHARGES', 'TOTAL AMOUNT AFTER SHIPPING', 'ASP', 'CONTRIBUTION RATIO'];
const PAYMENT_STATUS_HEADERS = ['REGION', 'HDPOS INVOICE NUMBER', 'ORDER ID', 'CUSTOMER NAME', 'DATE OF INVOICE', 'PAYMENT MODE', 'DELIVERY BY', 'AMOUNT', 'STATUS'];
const COMMERCIAL_INVOICE_HEADERS = [
  'INVOICE NO',
  'INVOICE DATE',
  'CUSTOMER NAME',
  'ADDRESS',
  'COUNTRY',
  'MOBILE NUMBER',
  'MODE OF SHIPMENT',
  'PURPOSE OF SENDING',
  'ITEMS SUMMARY',
  'TOTAL PCS',
  'SUB TOTAL (AED)',
  'VAT (5%)',
  'GRAND TOTAL (AED)',
  'NET WEIGHT (KG)',
  'GROSS WEIGHT (KG)',
  'AMOUNT IN WORDS',
  'SAVED AT',
  'ITEMS JSON',
  'AWB',
  'LENGTH',
  'WIDTH',
  'HEIGHT',
];
const STOCK_HEADERS = [
  'ID',
  'CATEGORY',
  'BARCODE',
  'ITEMNAME',
  'MODEL NUMBER',
  'SIZE',
  'RACK',
  'SHOP QTY',
  'SALE QTY',
  'SIH',
  'DIFF STATUS',
  'UPDATED AT',
  'TRANSFER QTY',
  'COLOUR',
];
const TRANSFER_HEADERS = [
  'ID',
  'TRANSFER NO',
  'DATE',
  'TO SHOP',
  'BARCODE',
  'CATEGORY',
  'ITEMNAME',
  'MODEL NUMBER',
  'SIZE',
  'QTY',
  'NOTE',
  'STATUS',
  'CREATED AT',
  'COLOUR',
];
const BRAND_HEADERS = ['KEY', 'VALUE'];

function ensureSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  initSheet_(ss, SHEET_CREDENTIALS, CREDENTIAL_HEADERS);
  initSheet_(ss, SHEET_UAE_CUSTOMERS, CUSTOMER_HEADERS);
  initSheet_(ss, SHEET_OMAN_CUSTOMERS, CUSTOMER_HEADERS);
  initSheet_(ss, SHEET_UAE_DATA, DATA_HEADERS);
  initSheet_(ss, SHEET_OMAN_DATA, DATA_HEADERS);
  initSheet_(ss, SHEET_UAE_INVOICES, INVOICE_HEADERS);
  initSheet_(ss, SHEET_OMAN_INVOICES, INVOICE_HEADERS);
  getCommercialSheet_(ss);
  getStockSheet_(ss);
  getTransferSheet_(ss);
  initSheet_(ss, SHEET_REPORT_CUSTOMER, REPORT_CUSTOMER_HEADERS);
  initSheet_(ss, SHEET_REPORT_YEAR, REPORT_YEAR_HEADERS);
  initSheet_(ss, SHEET_REPORT_COUNTRY, REPORT_COUNTRY_HEADERS);
  initSheet_(ss, SHEET_REPORT_HDPOS, REPORT_HDPOS_HEADERS);
  initSheet_(ss, SHEET_REPORT_YEAR_CMP, REPORT_YEAR_CMP_HEADERS);
  initSheet_(ss, SHEET_REPORT_SOURCE, REPORT_SOURCE_HEADERS);
  initSheet_(ss, SHEET_REPORT_CUST_TYPE, REPORT_CUST_TYPE_HEADERS);
  initSheet_(ss, SHEET_REPORT_SHIP_TYPE, REPORT_SHIP_TYPE_HEADERS);
  initSheet_(ss, SHEET_REPORT_MONTHLY, REPORT_MONTHLY_HEADERS);
  initSheet_(ss, SHEET_PAYMENT_STATUS, PAYMENT_STATUS_HEADERS);
  initSheet_(ss, SHEET_BRAND_SETTINGS, BRAND_HEADERS);
  return ss;
}

function initSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#0F172A');
    headerRange.setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getDataSheetName_(country) {
  return String(country).toUpperCase() === 'OMAN' ? SHEET_OMAN_DATA : SHEET_UAE_DATA;
}

function getDataSheet_(ss, country) {
  const name = getDataSheetName_(country);
  const sheet = ss.getSheetByName(name) || initSheet_(ss, name, DATA_HEADERS);
  const paymentStatusCol = DATA_HEADERS.indexOf('PAYMENT STATUS') + 1;
  if (paymentStatusCol > 0) {
    const headerVal = String(sheet.getRange(1, paymentStatusCol).getValue() || '').trim();
    if (!headerVal) {
      const cell = sheet.getRange(1, paymentStatusCol);
      cell.setValue('PAYMENT STATUS');
      cell.setFontWeight('bold');
      cell.setBackground('#0F172A');
      cell.setFontColor('#FFFFFF');
    }
  }
  return sheet;
}

function isCodMode_(paymentMode) {
  const m = String(paymentMode || '').trim().toUpperCase();
  return m === 'COD' || m === 'CASH ON DELIVERY';
}

function resolvePaymentStatus_(rawStatus, paymentMode) {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (s === 'received' || s === 'rcvd') return 'Received';
  if (s === 'pending') return 'Pending';
  return isCodMode_(paymentMode) ? 'Pending' : 'Received';
}

function getCustomerSheetName_(country) {
  return String(country).toUpperCase() === 'OMAN' ? SHEET_OMAN_CUSTOMERS : SHEET_UAE_CUSTOMERS;
}

function getInvoiceSheetName_(country) {
  return String(country).toUpperCase() === 'OMAN' ? SHEET_OMAN_INVOICES : SHEET_UAE_INVOICES;
}

function normalizePhone_(phone) {
  return String(phone || '').replace(/\\s+/g, '').trim();
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const ss = ensureSheets_();
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'ping';

    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        spreadsheetName: ss.getName(),
        sheets: [SHEET_CREDENTIALS, SHEET_UAE_CUSTOMERS, SHEET_OMAN_CUSTOMERS, SHEET_UAE_DATA, SHEET_OMAN_DATA],
      });
    }

    if (action === 'getCredentials') {
      return jsonResponse_({ ok: true, data: readCredentials_(ss) });
    }

    if (action === 'getOrders') {
      const country = e.parameter.country || 'UAE';
      return jsonResponse_({ ok: true, data: readOrders_(ss, country) });
    }

    if (action === 'getCustomers') {
      const country = e.parameter.country || 'UAE';
      return jsonResponse_({ ok: true, data: readCustomers_(ss, country) });
    }

    return jsonResponse_({ ok: false, error: 'Unknown GET action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

function doPost(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const body = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    const action = body.action || '';

    switch (action) {
      case 'ping': {
        ensureSheets_();
        const monthlySheet = ss.getSheetByName(SHEET_REPORT_MONTHLY);
        const paymentSheet = ss.getSheetByName(SHEET_PAYMENT_STATUS);
        if (monthlySheet && monthlySheet.getLastRow() <= 1) {
          rebuildAllReports_(ss);
        }
        if (paymentSheet && paymentSheet.getLastRow() <= 1) {
          rebuildPaymentStatusSheet_(ss);
        }
        return jsonResponse_({ ok: true, spreadsheetName: ss.getName() });
      }

      case 'getCredentials':
        return jsonResponse_({ ok: true, data: readCredentials_(ss) });

      case 'saveCredential':
        return jsonResponse_({ ok: true, data: saveCredential_(ss, body.payload) });

      case 'deleteCredential':
        return jsonResponse_({ ok: true, data: deleteCredential_(ss, body.payload) });

      case 'login':
        return jsonResponse_(verifyLogin_(ss, body.payload));

      case 'getOrders':
        return jsonResponse_({ ok: true, data: readOrders_(ss, body.country) });

      case 'getCustomers':
        return jsonResponse_({ ok: true, data: readCustomers_(ss, body.country) });

      case 'lookupCustomer':
        return jsonResponse_({ ok: true, data: lookupCustomer_(ss, body.country, body.mobileNumber) });

      case 'saveCustomer':
        return jsonResponse_({ ok: true, data: saveCustomer_(ss, body.country, body.payload) });

      case 'saveOrder':
        return jsonResponse_({ ok: true, data: saveOrder_(ss, body.country, body.payload) });

      case 'saveOrdersBatch':
        return jsonResponse_({ ok: true, data: saveOrdersBatch_(ss, body.country, body.payload) });

      case 'updatePaymentStatus':
        return jsonResponse_({ ok: true, data: updatePaymentStatus_(ss, body.country, body.payload) });

      case 'deleteOrder':
        return jsonResponse_({ ok: true, data: deleteOrder_(ss, body.country, body.payload) });

      case 'saveInvoice':
        return jsonResponse_({ ok: true, data: saveInvoice_(ss, body.country, body.payload) });

      case 'syncAll': {
        ensureSheets_();
        const data = syncAll_(ss, body.payload);
        rebuildAllReports_(ss);
        return jsonResponse_({ ok: true, data: data });
      }

      case 'syncReports': {
        ensureSheets_();
        const data = rebuildAllReports_(ss);
        rebuildPaymentStatusSheet_(ss);
        return jsonResponse_({ ok: true, data: data });
      }

      case 'getCommercialInvoices':
        return jsonResponse_({ ok: true, data: readCommercialInvoices_(ss) });

      case 'saveCommercialInvoice':
        return jsonResponse_({ ok: true, data: saveCommercialInvoice_(ss, body.payload) });

      case 'getStock':
        return jsonResponse_({ ok: true, data: readStock_(ss) });

      case 'saveStockItem':
        return jsonResponse_({ ok: true, data: saveStockItem_(ss, body.payload) });

      case 'saveStockBatch':
        return jsonResponse_({ ok: true, data: saveStockBatch_(ss, body.payload, body.options) });

      case 'deleteStockItem':
        return jsonResponse_({ ok: true, data: deleteStockItem_(ss, body.payload) });

      case 'clearStock':
        return jsonResponse_({ ok: true, data: clearStock_(ss) });

      case 'getTransfers':
        return jsonResponse_({ ok: true, data: readTransfers_(ss) });

      case 'saveTransfer':
        return jsonResponse_({ ok: true, data: saveTransfer_(ss, body.payload) });

      case 'saveTransfersBatch':
        return jsonResponse_({ ok: true, data: saveTransfersBatch_(ss, body.payload) });

      case 'deleteTransfer':
        return jsonResponse_({ ok: true, data: deleteTransfer_(ss, body.payload) });

      case 'getBrandAssets':
        return jsonResponse_({ ok: true, data: readBrandAssets_(ss) });

      case 'saveBrandAsset':
        return jsonResponse_({ ok: true, data: saveBrandAsset_(ss, body.payload) });

      default:
        return jsonResponse_({ ok: false, error: 'Unknown POST action: ' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

function readCredentials_(ss) {
  const sheet = ss.getSheetByName(SHEET_CREDENTIALS) || initSheet_(ss, SHEET_CREDENTIALS, CREDENTIAL_HEADERS);
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];
  return rows.slice(1).filter(r => r[1] !== '').map((r, idx) => ({
    id: 'cred_' + (r[0] || idx + 1) + '_' + String(r[1]),
    sNo: Number(r[0]) || idx + 1,
    userName: String(r[1] || ''),
    country: String(r[2] || 'UAE').toUpperCase() === 'OMAN' ? 'OMAN' : 'UAE',
    password: String(r[3] || ''),
    status: String(r[4] || 'Active') === 'Inactive' ? 'Inactive' : 'Active',
  }));
}

function saveCredential_(ss, cred) {
  const sheet = ss.getSheetByName(SHEET_CREDENTIALS) || initSheet_(ss, SHEET_CREDENTIALS, CREDENTIAL_HEADERS);
  const rows = sheet.getDataRange().getValues();
  let targetRow = -1;

  for (let i = 1; i < rows.length; i++) {
    if (Number(rows[i][0]) === Number(cred.sNo)) {
      targetRow = i + 1;
      break;
    }
  }

  const nextSNo = cred.sNo || (rows.length > 1 ? Math.max(...rows.slice(1).map(r => Number(r[0]) || 0)) + 1 : 1);
  const rowValues = [
    nextSNo,
    String(cred.userName || '').trim(),
    String(cred.country || 'UAE').toUpperCase() === 'OMAN' ? 'OMAN' : 'UAE',
    String(cred.password || ''),
    cred.status === 'Inactive' ? 'Inactive' : 'Active',
  ];

  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, CREDENTIAL_HEADERS.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }

  return readCredentials_(ss);
}

function deleteCredential_(ss, payload) {
  const sheet = ss.getSheetByName(SHEET_CREDENTIALS) || initSheet_(ss, SHEET_CREDENTIALS, CREDENTIAL_HEADERS);
  const rows = sheet.getDataRange().getValues();
  for (let i = rows.length - 1; i >= 1; i--) {
    if (Number(rows[i][0]) === Number(payload.sNo) && String(rows[i][1]) === String(payload.userName)) {
      sheet.deleteRow(i + 1);
      break;
    }
  }
  return readCredentials_(ss);
}

function verifyLogin_(ss, payload) {
  const creds = readCredentials_(ss);
  const match = creds.find(c =>
    c.userName.toLowerCase() === String(payload.userName || '').trim().toLowerCase() &&
    c.password === String(payload.password || '') &&
    c.country === String(payload.country || '').toUpperCase()
  );
  if (!match) {
    return { ok: false, error: 'Invalid username, password, or country selection.' };
  }
  if (match.status !== 'Active') {
    return { ok: false, error: 'This user account is Inactive. Contact administrator.' };
  }
  return { ok: true, user: { userName: match.userName, country: match.country } };
}

function readCustomers_(ss, country) {
  const name = getCustomerSheetName_(country);
  const sheet = ss.getSheetByName(name) || initSheet_(ss, name, CUSTOMER_HEADERS);
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];
  const cleanCountry = String(country).toUpperCase() === 'OMAN' ? 'OMAN' : 'UAE';
  return rows.slice(1).filter(r => r[0] !== '').map(r => ({
    mobileNumber: String(r[0] || ''),
    customerName: String(r[1] || ''),
    customerAddress: String(r[2] || ''),
    customerCountry: String(r[3] || cleanCountry),
    customerEmailId: String(r[4] || ''),
    customerType: String(r[5] || ''),
    source: String(r[6] || ''),
    sheetCountry: cleanCountry,
  }));
}

function lookupCustomer_(ss, country, mobileNumber) {
  const target = normalizePhone_(mobileNumber);
  if (!target) return null;
  const customers = readCustomers_(ss, country);
  return customers.find(c => normalizePhone_(c.mobileNumber) === target) || null;
}

function saveCustomer_(ss, country, cust) {
  const name = getCustomerSheetName_(country);
  const sheet = ss.getSheetByName(name) || initSheet_(ss, name, CUSTOMER_HEADERS);
  const rows = sheet.getDataRange().getValues();
  const target = normalizePhone_(cust.mobileNumber);
  let targetRow = -1;

  for (let i = 1; i < rows.length; i++) {
    if (normalizePhone_(rows[i][0]) === target) {
      targetRow = i + 1;
      break;
    }
  }

  const rowValues = [
    String(cust.mobileNumber || '').trim(),
    String(cust.customerName || '').trim(),
    String(cust.customerAddress || '').trim(),
    String(cust.customerCountry || country).trim(),
    String(cust.customerEmailId || '').trim(),
    String(cust.customerType || '').trim(),
    String(cust.source || '').trim(),
  ];

  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, CUSTOMER_HEADERS.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
  return cust;
}

function readOrders_(ss, country) {
  const sheet = getDataSheet_(ss, country);
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];
  const cleanCountry = String(country).toUpperCase() === 'OMAN' ? 'OMAN' : 'UAE';
  return rows.slice(1).filter(r => r[0] !== '' || r[1] !== '').map((r, idx) => ({
    id: cleanCountry + '_' + (r[2] || idx + 1) + '_' + String(r[1] || idx),
    sheetCountry: cleanCountry,
    mobileNumber: String(r[0] || ''),
    orderId: String(r[1] || ''),
    sNo: Number(r[2]) || idx + 1,
    modelNumber: String(r[3] || ''),
    size: String(r[4] || ''),
    hdposSize: String(r[5] || ''),
    colour: String(r[6] || ''),
    qty: Number(r[7]) || 0,
    price: Number(r[8]) || 0,
    discount: Number(r[9]) || 0,
    afterDiscountPrice: Number(r[10]) || 0,
    customerName: String(r[11] || ''),
    customerAddress: String(r[12] || ''),
    customerCountry: String(r[13] || cleanCountry),
    customerEmailId: String(r[14] || ''),
    dateOfInvoice: formatDateValue_(r[15]),
    hdposInvoiceNumber: String(r[16] || ''),
    salesExecutive: String(r[17] || ''),
    hdposSaleStatus: String(r[18] || ''),
    source: String(r[19] || ''),
    customerType: String(r[20] || ''),
    shippingType: String(r[21] || ''),
    shippingCharges: Number(r[22]) || 0,
    paymentMode: String(r[23] || ''),
    deliveryBy: String(r[24] || ''),
    paymentStatus: resolvePaymentStatus_(r[25], r[23]),
  }));
}

function formatDateValue_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(val);
}

function toOrderRowValues_(country, order, nextSNo) {
  return [
    String(order.mobileNumber || '').trim(),
    String(order.orderId || '').trim(),
    nextSNo,
    String(order.modelNumber || '').trim(),
    String(order.size || '').trim(),
    String(order.hdposSize || '').trim(),
    String(order.colour || '').trim(),
    Number(order.qty) || 0,
    Number(order.price) || 0,
    Number(order.discount) || 0,
    Number(order.afterDiscountPrice) || 0,
    String(order.customerName || '').trim(),
    String(order.customerAddress || '').trim(),
    String(order.customerCountry || country).trim(),
    String(order.customerEmailId || '').trim(),
    String(order.dateOfInvoice || '').trim(),
    String(order.hdposInvoiceNumber || '').trim(),
    String(order.salesExecutive || '').trim(),
    String(order.hdposSaleStatus || '').trim(),
    String(order.source || '').trim(),
    String(order.customerType || '').trim(),
    String(order.shippingType || '').trim(),
    Number(order.shippingCharges) || 0,
    String(order.paymentMode || '').trim(),
    String(order.deliveryBy || '').trim(),
    resolvePaymentStatus_(order.paymentStatus, order.paymentMode),
  ];
}

function saveOrder_(ss, country, order) {
  const sheet = getDataSheet_(ss, country);
  const rows = sheet.getDataRange().getValues();
  let targetRow = -1;

  for (let i = 1; i < rows.length; i++) {
    if (Number(rows[i][2]) === Number(order.sNo) && String(rows[i][1]) === String(order.orderId)) {
      targetRow = i + 1;
      break;
    }
  }

  const nextSNo = order.sNo || (rows.length > 1 ? Math.max(...rows.slice(1).map(r => Number(r[2]) || 0)) + 1 : 1);
  const rowValues = toOrderRowValues_(country, order, nextSNo);

  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, DATA_HEADERS.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }

  if (String(country).toUpperCase() === 'UAE') {
    refreshUaeStockSheet_(ss);
  }
  rebuildPaymentStatusSheet_(ss);
  return readOrders_(ss, country);
}

function deleteOrder_(ss, country, payload) {
  const sheet = getDataSheet_(ss, country);
  const rows = sheet.getDataRange().getValues();
  for (let i = rows.length - 1; i >= 1; i--) {
    if (Number(rows[i][2]) === Number(payload.sNo) && String(rows[i][1]) === String(payload.orderId)) {
      sheet.deleteRow(i + 1);
      break;
    }
  }
  if (String(country).toUpperCase() === 'UAE') {
    refreshUaeStockSheet_(ss);
  }
  rebuildPaymentStatusSheet_(ss);
  return readOrders_(ss, country);
}

function saveOrdersBatch_(ss, country, ordersList) {
  const list = Array.isArray(ordersList) ? ordersList : [];
  if (list.length === 0) return readOrders_(ss, country);

  const sheet = getDataSheet_(ss, country);
  const rows = sheet.getDataRange().getValues();
  let maxSNo = rows.length > 1 ? Math.max(...rows.slice(1).map(r => Number(r[2]) || 0)) : 0;
  const toAppend = [];

  for (let idx = 0; idx < list.length; idx++) {
    const order = list[idx];
    let targetRow = -1;
    for (let i = 1; i < rows.length; i++) {
      if (Number(rows[i][2]) === Number(order.sNo) && String(rows[i][1]) === String(order.orderId)) {
        targetRow = i + 1;
        break;
      }
    }
    const nextSNo = order.sNo || (++maxSNo);
    const rowValues = toOrderRowValues_(country, order, nextSNo);
    if (targetRow > 0) {
      sheet.getRange(targetRow, 1, 1, DATA_HEADERS.length).setValues([rowValues]);
    } else {
      toAppend.push(rowValues);
    }
  }

  if (toAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, DATA_HEADERS.length).setValues(toAppend);
  }

  if (String(country).toUpperCase() === 'UAE') {
    refreshUaeStockSheet_(ss);
  }
  rebuildPaymentStatusSheet_(ss);
  const orders = readOrders_(ss, country);
  orders.sort((a, b) => Number(a.sNo) - Number(b.sNo));
  return orders;
}

function updatePaymentStatus_(ss, country, payload) {
  const sheet = getDataSheet_(ss, country);
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];

  const targetInv = String((payload && payload.hdposInvoiceNumber) || '').trim().toUpperCase();
  const rawOrderIds = payload && Array.isArray(payload.orderIds) ? payload.orderIds : [];
  const orderIdSet = {};
  for (let i = 0; i < rawOrderIds.length; i++) {
    const cleanOrd = String(rawOrderIds[i] || '').trim().toUpperCase();
    if (cleanOrd) orderIdSet[cleanOrd] = true;
  }

  const nextStatus =
    String((payload && payload.paymentStatus) || '').trim().toLowerCase() === 'pending'
      ? 'Pending'
      : 'Received';
  const statusCol = DATA_HEADERS.indexOf('PAYMENT STATUS') + 1;

  for (let i = 1; i < rows.length; i++) {
    const rowInv = String(rows[i][16] || '').trim().toUpperCase();
    const rowOrd = String(rows[i][1] || '').trim().toUpperCase();
    const matched = targetInv ? rowInv === targetInv : Boolean(rowOrd && orderIdSet[rowOrd]);
    if (matched) {
      sheet.getRange(i + 1, statusCol).setValue(nextStatus);
    }
  }

  rebuildPaymentStatusSheet_(ss);
  return readOrders_(ss, country);
}

function syncAll_(ss, payload) {
  const creds = Array.isArray(payload.credentials) ? payload.credentials : [];
  const customers = Array.isArray(payload.customers) ? payload.customers : [];
  const orders = Array.isArray(payload.orders) ? payload.orders : [];

  for (let i = 0; i < creds.length; i++) {
    saveCredential_(ss, creds[i]);
  }
  for (let i = 0; i < customers.length; i++) {
    saveCustomer_(ss, customers[i].sheetCountry || 'UAE', customers[i]);
  }
  for (let i = 0; i < orders.length; i++) {
    saveOrder_(ss, orders[i].sheetCountry || 'UAE', orders[i]);
  }
  return { synced: true };
}

function saveInvoice_(ss, country, inv) {
  const name = getInvoiceSheetName_(country);
  const sheet = ss.getSheetByName(name) || initSheet_(ss, name, INVOICE_HEADERS);
  const rows = sheet.getDataRange().getValues();
  const targetInvNo = String(inv.invoiceNumber || '').trim();
  const targetOrderId = String(inv.orderId || '').trim();
  let targetRow = -1;

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === targetInvNo && String(rows[i][1]).trim() === targetOrderId) {
      targetRow = i + 1;
      break;
    }
  }

  const rowValues = [
    targetInvNo,
    targetOrderId,
    String(inv.dateOfInvoice || ''),
    String(inv.mobileNumber || ''),
    String(inv.customerName || ''),
    String(inv.customerAddress || ''),
    String(inv.customerCountry || country),
    String(inv.customerEmailId || ''),
    String(inv.salesExecutive || ''),
    String(inv.paymentMode || ''),
    String(inv.deliveryFrom || country),
    Number(inv.totalQty) || 0,
    Number(inv.grossBeforeDiscount) || 0,
    Number(inv.discountTotal) || 0,
    Number(inv.taxableTotal) || 0,
    Number(inv.vatTotal) || 0,
    String(inv.shippingType || ''),
    Number(inv.shippingCharges) || 0,
    Number(inv.grandTotal) || 0,
    String(inv.hdposSaleStatus || 'Invoiced'),
    Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'),
  ];

  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, INVOICE_HEADERS.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
  return { saved: true, sheetName: getInvoiceSheetName_(country), invoiceNumber: targetInvNo };
}

function roundMetric_(val, decimals) {
  const factor = Math.pow(10, decimals || 2);
  return Math.round((Number(val) || 0) * factor) / factor;
}

function extractMonthYear_(dateStr) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const clean = String(dateStr || '').trim();
  if (!clean) return { month: 'Unspecified', monthNum: 99, year: 'Unspecified' };
  const m = clean.match(/^(\\d{4})-(\\d{1,2})/);
  if (m) {
    const idx = Number(m[2]) - 1;
    if (idx >= 0 && idx < 12) {
      return { month: months[idx], monthNum: idx + 1, year: m[1] };
    }
    return { month: 'Unspecified', monthNum: 99, year: m[1] };
  }
  const d = new Date(clean);
  if (!isNaN(d.getTime())) {
    const idx = d.getMonth();
    return { month: months[idx], monthNum: idx + 1, year: String(d.getFullYear()) };
  }
  return { month: 'Unspecified', monthNum: 99, year: 'Unspecified' };
}

function aggregateUniqueOrdersForRegion_(orders, region) {
  const map = {};
  const decimals = region === 'OMAN' ? 3 : 2;

  for (let i = 0; i < orders.length; i++) {
    const row = orders[i];
    const rawOrderId = String(row.orderId || '').trim();
    const orderKey = rawOrderId ? rawOrderId.toUpperCase() : String(row.id);
    const qty = Number(row.qty) || 0;
    const beforeShip = Number(row.afterDiscountPrice) || 0;
    const ship = Number(row.shippingCharges) || 0;
    const my = extractMonthYear_(row.dateOfInvoice);

    if (!map[orderKey]) {
      map[orderKey] = {
        orderKey: orderKey,
        orderId: rawOrderId || row.id,
        hdposInvoice: String(row.hdposInvoiceNumber || '').trim() || rawOrderId || row.id,
        dateOfInvoice: row.dateOfInvoice || '',
        month: my.month,
        monthNum: my.monthNum,
        year: my.year,
        customerName: String(row.customerName || '').trim() || 'Unspecified',
        mobileNumber: String(row.mobileNumber || '').trim(),
        customerCountry: String(row.customerCountry || '').trim() || region,
        source: String(row.source || '').trim() || 'Unspecified',
        customerType: String(row.customerType || '').trim() || 'Unspecified',
        shippingType: String(row.shippingType || '').trim() || 'Unspecified',
        qty: qty,
        beforeShipping: beforeShip,
        shippingCharges: ship,
        afterShipping: beforeShip + ship,
        decimals: decimals,
      };
    } else {
      const ex = map[orderKey];
      ex.qty += qty;
      ex.beforeShipping += beforeShip;
      ex.shippingCharges += ship;
      ex.afterShipping += beforeShip + ship;
      if (ex.customerName === 'Unspecified' && row.customerName) ex.customerName = String(row.customerName).trim();
      if (!ex.mobileNumber && row.mobileNumber) ex.mobileNumber = String(row.mobileNumber).trim();
      if (!ex.dateOfInvoice && row.dateOfInvoice) {
        ex.dateOfInvoice = row.dateOfInvoice;
        ex.month = my.month;
        ex.monthNum = my.monthNum;
        ex.year = my.year;
      }
      if (row.hdposInvoiceNumber && ex.hdposInvoice === ex.orderId) ex.hdposInvoice = String(row.hdposInvoiceNumber).trim();
      if (ex.source === 'Unspecified' && row.source) ex.source = String(row.source).trim();
      if (ex.customerType === 'Unspecified' && row.customerType) ex.customerType = String(row.customerType).trim();
      if (ex.shippingType === 'Unspecified' && row.shippingType) ex.shippingType = String(row.shippingType).trim();
      if (ex.customerCountry === region && row.customerCountry) ex.customerCountry = String(row.customerCountry).trim();
    }
  }

  return Object.keys(map).map(function(k) { return map[k]; });
}

function buildRegionReportRows_(orders, region) {
  const uniqueOrders = aggregateUniqueOrdersForRegion_(orders, region);
  const dec = region === 'OMAN' ? 3 : 2;

  // 1. Customer Wise
  const custMap = {};
  for (let i = 0; i < uniqueOrders.length; i++) {
    const o = uniqueOrders[i];
    const k = o.customerName + '__' + o.month + '__' + o.year;
    if (!custMap[k]) {
      custMap[k] = { customerName: o.customerName, month: o.month, year: o.year, qty: 0, amt: 0, count: 0 };
    }
    custMap[k].qty += o.qty;
    custMap[k].amt += o.beforeShipping;
    custMap[k].count += 1;
  }
  const customerRows = Object.keys(custMap).map(function(k) {
    const r = custMap[k];
    const asp = r.qty > 0 ? r.amt / r.qty : 0;
    return [region, r.customerName, r.month, r.year, r.qty, roundMetric_(r.amt, dec), roundMetric_(asp, dec), r.count];
  });

  // 2. Year Wise & 5. Year Comparison
  const yearMap = {};
  let totalAfterShipAll = 0;
  for (let i = 0; i < uniqueOrders.length; i++) {
    const o = uniqueOrders[i];
    totalAfterShipAll += o.afterShipping;
    const k = o.year + '__' + o.monthNum;
    if (!yearMap[k]) {
      yearMap[k] = { year: o.year, month: o.month, monthNum: o.monthNum, inv: 0, qty: 0, before: 0, ship: 0, after: 0 };
    }
    yearMap[k].inv += 1;
    yearMap[k].qty += o.qty;
    yearMap[k].before += o.beforeShipping;
    yearMap[k].ship += o.shippingCharges;
    yearMap[k].after += o.afterShipping;
  }
  const yearList = Object.keys(yearMap).map(function(k) { return yearMap[k]; }).sort(function(a, b) {
    if (a.year !== b.year) return String(a.year).localeCompare(String(b.year));
    return a.monthNum - b.monthNum;
  });
  const yearRows = yearList.map(function(r) {
    const asp = r.qty > 0 ? r.before / r.qty : 0;
    const ratio = totalAfterShipAll > 0 ? (r.after / totalAfterShipAll) * 100 : 0;
    return [region, r.year, r.month, r.inv, r.qty, roundMetric_(r.before, dec), roundMetric_(r.ship, dec), roundMetric_(r.after, dec), roundMetric_(asp, dec), roundMetric_(ratio, 2) + '%'];
  });
  const yearCmpRows = yearList.map(function(r) {
    return [region, r.month, r.year, r.qty, roundMetric_(r.before, dec)];
  });

  // 3. Country Wise
  const countryMap = {};
  let totalAmtAll = 0;
  for (let i = 0; i < uniqueOrders.length; i++) {
    const o = uniqueOrders[i];
    totalAmtAll += o.beforeShipping;
    const k = o.customerCountry || region;
    if (!countryMap[k]) {
      countryMap[k] = { country: k, inv: 0, qty: 0, amt: 0 };
    }
    countryMap[k].inv += 1;
    countryMap[k].qty += o.qty;
    countryMap[k].amt += o.beforeShipping;
  }
  const countryRows = Object.keys(countryMap).map(function(k) {
    const r = countryMap[k];
    const asp = r.qty > 0 ? r.amt / r.qty : 0;
    const pct = totalAmtAll > 0 ? (r.amt / totalAmtAll) * 100 : 0;
    return [region, r.country, r.inv, r.qty, roundMetric_(r.amt, dec), roundMetric_(asp, dec), roundMetric_(pct, 2) + '%'];
  });

  // 4. HDPOS Invoice Wise
  const hdposMap = {};
  for (let i = 0; i < uniqueOrders.length; i++) {
    const o = uniqueOrders[i];
    const k = o.hdposInvoice + '__' + o.orderKey;
    if (!hdposMap[k]) {
      hdposMap[k] = { inv: o.hdposInvoice, month: o.month, year: o.year, cust: o.customerName, qty: 0, amt: 0 };
    }
    hdposMap[k].qty += o.qty;
    hdposMap[k].amt += o.beforeShipping;
  }
  const hdposRows = Object.keys(hdposMap).map(function(k) {
    const r = hdposMap[k];
    const asp = r.qty > 0 ? r.amt / r.qty : 0;
    return [region, r.inv, r.month, r.year, r.cust, r.qty, roundMetric_(r.amt, dec), roundMetric_(asp, dec)];
  });

  // 6. Source Report
  const srcMap = {};
  for (let i = 0; i < uniqueOrders.length; i++) {
    const o = uniqueOrders[i];
    const k = o.source || 'Unspecified';
    if (!srcMap[k]) {
      srcMap[k] = { source: k, inv: 0, qty: 0, amt: 0 };
    }
    srcMap[k].inv += 1;
    srcMap[k].qty += o.qty;
    srcMap[k].amt += o.beforeShipping;
  }
  const sourceRows = Object.keys(srcMap).map(function(k) {
    const r = srcMap[k];
    const avgInv = r.inv > 0 ? r.amt / r.inv : 0;
    const avgPiece = r.qty > 0 ? r.amt / r.qty : 0;
    const avgQty = r.inv > 0 ? r.qty / r.inv : 0;
    return [region, r.source, r.inv, r.qty, roundMetric_(r.amt, dec), roundMetric_(avgInv, dec), roundMetric_(avgPiece, dec), roundMetric_(avgQty, 2)];
  });

  // 7. Customer Type
  const cTypeMap = {};
  for (let i = 0; i < uniqueOrders.length; i++) {
    const o = uniqueOrders[i];
    const k = o.customerType || 'Unspecified';
    if (!cTypeMap[k]) {
      cTypeMap[k] = { type: k, customers: {}, orders: 0, qty: 0, amt: 0 };
    }
    const custId = String(o.mobileNumber || o.customerName || o.orderId).replace(/\\s+/g, '').toLowerCase();
    cTypeMap[k].customers[custId] = true;
    cTypeMap[k].orders += 1;
    cTypeMap[k].qty += o.qty;
    cTypeMap[k].amt += o.beforeShipping;
  }
  let totalUniqueCustomers = 0;
  Object.keys(cTypeMap).forEach(function(k) {
    totalUniqueCustomers += Object.keys(cTypeMap[k].customers).length;
  });
  const custTypeRows = Object.keys(cTypeMap).map(function(k) {
    const r = cTypeMap[k];
    const cCount = Object.keys(r.customers).length;
    const asp = r.qty > 0 ? r.amt / r.qty : 0;
    const share = totalUniqueCustomers > 0 ? (cCount / totalUniqueCustomers) * 100 : 0;
    return [region, r.type, cCount, r.orders, r.qty, roundMetric_(r.amt, dec), roundMetric_(asp, dec), roundMetric_(share, 2) + '%'];
  });

  // 8. Shipping Type
  const shipMap = {};
  for (let i = 0; i < uniqueOrders.length; i++) {
    const o = uniqueOrders[i];
    const k = o.shippingType || 'Unspecified';
    if (!shipMap[k]) {
      shipMap[k] = { type: k, inv: 0, qty: 0, before: 0, ship: 0, after: 0 };
    }
    shipMap[k].inv += 1;
    shipMap[k].qty += o.qty;
    shipMap[k].before += o.beforeShipping;
    shipMap[k].ship += o.shippingCharges;
    shipMap[k].after += o.afterShipping;
  }
  const shipTypeRows = Object.keys(shipMap).map(function(k) {
    const r = shipMap[k];
    return [region, r.type, r.inv, r.qty, roundMetric_(r.before, dec), roundMetric_(r.ship, dec), roundMetric_(r.after, dec)];
  });

  // 9. Monthly Report (contribution ratio calculated within each Year)
  const yearTotalsAfterShip = {};
  for (let i = 0; i < yearList.length; i++) {
    const yr = yearList[i].year;
    yearTotalsAfterShip[yr] = (yearTotalsAfterShip[yr] || 0) + yearList[i].after;
  }
  const monthlyRows = yearList.map(function(r) {
    const asp = r.qty > 0 ? r.before / r.qty : 0;
    const yrTotal = yearTotalsAfterShip[r.year] || 0;
    const ratio = yrTotal > 0 ? (r.after / yrTotal) * 100 : 0;
    return [region, r.year, r.month, r.inv, r.qty, roundMetric_(r.before, dec), roundMetric_(r.ship, dec), roundMetric_(r.after, dec), roundMetric_(asp, dec), roundMetric_(ratio, 2) + '%'];
  });

  return {
    customerRows: customerRows,
    yearRows: yearRows,
    countryRows: countryRows,
    hdposRows: hdposRows,
    yearCmpRows: yearCmpRows,
    sourceRows: sourceRows,
    custTypeRows: custTypeRows,
    shipTypeRows: shipTypeRows,
    monthlyRows: monthlyRows,
  };
}

function writeReportSheet_(ss, sheetName, headers, rows) {
  const sheet = ss.getSheetByName(sheetName) || initSheet_(ss, sheetName, headers);
  const existingFilter = sheet.getFilter();
  if (existingFilter) {
    existingFilter.remove();
  }
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setValues([headers]);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#0F172A');
  headerRange.setFontColor('#FFFFFF');
  sheet.setFrozenRows(1);

  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), headers.length)).clearContent();
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
  sheet.getRange(1, 1, Math.max(1, rows.length + 1), headers.length).createFilter();
}

function rebuildAllReports_(ss) {
  const uaeOrders = readOrders_(ss, 'UAE');
  const omanOrders = readOrders_(ss, 'OMAN');
  const uae = buildRegionReportRows_(uaeOrders, 'UAE');
  const oman = buildRegionReportRows_(omanOrders, 'OMAN');

  writeReportSheet_(ss, SHEET_REPORT_CUSTOMER, REPORT_CUSTOMER_HEADERS, uae.customerRows.concat(oman.customerRows));
  writeReportSheet_(ss, SHEET_REPORT_YEAR, REPORT_YEAR_HEADERS, uae.yearRows.concat(oman.yearRows));
  writeReportSheet_(ss, SHEET_REPORT_COUNTRY, REPORT_COUNTRY_HEADERS, uae.countryRows.concat(oman.countryRows));
  writeReportSheet_(ss, SHEET_REPORT_HDPOS, REPORT_HDPOS_HEADERS, uae.hdposRows.concat(oman.hdposRows));
  writeReportSheet_(ss, SHEET_REPORT_YEAR_CMP, REPORT_YEAR_CMP_HEADERS, uae.yearCmpRows.concat(oman.yearCmpRows));
  writeReportSheet_(ss, SHEET_REPORT_SOURCE, REPORT_SOURCE_HEADERS, uae.sourceRows.concat(oman.sourceRows));
  writeReportSheet_(ss, SHEET_REPORT_CUST_TYPE, REPORT_CUST_TYPE_HEADERS, uae.custTypeRows.concat(oman.custTypeRows));
  writeReportSheet_(ss, SHEET_REPORT_SHIP_TYPE, REPORT_SHIP_TYPE_HEADERS, uae.shipTypeRows.concat(oman.shipTypeRows));
  writeReportSheet_(ss, SHEET_REPORT_MONTHLY, REPORT_MONTHLY_HEADERS, uae.monthlyRows.concat(oman.monthlyRows));

  return {
    syncedReports: 9,
    uaeOrders: uaeOrders.length,
    omanOrders: omanOrders.length,
  };
}

function buildPaymentStatusRows_(orders, region) {
  const dec = region === 'OMAN' ? 3 : 2;
  const map = {};
  for (let i = 0; i < orders.length; i++) {
    const row = orders[i];
    const rawInv = String(row.hdposInvoiceNumber || '').trim();
    const rawOrd = String(row.orderId || '').trim();
    const key = rawInv ? 'INV:' + rawInv.toUpperCase() : 'ORD:' + (rawOrd || row.id).toUpperCase();
    const rowStatus = resolvePaymentStatus_(row.paymentStatus, row.paymentMode);
    const amt = (Number(row.afterDiscountPrice) || 0) + (Number(row.shippingCharges) || 0);
    if (!map[key]) {
      map[key] = {
        region: region,
        hdposInvoiceNumber: rawInv,
        orderIds: rawOrd ? [rawOrd] : [],
        customerName: String(row.customerName || '').trim(),
        dateOfInvoice: String(row.dateOfInvoice || '').trim(),
        paymentMode: String(row.paymentMode || '').trim(),
        deliveryBy: String(row.deliveryBy || '').trim(),
        amount: amt,
        status: rowStatus,
      };
    } else {
      const ex = map[key];
      ex.amount += amt;
      if (rawOrd && ex.orderIds.indexOf(rawOrd) === -1) ex.orderIds.push(rawOrd);
      if (!ex.customerName && row.customerName) ex.customerName = String(row.customerName).trim();
      if (!ex.dateOfInvoice && row.dateOfInvoice) ex.dateOfInvoice = String(row.dateOfInvoice).trim();
      if (!ex.paymentMode && row.paymentMode) ex.paymentMode = String(row.paymentMode).trim();
      if (!ex.deliveryBy && row.deliveryBy) ex.deliveryBy = String(row.deliveryBy).trim();
      if (rowStatus === 'Pending') ex.status = 'Pending';
    }
  }
  const items = Object.keys(map).map(function(k) { return map[k]; });
  items.sort(function(a, b) {
    if (a.status !== b.status) return a.status === 'Pending' ? -1 : 1;
    const dCmp = String(b.dateOfInvoice || '').localeCompare(String(a.dateOfInvoice || ''));
    if (dCmp !== 0) return dCmp;
    return String(b.hdposInvoiceNumber || b.orderIds[0] || '').localeCompare(String(a.hdposInvoiceNumber || a.orderIds[0] || ''));
  });
  return items.map(function(it) {
    return [
      it.region,
      it.hdposInvoiceNumber || '',
      it.orderIds.join(' / '),
      it.customerName || '',
      it.dateOfInvoice || '',
      it.paymentMode || '',
      it.deliveryBy || '',
      roundMetric_(it.amount, dec),
      it.status,
    ];
  });
}

function rebuildPaymentStatusSheet_(ss) {
  const uaeOrders = readOrders_(ss, 'UAE');
  const omanOrders = readOrders_(ss, 'OMAN');
  const rows = buildPaymentStatusRows_(uaeOrders, 'UAE').concat(buildPaymentStatusRows_(omanOrders, 'OMAN'));

  const sheet = ss.getSheetByName(SHEET_PAYMENT_STATUS) || initSheet_(ss, SHEET_PAYMENT_STATUS, PAYMENT_STATUS_HEADERS);
  const existingFilter = sheet.getFilter();
  if (existingFilter) {
    existingFilter.remove();
  }
  const headerRange = sheet.getRange(1, 1, 1, PAYMENT_STATUS_HEADERS.length);
  headerRange.setValues([PAYMENT_STATUS_HEADERS]);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#0F172A');
  headerRange.setFontColor('#FFFFFF');
  sheet.setFrozenRows(1);

  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), PAYMENT_STATUS_HEADERS.length)).clearContent().setBackground(null).setFontColor(null).setFontWeight('normal');
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, PAYMENT_STATUS_HEADERS.length).setValues(rows);
    const statusCol = PAYMENT_STATUS_HEADERS.length;
    const statusBgs = [];
    const statusColors = [];
    const statusWeights = [];
    for (let i = 0; i < rows.length; i++) {
      const isPending = String(rows[i][statusCol - 1]) === 'Pending';
      statusBgs.push([isPending ? '#FEE2E2' : '#D1FAE5']);
      statusColors.push([isPending ? '#B91C1C' : '#047857']);
      statusWeights.push(['bold']);
    }
    const statusRange = sheet.getRange(2, statusCol, rows.length, 1);
    statusRange.setBackgrounds(statusBgs);
    statusRange.setFontColors(statusColors);
    statusRange.setFontWeights(statusWeights);
  }
  sheet.getRange(1, 1, Math.max(1, rows.length + 1), PAYMENT_STATUS_HEADERS.length).createFilter();
}

function readBrandAssets_(ss) {
  const sheet = ss.getSheetByName(SHEET_BRAND_SETTINGS) || initSheet_(ss, SHEET_BRAND_SETTINGS, BRAND_HEADERS);
  const rows = sheet.getDataRange().getValues();
  const result = { logo: '', qr: '' };
  for (let i = 1; i < rows.length; i++) {
    const key = String(rows[i][0] || '').trim();
    const val = String(rows[i][1] || '').trim();
    if (key === 'logo') result.logo = val;
    if (key === 'qr') result.qr = val;
  }
  return result;
}

function saveBrandAsset_(ss, payload) {
  const sheet = ss.getSheetByName(SHEET_BRAND_SETTINGS) || initSheet_(ss, SHEET_BRAND_SETTINGS, BRAND_HEADERS);
  const key = String((payload && payload.key) || '').trim();
  const value = String((payload && payload.value) || '').trim();
  if (!key) return readBrandAssets_(ss);

  const rows = sheet.getDataRange().getValues();
  let targetRow = -1;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim() === key) {
      targetRow = i + 1;
      break;
    }
  }
  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, 2).setValues([[key, value]]);
  } else {
    sheet.appendRow([key, value]);
  }
  return readBrandAssets_(ss);
}

function getCommercialSheet_(ss) {
  const sheet = ss.getSheetByName(SHEET_UAE_COMMERCIAL_INVOICES) || initSheet_(ss, SHEET_UAE_COMMERCIAL_INVOICES, COMMERCIAL_INVOICE_HEADERS);
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) { return String(h || '').trim(); });
  for (var i = 0; i < COMMERCIAL_INVOICE_HEADERS.length; i++) {
    if (headerRow.length <= i || !headerRow[i]) {
      const cell = sheet.getRange(1, i + 1);
      cell.setValue(COMMERCIAL_INVOICE_HEADERS[i]);
      cell.setFontWeight('bold');
      cell.setBackground('#0F172A');
      cell.setFontColor('#FFFFFF');
    }
  }
  return sheet;
}

function readCommercialInvoices_(ss) {
  const sheet = getCommercialSheet_(ss);
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];
  return rows.slice(1).filter(r => r[0] !== '').map((r, idx) => {
    let parsedItems = [];
    try {
      parsedItems = r[17] ? JSON.parse(String(r[17])) : [];
    } catch (e) {
      parsedItems = [];
    }
    const vatAmt = Number(r[11]) || 0;
    return {
      id: 'comm_' + (idx + 1) + '_' + String(r[0] || ''),
      invoiceNumber: String(r[0] || ''),
      invoiceDate: formatDateValue_(r[1]),
      customerName: String(r[2] || ''),
      customerAddress: String(r[3] || ''),
      customerCountry: String(r[4] || ''),
      mobileNumber: String(r[5] || ''),
      modeOfShipment: String(r[6] || 'By Road'),
      purposeOfSending: String(r[7] || 'Online Purchase'),
      applyVat: vatAmt > 0,
      items: Array.isArray(parsedItems) ? parsedItems : [],
      totalPcs: Number(r[9]) || 0,
      subTotal: Number(r[10]) || 0,
      vatAmount: vatAmt,
      grandTotal: Number(r[12]) || 0,
      totalNetWeight: Number(r[13]) || 0,
      totalGrossWeight: Number(r[14]) || 0,
      amountInWords: String(r[15] || ''),
      savedAt: String(r[16] || ''),
      awb: String(r[18] || ''),
      length: String(r[19] || ''),
      width: String(r[20] || ''),
      height: String(r[21] || ''),
    };
  });
}

function saveCommercialInvoice_(ss, inv) {
  const sheet = getCommercialSheet_(ss);
  const rows = sheet.getDataRange().getValues();
  const targetInvNo = String(inv.invoiceNumber || '').trim();
  let targetRow = -1;

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === targetInvNo.toLowerCase()) {
      targetRow = i + 1;
      break;
    }
  }

  const itemsList = Array.isArray(inv.items) ? inv.items : [];
  const summary = itemsList
    .filter(function(item) { return !item.hidden && Number(item.pcs) > 0; })
    .map(function(item) {
      return item.description + ' (' + item.pcs + ' x ' + item.price + ' = ' + Number(item.amount || 0).toFixed(2) + ' AED)';
    })
    .join(' | ');

  const savedAt = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  const rowValues = [
    targetInvNo,
    String(inv.invoiceDate || ''),
    String(inv.customerName || ''),
    String(inv.customerAddress || ''),
    String(inv.customerCountry || ''),
    String(inv.mobileNumber || ''),
    String(inv.modeOfShipment || 'By Road'),
    String(inv.purposeOfSending || 'Online Purchase'),
    summary,
    Number(inv.totalPcs) || 0,
    Number(inv.subTotal) || 0,
    Number(inv.vatAmount) || 0,
    Number(inv.grandTotal) || 0,
    Number(inv.totalNetWeight) || 0,
    Number(inv.totalGrossWeight) || 0,
    String(inv.amountInWords || ''),
    savedAt,
    JSON.stringify(itemsList),
    String(inv.awb || '').trim(),
    String(inv.length || '').trim(),
    String(inv.width || '').trim(),
    String(inv.height || '').trim(),
  ];

  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, COMMERCIAL_INVOICE_HEADERS.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
  return { saved: true, sheetName: SHEET_UAE_COMMERCIAL_INVOICES, invoiceNumber: targetInvNo };
}

function buildUaeSaleQtyMap_(ss) {
  const orders = readOrders_(ss, 'UAE');
  const map = {};
  for (var i = 0; i < orders.length; i++) {
    const o = orders[i];
    const st = String(o.hdposSaleStatus || '').trim().toLowerCase();
    if (st === 'cancelled' || st === 'returned') continue;
    const model = String(o.modelNumber || '').trim().toUpperCase();
    if (!model) continue;
    const colour = String(o.colour || '').trim().toUpperCase();
    const s1 = String(o.size || '').trim().toUpperCase();
    const s2 = String(o.hdposSize || '').trim().toUpperCase();
    const qty = Number(o.qty) || 0;

    if (s1) {
      map[model + '||*ALL*||' + s1] = (map[model + '||*ALL*||' + s1] || 0) + qty;
      if (colour) {
        map[model + '||' + colour + '||' + s1] = (map[model + '||' + colour + '||' + s1] || 0) + qty;
      }
    }
    if (s2 && s2 !== s1) {
      map[model + '||*ALL*||' + s2] = (map[model + '||*ALL*||' + s2] || 0) + qty;
      if (colour) {
        map[model + '||' + colour + '||' + s2] = (map[model + '||' + colour + '||' + s2] || 0) + qty;
      }
    }
    if (!s1 && !s2) {
      map[model + '||*ALL*||'] = (map[model + '||*ALL*||'] || 0) + qty;
      if (colour) {
        map[model + '||' + colour + '||'] = (map[model + '||' + colour + '||'] || 0) + qty;
      }
    }
    map[model + '||*ALL*||*ANY*'] = (map[model + '||*ALL*||*ANY*'] || 0) + qty;
    if (colour) {
      map[model + '||' + colour + '||*ANY*'] = (map[model + '||' + colour + '||*ANY*'] || 0) + qty;
    }
  }
  return map;
}

function lookupStockQtyFromMap_(map, model, colour, size) {
  if (!model) return 0;
  if (colour) {
    return size ? (map[model + '||' + colour + '||' + size] || 0) : (map[model + '||' + colour + '||*ANY*'] || 0);
  }
  return size ? (map[model + '||*ALL*||' + size] || 0) : (map[model + '||*ALL*||*ANY*'] || 0);
}

function getStockSheet_(ss) {
  const sheet = ss.getSheetByName(SHEET_UAE_STOCK) || initSheet_(ss, SHEET_UAE_STOCK, STOCK_HEADERS);
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) { return String(h || '').trim(); });
  for (var i = 0; i < STOCK_HEADERS.length; i++) {
    if (headerRow.length <= i || !headerRow[i]) {
      const cell = sheet.getRange(1, i + 1);
      cell.setValue(STOCK_HEADERS[i]);
      cell.setFontWeight('bold');
      cell.setBackground('#0F172A');
      cell.setFontColor('#FFFFFF');
    }
  }
  return sheet;
}

function getTransferSheet_(ss) {
  const sheet = ss.getSheetByName(SHEET_UAE_TRANSFERS) || initSheet_(ss, SHEET_UAE_TRANSFERS, TRANSFER_HEADERS);
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) { return String(h || '').trim(); });
  for (var i = 0; i < TRANSFER_HEADERS.length; i++) {
    if (headerRow.length <= i || !headerRow[i]) {
      const cell = sheet.getRange(1, i + 1);
      cell.setValue(TRANSFER_HEADERS[i]);
      cell.setFontWeight('bold');
      cell.setBackground('#0F172A');
      cell.setFontColor('#FFFFFF');
    }
  }
  return sheet;
}

function readTransfers_(ss) {
  const sheet = getTransferSheet_(ss);
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];
  return rows.slice(1).filter(function(r) { return String(r[0] || r[1] || r[4] || r[7] || '').trim() !== ''; }).map(function(r, idx) {
    return {
      id: String(r[0] || ('tr_' + (idx + 1))),
      transferNo: String(r[1] || ''),
      transferDate: formatDateValue_(r[2]),
      toShop: String(r[3] || ''),
      barcode: String(r[4] || ''),
      category: String(r[5] || ''),
      itemName: String(r[6] || ''),
      modelNumber: String(r[7] || ''),
      size: String(r[8] || ''),
      qty: Number(r[9]) || 0,
      note: String(r[10] || ''),
      status: String(r[11] || 'Transferred') || 'Transferred',
      createdAt: String(r[12] || ''),
      colour: String(r[13] || ''),
    };
  });
}

function buildUaeTransferQtyMap_(ss) {
  const transfers = readTransfers_(ss);
  const map = {};
  for (var i = 0; i < transfers.length; i++) {
    const t = transfers[i];
    const st = String(t.status || '').trim().toLowerCase();
    if (st === 'returned' || st === 'cancelled') continue;
    const qty = Number(t.qty) || 0;
    if (!qty) continue;
    const model = String(t.modelNumber || '').trim().toUpperCase();
    const colour = String(t.colour || '').trim().toUpperCase();
    const size = String(t.size || '').trim().toUpperCase();
    if (model) {
      if (size) {
        map[model + '||*ALL*||' + size] = (map[model + '||*ALL*||' + size] || 0) + qty;
        if (colour) {
          map[model + '||' + colour + '||' + size] = (map[model + '||' + colour + '||' + size] || 0) + qty;
        }
      } else {
        map[model + '||*ALL*||'] = (map[model + '||*ALL*||'] || 0) + qty;
        if (colour) {
          map[model + '||' + colour + '||'] = (map[model + '||' + colour + '||'] || 0) + qty;
        }
      }
      map[model + '||*ALL*||*ANY*'] = (map[model + '||*ALL*||*ANY*'] || 0) + qty;
      if (colour) {
        map[model + '||' + colour + '||*ANY*'] = (map[model + '||' + colour + '||*ANY*'] || 0) + qty;
      }
    }
  }
  return map;
}

function saveTransfer_(ss, payload) {
  const sheet = getTransferSheet_(ss);
  const t = payload || {};
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  const id = String(t.id || ('tr_' + Date.now() + '_' + Math.floor(Math.random() * 1000)));
  const rowValues = [
    id,
    String(t.transferNo || '').trim(),
    String(t.transferDate || '').trim(),
    String(t.toShop || '').trim(),
    String(t.barcode || '').trim(),
    String(t.category || '').trim(),
    String(t.itemName || '').trim(),
    String(t.modelNumber || '').trim(),
    String(t.size || '').trim(),
    Number(t.qty) || 0,
    String(t.note || '').trim(),
    String(t.status || 'Transferred').trim() || 'Transferred',
    String(t.createdAt || nowStr),
    String(t.colour || '').trim(),
  ];

  const rows = sheet.getDataRange().getValues();
  var targetRow = -1;
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim() === id) {
      targetRow = i + 1;
      break;
    }
  }

  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, TRANSFER_HEADERS.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }

  refreshUaeStockSheet_(ss);
  return readTransfers_(ss);
}

function saveTransfersBatch_(ss, payload) {
  const sheet = getTransferSheet_(ss);
  const list = Array.isArray(payload) ? payload : [];
  if (list.length === 0) return readTransfers_(ss);

  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  const rows = sheet.getDataRange().getValues();
  const idxById = {};
  for (var i = 1; i < rows.length; i++) {
    const rid = String(rows[i][0] || '').trim();
    if (rid) idxById[rid] = i + 1;
  }

  const toAppend = [];
  for (var k = 0; k < list.length; k++) {
    const t = list[k] || {};
    const id = String(t.id || ('tr_' + Date.now() + '_' + k + '_' + Math.floor(Math.random() * 1000)));
    const rowValues = [
      id,
      String(t.transferNo || '').trim(),
      String(t.transferDate || '').trim(),
      String(t.toShop || '').trim(),
      String(t.barcode || '').trim(),
      String(t.category || '').trim(),
      String(t.itemName || '').trim(),
      String(t.modelNumber || '').trim(),
      String(t.size || '').trim(),
      Number(t.qty) || 0,
      String(t.note || '').trim(),
      String(t.status || 'Transferred').trim() || 'Transferred',
      String(t.createdAt || nowStr),
      String(t.colour || '').trim(),
    ];
    if (idxById[id] !== undefined) {
      sheet.getRange(idxById[id], 1, 1, TRANSFER_HEADERS.length).setValues([rowValues]);
    } else {
      toAppend.push(rowValues);
    }
  }

  if (toAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, TRANSFER_HEADERS.length).setValues(toAppend);
  }

  refreshUaeStockSheet_(ss);
  return readTransfers_(ss);
}

function deleteTransfer_(ss, payload) {
  const sheet = getTransferSheet_(ss);
  const rows = sheet.getDataRange().getValues();
  const targetId = String((payload && payload.id) || '').trim();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0] || '').trim() === targetId) {
      sheet.deleteRow(i + 1);
      break;
    }
  }
  refreshUaeStockSheet_(ss);
  return readTransfers_(ss);
}

function readStock_(ss) {
  const sheet = getStockSheet_(ss);
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];
  return rows.slice(1).filter(function(r) { return String(r[0] || r[2] || r[4] || '').trim() !== ''; }).map(function(r, idx) {
    return {
      id: String(r[0] || ('stk_' + (idx + 1))),
      category: String(r[1] || ''),
      barcode: String(r[2] || ''),
      itemName: String(r[3] || ''),
      modelNumber: String(r[4] || ''),
      size: String(r[5] || ''),
      rack: String(r[6] || ''),
      shopQty: Number(r[7]) || 0,
      updatedAt: String(r[11] || ''),
      colour: String(r[13] || ''),
    };
  });
}

function buildStockRow_(item, saleMap, transferMap, nowStr) {
  const id = String(item.id || ('stk_' + Date.now() + '_' + Math.floor(Math.random() * 1000)));
  const model = String(item.modelNumber || '').trim().toUpperCase();
  const colour = String(item.colour || '').trim().toUpperCase();
  const size = String(item.size || '').trim().toUpperCase();
  const shopQty = Number(item.shopQty) || 0;
  const saleQty = item.saleQty !== undefined
    ? (Number(item.saleQty) || 0)
    : lookupStockQtyFromMap_(saleMap, model, colour, size);
  const transferQty = item.transferQty !== undefined
    ? (Number(item.transferQty) || 0)
    : lookupStockQtyFromMap_(transferMap, model, colour, size);
  const sih = shopQty - saleQty - transferQty;
  const diffStatus = (sih < 0 || shopQty < 0) ? 'WRONG / MINUS (' + sih + ')' : 'OK (' + sih + ')';
  return [
    id,
    String(item.category || '').trim(),
    String(item.barcode || '').trim(),
    String(item.itemName || '').trim(),
    String(item.modelNumber || '').trim(),
    String(item.size || '').trim(),
    String(item.rack || '').trim(),
    shopQty,
    saleQty,
    sih,
    diffStatus,
    String(item.updatedAt || nowStr),
    transferQty,
    String(item.colour || '').trim(),
  ];
}

function saveStockItem_(ss, item) {
  return saveStockBatch_(ss, [item]);
}

function cleanBarcodeToken_(val) {
  const s = String(val || '').trim().toLowerCase();
  if (!s || s === '0' || s === '-' || s === '--' || s === 'na' || s === 'n/a' || s === 'none' || s === 'null' || s === 'nil') {
    return '';
  }
  return s;
}

function saveStockBatch_(ss, itemsList, options) {
  const sheet = getStockSheet_(ss);
  const incoming = Array.isArray(itemsList) ? itemsList : [];
  const saleMap = buildUaeSaleQtyMap_(ss);
  const transferMap = buildUaeTransferQtyMap_(ss);
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');

  const existingRange = sheet.getDataRange().getValues();
  const existingRows = existingRange.length > 1
    ? existingRange.slice(1).map(function(r) {
        const padded = r.slice(0, STOCK_HEADERS.length);
        while (padded.length < STOCK_HEADERS.length) padded.push('');
        return padded;
      })
    : [];

  const idxById = {};
  const idxByBarSize = {};
  const idxByModelSizeRack = {};

  function indexRow_(idx, row) {
    const rId = String(row[0] || '').trim();
    const rBar = cleanBarcodeToken_(row[2]);
    const rName = String(row[3] || '').trim().toLowerCase();
    const rMod = String(row[4] || '').trim().toLowerCase();
    const rSize = String(row[5] || '').trim().toLowerCase();
    const rRack = String(row[6] || '').trim().toLowerCase();
    const rCol = String(row[13] || '').trim().toLowerCase();
    const variant = rCol ? ('c:' + rCol) : ('n:' + rName);
    if (rId) idxById[rId] = idx;
    if (rBar) idxByBarSize[rBar + '||' + variant + '||' + rSize] = idx;
    if (rMod) idxByModelSizeRack[rMod + '||' + variant + '||' + rSize + '||' + rRack] = idx;
  }

  for (var i = 0; i < existingRows.length; i++) {
    indexRow_(i, existingRows[i]);
  }

  for (var k = 0; k < incoming.length; k++) {
    const item = incoming[k];
    if (!item) continue;
    const rowValues = buildStockRow_(item, saleMap, transferMap, nowStr);
    const itemId = String(rowValues[0]).trim();
    const itemBar = cleanBarcodeToken_(rowValues[2]);
    const itemName = String(rowValues[3] || '').trim().toLowerCase();
    const itemMod = String(rowValues[4] || '').trim().toLowerCase();
    const itemSize = String(rowValues[5] || '').trim().toLowerCase();
    const itemRack = String(rowValues[6] || '').trim().toLowerCase();
    const itemCol = String(rowValues[13] || '').trim().toLowerCase();
    const itemVariant = itemCol ? ('c:' + itemCol) : ('n:' + itemName);

    var foundIdx = -1;
    if (itemId && idxById[itemId] !== undefined) {
      foundIdx = idxById[itemId];
    } else if (itemBar && idxByBarSize[itemBar + '||' + itemVariant + '||' + itemSize] !== undefined) {
      const candidateIdx = idxByBarSize[itemBar + '||' + itemVariant + '||' + itemSize];
      const exMod = String(existingRows[candidateIdx][4] || '').trim().toLowerCase();
      if (!itemMod || !exMod || exMod === itemMod) {
        foundIdx = candidateIdx;
      }
    }

    if (foundIdx < 0 && itemMod && idxByModelSizeRack[itemMod + '||' + itemVariant + '||' + itemSize + '||' + itemRack] !== undefined) {
      const candidateIdx2 = idxByModelSizeRack[itemMod + '||' + itemVariant + '||' + itemSize + '||' + itemRack];
      const exBar2 = cleanBarcodeToken_(existingRows[candidateIdx2][2]);
      if (!itemBar || !exBar2 || itemBar === exBar2) {
        foundIdx = candidateIdx2;
      }
    }

    if (foundIdx >= 0) {
      rowValues[0] = String(existingRows[foundIdx][0] || rowValues[0]);
      existingRows[foundIdx] = rowValues;
      indexRow_(foundIdx, rowValues);
    } else {
      const newIdx = existingRows.length;
      existingRows.push(rowValues);
      indexRow_(newIdx, rowValues);
    }
  }

  const prevDataRows = Math.max(0, sheet.getLastRow() - 1);
  if (prevDataRows > existingRows.length) {
    sheet.getRange(2 + existingRows.length, 1, prevDataRows - existingRows.length, STOCK_HEADERS.length).clearContent();
  }
  if (existingRows.length > 0) {
    sheet.getRange(2, 1, existingRows.length, STOCK_HEADERS.length).setValues(existingRows);
  }

  if (options && options.skipReadBack) {
    return { count: existingRows.length };
  }
  return readStock_(ss);
}

function deleteStockItem_(ss, payload) {
  const sheet = getStockSheet_(ss);
  const rows = sheet.getDataRange().getValues();
  const targetId = String((payload && payload.id) || '').trim();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0] || '').trim() === targetId) {
      sheet.deleteRow(i + 1);
      break;
    }
  }
  return readStock_(ss);
}

function clearStock_(ss) {
  const sheet = getStockSheet_(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), STOCK_HEADERS.length)).clearContent();
  }
  return [];
}

function refreshUaeStockSheet_(ss) {
  const sheet = ss.getSheetByName(SHEET_UAE_STOCK);
  if (!sheet || sheet.getLastRow() <= 1) return;
  getStockSheet_(ss);
  const rows = sheet.getDataRange().getValues();
  const saleMap = buildUaeSaleQtyMap_(ss);
  const transferMap = buildUaeTransferQtyMap_(ss);
  const updates = [];
  const transferUpdates = [];
  for (var i = 1; i < rows.length; i++) {
    const model = String(rows[i][4] || '').trim().toUpperCase();
    const size = String(rows[i][5] || '').trim().toUpperCase();
    const colour = String(rows[i][13] || '').trim().toUpperCase();
    const shopQty = Number(rows[i][7]) || 0;
    const saleQty = lookupStockQtyFromMap_(saleMap, model, colour, size);
    const transferQty = lookupStockQtyFromMap_(transferMap, model, colour, size);
    const sih = shopQty - saleQty - transferQty;
    const diffStatus = (sih < 0 || shopQty < 0) ? 'WRONG / MINUS (' + sih + ')' : 'OK (' + sih + ')';
    updates.push([saleQty, sih, diffStatus]);
    transferUpdates.push([transferQty]);
  }
  if (updates.length > 0) {
    sheet.getRange(2, 9, updates.length, 3).setValues(updates);
    sheet.getRange(2, 13, transferUpdates.length, 1).setValues(transferUpdates);
  }
}
`;
