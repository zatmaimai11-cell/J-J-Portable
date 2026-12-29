import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  LIMITS,
  PAYMENT_METHODS,
  PAYMENT_TYPES,
  type CurrencyCode,
  type LoanRecord,
  type PaymentMethod,
  type PaymentRecord,
  type PaymentType,
} from '../types';
import type { PaymentFormPayload } from '../services/firestoreService';
import { formatMoney, getLoanBalance, PAYMENT_TYPE_LABELS } from '../utils/currency';
import { todayISO } from '../utils/dates';

interface Props {
  open: boolean;
  currency: CurrencyCode;
  loans: LoanRecord[];
  preselectedLoan?: LoanRecord | null;
  editingPayment?: PaymentRecord | null;
  onClose: () => void;
  onSave: (
    payload: PaymentFormPayload,
    linkedLoan: LoanRecord | undefined,
    existing: PaymentRecord | null
  ) => Promise<void>;
  onDelete?: (payment: PaymentRecord) => Promise<void>;
}

export const PaymentModal: React.FC<Props> = ({
  open,
  currency,
  loans,
  preselectedLoan,
  editingPayment,
  onClose,
  onSave,
  onDelete,
}) => {
  const [loanId, setLoanId] = useState('');
  const [itemName, setItemName] = useState('');
  const [payerName, setPayerName] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<PaymentType>('rental');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [paidDate, setPaidDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingPayment) {
      setLoanId(editingPayment.loanId);
      setItemName(editingPayment.itemName);
      setPayerName(editingPayment.payerName);
      setAmount(String(editingPayment.amount));
      setType(editingPayment.type);
      setMethod(editingPayment.method);
      setPaidDate(editingPayment.paidDate);
      setNotes(editingPayment.notes);
    } else if (preselectedLoan) {
      const bal = getLoanBalance(preselectedLoan);
      setLoanId(preselectedLoan.id);
      setItemName(preselectedLoan.itemName);
      setPayerName(preselectedLoan.borrowerName);
      setAmount(bal > 0 ? String(bal) : '');
      setType('rental');
      setMethod('Cash');
      setPaidDate(todayISO());
      setNotes('');
    } else {
      setLoanId('');
      setItemName('');
      setPayerName('');
      setAmount('');
      setType('rental');
      setMethod('Cash');
      setPaidDate(todayISO());
      setNotes('');
    }
    setError(null);
  }, [open, editingPayment, preselectedLoan]);

  if (!open) return null;

  const selectedLoan = loans.find((l) => l.id === loanId);
  const activeLoans = loans.filter((l) => l.status !== 'cancelled');

  const handleLoanSelect = (nextLoanId: string) => {
    setLoanId(nextLoanId);
    const loan = loans.find((l) => l.id === nextLoanId);
    if (loan) {
      setItemName(loan.itemName);
      setPayerName(loan.borrowerName);
      const bal = getLoanBalance(loan);
      if (bal > 0 && !amount) setAmount(String(bal));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (!payerName.trim()) {
      setError('Payer name is required.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0 || numAmount > LIMITS.AMOUNT_MAX) {
      setError(`Enter a valid amount between 0.01 and ${LIMITS.AMOUNT_MAX}.`);
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paidDate)) {
      setError('Select a valid payment date.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          loanId: editingPayment ? editingPayment.loanId : loanId,
          itemName: selectedLoan ? selectedLoan.itemName : itemName,
          payerName,
          amount: numAmount,
          type,
          method,
          paidDate,
          notes,
        },
        selectedLoan,
        editingPayment || null
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save payment record.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F1722] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/25 focus:border-[#134E4A] dark:focus:border-[#2DD4BF]';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs">
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] overflow-hidden">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#D0D5DD] dark:bg-[#334155]" />
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAECF0] dark:border-[#242E3A]">
          <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
            {editingPayment ? 'Edit payment record' : 'Record payment'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525866] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E2733] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {!editingPayment && (
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Link to lend record (optional)
              </label>
              <select
                value={loanId}
                onChange={(e) => handleLoanSelect(e.target.value)}
                className={`${inputClass} px-3`}
              >
                <option value="">Standalone payment (not linked)</option>
                {activeLoans.map((loan) => {
                  const bal = getLoanBalance(loan);
                  return (
                    <option key={loan.id} value={loan.id}>
                      {loan.borrowerName} — {loan.itemName}
                      {bal > 0 ? ` (Due ${formatMoney(bal, currency)})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {selectedLoan && !editingPayment && (selectedLoan.rentalFee || selectedLoan.depositAmount) ? (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F6F7F8] dark:bg-[#0F1722] border border-[#E4E7EC] dark:border-[#242E3A] text-xs text-[#374151] dark:text-[#CBD5E1] tabular-nums flex flex-wrap gap-x-4 gap-y-1">
              <span>Fee: {formatMoney(selectedLoan.rentalFee ?? 0, currency)}</span>
              {(selectedLoan.depositAmount ?? 0) > 0 && (
                <span>Deposit: {formatMoney(selectedLoan.depositAmount ?? 0, currency)}</span>
              )}
              <span>Paid: {formatMoney(selectedLoan.amountPaid ?? 0, currency)}</span>
              <span className="font-semibold text-[#111827] dark:text-[#F3F4F6]">
                Balance: {formatMoney(getLoanBalance(selectedLoan), currency)}
              </span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Payer name *
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.BORROWER_NAME_MAX}
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                placeholder="e.g. Rohan Sharma"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                required
                step="0.01"
                min="0.01"
                max={LIMITS.AMOUNT_MAX}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          {!selectedLoan && (
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Item or description
              </label>
              <input
                type="text"
                maxLength={LIMITS.ITEM_NAME_MAX}
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Camera tripod rental"
                className={inputClass}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Payment type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as PaymentType)}
                className={`${inputClass} px-3`}
              >
                {PAYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {PAYMENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Method
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className={`${inputClass} px-3`}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Date *
              </label>
              <input
                type="date"
                required
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                className={`${inputClass} tabular-nums px-3`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              Notes (optional)
            </label>
            <textarea
              rows={2}
              maxLength={LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Receipt number, transfer reference, or reason..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F1722] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/25 focus:border-[#134E4A] dark:focus:border-[#2DD4BF] resize-none"
            />
          </div>

          {error && (
            <p className="text-sm text-[#B91C1C] dark:text-[#F87171]" role="alert">
              {error}
            </p>
          )}

          <div className="pt-2 pb-safe flex items-center justify-between gap-3">
            {editingPayment && onDelete ? (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onDelete(editingPayment);
                    onClose();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Could not remove payment.');
                  } finally {
                    setSaving(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Remove
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] text-sm font-medium text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : editingPayment ? 'Save changes' : 'Save payment'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
