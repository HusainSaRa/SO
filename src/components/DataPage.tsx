import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { Country, Customer, DataFilters, OrderRow } from '../types';
import {
  addCountryOption,
  addSourceOption,
  deleteOrder,
  formatMoney,
  getCountryOptions,
  getSourceOptions,
  lookupCustomerByMobile,
  saveCustomer,
  saveOrder,
  saveOrdersBatch,
} from '../services/sheetService';
import { CreatableSelect } from './CreatableSelect';
import {
  getDefaultPaymentStatus,
  isPaymentReceived,
  resolvePaymentStatus,
} from '../utils/paymentStatus';

interface DataPageProps {
  country: Country;
  orders: OrderRow[];
  loading: boolean;
  onOrdersUpdated: (next: OrderRow[]) => void;
  onCustomerSaved: (customer: Customer) => void;
  onOpenInvoice: (order: OrderRow) => void;
  triggerNewRowCount: number;
}

interface DraftRow {
  mobileNumber: string;
  orderId: string;
  customerName: string;
  customerAddress: string;
  customerCountry: string;
  customerEmailId: string;
  customerType: 'OLD' | 'NEW';
  source: string;
}

interface StagedProductItem {
  tempId: string;
  sNo: number;
  modelNumber: string;
  size: string;
  hdposSize: string;
  colour: string;
  qty: number;
  price: number;
  discount: number;
  afterDiscountPrice: number;
}

interface OrderHeaderForm {
  mobileNumber: string;
  orderId: string;
  customerName: string;
  customerAddress: string;
  customerCountry: string;
  customerEmailId: string;
  dateOfInvoice: string;
  hdposInvoiceNumber: string;
  salesExecutive: string;
  hdposSaleStatus: string;
  source: string;
  customerType: 'OLD' | 'NEW';
  shippingType: string;
  shippingCharges: number;
  paymentMode: string;
  deliveryBy: string;
}

const emptyDraft = (country: Country): DraftRow => ({
  mobileNumber: '',
  orderId: '',
  customerName: '',
  customerAddress: '',
  customerCountry: country,
  customerEmailId: '',
  customerType: 'NEW',
  source: '',
});

const emptyProductDraft = (sNo: number): StagedProductItem => ({
  tempId: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  sNo,
  modelNumber: '',
  size: '',
  hdposSize: '',
  colour: '',
  qty: 1,
  price: 0,
  discount: 0,
  afterDiscountPrice: 0,
});

export const DataPage: React.FC<DataPageProps> = ({
  country,
  orders,
  loading,
  onOrdersUpdated,
  onCustomerSaved,
  onOpenInvoice,
  triggerNewRowCount,
}) => {
  const [filters, setFilters] = useState<DataFilters>({
    mobileNumber: '',
    orderId: '',
    customerName: '',
    customerMobileNumber: '',
  });

  // Dynamic dropdown option lists (auto-updated when user types new value + Tab)
  const [countryOptions, setCountryOptions] = useState<string[]>(() => getCountryOptions());
  const [sourceOptions, setSourceOptions] = useState<string[]>(() => getSourceOptions());

  // Inline new row state
  const [isAddingRow, setIsAddingRow] = useState(false);
  const [draft, setDraft] = useState<DraftRow>(() => emptyDraft(country));
  const [lookupStatus, setLookupStatus] = useState<string>('');
  const [lookingUp, setLookingUp] = useState(false);

  const mobileInputRef = useRef<HTMLInputElement>(null);
  const orderIdInputRef = useRef<HTMLInputElement>(null);

  // Popup 1: New Customer Modal
  const [customerPopupOpen, setCustomerPopupOpen] = useState(false);
  const [custName, setCustName] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custCountry, setCustCountry] = useState<string>(country);
  const [custEmail, setCustEmail] = useState('');
  const [custType, setCustType] = useState<'OLD' | 'NEW'>('NEW');
  const [custSource, setCustSource] = useState('WhatsApp');
  const [custSaving, setCustSaving] = useState(false);
  const [custError, setCustError] = useState('');
  const custNameInputRef = useRef<HTMLInputElement>(null);

  // Popup 2: Multi-Product Order & Invoice Details Modal
  const [orderPopupOpen, setOrderPopupOpen] = useState(false);
  const [editingExistingOrder, setEditingExistingOrder] = useState<OrderRow | null>(null);
  const [orderSaving, setOrderSaving] = useState(false);
  const [orderError, setOrderError] = useState('');

  const [orderHeader, setOrderHeader] = useState<OrderHeaderForm>({
    mobileNumber: '',
    orderId: '',
    customerName: '',
    customerAddress: '',
    customerCountry: country,
    customerEmailId: '',
    dateOfInvoice: new Date().toISOString().slice(0, 10),
    hdposInvoiceNumber: '',
    salesExecutive: '',
    hdposSaleStatus: 'Invoiced',
    source: 'WhatsApp',
    customerType: 'NEW',
    shippingType: 'Standard',
    shippingCharges: 0,
    paymentMode: 'Cash',
    deliveryBy: '',
  });

  const [productDraft, setProductDraft] = useState<StagedProductItem>(() => emptyProductDraft(1));
  const [manualAfterDiscount, setManualAfterDiscount] = useState(false);
  const [stagedProducts, setStagedProducts] = useState<StagedProductItem[]>([]);
  const [editingStagedId, setEditingStagedId] = useState<string | null>(null);
  const modelNumberInputRef = useRef<HTMLInputElement>(null);

  const nextSNo = useMemo(() => {
    if (orders.length === 0) return 1;
    return Math.max(...orders.map((o) => Number(o.sNo) || 0)) + 1;
  }, [orders]);

  const handleAddCountryOption = (val: string) => {
    setCountryOptions(addCountryOption(val));
  };

  const handleAddSourceOption = (val: string) => {
    setSourceOptions(addSourceOption(val));
  };

  const startNewRow = useCallback(() => {
    setDraft(emptyDraft(country));
    setLookupStatus('Enter Mobile Number and press Tab to fetch customer or create new.');
    setIsAddingRow(true);
    setTimeout(() => {
      mobileInputRef.current?.focus();
    }, 30);
  }, [country]);

  // Trigger from Top Bar button
  useEffect(() => {
    if (triggerNewRowCount > 0) {
      startNewRow();
    }
  }, [triggerNewRowCount, startNewRow]);

  // F2 keyboard shortcut to add a new row
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        if (customerPopupOpen || orderPopupOpen) return;
        e.preventDefault();
        startNewRow();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [customerPopupOpen, orderPopupOpen, startNewRow]);

  useEffect(() => {
    setIsAddingRow(false);
    setDraft(emptyDraft(country));
    setLookupStatus('');
  }, [country]);

  const filteredOrders = useMemo(() => {
    return orders
      .filter((row) => {
        if (
          filters.mobileNumber.trim() &&
          !row.mobileNumber.toLowerCase().includes(filters.mobileNumber.trim().toLowerCase())
        ) {
          return false;
        }
        if (
          filters.orderId.trim() &&
          !row.orderId.toLowerCase().includes(filters.orderId.trim().toLowerCase())
        ) {
          return false;
        }
        if (
          filters.customerName.trim() &&
          !row.customerName.toLowerCase().includes(filters.customerName.trim().toLowerCase())
        ) {
          return false;
        }
        if (
          filters.customerMobileNumber.trim() &&
          !row.mobileNumber.toLowerCase().includes(filters.customerMobileNumber.trim().toLowerCase())
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Number(a.sNo) - Number(b.sNo));
  }, [orders, filters]);

  const handleMobileTabOrEnter = async () => {
    const mobile = draft.mobileNumber.trim();
    if (!mobile) {
      setLookupStatus('Please enter a Mobile Number first.');
      mobileInputRef.current?.focus();
      return;
    }

    setLookingUp(true);
    setLookupStatus('Checking customer directory...');
    try {
      const existing = await lookupCustomerByMobile(country, mobile);
      if (existing) {
        const normalizedType: 'OLD' | 'NEW' =
          existing.customerType?.toUpperCase() === 'OLD' ? 'OLD' : 'OLD';
        setDraft((prev) => ({
          ...prev,
          mobileNumber: existing.mobileNumber,
          customerName: existing.customerName,
          customerAddress: existing.customerAddress,
          customerCountry: existing.customerCountry || country,
          customerEmailId: existing.customerEmailId,
          customerType: normalizedType,
          source: existing.source || '',
        }));
        setLookupStatus(
          `Existing customer loaded: ${existing.customerName}. Enter Order ID and press Tab.`
        );
        setTimeout(() => {
          orderIdInputRef.current?.focus();
        }, 30);
      } else {
        setCustName('');
        setCustAddress('');
        setCustCountry(country);
        setCustEmail('');
        setCustType('NEW');
        setCustSource('WhatsApp');
        setCustError('');
        setCustomerPopupOpen(true);
        setLookupStatus('New mobile number — complete customer details.');
        setTimeout(() => {
          custNameInputRef.current?.focus();
        }, 50);
      }
    } catch (err) {
      setLookupStatus(err instanceof Error ? err.message : 'Customer lookup failed.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleMobileKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      handleMobileTabOrEnter();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleMobileTabOrEnter();
    }
  };

  const handleSaveCustomerPopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim()) {
      setCustError('Customer Name is required.');
      return;
    }

    const finalCountry = custCountry.trim() || country;
    const finalSource = custSource.trim() || 'WhatsApp';
    handleAddCountryOption(finalCountry);
    handleAddSourceOption(finalSource);

    setCustSaving(true);
    setCustError('');
    try {
      const savedCustomer = await saveCustomer(country, {
        mobileNumber: draft.mobileNumber.trim(),
        customerName: custName.trim(),
        customerAddress: custAddress.trim(),
        customerCountry: finalCountry,
        customerEmailId: custEmail.trim(),
        customerType: custType,
        source: finalSource,
        sheetCountry: country,
      });

      onCustomerSaved(savedCustomer);

      setDraft((prev) => ({
        ...prev,
        customerName: savedCustomer.customerName,
        customerAddress: savedCustomer.customerAddress,
        customerCountry: savedCustomer.customerCountry,
        customerEmailId: savedCustomer.customerEmailId,
        customerType: custType,
        source: savedCustomer.source,
      }));

      setCustomerPopupOpen(false);
      setLookupStatus(
        `Customer "${savedCustomer.customerName}" saved. Enter Order ID and press Tab.`
      );
      setTimeout(() => {
        orderIdInputRef.current?.focus();
      }, 40);
    } catch (err) {
      setCustError(err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setCustSaving(false);
    }
  };

  const openOrderDetailsPopup = () => {
    if (!draft.mobileNumber.trim()) {
      setLookupStatus('Enter Mobile Number first.');
      mobileInputRef.current?.focus();
      return;
    }
    if (!draft.orderId.trim()) {
      setLookupStatus('Enter Order ID before pressing Tab.');
      orderIdInputRef.current?.focus();
      return;
    }

    setEditingExistingOrder(null);
    setEditingStagedId(null);
    setStagedProducts([]);
    setManualAfterDiscount(false);
    setOrderError('');

    setOrderHeader({
      mobileNumber: draft.mobileNumber.trim(),
      orderId: draft.orderId.trim(),
      customerName: draft.customerName,
      customerAddress: draft.customerAddress,
      customerCountry: draft.customerCountry || country,
      customerEmailId: draft.customerEmailId,
      dateOfInvoice: new Date().toISOString().slice(0, 10),
      hdposInvoiceNumber: '',
      salesExecutive: '',
      hdposSaleStatus: 'Invoiced',
      source: draft.source || 'WhatsApp',
      customerType: draft.customerType || 'NEW',
      shippingType: 'Standard',
      shippingCharges: 0,
      paymentMode: 'Cash',
      deliveryBy: '',
    });

    setProductDraft(emptyProductDraft(nextSNo));
    setOrderPopupOpen(true);
    setTimeout(() => {
      modelNumberInputRef.current?.focus();
    }, 50);
  };

  const handleOrderIdKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      openOrderDetailsPopup();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      openOrderDetailsPopup();
    }
  };

  const updateProductPricingField = (
    field: 'qty' | 'price' | 'discount',
    rawVal: string
  ) => {
    const val = Number(rawVal) || 0;
    setProductDraft((prev) => {
      const next = { ...prev, [field]: val };
      if (!manualAfterDiscount) {
        const computed = Math.max(0, Number(next.qty) * Number(next.price) - Number(next.discount));
        next.afterDiscountPrice = Number(computed.toFixed(country === 'OMAN' ? 3 : 2));
      }
      return next;
    });
  };

  const handleAddOrUpdateProduct = () => {
    if (!productDraft.modelNumber.trim()) {
      setOrderError('Enter Model Number before clicking Add.');
      modelNumberInputRef.current?.focus();
      return;
    }

    setOrderError('');

    if (editingStagedId) {
      const updated = stagedProducts
        .map((item) => (item.tempId === editingStagedId ? { ...productDraft } : item))
        .sort((a, b) => Number(a.sNo) - Number(b.sNo));
      setStagedProducts(updated);
      setEditingStagedId(null);
      const nextSerial =
        updated.length > 0
          ? Math.max(...updated.map((u) => Number(u.sNo) || 0)) + 1
          : nextSNo;
      setProductDraft(emptyProductDraft(nextSerial));
    } else {
      const nextList = [...stagedProducts, { ...productDraft }].sort(
        (a, b) => Number(a.sNo) - Number(b.sNo)
      );
      setStagedProducts(nextList);
      const nextSerial = Math.max(...nextList.map((u) => Number(u.sNo) || 0)) + 1;
      setProductDraft(emptyProductDraft(nextSerial));
    }

    setManualAfterDiscount(false);
    setTimeout(() => {
      modelNumberInputRef.current?.focus();
    }, 30);
  };

  const handleEditStagedProduct = (item: StagedProductItem) => {
    setEditingStagedId(item.tempId);
    setManualAfterDiscount(true);
    setProductDraft({ ...item });
    setTimeout(() => {
      modelNumberInputRef.current?.focus();
    }, 30);
  };

  const handleDeleteStagedProduct = (tempId: string) => {
    const remaining = stagedProducts
      .filter((p) => p.tempId !== tempId)
      .map((p, idx) => ({ ...p, sNo: nextSNo + idx }));
    setStagedProducts(remaining);
    if (editingStagedId === tempId) {
      setEditingStagedId(null);
      setManualAfterDiscount(false);
      setProductDraft(emptyProductDraft(nextSNo + remaining.length));
    } else {
      setProductDraft((prev) => ({
        ...prev,
        sNo: nextSNo + remaining.length,
      }));
    }
  };

  const handleEditExistingOrder = (row: OrderRow) => {
    setEditingExistingOrder(row);
    setEditingStagedId(null);
    setStagedProducts([]);
    setManualAfterDiscount(true);
    setOrderError('');

    setOrderHeader({
      mobileNumber: row.mobileNumber,
      orderId: row.orderId,
      customerName: row.customerName,
      customerAddress: row.customerAddress,
      customerCountry: row.customerCountry || country,
      customerEmailId: row.customerEmailId,
      dateOfInvoice: row.dateOfInvoice,
      hdposInvoiceNumber: row.hdposInvoiceNumber,
      salesExecutive: row.salesExecutive,
      hdposSaleStatus: row.hdposSaleStatus,
      source: row.source,
      customerType: row.customerType?.toUpperCase() === 'OLD' ? 'OLD' : 'NEW',
      shippingType: row.shippingType,
      shippingCharges: row.shippingCharges,
      paymentMode: row.paymentMode,
      deliveryBy: row.deliveryBy,
    });

    setProductDraft({
      tempId: row.id,
      sNo: row.sNo,
      modelNumber: row.modelNumber,
      size: row.size,
      hdposSize: row.hdposSize,
      colour: row.colour,
      qty: row.qty,
      price: row.price,
      discount: row.discount,
      afterDiscountPrice: row.afterDiscountPrice,
    });

    setOrderPopupOpen(true);
  };

  const handleSubmitOrderPopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderHeader.orderId.trim() || !orderHeader.mobileNumber.trim()) {
      setOrderError('Mobile Number and Order ID are required.');
      return;
    }

    if (orderHeader.customerCountry.trim()) {
      handleAddCountryOption(orderHeader.customerCountry.trim());
    }
    if (orderHeader.source.trim()) {
      handleAddSourceOption(orderHeader.source.trim());
    }

    setOrderSaving(true);
    setOrderError('');

    try {
      if (editingExistingOrder) {
        const modeChanged =
          (editingExistingOrder.paymentMode || '').trim().toLowerCase() !==
          orderHeader.paymentMode.trim().toLowerCase();
        const nextPaymentStatus = modeChanged
          ? getDefaultPaymentStatus(orderHeader.paymentMode)
          : resolvePaymentStatus(editingExistingOrder.paymentStatus, orderHeader.paymentMode);

        const updatedRow: OrderRow = {
          id: editingExistingOrder.id,
          sheetCountry: country,
          mobileNumber: orderHeader.mobileNumber.trim(),
          orderId: orderHeader.orderId.trim(),
          sNo: Number(productDraft.sNo) || editingExistingOrder.sNo,
          modelNumber: productDraft.modelNumber.trim(),
          size: productDraft.size.trim(),
          hdposSize: productDraft.hdposSize.trim(),
          colour: productDraft.colour.trim(),
          qty: Number(productDraft.qty) || 0,
          price: Number(productDraft.price) || 0,
          discount: Number(productDraft.discount) || 0,
          afterDiscountPrice: Number(productDraft.afterDiscountPrice) || 0,
          customerName: orderHeader.customerName.trim(),
          customerAddress: orderHeader.customerAddress.trim(),
          customerCountry: orderHeader.customerCountry.trim() || country,
          customerEmailId: orderHeader.customerEmailId.trim(),
          dateOfInvoice: orderHeader.dateOfInvoice,
          hdposInvoiceNumber: orderHeader.hdposInvoiceNumber.trim(),
          salesExecutive: orderHeader.salesExecutive.trim(),
          hdposSaleStatus: orderHeader.hdposSaleStatus,
          source: orderHeader.source.trim(),
          customerType: orderHeader.customerType,
          shippingType: orderHeader.shippingType,
          shippingCharges: Number(orderHeader.shippingCharges) || 0,
          paymentMode: orderHeader.paymentMode,
          deliveryBy: orderHeader.deliveryBy.trim(),
          paymentStatus: nextPaymentStatus,
        };
        const updatedOrders = await saveOrder(country, updatedRow);
        onOrdersUpdated(updatedOrders);
        setOrderPopupOpen(false);
        return;
      }

      // Multi-product submit
      let itemsToSave: StagedProductItem[] = [...stagedProducts];

      if (editingStagedId && productDraft.modelNumber.trim()) {
        itemsToSave = itemsToSave.map((item) =>
          item.tempId === editingStagedId ? { ...productDraft } : item
        );
      } else if (!editingStagedId && productDraft.modelNumber.trim()) {
        itemsToSave.push({ ...productDraft });
      }

      if (itemsToSave.length === 0) {
        setOrderError('Add at least one product before submitting.');
        setOrderSaving(false);
        modelNumberInputRef.current?.focus();
        return;
      }

      const sortedItems = itemsToSave.sort((a, b) => Number(a.sNo) - Number(b.sNo));
      const baseTimestamp = Date.now();

      const rowsPayload: OrderRow[] = sortedItems.map((item, idx) => ({
        id: `${country}_${baseTimestamp}_${idx}`,
        sheetCountry: country,
        mobileNumber: orderHeader.mobileNumber.trim(),
        orderId: orderHeader.orderId.trim(),
        sNo: Number(item.sNo) || nextSNo + idx,
        modelNumber: item.modelNumber.trim(),
        size: item.size.trim(),
        hdposSize: item.hdposSize.trim(),
        colour: item.colour.trim(),
        qty: Number(item.qty) || 0,
        price: Number(item.price) || 0,
        discount: Number(item.discount) || 0,
        afterDiscountPrice: Number(item.afterDiscountPrice) || 0,
        customerName: orderHeader.customerName.trim(),
        customerAddress: orderHeader.customerAddress.trim(),
        customerCountry: orderHeader.customerCountry.trim() || country,
        customerEmailId: orderHeader.customerEmailId.trim(),
        dateOfInvoice: orderHeader.dateOfInvoice,
        hdposInvoiceNumber: orderHeader.hdposInvoiceNumber.trim(),
        salesExecutive: orderHeader.salesExecutive.trim(),
        hdposSaleStatus: orderHeader.hdposSaleStatus,
        source: orderHeader.source.trim(),
        customerType: orderHeader.customerType,
        shippingType: orderHeader.shippingType,
        shippingCharges: idx === 0 ? Number(orderHeader.shippingCharges) || 0 : 0,
        paymentMode: orderHeader.paymentMode,
        deliveryBy: orderHeader.deliveryBy.trim(),
        paymentStatus: getDefaultPaymentStatus(orderHeader.paymentMode),
      }));

      const updatedOrders = await saveOrdersBatch(country, rowsPayload);
      onOrdersUpdated(updatedOrders);
      setOrderPopupOpen(false);
      setIsAddingRow(false);
      setDraft(emptyDraft(country));
      setLookupStatus('');
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Failed to save order.');
    } finally {
      setOrderSaving(false);
    }
  };

  const handleDeleteOrder = async (row: OrderRow) => {
    const updated = await deleteOrder(country, row);
    onOrdersUpdated(updated);
  };

  const hasActiveFilters =
    filters.mobileNumber ||
    filters.orderId ||
    filters.customerName ||
    filters.customerMobileNumber;

  const stagedItemsTotal = useMemo(() => {
    const stagedSum = stagedProducts.reduce(
      (sum, item) => sum + (Number(item.afterDiscountPrice) || 0),
      0
    );
    const pendingSum =
      !editingStagedId && productDraft.modelNumber.trim()
        ? Number(productDraft.afterDiscountPrice) || 0
        : 0;
    return stagedSum + pendingSum;
  }, [stagedProducts, productDraft, editingStagedId]);

  return (
    <div className="space-y-4">
      {/* Top 4 Filter Fields */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="filter-mobile" className="mb-1 block text-xs font-medium text-slate-600">
                MOBILE NUMBER
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="filter-mobile"
                  type="text"
                  value={filters.mobileNumber}
                  onChange={(e) => setFilters((f) => ({ ...f, mobileNumber: e.target.value }))}
                  placeholder="Filter mobile..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="filter-orderid" className="mb-1 block text-xs font-medium text-slate-600">
                ORDER ID
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="filter-orderid"
                  type="text"
                  value={filters.orderId}
                  onChange={(e) => setFilters((f) => ({ ...f, orderId: e.target.value }))}
                  placeholder="Filter order ID..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="filter-custname" className="mb-1 block text-xs font-medium text-slate-600">
                CUSTOMER NAME
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="filter-custname"
                  type="text"
                  value={filters.customerName}
                  onChange={(e) => setFilters((f) => ({ ...f, customerName: e.target.value }))}
                  placeholder="Filter customer name..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="filter-custmobile" className="mb-1 block text-xs font-medium text-slate-600">
                CUSTOMER MOBILE NUMBER
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="filter-custmobile"
                  type="text"
                  value={filters.customerMobileNumber}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, customerMobileNumber: e.target.value }))
                  }
                  placeholder="Filter customer mobile..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() =>
                  setFilters({
                    mobileNumber: '',
                    orderId: '',
                    customerName: '',
                    customerMobileNumber: '',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={startNewRow}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add New Row (F2)
            </button>
          </div>
        </div>

        {isAddingRow && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 text-xs">
            <p className="font-medium text-blue-800">
              {lookingUp ? 'Looking up mobile number...' : lookupStatus}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleMobileTabOrEnter}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
              >
                Check Mobile
              </button>
              <button
                type="button"
                onClick={openOrderDetailsPopup}
                className="rounded bg-slate-900 px-2.5 py-1 font-medium text-white hover:bg-slate-800"
              >
                Open Order Details Popup
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAddingRow(false);
                  setLookupStatus('');
                }}
                className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                Cancel Row
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Main 25-Column Sheet Table (with Action column right beside Mobile Number) */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div className="text-xs text-slate-500">
            <span className="font-semibold text-slate-900">{country} Sheet Data</span>
            <span className="mx-2">&middot;</span>
            <span className="tabular-nums">{filteredOrders.length} rows shown</span>
          </div>
          <span className="text-xs text-slate-500">
            Shortcuts: F2 New Row &middot; Mobile + Tab &rarr; Order ID + Tab
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-max min-w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-800 text-xs font-bold text-white">
                <th className="sticky left-0 z-10 bg-slate-800 px-3 py-3 border-r border-slate-700 whitespace-nowrap w-[96px]">
                  ACTION
                </th>
                <th className="sticky left-[96px] z-10 bg-slate-800 px-3 py-3 border-r border-slate-700 whitespace-nowrap w-[142px]">
                  MOBILE NUMBER
                </th>
                <th className="sticky left-[238px] z-10 bg-slate-800 px-3 py-3 border-r border-slate-700 whitespace-nowrap w-[140px]">
                  ORDER ID
                </th>
                <th className="px-3 py-3 whitespace-nowrap">S.NO</th>
                <th className="px-3 py-3 whitespace-nowrap">MODEL NUMBER</th>
                <th className="px-3 py-3 whitespace-nowrap">SIZE</th>
                <th className="px-3 py-3 whitespace-nowrap">HDPOS SIZE</th>
                <th className="px-3 py-3 whitespace-nowrap">COLOUR</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">QTY</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">PRICE</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">DISCOUNT</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">AFTER DISCOUNT PRICE</th>
                <th className="px-3 py-3 whitespace-nowrap">CUSTOMER NAME</th>
                <th className="px-3 py-3 whitespace-nowrap">CUSTOMER ADDRESS</th>
                <th className="px-3 py-3 whitespace-nowrap">CUSTOMER COUNTRY</th>
                <th className="px-3 py-3 whitespace-nowrap">CUSTOMER EMAIL ID</th>
                <th className="px-3 py-3 whitespace-nowrap">DATE OF INVOICE</th>
                <th className="px-3 py-3 whitespace-nowrap">HDPOS INVOICE NUMBER</th>
                <th className="px-3 py-3 whitespace-nowrap">SALES EXECUTIVE</th>
                <th className="px-3 py-3 whitespace-nowrap">HDPOS SALE STATUS</th>
                <th className="px-3 py-3 whitespace-nowrap">SOURCE</th>
                <th className="px-3 py-3 whitespace-nowrap">CUSTOMER TYPE</th>
                <th className="px-3 py-3 whitespace-nowrap">SHIPPING TYPE</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">SHIPPING CHARGES</th>
                <th className="px-3 py-3 whitespace-nowrap">PAYMENT MODE</th>
                <th className="px-3 py-3 whitespace-nowrap">DELIVERY BY</th>
                <th className="px-3 py-3 whitespace-nowrap">PAYMENT STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isAddingRow && (
                <tr className="bg-blue-50/70">
                  <td className="sticky left-0 z-10 bg-blue-50 px-2 py-2 border-r border-slate-200 w-[96px]">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={openOrderDetailsPopup}
                        className="rounded bg-blue-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-800"
                        title="Continue to Order Details"
                      >
                        Go
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingRow(false);
                          setLookupStatus('');
                        }}
                        className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        title="Delete Draft Row"
                        aria-label="Delete Draft Row"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="sticky left-[96px] z-10 bg-blue-50 px-2 py-2 border-r border-slate-200 w-[142px]">
                    <input
                      ref={mobileInputRef}
                      type="text"
                      value={draft.mobileNumber}
                      onChange={(e) => setDraft((d) => ({ ...d, mobileNumber: e.target.value }))}
                      onKeyDown={handleMobileKeyDown}
                      placeholder="Mobile + Tab"
                      className="w-32 rounded border border-blue-500 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </td>
                  <td className="sticky left-[238px] z-10 bg-blue-50 px-2 py-2 border-r border-slate-200 w-[140px]">
                    <input
                      ref={orderIdInputRef}
                      type="text"
                      value={draft.orderId}
                      onChange={(e) => setDraft((d) => ({ ...d, orderId: e.target.value }))}
                      onKeyDown={handleOrderIdKeyDown}
                      placeholder="Order ID + Tab"
                      className="w-32 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </td>
                  <td className="px-3 py-2 font-mono text-slate-500 tabular-nums">{nextSNo}</td>
                  <td className="px-3 py-2 text-slate-400" colSpan={8}>
                    Fill Order ID and press Tab to add one or more products
                  </td>
                  <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                    {draft.customerName || '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-700 whitespace-nowrap max-w-[200px] truncate">
                    {draft.customerAddress || '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                    {draft.customerCountry || country}
                  </td>
                  <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                    {draft.customerEmailId || '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-400" colSpan={4}>
                    Auto-completed on submit
                  </td>
                  <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{draft.source || '—'}</td>
                  <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{draft.customerType || '—'}</td>
                  <td className="px-3 py-2 text-slate-400" colSpan={5}>—</td>
                </tr>
              )}

              {loading ? (
                <tr>
                  <td colSpan={27} className="px-4 py-10 text-center text-sm text-slate-500">
                    Loading {country} orders from sheet...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={27} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      {hasActiveFilters
                        ? `No ${country} rows match your filters.`
                        : `No orders recorded in ${country} sheet yet.`}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Press F2 or click Add New Row, enter a mobile number, and press Tab to start.
                    </p>
                    {!isAddingRow && (
                      <button
                        type="button"
                        onClick={startNewRow}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                      >
                        <Plus className="h-4 w-4" />
                        Add First {country} Row (F2)
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((row) => (
                  <tr key={row.id} className="h-10 hover:bg-slate-50">
                    <td className="sticky left-0 z-10 bg-white px-2.5 py-2 border-r border-slate-200 whitespace-nowrap w-[96px]">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(row)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                          title="Open Invoice"
                          aria-label="Open Invoice"
                        >
                          <FileText className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditExistingOrder(row)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="Edit Row"
                          aria-label="Edit Row"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(row)}
                          className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                          title="Delete Row"
                          aria-label="Delete Row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="sticky left-[96px] z-10 bg-white px-3 py-2 border-r border-slate-200 text-[13px] font-semibold text-slate-900 tabular-nums whitespace-nowrap w-[142px]">
                      {row.mobileNumber}
                    </td>
                    <td className="sticky left-[238px] z-10 bg-white px-3 py-2 border-r border-slate-200 text-[13px] font-bold text-blue-700 tabular-nums whitespace-nowrap w-[140px]">
                      {row.orderId}
                    </td>
                    <td className="px-3 py-2 text-[13px] font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                      {row.sNo}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                      {row.modelNumber || '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{row.size || '—'}</td>
                    <td className="px-3 py-2 text-slate-700 tabular-nums whitespace-nowrap">
                      {row.hdposSize || '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{row.colour || '—'}</td>
                    <td className="px-3 py-2 text-right text-[13px] font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {row.qty}
                    </td>
                    <td className="px-3 py-2 text-right text-[13px] font-medium text-slate-800 tabular-nums whitespace-nowrap">
                      {formatMoney(row.price, country)}
                    </td>
                    <td className="px-3 py-2 text-right text-[13px] text-slate-600 tabular-nums whitespace-nowrap">
                      {formatMoney(row.discount, country)}
                    </td>
                    <td className="px-3 py-2 text-right text-[13px] font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatMoney(row.afterDiscountPrice, country)}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                      {row.customerName || '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap max-w-[220px] truncate" title={row.customerAddress}>
                      {row.customerAddress || '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                      {row.customerCountry || country}
                    </td>
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                      {row.customerEmailId || '—'}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {row.dateOfInvoice || '—'}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-800 whitespace-nowrap">
                      {row.hdposInvoiceNumber || '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                      {row.salesExecutive || '—'}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          row.hdposSaleStatus === 'Delivered' || row.hdposSaleStatus === 'Invoiced'
                            ? 'text-emerald-700'
                            : row.hdposSaleStatus === 'Cancelled' || row.hdposSaleStatus === 'Returned'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {row.hdposSaleStatus || 'Pending'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{row.source || '—'}</td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                      {row.customerType || '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                      {row.shippingType || '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {formatMoney(row.shippingCharges, country)}
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                      {row.paymentMode || '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                      {row.deliveryBy || '—'}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {isPaymentReceived(row.paymentStatus, row.paymentMode) ? (
                        <span className="inline-flex items-center rounded bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                          Rcvd
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                          Pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* POPUP 1: New Customer Details */}
      {customerPopupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <UserPlus className="h-5 w-5 text-blue-700" />
                <div>
                  <h3 className="text-base font-semibold text-slate-900">New Customer Details</h3>
                  <p className="text-xs text-slate-500 font-mono">
                    MOBILE NUMBER: {draft.mobileNumber}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomerPopupOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomerPopup} noValidate>
              <div className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    CUSTOMER NAME *
                  </label>
                  <input
                    ref={custNameInputRef}
                    type="text"
                    required
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    placeholder="Enter customer full name"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    CUSTOMER ADDRESS
                  </label>
                  <textarea
                    rows={2}
                    value={custAddress}
                    onChange={(e) => setCustAddress(e.target.value)}
                    placeholder="Building, street, area, city"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    CUSTOMER COUNTRY
                  </label>
                  <CreatableSelect
                    value={custCountry}
                    options={countryOptions}
                    onChange={setCustCountry}
                    onAddOption={handleAddCountryOption}
                    placeholder="Type country + Tab..."
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    CUSTOMER EMAIL ID
                  </label>
                  <input
                    type="text"
                    value={custEmail}
                    onChange={(e) => setCustEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    CUSTOMER TYPE
                  </label>
                  <select
                    value={custType}
                    onChange={(e) => setCustType(e.target.value as 'OLD' | 'NEW')}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="NEW">NEW</option>
                    <option value="OLD">OLD</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    SOURCE
                  </label>
                  <CreatableSelect
                    value={custSource}
                    options={sourceOptions}
                    onChange={setCustSource}
                    onAddOption={handleAddSourceOption}
                    placeholder="Type source + Tab..."
                  />
                </div>

                {custError && (
                  <p className="sm:col-span-2 text-xs font-medium text-red-700">{custError}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setCustomerPopupOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={custSaving}
                  className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {custSaving ? 'Saving...' : 'OK & Go to Order ID'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POPUP 2: Complete Order & Invoice Details (Invoice/HDPOS/Logistics TOP -> Product & Pricing BELOW -> Staged Table) */}
      {orderPopupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[94vh] w-full max-w-5xl flex-col rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editingExistingOrder ? 'Edit Order Row' : 'Complete Order & Invoice Details'}
                </h3>
                <p className="text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-800">{orderHeader.mobileNumber}</span>
                  <span className="mx-2">&middot;</span>
                  <span className="font-mono font-semibold text-blue-700">Order {orderHeader.orderId}</span>
                  {orderHeader.customerName && (
                    <>
                      <span className="mx-2">&middot;</span>
                      <span>{orderHeader.customerName}</span>
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrderPopupOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitOrderPopup} noValidate className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                {/* 1. TOP SECTION: Invoice, HDPOS & Logistics Details + Customer Snapshot */}
                <div>
                  <h4 className="mb-3 text-xs font-semibold text-slate-900 border-b border-slate-100 pb-1.5">
                    Invoice, HDPOS &amp; Logistics Details
                  </h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        DATE OF INVOICE
                      </label>
                      <input
                        type="date"
                        value={orderHeader.dateOfInvoice}
                        onChange={(e) =>
                          setOrderHeader((p) => ({ ...p, dateOfInvoice: e.target.value }))
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        HDPOS INVOICE NUMBER
                      </label>
                      <input
                        type="text"
                        value={orderHeader.hdposInvoiceNumber}
                        onChange={(e) =>
                          setOrderHeader((p) => ({ ...p, hdposInvoiceNumber: e.target.value }))
                        }
                        placeholder="e.g. INV-2026-001"
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        SALES EXECUTIVE
                      </label>
                      <input
                        type="text"
                        value={orderHeader.salesExecutive}
                        onChange={(e) =>
                          setOrderHeader((p) => ({ ...p, salesExecutive: e.target.value }))
                        }
                        placeholder="Executive name"
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        HDPOS SALE STATUS
                      </label>
                      <select
                        value={orderHeader.hdposSaleStatus}
                        onChange={(e) =>
                          setOrderHeader((p) => ({ ...p, hdposSaleStatus: e.target.value }))
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Invoiced">Invoiced</option>
                        <option value="Dispatched">Dispatched</option>
                        <option value="Delivered">Delivered</option>
                        <option value="Cancelled">Cancelled</option>
                        <option value="Returned">Returned</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">SOURCE</label>
                      <CreatableSelect
                        value={orderHeader.source}
                        options={sourceOptions}
                        onChange={(val) => setOrderHeader((p) => ({ ...p, source: val }))}
                        onAddOption={handleAddSourceOption}
                        placeholder="Type source + Tab..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        CUSTOMER TYPE
                      </label>
                      <select
                        value={orderHeader.customerType}
                        onChange={(e) =>
                          setOrderHeader((p) => ({
                            ...p,
                            customerType: e.target.value as 'OLD' | 'NEW',
                          }))
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      >
                        <option value="NEW">NEW</option>
                        <option value="OLD">OLD</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        SHIPPING TYPE
                      </label>
                      <select
                        value={orderHeader.shippingType}
                        onChange={(e) =>
                          setOrderHeader((p) => ({ ...p, shippingType: e.target.value }))
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      >
                        <option value="Standard">Standard</option>
                        <option value="Express">Express</option>
                        <option value="Same Day">Same Day</option>
                        <option value="Store Pickup">Store Pickup</option>
                        <option value="Courier">Courier</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        SHIPPING CHARGES
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={orderHeader.shippingCharges}
                        onChange={(e) =>
                          setOrderHeader((p) => ({
                            ...p,
                            shippingCharges: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        PAYMENT MODE
                      </label>
                      <select
                        value={orderHeader.paymentMode}
                        onChange={(e) =>
                          setOrderHeader((p) => ({ ...p, paymentMode: e.target.value }))
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      >
                        <option value="Cash">Cash</option>
                        <option value="COD">COD</option>
                        <option value="Card">Card</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Payment Link">Payment Link</option>
                        <option value="Tabby">Tabby</option>
                      </select>
                      <p className="mt-1 text-[11px] font-semibold">
                        {getDefaultPaymentStatus(orderHeader.paymentMode) === 'Pending' ? (
                          <span className="text-red-700">Payment Status: Pending (COD)</span>
                        ) : (
                          <span className="text-emerald-700">Payment Status: Rcvd</span>
                        )}
                      </p>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        DELIVERY BY
                      </label>
                      <input
                        type="text"
                        value={orderHeader.deliveryBy}
                        onChange={(e) =>
                          setOrderHeader((p) => ({ ...p, deliveryBy: e.target.value }))
                        }
                        placeholder="Courier / Driver name"
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        CUSTOMER NAME
                      </label>
                      <input
                        type="text"
                        value={orderHeader.customerName}
                        onChange={(e) =>
                          setOrderHeader((p) => ({ ...p, customerName: e.target.value }))
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        CUSTOMER COUNTRY
                      </label>
                      <CreatableSelect
                        value={orderHeader.customerCountry}
                        options={countryOptions}
                        onChange={(val) =>
                          setOrderHeader((p) => ({ ...p, customerCountry: val }))
                        }
                        onAddOption={handleAddCountryOption}
                        placeholder="Type country + Tab..."
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        CUSTOMER ADDRESS
                      </label>
                      <input
                        type="text"
                        value={orderHeader.customerAddress}
                        onChange={(e) =>
                          setOrderHeader((p) => ({ ...p, customerAddress: e.target.value }))
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        CUSTOMER EMAIL ID
                      </label>
                      <input
                        type="text"
                        value={orderHeader.customerEmailId}
                        onChange={(e) =>
                          setOrderHeader((p) => ({ ...p, customerEmailId: e.target.value }))
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. BOTTOM SECTION: Product & Pricing Details (Multi-product entry) */}
                <div>
                  <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <h4 className="text-xs font-semibold text-slate-900">
                      Product &amp; Pricing Details
                    </h4>
                    {!editingExistingOrder && (
                      <span className="text-xs text-slate-500">
                        Fill product and click Add Product to queue multiple items
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">S.NO</label>
                      <input
                        type="number"
                        min={1}
                        value={productDraft.sNo}
                        onChange={(e) =>
                          setProductDraft((p) => ({ ...p, sNo: Number(e.target.value) || 1 }))
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        MODEL NUMBER *
                      </label>
                      <input
                        ref={modelNumberInputRef}
                        type="text"
                        value={productDraft.modelNumber}
                        onChange={(e) =>
                          setProductDraft((p) => ({ ...p, modelNumber: e.target.value }))
                        }
                        placeholder="e.g. MDL-402"
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">SIZE</label>
                      <input
                        type="text"
                        value={productDraft.size}
                        onChange={(e) => setProductDraft((p) => ({ ...p, size: e.target.value }))}
                        placeholder="e.g. M / 42"
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        HDPOS SIZE
                      </label>
                      <input
                        type="text"
                        value={productDraft.hdposSize}
                        onChange={(e) =>
                          setProductDraft((p) => ({ ...p, hdposSize: e.target.value }))
                        }
                        placeholder="e.g. 42-REG"
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">COLOUR</label>
                      <input
                        type="text"
                        value={productDraft.colour}
                        onChange={(e) =>
                          setProductDraft((p) => ({ ...p, colour: e.target.value }))
                        }
                        placeholder="e.g. Black"
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">QTY</label>
                      <input
                        type="number"
                        min={1}
                        step="1"
                        value={productDraft.qty}
                        onChange={(e) => updateProductPricingField('qty', e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">PRICE</label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={productDraft.price}
                        onChange={(e) => updateProductPricingField('price', e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        DISCOUNT
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={productDraft.discount}
                        onChange={(e) => updateProductPricingField('discount', e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        AFTER DISCOUNT PRICE
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={productDraft.afterDiscountPrice}
                        onChange={(e) => {
                          setManualAfterDiscount(true);
                          setProductDraft((p) => ({
                            ...p,
                            afterDiscountPrice: Number(e.target.value) || 0,
                          }));
                        }}
                        className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    {!editingExistingOrder && (
                      <div className="flex items-end gap-2">
                        <button
                          type="button"
                          onClick={handleAddOrUpdateProduct}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {editingStagedId ? 'Update Item' : 'Add Product'}
                        </button>
                        {editingStagedId && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStagedId(null);
                              setManualAfterDiscount(false);
                              setProductDraft(emptyProductDraft(nextSNo + stagedProducts.length));
                            }}
                            className="rounded-md border border-slate-300 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. STAGED PRODUCTS LIVE PREVIEW TABLE */}
                {!editingExistingOrder && (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-slate-900">
                        Added Products for Order {orderHeader.orderId} ({stagedProducts.length})
                      </h4>
                      <span className="text-xs text-slate-500">
                        Edit or delete any item before Submit
                      </span>
                    </div>
                    <div className="overflow-x-auto rounded-md border border-slate-200">
                      <table className="w-full border-collapse text-left text-[13px]">
                        <thead>
                          <tr className="border-b border-slate-700 bg-slate-800 text-xs font-bold text-white">
                            <th className="px-3 py-2.5 whitespace-nowrap">S.NO</th>
                            <th className="px-3 py-2.5 whitespace-nowrap">MODEL NUMBER</th>
                            <th className="px-3 py-2.5 whitespace-nowrap">SIZE</th>
                            <th className="px-3 py-2.5 whitespace-nowrap">HDPOS SIZE</th>
                            <th className="px-3 py-2.5 whitespace-nowrap">COLOUR</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">QTY</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">PRICE</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">DISCOUNT</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">
                              AFTER DISCOUNT PRICE
                            </th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">ACTION</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {stagedProducts.length === 0 ? (
                            <tr>
                              <td
                                colSpan={10}
                                className="px-3 py-4 text-center text-slate-400"
                              >
                                No products queued yet. Fill product fields above and click Add Product (or Submit directly for a single item).
                              </td>
                            </tr>
                          ) : (
                            stagedProducts.map((item) => (
                              <tr
                                key={item.tempId}
                                className={
                                  editingStagedId === item.tempId
                                    ? 'bg-blue-50/70'
                                    : 'hover:bg-slate-50'
                                }
                              >
                                <td className="px-3 py-2 font-mono text-slate-700 tabular-nums">
                                  {item.sNo}
                                </td>
                                <td className="px-3 py-2 font-medium text-slate-900">
                                  {item.modelNumber}
                                </td>
                                <td className="px-3 py-2 text-slate-700">{item.size || '—'}</td>
                                <td className="px-3 py-2 font-mono text-slate-700">
                                  {item.hdposSize || '—'}
                                </td>
                                <td className="px-3 py-2 text-slate-700">{item.colour || '—'}</td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums">
                                  {item.qty}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums">
                                  {formatMoney(item.price, country)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums">
                                  {formatMoney(item.discount, country)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                  {formatMoney(item.afterDiscountPrice, country)}
                                </td>
                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleEditStagedProduct(item)}
                                      className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                      title="Edit item"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteStagedProduct(item.tempId)}
                                      className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                                      title="Delete item"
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
                )}

              </div>

              {orderError && (
                <div className="border-t border-red-200 bg-red-50 px-6 py-2.5 text-xs font-medium text-red-700">
                  {orderError}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
                <div className="text-xs text-slate-600">
                  Order Grand Total (incl. shipping):{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {formatMoney(
                      (editingExistingOrder
                        ? Number(productDraft.afterDiscountPrice) || 0
                        : stagedItemsTotal) + (Number(orderHeader.shippingCharges) || 0),
                      country
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderPopupOpen(false)}
                    className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={orderSaving}
                    className="rounded-md bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    {orderSaving ? 'Submitting...' : 'Submit'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
