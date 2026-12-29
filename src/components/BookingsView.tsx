import React, { useMemo, useState } from 'react';
import { BellRing, CalendarPlus, Check, CreditCard, FileDown, Pencil, Plus, Search, Trash2, XCircle } from 'lucide-react';
import type { CurrencyCode, InventoryItem, LoanRecord, PaymentRecord } from '../types';
import { formatMoney, getLoanBalance, getLoanTotalDue } from '../utils/currency';
import { daysUntil, downloadReturnICS, formatShortDate, getDueLabel } from '../utils/dates';
import { exportCombinedReportPDF, exportLendingHistoryPDF } from '../utils/pdfExport';
import { ItemThumbnail } from './ItemThumbnail';
import { PaymentsView } from './PaymentsView';

type FilterMode = 'active' | 'booked' | 'overdue' | 'returned' | 'all';

interface Props {
  items: InventoryItem[];
  loans: LoanRecord[];
  payments: PaymentRecord[];
  currency: CurrencyCode;
  appName: string;
  logoDataUrl?: string;
  workspaceName: string;
  loading: boolean;
  onNewLoan: (defaultStatus?: 'lent' | 'booked') => void;
  onEditLoan: (loan: LoanRecord) => void;
  onHandOver: (loan: LoanRecord) => Promise<void>;
  onReturnLoan: (loan: LoanRecord) => Promise<void>;
  onCancelLoan: (loan: LoanRecord) => Promise<void>;
  onDeleteLoan: (loan: LoanRecord) => Promise<void>;
  onRemind: (loan: LoanRecord) => void;
  onRecordPayment: (loan?: LoanRecord) => void;
  onEditPayment: (payment: PaymentRecord) => void;
  onDeletePayment: (payment: PaymentRecord) => Promise<void>;
  onNotify?: (msg: string) => void;
}

export const BookingsView: React.FC<Props> = ({
  items,
  loans,
  payments,
  currency,
  appName,
  logoDataUrl,
  workspaceName,
  loading,
  onNewLoan,
  onEditLoan,
  onHandOver,
  onReturnLoan,
  onCancelLoan,
  onDeleteLoan,
  onRemind,
  onRecordPayment,
  onEditPayment,
  onDeletePayment,
  onNotify,
}) => {
  const [section, setSection] = useState<'loans' | 'payments'>('loans');
  const [filter, setFilter] = useState<FilterMode>('active');
  const [query, setQuery] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return loans
      .filter((loan) => {
        if (filter === 'active' && loan.status !== 'lent' && loan.status !== 'booked') return false;
        if (filter === 'booked' && loan.status !== 'booked') return false;
        if (filter === 'overdue' && !(loan.status === 'lent' && daysUntil(loan.dueDate) < 0)) return false;
        if (filter === 'returned' && loan.status !== 'returned' && loan.status !== 'cancelled') return false;
        if (!q) return true;
        return (
          loan.itemName.toLowerCase().includes(q) ||
          loan.borrowerName.toLowerCase().includes(q) ||
          loan.borrowerContact.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'));
  }, [loans, filter, query]);

  const counts = useMemo(
    () => ({
      active: loans.filter((l) => l.status === 'lent' || l.status === 'booked').length,
      booked: loans.filter((l) => l.status === 'booked').length,
      overdue: loans.filter((l) => l.status === 'lent' && daysUntil(l.dueDate) < 0).length,
      returned: loans.filter((l) => l.status === 'returned' || l.status === 'cancelled').length,
      all: loans.length,
    }),
    [loans]
  );

  const filterLabels: Record<FilterMode, string> = {
    active: 'Active & Booked',
    booked: 'Booked Only',
    overdue: 'Overdue Only',
    returned: 'Returned & Cancelled History',
    all: 'All Records',
  };

  const handleExportCombined = () => {
    exportCombinedReportPDF(loans, payments, {
      appName,
      workspaceName,
      logoDataUrl,
      currency,
      filterLabel: 'Complete History',
    });
    onNotify?.('Combined PDF report downloaded.');
  };

  const handleExportLoans = () => {
    exportLendingHistoryPDF(filtered, {
      appName,
      workspaceName,
      logoDataUrl,
      currency,
      filterLabel: `Filter: ${filterLabels[filter]}`,
    });
    onNotify?.('Lending history PDF downloaded.');
  };

  return (
    <div className="space-y-6">
      {/* Section switcher: Lend records vs Payment records + combined PDF export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-[#ECEEF0] dark:bg-[#131920] border border-transparent dark:border-[#242E3A] rounded-xl self-start">
          <button
            onClick={() => setSection('loans')}
            className={`min-h-[38px] px-4 rounded-lg text-sm font-medium whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
              section === 'loans'
                ? 'bg-white dark:bg-[#1E2733] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
            }`}
          >
            Lend records ({loans.length})
          </button>
          <button
            onClick={() => setSection('payments')}
            className={`min-h-[38px] px-4 rounded-lg text-sm font-medium whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
              section === 'payments'
                ? 'bg-white dark:bg-[#1E2733] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
            }`}
          >
            Payment records ({payments.length})
          </button>
        </div>

        {(loans.length > 0 || payments.length > 0) && (
          <button
            type="button"
            onClick={handleExportCombined}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#131920] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <FileDown className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
            Export full PDF
          </button>
        )}
      </div>

      {section === 'payments' ? (
        <PaymentsView
          payments={payments}
          loans={loans}
          currency={currency}
          appName={appName}
          logoDataUrl={logoDataUrl}
          workspaceName={workspaceName}
          loading={loading}
          onAddPayment={() => onRecordPayment(undefined)}
          onEditPayment={onEditPayment}
          onDeletePayment={onDeletePayment}
          onNotify={onNotify}
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#6B7280] dark:text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search borrower or item..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#131920] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/20 focus:border-[#134E4A] dark:focus:border-[#2DD4BF]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {filtered.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportLoans}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#131920] text-xs sm:text-sm font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap cursor-pointer"
                >
                  <FileDown className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
                  Export PDF
                </button>
              )}
              <button
                onClick={() => onNewLoan('booked')}
                className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#131920] text-sm font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap cursor-pointer"
              >
                Book ahead
              </button>
              <button
                onClick={() => onNewLoan('lent')}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Lend item
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            {(
              [
                { id: 'active', label: `Active (${counts.active})` },
                { id: 'booked', label: `Booked (${counts.booked})` },
                { id: 'overdue', label: `Overdue (${counts.overdue})` },
                { id: 'returned', label: `History (${counts.returned})` },
                { id: 'all', label: `All (${counts.all})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#111827] dark:bg-[#F3F4F6] text-white dark:text-[#0B0F14]'
                    : 'bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="h-64 rounded-2xl bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] animate-pulse" />
          ) : filtered.length === 0 ? (
            <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-10 text-center">
              <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">No matching bookings or loans.</p>
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Log a loan or schedule a future booking to track return dates.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl divide-y divide-[#EAECF0] dark:divide-[#242E3A] overflow-hidden">
              {filtered.map((loan) => {
                const item = items.find((i) => i.id === loan.itemId);
                const due = getDueLabel(loan.dueDate, loan.status);
                const isTerminal = loan.status === 'returned' || loan.status === 'cancelled';

                const statusColor =
                  loan.status === 'cancelled'
                    ? 'text-[#6B7280] dark:text-[#9CA3AF]'
                    : loan.status === 'returned'
                    ? 'text-[#15803D] dark:text-[#4ADE80]'
                    : !loan.dueDate
                    ? 'text-[#525866] dark:text-[#9CA3AF]'
                    : due.urgency === 'overdue'
                    ? 'text-[#B91C1C] dark:text-[#F87171]'
                    : due.urgency === 'today' || due.urgency === 'soon'
                    ? 'text-[#B45309] dark:text-[#FBBF24]'
                    : loan.status === 'booked'
                    ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                    : 'text-[#15803D] dark:text-[#4ADE80]';

                const statusLabel =
                  loan.status === 'booked'
                    ? 'Booked'
                    : loan.status === 'lent'
                    ? due.label
                    : loan.status === 'returned'
                    ? `Returned ${formatShortDate(loan.returnedDate)}`
                    : 'Cancelled';

                const totalDue = getLoanTotalDue(loan);
                const balance = getLoanBalance(loan);
                const paidAmt = loan.amountPaid ?? 0;

                return (
                  <div key={loan.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <ItemThumbnail
                          src={item?.imageUrl}
                          alt={loan.itemName}
                          category={item?.category || 'Other'}
                          className="w-12 h-12 mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6] truncate">
                            {loan.quantity > 1 ? `${loan.quantity}× ` : ''}
                            {loan.itemName}
                          </p>
                          <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-0.5">
                            {loan.borrowerName}
                            {loan.borrowerContact ? ` · ${loan.borrowerContact}` : ''}
                          </p>
                          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-1 tabular-nums">
                            {formatShortDate(loan.startDate)} →{' '}
                            {loan.dueDate ? formatShortDate(loan.dueDate) : 'No due date'}
                            {' · '}
                            <span className={`font-medium ${statusColor}`}>{statusLabel}</span>
                          </p>
                          {(totalDue > 0 || paidAmt > 0) && (
                            <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-1 tabular-nums">
                              Total {formatMoney(totalDue, currency)} ·{' '}
                              {balance === 0 && totalDue > 0 ? (
                                <span className="font-semibold text-[#15803D] dark:text-[#4ADE80]">
                                  Paid ({formatMoney(paidAmt, currency)})
                                </span>
                              ) : (
                                <>
                                  Paid{' '}
                                  <span className="font-medium text-[#15803D] dark:text-[#4ADE80]">
                                    {formatMoney(paidAmt, currency)}
                                  </span>
                                  {balance > 0 && (
                                    <>
                                      {' · '}
                                      <span className="font-semibold text-[#B45309] dark:text-[#FBBF24]">
                                        Due {formatMoney(balance, currency)}
                                      </span>
                                    </>
                                  )}
                                </>
                              )}
                            </p>
                          )}
                          {loan.notes && (
                            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-1.5 leading-relaxed">
                              {loan.notes}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {!isTerminal && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 sm:pl-[62px]">
                        {loan.status === 'booked' ? (
                          <button
                            onClick={() => void onHandOver(loan)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3.5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-xs font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] whitespace-nowrap cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Mark lent
                          </button>
                        ) : (
                          <button
                            onClick={() => void onReturnLoan(loan)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3.5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-xs font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] whitespace-nowrap cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Mark returned
                          </button>
                        )}

                        <button
                          onClick={() => onRecordPayment(loan)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] whitespace-nowrap cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5 text-[#134E4A] dark:text-[#2DD4BF]" />
                          Record payment
                        </button>

                        <button
                          onClick={() => onRemind(loan)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] whitespace-nowrap cursor-pointer"
                        >
                          <BellRing className="w-3.5 h-3.5 text-[#134E4A] dark:text-[#2DD4BF]" />
                          Remind
                        </button>

                        {loan.dueDate && (
                          <button
                            onClick={() => downloadReturnICS(loan, workspaceName)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 rounded-xl border border-[#E4E7EC] dark:border-[#242E3A] bg-white dark:bg-[#131920] text-xs font-medium text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap cursor-pointer"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                            Calendar
                          </button>
                        )}

                        <button
                          onClick={() => onEditLoan(loan)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 rounded-xl border border-[#E4E7EC] dark:border-[#242E3A] bg-white dark:bg-[#131920] text-xs font-medium text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Extend / Edit
                        </button>

                        <button
                          onClick={() => void onCancelLoan(loan)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 rounded-xl text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      </div>
                    )}

                    {isTerminal && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 sm:pl-[62px]">
                        {loan.status === 'returned' && (
                          <button
                            onClick={() => onRecordPayment(loan)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-[#E4E7EC] dark:border-[#242E3A] bg-white dark:bg-[#1A222D] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5 text-[#134E4A] dark:text-[#2DD4BF]" />
                            Payment / Refund
                          </button>
                        )}
                        {confirmRemoveId === loan.id ? (
                          <>
                            <button
                              onClick={async () => {
                                await onDeleteLoan(loan);
                                setConfirmRemoveId(null);
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-medium hover:bg-[#991B1B] cursor-pointer"
                            >
                              Confirm remove
                            </button>
                            <button
                              onClick={() => setConfirmRemoveId(null)}
                              className="min-h-[36px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#334155] text-xs font-medium text-[#374151] dark:text-[#E2E8F0] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => setConfirmRemoveId(loan.id)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove from history
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
