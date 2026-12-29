import React from 'react';
import { ArrowRight, BellRing, Check, CreditCard, PackagePlus, Sparkles } from 'lucide-react';
import type { ActiveTab, CurrencyCode, InventoryItem, LoanRecord, PaymentRecord } from '../types';
import { formatMoney, getLoanBalance, PAYMENT_TYPE_LABELS } from '../utils/currency';
import { daysUntil, formatShortDate, getDueLabel } from '../utils/dates';
import { ItemThumbnail } from './ItemThumbnail';

interface Props {
  items: InventoryItem[];
  loans: LoanRecord[];
  payments: PaymentRecord[];
  currency: CurrencyCode;
  workspaceName: string;
  loading: boolean;
  onNavigate: (tab: ActiveTab) => void;
  onAddItem: () => void;
  onQuickLend: (itemId?: string) => void;
  onRecordPayment: (loan?: LoanRecord) => void;
  onLoadSamples: () => Promise<void>;
  onReturnLoan: (loan: LoanRecord) => Promise<void>;
  onHandOver: (loan: LoanRecord) => Promise<void>;
  onRemind: (loan: LoanRecord) => void;
  loadingSamples: boolean;
}

export const OverviewView: React.FC<Props> = ({
  items,
  loans,
  payments,
  currency,
  loading,
  onNavigate,
  onAddItem,
  onQuickLend,
  onRecordPayment,
  onLoadSamples,
  onReturnLoan,
  onHandOver,
  onRemind,
  loadingSamples,
}) => {
  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-24 rounded-2xl bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A]"
            />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A]" />
      </div>
    );
  }

  const activeLoans = loans.filter((l) => l.status === 'lent');
  const bookedLoans = loans.filter((l) => l.status === 'booked');
  const overdueLoans = activeLoans.filter((l) => daysUntil(l.dueDate) < 0);
  const dueTodayLoans = activeLoans.filter((l) => daysUntil(l.dueDate) === 0);
  const attentionLoans = [...overdueLoans, ...dueTodayLoans].sort((a, b) =>
    (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99')
  );
  const availableUnits = items.reduce((sum, i) => sum + i.quantityAvailable, 0);
  const totalUnits = items.reduce((sum, i) => sum + i.quantityTotal, 0);
  const lowStockItems = items.filter((i) => i.quantityAvailable === 0);
  const netCollected = Math.max(
    0,
    payments.reduce((sum, p) => sum + (p.type === 'refund' ? -p.amount : p.amount), 0)
  );
  const balanceDue = loans
    .filter((l) => l.status !== 'cancelled')
    .reduce((sum, l) => sum + getLoanBalance(l), 0);
  const recentPayments = [...payments].sort((a, b) => b.paidDate.localeCompare(a.paidDate)).slice(0, 3);

  if (items.length === 0 && loans.length === 0) {
    return (
      <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-8 sm:p-12 text-center">
        <div className="mx-auto w-12 h-12 rounded-xl bg-[#EEF2F1] dark:bg-[#1A2E2B] text-[#134E4A] dark:text-[#2DD4BF] flex items-center justify-center mb-4">
          <PackagePlus className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-semibold text-[#111827] dark:text-[#F3F4F6]">Start tracking your inventory</h2>
        <p className="mt-2 text-sm text-[#525866] dark:text-[#9CA3AF] max-w-md mx-auto leading-relaxed">
          Add your first lendable item or load a starter kit with sample gear, active loans, and return-date reminders.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={onAddItem}
            className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] transition-colors cursor-pointer"
          >
            Add first item
          </button>
          <button
            onClick={() => void onLoadSamples()}
            disabled={loadingSamples}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-[#111827] dark:text-[#F3F4F6] text-sm font-medium hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
            {loadingSamples ? 'Loading starter kit...' : 'Load sample inventory'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Full-width 4-column summary strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E4E7EC] dark:bg-[#242E3A] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl overflow-hidden">
        <button
          onClick={() => onNavigate('bookings')}
          className="bg-white dark:bg-[#131920] p-5 text-left hover:bg-[#F9FAFB] dark:hover:bg-[#1A222D] transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">Currently lent</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#111827] dark:text-[#F3F4F6] tabular-nums">
            {activeLoans.length}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
            {activeLoans.reduce((s, l) => s + l.quantity, 0)} units out
          </p>
        </button>

        <button
          onClick={() => onNavigate('reminders')}
          className="bg-white dark:bg-[#131920] p-5 text-left hover:bg-[#F9FAFB] dark:hover:bg-[#1A222D] transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">Overdue returns</p>
          <p
            className={`mt-2 font-display text-3xl font-bold tabular-nums ${
              overdueLoans.length > 0
                ? 'text-[#B91C1C] dark:text-[#F87171]'
                : 'text-[#111827] dark:text-[#F3F4F6]'
            }`}
          >
            {overdueLoans.length}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
            {dueTodayLoans.length} due today
          </p>
        </button>

        <button
          onClick={() => onNavigate('bookings')}
          className="bg-white dark:bg-[#131920] p-5 text-left hover:bg-[#F9FAFB] dark:hover:bg-[#1A222D] transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">Upcoming bookings</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#111827] dark:text-[#F3F4F6] tabular-nums">
            {bookedLoans.length}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">Scheduled pickups</p>
        </button>

        <button
          onClick={() => onNavigate('inventory')}
          className="bg-white dark:bg-[#131920] p-5 text-left hover:bg-[#F9FAFB] dark:hover:bg-[#1A222D] transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">Available stock</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#111827] dark:text-[#F3F4F6] tabular-nums">
            {availableUnits}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
            of {totalUnits} total units
          </p>
        </button>
      </section>

      {/* Main 2-column balanced workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Action needed / Returns due */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">Action needed</h2>
            <button
              onClick={() => onNavigate('reminders')}
              className="inline-flex items-center gap-1 text-sm font-medium text-[#134E4A] dark:text-[#2DD4BF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              All reminders
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl divide-y divide-[#EAECF0] dark:divide-[#242E3A] overflow-hidden">
            {attentionLoans.length === 0 ? (
              <div className="p-6 text-sm text-[#525866] dark:text-[#9CA3AF]">
                All caught up. No overdue or due-today returns right now.
              </div>
            ) : (
              attentionLoans.map((loan) => {
                const due = getDueLabel(loan.dueDate, loan.status);
                const item = items.find((i) => i.id === loan.itemId);
                return (
                  <div
                    key={loan.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <ItemThumbnail
                        src={item?.imageUrl}
                        alt={loan.itemName}
                        category={item?.category || 'Other'}
                        className="w-12 h-12"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6] truncate">
                          {loan.quantity > 1 ? `${loan.quantity}× ` : ''}
                          {loan.itemName}
                        </p>
                        <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-0.5 truncate">
                          {loan.borrowerName} · Due {formatShortDate(loan.dueDate)}
                        </p>
                        <p
                          className={`text-xs font-medium mt-1 ${
                            due.urgency === 'overdue'
                              ? 'text-[#B91C1C] dark:text-[#F87171]'
                              : 'text-[#B45309] dark:text-[#FBBF24]'
                          }`}
                        >
                          {due.label}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => onRemind(loan)}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] whitespace-nowrap cursor-pointer"
                      >
                        <BellRing className="w-3.5 h-3.5 text-[#134E4A] dark:text-[#2DD4BF]" />
                        Remind
                      </button>
                      <button
                        onClick={() => void onReturnLoan(loan)}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-xs font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] whitespace-nowrap cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Return
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Upcoming Bookings preview */}
          {bookedLoans.length > 0 && (
            <div className="pt-2 space-y-3">
              <h3 className="text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">Scheduled bookings</h3>
              <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl divide-y divide-[#EAECF0] dark:divide-[#242E3A] overflow-hidden">
                {bookedLoans.slice(0, 3).map((loan) => (
                  <div
                    key={loan.id}
                    className="p-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6] truncate">
                        {loan.quantity > 1 ? `${loan.quantity}× ` : ''}
                        {loan.itemName}
                      </p>
                      <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-0.5 tabular-nums truncate">
                        {loan.borrowerName} · Pickup {formatShortDate(loan.startDate)} ·{' '}
                        {loan.dueDate ? `Due ${formatShortDate(loan.dueDate)}` : 'No due date'}
                      </p>
                    </div>
                    <button
                      onClick={() => void onHandOver(loan)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Hand over
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right: Inventory snapshot */}
        <section className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">Inventory snapshot</h2>
            <button
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1 text-sm font-medium text-[#134E4A] dark:text-[#2DD4BF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl divide-y divide-[#EAECF0] dark:divide-[#242E3A] overflow-hidden">
            {items.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="p-4 flex items-center gap-3.5"
              >
                <ItemThumbnail
                  src={item.imageUrl}
                  alt={item.name}
                  category={item.category}
                  className="w-11 h-11"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6] truncate">{item.name}</p>
                  <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 tabular-nums truncate">
                    {item.assetCode ? `${item.assetCode} · ` : ''}
                    {item.quantityAvailable} of {item.quantityTotal} available
                  </p>
                </div>
                <button
                  onClick={() => onQuickLend(item.id)}
                  disabled={item.quantityAvailable === 0}
                  className="min-h-[40px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {item.quantityAvailable === 0 ? 'All out' : 'Lend'}
                </button>
              </div>
            ))}
          </div>

          {lowStockItems.length > 0 && (
            <p className="text-xs text-[#B45309] dark:text-[#FBBF24]">
              {lowStockItems.length} {lowStockItems.length === 1 ? 'item is' : 'items are'} currently fully checked out or booked.
            </p>
          )}

          {/* Payments summary snapshot */}
          <div className="pt-2 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">Payments</h3>
              <button
                onClick={() => onRecordPayment(undefined)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#134E4A] dark:text-[#2DD4BF] hover:underline whitespace-nowrap cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                Record payment
              </button>
            </div>
            <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl overflow-hidden divide-y divide-[#EAECF0] dark:divide-[#242E3A]">
              <div className="grid grid-cols-2 divide-x divide-[#EAECF0] dark:divide-[#242E3A]">
                <div className="p-4">
                  <p className="text-xs text-[#525866] dark:text-[#9CA3AF]">Net collected</p>
                  <p className="mt-1 font-display text-xl font-bold text-[#111827] dark:text-[#F3F4F6] tabular-nums">
                    {formatMoney(netCollected, currency)}
                  </p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-[#525866] dark:text-[#9CA3AF]">Balance due</p>
                  <p
                    className={`mt-1 font-display text-xl font-bold tabular-nums ${
                      balanceDue > 0
                        ? 'text-[#B45309] dark:text-[#FBBF24]'
                        : 'text-[#111827] dark:text-[#F3F4F6]'
                    }`}
                  >
                    {formatMoney(balanceDue, currency)}
                  </p>
                </div>
              </div>
              {recentPayments.length > 0 && (
                <div className="divide-y divide-[#EAECF0] dark:divide-[#242E3A]">
                  {recentPayments.map((p) => (
                    <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#111827] dark:text-[#F3F4F6] truncate">{p.payerName}</p>
                        <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">
                          {PAYMENT_TYPE_LABELS[p.type]} · {formatShortDate(p.paidDate)}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold tabular-nums whitespace-nowrap ${
                          p.type === 'refund'
                            ? 'text-[#B91C1C] dark:text-[#F87171]'
                            : 'text-[#15803D] dark:text-[#4ADE80]'
                        }`}
                      >
                        {p.type === 'refund' ? '−' : '+'}
                        {formatMoney(p.amount, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
