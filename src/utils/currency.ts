import type { CurrencyCode, LoanRecord, PaymentRecord, PaymentType } from '../types';

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  rental: 'Rental fee',
  deposit: 'Deposit',
  late_fee: 'Late fee',
  refund: 'Refund',
  other: 'Other',
};

export const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  INR: 'INR (₹) — Indian Rupee',
  USD: 'USD ($)',
  EUR: 'EUR (€)',
  GBP: 'GBP (£)',
  JPY: 'JPY (¥)',
  MYR: 'MYR (RM)',
  SGD: 'SGD (S$)',
  AUD: 'AUD (A$)',
  CAD: 'CAD (C$)',
  THB: 'THB (฿)',
  IDR: 'IDR (Rp)',
  PHP: 'PHP (₱)',
};

export function formatMoney(amount: number, currency: CurrencyCode = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'JPY' || currency === 'IDR' ? 0 : 2,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
}

export function roundMoney(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(Math.max(0, Math.min(999999, amount)) * 100) / 100;
}

export function getLoanTotalDue(loan: LoanRecord): number {
  return roundMoney((loan.rentalFee ?? 0) + (loan.depositAmount ?? 0));
}

export function getLoanBalance(loan: LoanRecord): number {
  return Math.max(0, roundMoney(getLoanTotalDue(loan) - (loan.amountPaid ?? 0)));
}

export function exportPaymentsCSV(payments: PaymentRecord[], currency: CurrencyCode): void {
  const header = ['Date', 'Payer', 'Item', 'Type', 'Method', `Amount (${currency})`, 'Notes'];
  const esc = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const rows = payments.map((p) => {
    const signed = p.type === 'refund' ? -p.amount : p.amount;
    return [
      p.paidDate,
      esc(p.payerName),
      esc(p.itemName || 'Standalone'),
      esc(PAYMENT_TYPE_LABELS[p.type]),
      esc(p.method),
      signed.toFixed(2),
      esc(p.notes),
    ].join(',');
  });
  const blob = new Blob([[header.join(','), ...rows].join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lendlog-payments-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
