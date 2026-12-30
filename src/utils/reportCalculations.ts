import { Country, OrderRow } from '../types';

export interface UniqueOrderSummary {
  orderKey: string;
  orderId: string;
  hdposInvoice: string;
  dateOfInvoice: string;
  month: string;
  monthNum: number;
  year: string;
  customerName: string;
  mobileNumber: string;
  customerCountry: string;
  salesExecutive: string;
  source: string;
  customerType: string;
  shippingType: string;
  paymentMode: string;
  hdposSaleStatus: string;
  itemRows: number;
  qty: number;
  discount: number;
  beforeShipping: number;
  shippingCharges: number;
  afterShipping: number;
}

export interface CustomerWiseReportRow {
  customerName: string;
  month: string;
  monthNum: number;
  year: string;
  totalQtySold: number;
  totalAmount: number;
  asp: number;
  totalInvoiceCount: number;
}

export interface YearWiseReportRow {
  year: string;
  month: string;
  monthNum: number;
  totalInvoice: number;
  totalQtySold: number;
  totalBeforeShipping: number;
  shippingCharges: number;
  totalAfterShipping: number;
  asp: number;
  contributionRatio: number;
}

export interface CountryWiseReportRow {
  country: string;
  totalInvoice: number;
  totalQtySold: number;
  totalAmount: number;
  asp: number;
  contributionPct: number;
}

export interface HdposInvoiceWiseReportRow {
  hdposInvoice: string;
  month: string;
  monthNum: number;
  year: string;
  customerName: string;
  totalQtySold: number;
  totalAmount: number;
  asp: number;
}

export interface YearComparisonReportRow {
  month: string;
  monthNum: number;
  year: string;
  qtySold: number;
  salesAmount: number;
}

export interface SourceReportRow {
  source: string;
  totalInvoice: number;
  totalQty: number;
  totalAmount: number;
  averagePerInvoice: number;
  averagePerPiecePrice: number;
  averageQtyPerInvoice: number;
}

export interface CustomerTypeReportRow {
  customerType: string;
  customerCount: number;
  ordersCount: number;
  totalSoldQty: number;
  totalAmount: number;
  asp: number;
  customerSharesPct: number;
}

export interface ShippingTypeReportRow {
  shippingType: string;
  totalInvoice: number;
  totalQty: number;
  totalBeforeShipping: number;
  shippingCharges: number;
  totalAfterShipping: number;
}

export interface MonthlyReportRow {
  month: string;
  monthNum: number;
  totalInvoice: number;
  totalQtySold: number;
  totalBeforeShipping: number;
  shippingCharges: number;
  totalAfterShipping: number;
  asp: number;
  contributionRatio: number;
}

export interface AllEightReports {
  uniqueOrders: UniqueOrderSummary[];
  customerWise: CustomerWiseReportRow[];
  yearWise: YearWiseReportRow[];
  countryWise: CountryWiseReportRow[];
  hdposInvoiceWise: HdposInvoiceWiseReportRow[];
  yearComparison: YearComparisonReportRow[];
  sourceReport: SourceReportRow[];
  customerTypeReport: CustomerTypeReportRow[];
  shippingTypeReport: ShippingTypeReportRow[];
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function extractMonthYear(dateStr: string): { month: string; monthNum: number; year: string } {
  const clean = (dateStr || '').trim();
  if (!clean) {
    return { month: 'Unspecified', monthNum: 99, year: 'Unspecified' };
  }

  // Handle YYYY-MM-DD directly first to avoid timezone shifts
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/);
  if (isoMatch) {
    const year = isoMatch[1];
    const mIdx = Number(isoMatch[2]) - 1;
    if (mIdx >= 0 && mIdx < 12) {
      return { month: MONTH_NAMES[mIdx], monthNum: mIdx + 1, year };
    }
    return { month: 'Unspecified', monthNum: 99, year };
  }

  const parsed = new Date(clean);
  if (!Number.isNaN(parsed.getTime())) {
    const mIdx = parsed.getMonth();
    return {
      month: MONTH_NAMES[mIdx],
      monthNum: mIdx + 1,
      year: String(parsed.getFullYear()),
    };
  }

  return { month: 'Unspecified', monthNum: 99, year: 'Unspecified' };
}

export function aggregateByUniqueOrderId(rows: OrderRow[], fallbackCountry: Country): UniqueOrderSummary[] {
  const map = new Map<string, UniqueOrderSummary>();

  for (const row of rows) {
    const rawOrderId = (row.orderId || '').trim();
    const orderKey = rawOrderId ? rawOrderId.toUpperCase() : row.id;
    const existing = map.get(orderKey);

    const qty = Number(row.qty) || 0;
    const discount = Number(row.discount) || 0;
    const beforeShip = Number(row.afterDiscountPrice) || 0;
    const ship = Number(row.shippingCharges) || 0;
    const { month, monthNum, year } = extractMonthYear(row.dateOfInvoice);

    if (!existing) {
      map.set(orderKey, {
        orderKey,
        orderId: rawOrderId || row.id,
        hdposInvoice: (row.hdposInvoiceNumber || '').trim() || rawOrderId || row.id,
        dateOfInvoice: row.dateOfInvoice || '',
        month,
        monthNum,
        year,
        customerName: (row.customerName || '').trim() || 'Unspecified',
        mobileNumber: (row.mobileNumber || '').trim(),
        customerCountry: (row.customerCountry || '').trim() || fallbackCountry,
        salesExecutive: (row.salesExecutive || '').trim() || 'Unspecified',
        source: (row.source || '').trim() || 'Unspecified',
        customerType: (row.customerType || '').trim() || 'Unspecified',
        shippingType: (row.shippingType || '').trim() || 'Unspecified',
        paymentMode: (row.paymentMode || '').trim() || 'Unspecified',
        hdposSaleStatus: (row.hdposSaleStatus || '').trim() || 'Unspecified',
        itemRows: 1,
        qty,
        discount,
        beforeShipping: beforeShip,
        shippingCharges: ship,
        afterShipping: beforeShip + ship,
      });
    } else {
      existing.itemRows += 1;
      existing.qty += qty;
      existing.discount += discount;
      existing.beforeShipping += beforeShip;
      existing.shippingCharges += ship;
      existing.afterShipping += beforeShip + ship;

      if (existing.customerName === 'Unspecified' && row.customerName) {
        existing.customerName = row.customerName.trim();
      }
      if (!existing.mobileNumber && row.mobileNumber) {
        existing.mobileNumber = row.mobileNumber.trim();
      }
      if (!existing.dateOfInvoice && row.dateOfInvoice) {
        existing.dateOfInvoice = row.dateOfInvoice;
        const parsed = extractMonthYear(row.dateOfInvoice);
        existing.month = parsed.month;
        existing.monthNum = parsed.monthNum;
        existing.year = parsed.year;
      }
      if (row.hdposInvoiceNumber && existing.hdposInvoice === existing.orderId) {
        existing.hdposInvoice = row.hdposInvoiceNumber.trim();
      }
      if (existing.source === 'Unspecified' && row.source) existing.source = row.source.trim();
      if (existing.customerType === 'Unspecified' && row.customerType) {
        existing.customerType = row.customerType.trim();
      }
      if (existing.shippingType === 'Unspecified' && row.shippingType) {
        existing.shippingType = row.shippingType.trim();
      }
      if (existing.customerCountry === fallbackCountry && row.customerCountry) {
        existing.customerCountry = row.customerCountry.trim();
      }
    }
  }

  return Array.from(map.values());
}

export function buildAllEightReports(rows: OrderRow[], country: Country): AllEightReports {
  const uniqueOrders = aggregateByUniqueOrderId(rows, country);

  // 1. CUSTOMER WISE: CUSTOMER NAME, MONTH, YEAR, TOTAL QTY SOLD, TOTAL AMOUNT, ASP, TOTAL INVOICE COUNT
  const customerMap = new Map<string, CustomerWiseReportRow>();
  for (const ord of uniqueOrders) {
    const key = `${ord.customerName}__${ord.month}__${ord.year}`;
    const curr = customerMap.get(key) || {
      customerName: ord.customerName,
      month: ord.month,
      monthNum: ord.monthNum,
      year: ord.year,
      totalQtySold: 0,
      totalAmount: 0,
      asp: 0,
      totalInvoiceCount: 0,
    };
    curr.totalQtySold += ord.qty;
    curr.totalAmount += ord.beforeShipping;
    curr.totalInvoiceCount += 1;
    curr.asp = curr.totalQtySold > 0 ? curr.totalAmount / curr.totalQtySold : 0;
    customerMap.set(key, curr);
  }
  const customerWise = Array.from(customerMap.values()).sort(
    (a, b) => b.totalAmount - a.totalAmount
  );

  // 2. YEAR WISE: YEAR, MONTH, TOTAL INVOICE, TOTAL QTY SOLD, TOTAL BEFORE SHIPPING, SHIPPING CHARGES, TOTAL AFTER SHIPPING, ASP, CONTRIBUTION RATIO
  const yearMap = new Map<string, YearWiseReportRow>();
  let totalAfterShipAll = 0;
  for (const ord of uniqueOrders) {
    totalAfterShipAll += ord.afterShipping;
    const key = `${ord.year}__${ord.monthNum}`;
    const curr = yearMap.get(key) || {
      year: ord.year,
      month: ord.month,
      monthNum: ord.monthNum,
      totalInvoice: 0,
      totalQtySold: 0,
      totalBeforeShipping: 0,
      shippingCharges: 0,
      totalAfterShipping: 0,
      asp: 0,
      contributionRatio: 0,
    };
    curr.totalInvoice += 1;
    curr.totalQtySold += ord.qty;
    curr.totalBeforeShipping += ord.beforeShipping;
    curr.shippingCharges += ord.shippingCharges;
    curr.totalAfterShipping += ord.afterShipping;
    curr.asp = curr.totalQtySold > 0 ? curr.totalBeforeShipping / curr.totalQtySold : 0;
    yearMap.set(key, curr);
  }
  const yearWise = Array.from(yearMap.values())
    .map((r) => ({
      ...r,
      contributionRatio: totalAfterShipAll > 0 ? (r.totalAfterShipping / totalAfterShipAll) * 100 : 0,
    }))
    .sort((a, b) => {
      if (a.year !== b.year) return a.year.localeCompare(b.year);
      return a.monthNum - b.monthNum;
    });

  // 3. COUNTRY WISE: COUNTRY, TOTAL INVOICE, TOTAL QTY SOLD, TOTAL AMOUNT, ASP, CONTRIBUTION %
  const countryMap = new Map<string, CountryWiseReportRow>();
  let totalAmountAll = 0;
  for (const ord of uniqueOrders) {
    totalAmountAll += ord.beforeShipping;
    const key = ord.customerCountry || country;
    const curr = countryMap.get(key) || {
      country: key,
      totalInvoice: 0,
      totalQtySold: 0,
      totalAmount: 0,
      asp: 0,
      contributionPct: 0,
    };
    curr.totalInvoice += 1;
    curr.totalQtySold += ord.qty;
    curr.totalAmount += ord.beforeShipping;
    curr.asp = curr.totalQtySold > 0 ? curr.totalAmount / curr.totalQtySold : 0;
    countryMap.set(key, curr);
  }
  const countryWise = Array.from(countryMap.values())
    .map((r) => ({
      ...r,
      contributionPct: totalAmountAll > 0 ? (r.totalAmount / totalAmountAll) * 100 : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  // 4. HDPOS INVOICE WISE: HDPOS INVOICE, MONTH, YEAR, CUSTOMER NAME, TOTAL QTY SOLD, TOTAL AMOUNT, ASP
  const hdposMap = new Map<string, HdposInvoiceWiseReportRow>();
  for (const ord of uniqueOrders) {
    const key = `${ord.hdposInvoice}__${ord.orderKey}`;
    const curr = hdposMap.get(key) || {
      hdposInvoice: ord.hdposInvoice,
      month: ord.month,
      monthNum: ord.monthNum,
      year: ord.year,
      customerName: ord.customerName,
      totalQtySold: 0,
      totalAmount: 0,
      asp: 0,
    };
    curr.totalQtySold += ord.qty;
    curr.totalAmount += ord.beforeShipping;
    curr.asp = curr.totalQtySold > 0 ? curr.totalAmount / curr.totalQtySold : 0;
    hdposMap.set(key, curr);
  }
  const hdposInvoiceWise = Array.from(hdposMap.values()).sort(
    (a, b) => b.totalAmount - a.totalAmount
  );

  // 5. YEAR COMPARISON: MONTH, YEAR, QTY SOLD, SALES AMOUNT
  const yearComparison: YearComparisonReportRow[] = yearWise.map((r) => ({
    month: r.month,
    monthNum: r.monthNum,
    year: r.year,
    qtySold: r.totalQtySold,
    salesAmount: r.totalBeforeShipping,
  }));

  // 6. SOURCE REPORT: SOURCE, TOTAL INVOICE, TOTAL QTY, TOTAL AMOUNT, AVERAGE PER INVOICE, AVERAGE PER PIECE PRICE, AVERAGE QTY PER INVOICE
  const sourceMap = new Map<string, SourceReportRow>();
  for (const ord of uniqueOrders) {
    const key = ord.source || 'Unspecified';
    const curr = sourceMap.get(key) || {
      source: key,
      totalInvoice: 0,
      totalQty: 0,
      totalAmount: 0,
      averagePerInvoice: 0,
      averagePerPiecePrice: 0,
      averageQtyPerInvoice: 0,
    };
    curr.totalInvoice += 1;
    curr.totalQty += ord.qty;
    curr.totalAmount += ord.beforeShipping;
    curr.averagePerInvoice = curr.totalInvoice > 0 ? curr.totalAmount / curr.totalInvoice : 0;
    curr.averagePerPiecePrice = curr.totalQty > 0 ? curr.totalAmount / curr.totalQty : 0;
    curr.averageQtyPerInvoice = curr.totalInvoice > 0 ? curr.totalQty / curr.totalInvoice : 0;
    sourceMap.set(key, curr);
  }
  const sourceReport = Array.from(sourceMap.values()).sort(
    (a, b) => b.totalAmount - a.totalAmount
  );

  // 7. CUSTOMER TYPE: CUSTOMER TYPE, CUSTOMER COUNT, ORDERS COUNT, TOTAL SOLD QTY, TOTAL AMOUNT, ASP, CUSTOMER SHARES %
  const custTypeMap = new Map<
    string,
    {
      customerType: string;
      uniqueCustomers: Set<string>;
      ordersCount: number;
      totalSoldQty: number;
      totalAmount: number;
    }
  >();
  const globalUniqueCustomers = new Set<string>();

  for (const ord of uniqueOrders) {
    const typeKey = ord.customerType || 'Unspecified';
    const customerIdentity = (ord.mobileNumber || ord.customerName || ord.orderId)
      .replace(/\s+/g, '')
      .toLowerCase();
    globalUniqueCustomers.add(`${typeKey}__${customerIdentity}`);

    const curr = custTypeMap.get(typeKey) || {
      customerType: typeKey,
      uniqueCustomers: new Set<string>(),
      ordersCount: 0,
      totalSoldQty: 0,
      totalAmount: 0,
    };
    curr.uniqueCustomers.add(customerIdentity);
    curr.ordersCount += 1;
    curr.totalSoldQty += ord.qty;
    curr.totalAmount += ord.beforeShipping;
    custTypeMap.set(typeKey, curr);
  }

  const totalCustCount = Array.from(custTypeMap.values()).reduce(
    (sum, item) => sum + item.uniqueCustomers.size,
    0
  );

  const customerTypeReport: CustomerTypeReportRow[] = Array.from(custTypeMap.values())
    .map((item) => {
      const customerCount = item.uniqueCustomers.size;
      return {
        customerType: item.customerType,
        customerCount,
        ordersCount: item.ordersCount,
        totalSoldQty: item.totalSoldQty,
        totalAmount: item.totalAmount,
        asp: item.totalSoldQty > 0 ? item.totalAmount / item.totalSoldQty : 0,
        customerSharesPct: totalCustCount > 0 ? (customerCount / totalCustCount) * 100 : 0,
      };
    })
    .sort((a, b) => b.totalAmount - a.totalAmount);

  // 8. SHIPPING TYPE: SHIPPING TYPE, TOTAL INVOICE, TOTAL QTY, TOTAL BEFORE SHIPPING, SHIPPING CHARGES, TOTAL AFTER SHIPPING
  const shipMap = new Map<string, ShippingTypeReportRow>();
  for (const ord of uniqueOrders) {
    const key = ord.shippingType || 'Unspecified';
    const curr = shipMap.get(key) || {
      shippingType: key,
      totalInvoice: 0,
      totalQty: 0,
      totalBeforeShipping: 0,
      shippingCharges: 0,
      totalAfterShipping: 0,
    };
    curr.totalInvoice += 1;
    curr.totalQty += ord.qty;
    curr.totalBeforeShipping += ord.beforeShipping;
    curr.shippingCharges += ord.shippingCharges;
    curr.totalAfterShipping += ord.afterShipping;
    shipMap.set(key, curr);
  }
  const shippingTypeReport = Array.from(shipMap.values()).sort(
    (a, b) => b.totalAfterShipping - a.totalAfterShipping
  );

  return {
    uniqueOrders,
    customerWise,
    yearWise,
    countryWise,
    hdposInvoiceWise,
    yearComparison,
    sourceReport,
    customerTypeReport,
    shippingTypeReport,
  };
}

export function buildMonthlyReport(
  uniqueOrders: UniqueOrderSummary[],
  yearFilter: string
): MonthlyReportRow[] {
  const scopedOrders =
    yearFilter && yearFilter !== 'ALL'
      ? uniqueOrders.filter((ord) => ord.year === yearFilter)
      : uniqueOrders;

  const monthMap = new Map<number, MonthlyReportRow>();
  let totalAfterShipAll = 0;

  for (const ord of scopedOrders) {
    totalAfterShipAll += ord.afterShipping;
    const key = ord.monthNum;
    const curr = monthMap.get(key) || {
      month: ord.month,
      monthNum: ord.monthNum,
      totalInvoice: 0,
      totalQtySold: 0,
      totalBeforeShipping: 0,
      shippingCharges: 0,
      totalAfterShipping: 0,
      asp: 0,
      contributionRatio: 0,
    };
    curr.totalInvoice += 1;
    curr.totalQtySold += ord.qty;
    curr.totalBeforeShipping += ord.beforeShipping;
    curr.shippingCharges += ord.shippingCharges;
    curr.totalAfterShipping += ord.afterShipping;
    curr.asp = curr.totalQtySold > 0 ? curr.totalBeforeShipping / curr.totalQtySold : 0;
    monthMap.set(key, curr);
  }

  return Array.from(monthMap.values())
    .map((r) => ({
      ...r,
      contributionRatio: totalAfterShipAll > 0 ? (r.totalAfterShipping / totalAfterShipAll) * 100 : 0,
    }))
    .sort((a, b) => a.monthNum - b.monthNum);
}

