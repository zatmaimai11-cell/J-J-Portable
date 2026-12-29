import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  LIMITS,
  PAYMENT_METHODS,
  type CurrencyCode,
  type InventoryItem,
  type LoanRecord,
  type PaymentMethod,
} from '../types';
import type { LoanFormPayload } from '../services/firestoreService';
import { formatMoney } from '../utils/currency';
import { addDaysISO, todayISO } from '../utils/dates';
import { validateLoanInput } from '../utils/validation';

interface Props {
  open: boolean;
  items: InventoryItem[];
  currency: CurrencyCode;
  preselectedItemId?: string | null;
  editingLoan?: LoanRecord | null;
  defaultStatus?: 'booked' | 'lent';
  defaultLoanDays?: number;
  defaultReminderDays?: number;
  onClose: () => void;
  onCreate: (item: InventoryItem, payload: LoanFormPayload) => Promise<void>;
  onUpdate: (
    loanId: string,
    updates: {
      startDate: string;
      dueDate: string;
      borrowerName: string;
      borrowerContact: string;
      reminderDaysBefore: number;
      reminderDismissed: boolean;
      rentalFee: number;
      depositAmount: number;
      notes: string;
    }
  ) => Promise<void>;
  onDelete?: (loan: LoanRecord) => Promise<void>;
}

const REMINDER_OPTIONS = [
  { label: 'Same day', value: 0 },
  { label: '1 day before', value: 1 },
  { label: '2 days before', value: 2 },
  { label: '3 days before', value: 3 },
  { label: '1 week before', value: 7 },
];

export const LoanModal: React.FC<Props> = ({
  open,
  items,
  currency,
  preselectedItemId,
  editingLoan,
  defaultStatus = 'lent',
  defaultLoanDays = 7,
  defaultReminderDays = 2,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const [status, setStatus] = useState<'booked' | 'lent'>('lent');
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerContact, setBorrowerContact] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState('');
  const [reminderDaysBefore, setReminderDaysBefore] = useState(String(defaultReminderDays));
  const [rentalFee, setRentalFee] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'due' | 'paid'>('due');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingLoan) {
      setStatus(editingLoan.status === 'booked' ? 'booked' : 'lent');
      setItemId(editingLoan.itemId);
      setQuantity(String(editingLoan.quantity));
      setBorrowerName(editingLoan.borrowerName);
      setBorrowerContact(editingLoan.borrowerContact);
      setStartDate(editingLoan.startDate);
      setDueDate(editingLoan.dueDate || '');
      setReminderDaysBefore(String(editingLoan.reminderDaysBefore));
      setRentalFee(editingLoan.rentalFee ? String(editingLoan.rentalFee) : '');
      setPaymentStatus(
        (editingLoan.rentalFee ?? 0) > 0 && (editingLoan.amountPaid ?? 0) >= (editingLoan.rentalFee ?? 0)
          ? 'paid'
          : 'due'
      );
      setPaymentMethod('Cash');
      setNotes(editingLoan.notes);
    } else {
      const today = todayISO();
      const firstAvailable = items.find((i) => i.quantityAvailable > 0) || items[0];
      const nextStart = defaultStatus === 'booked' ? addDaysISO(today, 2) : today;
      setStatus(defaultStatus);
      setItemId(preselectedItemId || firstAvailable?.id || '');
      setQuantity('1');
      setBorrowerName('');
      setBorrowerContact('');
      setStartDate(nextStart);
      // Leave due date optional (blank) for "Lend now"; prefill suggested date for "Book ahead"
      setDueDate(defaultStatus === 'booked' ? addDaysISO(nextStart, defaultLoanDays) : '');
      setReminderDaysBefore(String(defaultReminderDays));
      setRentalFee('');
      setPaymentStatus('due');
      setPaymentMethod('Cash');
      setNotes('');
    }
    setError(null);
  }, [open, editingLoan, preselectedItemId, defaultStatus, defaultLoanDays, defaultReminderDays, items]);

  if (!open) return null;

  const selectedItem = items.find((i) => i.id === itemId);
  const feeValue = Math.max(0, parseFloat(rentalFee) || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseInt(quantity, 10);
    const maxAvail = editingLoan ? editingLoan.quantity : selectedItem?.quantityAvailable ?? 0;

    const validationErr = validateLoanInput({
      itemId,
      borrowerName,
      quantity: qty,
      maxAvailable: maxAvail,
      startDate,
      dueDate: dueDate.trim(),
      isNew: !editingLoan,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingLoan) {
        await onUpdate(editingLoan.id, {
          startDate,
          dueDate: dueDate.trim(),
          borrowerName,
          borrowerContact,
          reminderDaysBefore: parseInt(reminderDaysBefore, 10) || 0,
          reminderDismissed: false,
          rentalFee: feeValue,
          depositAmount: editingLoan.depositAmount ?? 0,
          notes,
        });
      } else if (selectedItem) {
        await onCreate(selectedItem, {
          itemId: selectedItem.id,
          itemName: selectedItem.name,
          quantity: qty,
          borrowerName,
          borrowerContact,
          status,
          startDate,
          dueDate: dueDate.trim(),
          reminderDaysBefore: parseInt(reminderDaysBefore, 10) || 0,
          rentalFee: feeValue,
          depositAmount: 0,
          amountPaidNow: paymentStatus === 'paid' ? feeValue : 0,
          paymentMethod,
          notes,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save record.');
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
            {editingLoan ? 'Edit loan or extend date' : status === 'booked' ? 'Book an item' : 'Lend an item'}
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
          {!editingLoan && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F3F5] dark:bg-[#0B0F14] rounded-xl">
              <button
                type="button"
                onClick={() => setStatus('lent')}
                className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  status === 'lent'
                    ? 'bg-white dark:bg-[#1E2733] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                    : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                Lend now
              </button>
              <button
                type="button"
                onClick={() => setStatus('booked')}
                className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  status === 'booked'
                    ? 'bg-white dark:bg-[#1E2733] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                    : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                Book ahead
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              Item *
            </label>
            {editingLoan ? (
              <div className="min-h-[44px] px-3.5 flex items-center rounded-xl bg-[#F6F7F8] dark:bg-[#0F1722] border border-[#E4E7EC] dark:border-[#242E3A] text-sm text-[#374151] dark:text-[#E2E8F0]">
                {editingLoan.quantity}× {editingLoan.itemName}
              </div>
            ) : (
              <select
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                className={inputClass}
              >
                {items.length === 0 && <option value="">No items in inventory yet</option>}
                {items.map((item) => (
                  <option key={item.id} value={item.id} disabled={item.quantityAvailable === 0}>
                    {item.name} ({item.quantityAvailable}/{item.quantityTotal} available)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Borrower name *
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.BORROWER_NAME_MAX}
                value={borrowerName}
                onChange={(e) => setBorrowerName(e.target.value)}
                placeholder="e.g. Rohan Sharma"
                className={inputClass}
              />
            </div>
            {!editingLoan && (
              <div>
                <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                  Qty *
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, selectedItem?.quantityAvailable ?? 1)}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              Phone or email (optional, for reminders)
            </label>
            <input
              type="text"
              maxLength={LIMITS.BORROWER_CONTACT_MAX}
              value={borrowerContact}
              onChange={(e) => setBorrowerContact(e.target.value)}
              placeholder="+91 98765 43210 or name@example.com"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                {status === 'booked' ? 'Pickup date *' : 'Checkout date *'}
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={`${inputClass} tabular-nums px-3`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Return due date (optional)
              </label>
              <input
                type="date"
                min={startDate}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={`${inputClass} tabular-nums px-3`}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: '+3 days', days: 3 },
              { label: '+7 days', days: 7 },
              { label: '+14 days', days: 14 },
            ].map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => setDueDate(addDaysISO(editingLoan && dueDate ? dueDate : startDate, opt.days))}
                className="min-h-[36px] px-3 rounded-lg border border-[#E4E7EC] dark:border-[#242E3A] bg-[#F9FAFB] dark:bg-[#1A222D] text-xs font-medium text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F1F3F5] dark:hover:bg-[#242E3A] cursor-pointer"
              >
                {opt.label}
              </button>
            ))}
            {dueDate && (
              <button
                type="button"
                onClick={() => setDueDate('')}
                className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#F3F4F6] dark:hover:bg-[#1E2733] cursor-pointer"
              >
                Clear date
              </button>
            )}
          </div>

          {dueDate && (
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Return reminder timing
              </label>
              <select
                value={reminderDaysBefore}
                onChange={(e) => setReminderDaysBefore(e.target.value)}
                className={inputClass}
              >
                {REMINDER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Optional fee & Paid / Due toggle (no security deposit) */}
          <div className="pt-3 border-t border-[#EAECF0] dark:border-[#242E3A] space-y-3">
            <p className="text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">
              Payment (optional, {currency})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1">
                  Amount / Fee
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={LIMITS.AMOUNT_MAX}
                  value={rentalFee}
                  onChange={(e) => setRentalFee(e.target.value)}
                  placeholder="0.00"
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              {!editingLoan ? (
                <div>
                  <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1">
                    Status
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F3F5] dark:bg-[#0B0F14] rounded-xl min-h-[44px]">
                    <button
                      type="button"
                      onClick={() => setPaymentStatus('due')}
                      className={`rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        paymentStatus === 'due'
                          ? 'bg-white dark:bg-[#1E2733] text-[#B45309] dark:text-[#FBBF24] shadow-xs'
                          : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                      }`}
                    >
                      Due
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentStatus('paid')}
                      className={`rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        paymentStatus === 'paid'
                          ? 'bg-white dark:bg-[#1E2733] text-[#15803D] dark:text-[#4ADE80] shadow-xs'
                          : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                      }`}
                    >
                      Paid
                    </button>
                  </div>
                </div>
              ) : (
                <div className="min-h-[44px] px-3.5 flex items-center rounded-xl bg-[#F6F7F8] dark:bg-[#0F1722] border border-[#E4E7EC] dark:border-[#242E3A] text-xs text-[#525866] dark:text-[#9CA3AF] tabular-nums">
                  Already paid:{' '}
                  <span className="ml-1 font-semibold text-[#111827] dark:text-[#F3F4F6]">
                    {formatMoney(editingLoan.amountPaid ?? 0, currency)}
                  </span>
                </div>
              )}
            </div>

            {!editingLoan && paymentStatus === 'paid' && (
              <div>
                <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1">
                  Payment method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className={inputClass}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                {feeValue === 0 && (
                  <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    Enter an amount above to automatically log this as a paid entry.
                  </p>
                )}
              </div>
            )}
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
              placeholder="Accessories handed over, project purpose, return drop-off spot..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F1722] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/25 focus:border-[#134E4A] dark:focus:border-[#2DD4BF] resize-none"
            />
          </div>

          {error && (
            <p className="text-sm text-[#B91C1C] dark:text-[#F87171]" role="alert">
              {error}
            </p>
          )}

          <div className="pt-2 pb-safe flex items-center justify-between gap-3">
            {editingLoan && onDelete ? (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onDelete(editingLoan);
                    onClose();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Could not remove entry.');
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
                disabled={saving || (!editingLoan && items.every((i) => i.quantityAvailable === 0))}
                className="min-h-[44px] px-5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {saving
                  ? 'Saving...'
                  : editingLoan
                  ? 'Save changes'
                  : status === 'booked'
                  ? 'Confirm booking'
                  : 'Log loan'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
