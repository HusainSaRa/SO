import React from 'react';
import { OrderRow } from '../types';
import { OmanInvoiceEdits } from '../services/sheetService';

export interface OmanInvoiceData {
  orderId: string;
  invoiceNumber: string;
  dateOfInvoice: string;
  customerName: string;
  mobileNumber: string;
  customerAddress: string;
  deliveryBy: string;
  paymentMode: string;
  items: OrderRow[];
  totalQty: number;
  grossBeforeDiscount: number;
  discountTotal: number;
  netItemsTotal: number;
  shippingCharges: number;
  grandTotal: number;
}

interface OmanInvoiceTemplateProps {
  invoice: OmanInvoiceData;
  logoUrl: string;
  edits: OmanInvoiceEdits;
  onChangeEdits: (next: OmanInvoiceEdits) => void;
}

function formatOmanDate(raw: string): string {
  if (!raw) return '—';
  const parsed = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatOmr(val: number): string {
  return Number(val || 0).toFixed(3);
}

export const OmanInvoiceTemplate: React.FC<OmanInvoiceTemplateProps> = ({
  invoice,
  logoUrl,
  edits,
  onChangeEdits,
}) => {
  const minRows = 12;
  const fillerCount = Math.max(0, minRows - invoice.items.length);

  const subTotalBeforeDiscount =
    invoice.grossBeforeDiscount > 0 ? invoice.grossBeforeDiscount : invoice.netItemsTotal;
  const discountAmount = Number(invoice.discountTotal) || 0;
  const computedGrandTotal = Math.max(
    0,
    subTotalBeforeDiscount + (Number(invoice.shippingCharges) || 0) - discountAmount
  );

  const handleNearAddressChange = (value: string) => {
    onChangeEdits({
      ...edits,
      nearAddress: value,
    });
  };

  const handleShopCodeChange = (rowId: string, value: string) => {
    onChangeEdits({
      ...edits,
      shopCodes: {
        ...edits.shopCodes,
        [rowId]: value,
      },
    });
  };

  const handleAlterationChange = (rowId: string, value: string) => {
    onChangeEdits({
      ...edits,
      alterationDetails: {
        ...edits.alterationDetails,
        [rowId]: value,
      },
    });
  };

  return (
    <article className="invoice-print-sheet min-w-[940px] print:min-w-0 print:w-full border border-[#2c5270] bg-white text-[#0a0a0a] shadow-sm">
      {/* Top Banner: NAQIYA FASHION TRADING LLC + Sara Logo */}
      <div className="flex items-stretch border-b border-[#2c5270]">
        <div
          className="flex-1 flex items-center justify-center px-6 py-2.5"
          style={{
            background: 'linear-gradient(180deg, #eed899 0%, #cbbd94 52%, #7d7f7e 100%)',
          }}
        >
          <h2 className="text-[28px] font-extrabold tracking-wide text-[#0a0a0a] font-serif leading-tight">
            NAQIYA FASHION TRADING LLC
          </h2>
        </div>
        <div className="w-[120px] shrink-0 border-l border-[#2c5270] bg-white flex flex-col items-center justify-center p-1.5">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt="Sara Logo"
              className="h-12 w-20 object-contain"
            />
          ) : (
            <div className="flex flex-col items-center justify-center">
              <svg viewBox="0 0 64 46" className="h-8 w-10" aria-label="Sara Logo">
                <defs>
                  <linearGradient id="omanSaraGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#16a34a" />
                    <stop offset="55%" stopColor="#0284c7" />
                    <stop offset="100%" stopColor="#1e3a8a" />
                  </linearGradient>
                </defs>
                <path
                  d="M42 8c-8-4-22-2-22 7 0 10 24 7 24 18 0 9-14 12-26 8"
                  fill="none"
                  stroke="url(#omanSaraGrad)"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
                <circle cx="42" cy="9" r="2.8" fill="#16a34a" />
              </svg>
              <span className="text-[13px] font-semibold italic leading-none text-[#0284c7]">
                sara
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Customer Details & Order Metadata Grid */}
      <div className="flex items-stretch border-b border-[#0a0a0a]">
        {/* Left Customer & Delivery Grid */}
        <table className="flex-1 border-collapse text-[13px]">
          <tbody>
            <tr className="border-b border-dashed border-[#4c7185]">
              <td className="w-[160px] border-r border-dashed border-[#4c7185] px-2 py-1 text-center font-extrabold text-[#0a0a0a]">
                CUSTOMER-NAME
              </td>
              <td className="px-3 py-1 text-[15px] font-extrabold text-[#0b274d]">
                {invoice.customerName || '—'}
              </td>
            </tr>
            <tr className="border-b border-dashed border-[#4c7185]">
              <td className="border-r border-dashed border-[#4c7185] px-2 py-1 text-center font-extrabold text-[#0a0a0a]">
                MOBILE NO
              </td>
              <td className="px-3 py-1 text-[14px] font-bold text-[#0b274d] tabular-nums">
                {invoice.mobileNumber || '—'}
              </td>
            </tr>
            <tr className="border-b border-dashed border-[#4c7185]">
              <td className="border-r border-dashed border-[#4c7185] px-2 py-1 text-center font-extrabold text-[#0a0a0a]">
                ADDRESS
              </td>
              <td className="px-3 py-1 text-[13.5px] font-bold text-[#0b274d]">
                {invoice.customerAddress || '—'}
              </td>
            </tr>
            <tr className="border-b border-dashed border-[#4c7185]">
              <td className="border-r border-dashed border-[#4c7185] px-2 py-1 text-center font-extrabold text-[#0a0a0a]">
                NEAR ADDRESS
              </td>
              <td className="p-0">
                <input
                  type="text"
                  value={edits.nearAddress}
                  onChange={(e) => handleNearAddressChange(e.target.value)}
                  placeholder="Enter near address (optional)..."
                  aria-label="Near Address"
                  className="w-full bg-transparent px-3 py-1 text-[13.5px] font-bold text-[#0b274d] placeholder:font-normal placeholder:text-slate-400 focus:bg-amber-50/70 focus:outline-none print:placeholder-transparent"
                />
              </td>
            </tr>
            <tr className="border-b border-dashed border-[#4c7185]">
              <td className="border-r border-dashed border-[#4c7185] px-2 py-1 text-center font-extrabold text-[#0a0a0a]">
                DELIVERY FROM
              </td>
              <td className="px-3 py-1 text-[13px] font-bold text-[#0b274d]">
                {invoice.deliveryBy || 'OMAN'}
              </td>
            </tr>
            <tr className="border-b border-dashed border-[#4c7185]">
              <td className="border-r border-dashed border-[#4c7185] px-2 py-1 text-center font-extrabold text-[#0a0a0a]">
                PAYMENT MODE
              </td>
              <td className="px-3 py-1 text-[13px] font-bold text-[#0b274d]">
                {invoice.paymentMode || '—'}
              </td>
            </tr>
            <tr className="h-[18px]">
              <td className="border-r border-dashed border-[#4c7185]" />
              <td />
            </tr>
          </tbody>
        </table>

        {/* Right Order No. & Date Box (aligns directly under Sara Logo & above PRICE) */}
        <div className="w-[120px] shrink-0 border-l border-[#0a0a0a] flex flex-col">
          <div className="h-[27px] border-b border-[#0a0a0a] bg-[#78d5e8]" />
          <div className="border-b border-[#0a0a0a] bg-[#bceeea] px-2 py-1 text-center text-[12px] font-bold text-[#0a0a0a]">
            ORDER NO.
          </div>
          <div className="border-b-2 border-[#0a0a0a] bg-white px-2 py-1 text-center text-[13.5px] font-extrabold text-[#0b274d] tabular-nums">
            {invoice.orderId}
          </div>
          <div className="border-b border-dashed border-[#4c7185] bg-white px-2 py-1 text-center text-[12.5px] font-extrabold text-[#0a0a0a]">
            DATE
          </div>
          <div className="border-b border-[#4c7185] bg-white px-1.5 py-1 text-center text-[12px] font-bold text-[#0b274d] tabular-nums">
            {formatOmanDate(invoice.dateOfInvoice)}
          </div>
          <div className="flex-1 bg-[#daf4f5]" />
        </div>
      </div>

      {/* Main Items & Alteration Table */}
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="bg-[#000000] text-white text-center font-bold">
            <th className="w-[46px] border-r border-white/25 py-1.5 px-1">SR</th>
            <th className="w-[114px] border-r border-white/25 py-1.5 px-2">MODEL NO</th>
            <th className="w-[115px] border-r border-white/25 py-1.5 px-2">SHOP CODE</th>
            <th className="w-[92px] border-r border-white/25 py-1.5 px-2">ORDER QTY</th>
            <th className="w-[74px] border-r border-white/25 py-1.5 px-2">Size</th>
            <th className="w-[98px] border-r border-white/25 py-1.5 px-2">HDPOS SIZE</th>
            <th className="border-r border-white/25 py-1.5 px-2">ALTERATION DETAILS</th>
            <th className="w-[120px] py-1.5 px-2">PRICE</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, idx) => {
            const grossLine = (Number(item.qty) || 0) * (Number(item.price) || 0);
            const linePrice = grossLine > 0 ? grossLine : Number(item.afterDiscountPrice) || 0;

            return (
              <tr
                key={item.id}
                className="border-b border-dashed border-[#4c7185] text-center font-bold text-[#0b274d] tabular-nums"
              >
                <td className="border-r border-dashed border-[#4c7185] py-1 px-1">
                  {idx + 1}
                </td>
                <td className="border-r border-dashed border-[#4c7185] py-1 px-2">
                  {item.modelNumber || '—'}
                </td>
                <td className="border-r border-dashed border-[#4c7185] p-0">
                  <input
                    type="text"
                    value={edits.shopCodes[item.id] || ''}
                    onChange={(e) => handleShopCodeChange(item.id, e.target.value)}
                    placeholder="—"
                    aria-label={`Shop code for row ${idx + 1}`}
                    className="w-full bg-transparent px-2 py-1 text-center font-bold text-[#0b274d] placeholder:text-slate-300 focus:bg-amber-50/70 focus:outline-none print:placeholder-transparent"
                  />
                </td>
                <td className="border-r border-dashed border-[#4c7185] py-1 px-2">
                  {item.qty}
                </td>
                <td className="border-r border-dashed border-[#4c7185] py-1 px-2">
                  {item.size || ''}
                </td>
                <td className="border-r border-dashed border-[#4c7185] py-1 px-2">
                  {item.hdposSize || ''}
                </td>
                <td className="border-r border-dashed border-[#4c7185] p-0">
                  <input
                    type="text"
                    value={edits.alterationDetails[item.id] || ''}
                    onChange={(e) => handleAlterationChange(item.id, e.target.value)}
                    placeholder="Enter alteration details..."
                    aria-label={`Alteration details for row ${idx + 1}`}
                    className="w-full bg-transparent px-2.5 py-1 text-left font-semibold text-[#0b274d] placeholder:font-normal placeholder:text-slate-300 focus:bg-amber-50/70 focus:outline-none print:placeholder-transparent"
                  />
                </td>
                <td className="py-1 px-2 font-bold text-[#0b274d] tabular-nums">
                  {formatOmr(linePrice)}
                </td>
              </tr>
            );
          })}

          {Array.from({ length: fillerCount }).map((_, idx) => (
            <tr key={`oman_empty_${idx}`} className="h-[24px] print:h-[19px] border-b border-dashed border-[#4c7185]">
              <td className="border-r border-dashed border-[#4c7185]" />
              <td className="border-r border-dashed border-[#4c7185]" />
              <td className="border-r border-dashed border-[#4c7185]" />
              <td className="border-r border-dashed border-[#4c7185]" />
              <td className="border-r border-dashed border-[#4c7185]" />
              <td className="border-r border-dashed border-[#4c7185]" />
              <td className="border-r border-dashed border-[#4c7185]" />
              <td />
            </tr>
          ))}

          {/* Sub Total Row (Before Discount) */}
          <tr className="border-b border-dashed border-[#4c7185] text-[13px] font-bold text-[#0a0a0a]">
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1 text-center font-bold">
              Sub Total
            </td>
            <td className="py-1 px-2 text-center font-extrabold tabular-nums">
              {formatOmr(subTotalBeforeDiscount)}
            </td>
          </tr>

          {/* Shipping Charged Row */}
          <tr className="border-b border-dashed border-[#4c7185] text-[13px] font-bold text-[#0a0a0a]">
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1 text-center font-bold">
              SHIPPING CHARGED
            </td>
            <td className="py-1 px-2 text-center font-extrabold tabular-nums">
              {formatOmr(invoice.shippingCharges)}
            </td>
          </tr>

          {/* Discount Row */}
          <tr className="border-b border-dashed border-[#4c7185] text-[13px] font-bold text-[#0a0a0a]">
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1 text-center font-bold">
              DISCOUNT
            </td>
            <td className="py-1 px-2 text-center font-extrabold tabular-nums">
              {discountAmount > 0 ? formatOmr(discountAmount) : formatOmr(0)}
            </td>
          </tr>

          {/* Grand Total Row (with Total QTY in red) */}
          <tr className="border-b border-dashed border-[#4c7185] text-[13px] font-bold text-[#0a0a0a]">
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1 text-center font-extrabold text-[#dc2626] tabular-nums">
              {invoice.totalQty}
            </td>
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1" />
            <td className="border-r border-dashed border-[#4c7185] py-1 text-center font-bold">
              Grand Total
            </td>
            <td className="py-1 px-2 text-center font-extrabold tabular-nums">
              {formatOmr(computedGrandTotal)}
            </td>
          </tr>

          {/* Bottom Thank You Row + Highlighted Final Total */}
          <tr className="h-[24px] border-b border-dashed border-[#4c7185]">
            <td className="border-r border-dashed border-[#4c7185]" />
            <td className="border-r border-dashed border-[#4c7185]" />
            <td className="border-r border-dashed border-[#4c7185]" />
            <td
              colSpan={3}
              rowSpan={2}
              className="border-r border-dashed border-[#4c7185] text-center align-middle text-[16px] font-extrabold underline tracking-wide text-[#0a0a0a]"
            >
              THANK YOU
            </td>
            <td className="border-r border-dashed border-[#4c7185]" />
            <td />
          </tr>
          <tr className="h-[24px]">
            <td className="border-r border-dashed border-[#4c7185]" />
            <td className="border-r border-dashed border-[#4c7185]" />
            <td className="border-r border-dashed border-[#4c7185]" />
            <td className="border-r border-dashed border-[#4c7185]" />
            <td className="px-2 text-center text-[13.5px] font-extrabold text-[#0a0a0a] tabular-nums">
              {formatOmr(computedGrandTotal)}
            </td>
          </tr>
        </tbody>
      </table>
    </article>
  );
};
