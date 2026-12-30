export type Country = 'UAE' | 'OMAN';

export type CredentialStatus = 'Active' | 'Inactive';

export interface Credential {
  id: string;
  sNo: number;
  userName: string;
  country: Country;
  password: string;
  status: CredentialStatus;
}

export interface Customer {
  mobileNumber: string;
  customerName: string;
  customerAddress: string;
  customerCountry: string;
  customerEmailId: string;
  customerType: string;
  source: string;
  sheetCountry: Country;
}

export interface OrderRow {
  id: string;
  sheetCountry: Country;
  mobileNumber: string;
  orderId: string;
  sNo: number;
  modelNumber: string;
  size: string;
  hdposSize: string;
  colour: string;
  qty: number;
  price: number;
  discount: number;
  afterDiscountPrice: number;
  customerName: string;
  customerAddress: string;
  customerCountry: string;
  customerEmailId: string;
  dateOfInvoice: string;
  hdposInvoiceNumber: string;
  salesExecutive: string;
  hdposSaleStatus: string;
  source: string;
  customerType: string;
  shippingType: string;
  shippingCharges: number;
  paymentMode: string;
  deliveryBy: string;
  paymentStatus?: string;
}

export type AppPage =
  | 'credentials'
  | 'data'
  | 'invoices'
  | 'commercial'
  | 'stock'
  | 'transfer'
  | 'payment_status'
  | 'reports';

export interface SessionUser {
  userName: string;
  country: Country;
}

export interface DataFilters {
  mobileNumber: string;
  orderId: string;
  customerName: string;
  customerMobileNumber: string;
}

export interface InvoiceRecord {
  sheetCountry: Country;
  invoiceNumber: string;
  orderId: string;
  dateOfInvoice: string;
  mobileNumber: string;
  customerName: string;
  customerAddress: string;
  customerCountry: string;
  customerEmailId: string;
  salesExecutive: string;
  paymentMode: string;
  deliveryFrom: string;
  totalQty: number;
  grossBeforeDiscount: number;
  discountTotal: number;
  taxableTotal: number;
  vatTotal: number;
  shippingType: string;
  shippingCharges: number;
  grandTotal: number;
  hdposSaleStatus: string;
}

export interface CommercialInvoiceItem {
  id: string;
  description: string;
  countryOfOrigin: string;
  hsCode: string;
  uom: string;
  pcs: number;
  price: number;
  amount: number;
  netWeight: number;
  grossWeight: number;
  hidden: boolean;
}

export interface CommercialInvoiceRecord {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  customerAddress: string;
  customerCountry: string;
  mobileNumber: string;
  modeOfShipment: string;
  purposeOfSending: string;
  applyVat: boolean;
  items: CommercialInvoiceItem[];
  totalPcs: number;
  subTotal: number;
  vatAmount: number;
  grandTotal: number;
  totalNetWeight: number;
  totalGrossWeight: number;
  amountInWords: string;
  awb: string;
  length: string;
  width: string;
  height: string;
  savedAt: string;
}

export interface StockItem {
  id: string;
  category: string;
  barcode: string;
  itemName: string;
  modelNumber: string;
  colour: string;
  size: string;
  rack: string;
  shopQty: number;
  updatedAt: string;
}

export interface TransferRecord {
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
  qty: number;
  note: string;
  status: 'Transferred' | 'Returned' | 'Cancelled';
  createdAt: string;
}
