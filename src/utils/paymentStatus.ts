export type PaymentStatusValue = 'Pending' | 'Received';

export function isCodPaymentMode(paymentMode: string | undefined | null): boolean {
  const normalized = String(paymentMode || '').trim().toUpperCase();
  return normalized === 'COD' || normalized === 'CASH ON DELIVERY';
}

export function getDefaultPaymentStatus(paymentMode: string | undefined | null): PaymentStatusValue {
  return isCodPaymentMode(paymentMode) ? 'Pending' : 'Received';
}

export function resolvePaymentStatus(
  rawStatus: string | undefined | null,
  paymentMode: string | undefined | null
): PaymentStatusValue {
  const clean = String(rawStatus || '').trim().toLowerCase();
  if (clean === 'received' || clean === 'rcvd') return 'Received';
  if (clean === 'pending') return 'Pending';
  return getDefaultPaymentStatus(paymentMode);
}

export function isPaymentReceived(
  rawStatus: string | undefined | null,
  paymentMode: string | undefined | null
): boolean {
  return resolvePaymentStatus(rawStatus, paymentMode) === 'Received';
}
