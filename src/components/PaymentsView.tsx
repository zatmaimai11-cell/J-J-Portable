import React, { useMemo, useState } from 'react';
import { Download, FileDown, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  PAYMENT_TYPES,
  type CurrencyCode,
  type LoanRecord,
  type PaymentRecord,
  type PaymentType,
} from '../types';
import {
  exportPaymentsCSV,
  formatMoney,
  getLoanBalance,
  PAYMENT_TYPE_LABELS,
} from '../utils/currency';
import { formatShortDate } from '../utils/dates';
import { exportPaymentsPDF } from '../utils/pdfExport';

interface Props {
  payments: PaymentRecord[];
  loans: LoanRecord[];
  currency: CurrencyCode;
  appName: string;
  logoDataUrl?: string;
  workspaceName: string;
  loading: boolean;
  onAddPayment: () => void;
  onEditPayment: (payment: PaymentRecord) => void;
  onDeletePayment: (payment: PaymentRecord) => Promise<void>;
  onNotify?: (msg: string) => void;
}

export const PaymentsView: React.FC<Props> = ({
  payments,
  loans,
  currency,
  appName,
  logoDataUrl,
  workspaceName,
  loading,
  onAddPayment,
  onEditPayment,
  onDeletePayment,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | PaymentType>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const summary = useMemo(() => {
    let collected = 0;
    let deposits = 0;
    let refunds = 0;
    for (const p of payments) {
      if (p.type === 'refund') {
        refunds += p.amount;
      } else {
        collected += p.amount;
        if (p.type === 'deposit') deposits += p.amount;
      }
    }
    const outstanding = loans
      .filter((l) => l.status !== 'cancelled')
      .reduce((sum, l) => sum + getLoanBalance(l), 0);
    return {
      netCollected: Math.max(0, collected - refunds),
      deposits,
      refunds,
      outstanding,
    };
  }, [payments, loans]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...payments]
      .sort((a, b) => b.paidDate.localeCompare(a.paidDate))
      .filter((p) => {
        if (typeFilter !== 'all' && p.type !== typeFilter) return false;
        if (!q) return true;
        return (
          p.payerName.toLowerCase().includes(q) ||
          p.itemName.toLowerCase().includes(q) ||
          p.method.toLowerCase().includes(q) ||
          p.notes.toLowerCase().includes(q)
        );
      });
  }, [payments, query, typeFilter]);

  return (
    <div className="space-y-6">
      {/* 4-column payment summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E4E7EC] dark:bg-[#242E3A] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl overflow-hidden">
        <div className="bg-white dark:bg-[#131920] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">Net collected</p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#111827] dark:text-[#F3F4F6] tabular-nums">
            {formatMoney(summary.netCollected, currency)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#131920] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">Deposits received</p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#111827] dark:text-[#F3F4F6] tabular-nums">
            {formatMoney(summary.deposits, currency)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#131920] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">Refunds issued</p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#111827] dark:text-[#F3F4F6] tabular-nums">
            {formatMoney(summary.refunds, currency)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#131920] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">Balance due</p>
          <p
            className={`mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums ${
              summary.outstanding > 0
                ? 'text-[#B45309] dark:text-[#FBBF24]'
                : 'text-[#111827] dark:text-[#F3F4F6]'
            }`}
          >
            {formatMoney(summary.outstanding, currency)}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6B7280] dark:text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search payer, item, or method..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#131920] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/20 focus:border-[#134E4A] dark:focus:border-[#2DD4BF]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={() => {
                exportPaymentsPDF(filtered, loans, {
                  appName,
                  workspaceName,
                  logoDataUrl,
                  currency,
                  filterLabel:
                    typeFilter === 'all'
                      ? 'All Payment Types'
                      : `Type: ${PAYMENT_TYPE_LABELS[typeFilter]}`,
                });
                onNotify?.('Payment records PDF downloaded.');
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#131920] text-xs sm:text-sm font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
              Export PDF
            </button>
          )}
          {payments.length > 0 && (
            <button
              type="button"
              onClick={() => {
                exportPaymentsCSV(filtered, currency);
                onNotify?.('Payments CSV downloaded.');
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#131920] text-xs sm:text-sm font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" />
              CSV
            </button>
          )}
          <button
            onClick={onAddPayment}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Record payment
          </button>
        </div>
      </div>

      {/* Type filter buttons */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        <button
          onClick={() => setTypeFilter('all')}
          className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            typeFilter === 'all'
              ? 'bg-[#111827] dark:bg-[#F3F4F6] text-white dark:text-[#0B0F14]'
              : 'bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
          }`}
        >
          All ({payments.length})
        </button>
        {PAYMENT_TYPES.map((t) => (
          <button
            key={t}
            onClick={() => setTypeFilter(t)}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              typeFilter === t
                ? 'bg-[#111827] dark:bg-[#F3F4F6] text-white dark:text-[#0B0F14]'
                : 'bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
            }`}
          >
            {PAYMENT_TYPE_LABELS[t]}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-56 rounded-2xl bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-10 text-center">
          <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
            {payments.length === 0 ? 'No payments recorded yet.' : 'No payments match your filter.'}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            Log rental fees, late fees, or refunds linked to any lending record.
          </p>
          {payments.length === 0 && (
            <button
              onClick={onAddPayment}
              className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] cursor-pointer"
            >
              Record first payment
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl divide-y divide-[#EAECF0] dark:divide-[#242E3A] overflow-hidden">
          <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3 bg-[#F9FAFB] dark:bg-[#0F141B] text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">
            <div className="col-span-4">Payer & item</div>
            <div className="col-span-3">Type & method</div>
            <div className="col-span-2">Date</div>
            <div className="col-span-1 text-right">Amount</div>
            <div className="col-span-2 text-right">Actions</div>
          </div>

          {filtered.map((p) => {
            const isRefund = p.type === 'refund';
            const confirming = confirmDeleteId === p.id;
            return (
              <div
                key={p.id}
                className="p-4 sm:px-5 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-center"
              >
                <div className="md:col-span-4 min-w-0">
                  <p className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6] truncate">{p.payerName}</p>
                  <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 truncate">
                    {p.itemName || 'Standalone payment'}
                    {p.notes ? ` · ${p.notes}` : ''}
                  </p>
                </div>

                <div className="md:col-span-3 text-xs text-[#525866] dark:text-[#9CA3AF]">
                  {PAYMENT_TYPE_LABELS[p.type]} · {p.method}
                </div>

                <div className="md:col-span-2 text-xs text-[#525866] dark:text-[#9CA3AF] tabular-nums">
                  {formatShortDate(p.paidDate)}
                </div>

                <div
                  className={`md:col-span-1 md:text-right text-sm font-semibold tabular-nums ${
                    isRefund
                      ? 'text-[#B91C1C] dark:text-[#F87171]'
                      : 'text-[#15803D] dark:text-[#4ADE80]'
                  }`}
                >
                  {isRefund ? '−' : '+'}
                  {formatMoney(p.amount, currency)}
                </div>

                <div className="md:col-span-2 flex items-center md:justify-end gap-1.5">
                  {confirming ? (
                    <>
                      <button
                        onClick={async () => {
                          await onDeletePayment(p);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#B91C1C] text-white text-xs font-medium cursor-pointer"
                      >
                        Remove
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[36px] px-2.5 rounded-lg border border-[#D0D5DD] dark:border-[#334155] text-xs font-medium text-[#374151] dark:text-[#E2E8F0] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => onEditPayment(p)}
                        aria-label={`Edit payment from ${p.payerName}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#E4E7EC] dark:border-[#242E3A] text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(p.id)}
                        aria-label={`Remove payment from ${p.payerName}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
