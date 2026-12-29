import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarPlus,
  Check,
  Copy,
  Mail,
  MessageSquare,
  RotateCcw,
  Share2,
} from 'lucide-react';
import type { LoanRecord } from '../types';
import {
  buildReminderMessage,
  daysUntil,
  downloadReturnICS,
  formatShortDate,
} from '../utils/dates';
import { getContactHref } from '../utils/validation';

interface Props {
  loans: LoanRecord[];
  workspaceName: string;
  onReturnLoan: (loan: LoanRecord) => Promise<void>;
  onToggleDismissed: (loanId: string, dismissed: boolean) => Promise<void>;
}

export const RemindersView: React.FC<Props> = ({
  loans,
  workspaceName,
  onReturnLoan,
  onToggleDismissed,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const openLoans = loans
    .filter((l) => l.status === 'lent' || l.status === 'booked')
    .sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'));

  const overdue = openLoans.filter((l) => l.status === 'lent' && daysUntil(l.dueDate) < 0);
  const dueToday = openLoans.filter((l) => l.status === 'lent' && daysUntil(l.dueDate) === 0);
  const dueSoon = openLoans.filter((l) => {
    const diff = daysUntil(l.dueDate);
    return l.status === 'lent' && diff > 0 && diff <= 7;
  });
  const upcomingBookings = openLoans.filter((l) => l.status === 'booked');
  const openEnded = openLoans.filter((l) => l.status === 'lent' && !l.dueDate);

  const requestNotifications = async () => {
    if (!('Notification' in window)) return;
    const result = await Notification.requestPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      const count = overdue.length + dueToday.length;
      if (count > 0) {
        new Notification('Return reminders enabled', {
          body: `${count} ${count === 1 ? 'item is' : 'items are'} overdue or due back today in ${workspaceName}.`,
        });
      }
    }
  };

  const handleCopy = async (loan: LoanRecord) => {
    const msg = buildReminderMessage(loan, workspaceName);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(loan.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleShare = async (loan: LoanRecord) => {
    const msg = buildReminderMessage(loan, workspaceName);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Return reminder: ${loan.itemName}`,
          text: msg,
        });
      } catch {
        // User dismissed share
      }
    } else {
      await handleCopy(loan);
    }
  };

  const renderGroup = (
    title: string,
    subtitle: string,
    list: LoanRecord[],
    accentClass: string
  ) => {
    if (list.length === 0) return null;
    return (
      <section className="space-y-3">
        <div>
          <h2 className={`text-base font-semibold ${accentClass}`}>
            {title} · <span className="tabular-nums">{list.length}</span>
          </h2>
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">{subtitle}</p>
        </div>
        <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl divide-y divide-[#EAECF0] dark:divide-[#242E3A] overflow-hidden">
          {list.map((loan) => {
            const msg = buildReminderMessage(loan, workspaceName);
            const contact = getContactHref(loan.borrowerContact, msg);
            const hasDue = Boolean(loan.dueDate);
            const diff = daysUntil(loan.dueDate);
            const dayNote =
              loan.status === 'booked'
                ? `Pickup ${formatShortDate(loan.startDate)} · ${
                    hasDue ? `Due ${formatShortDate(loan.dueDate)}` : 'No due date'
                  }`
                : !hasDue
                ? `Lent on ${formatShortDate(loan.startDate)} · No return date set`
                : diff < 0
                ? `${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'day' : 'days'} overdue · Due ${formatShortDate(loan.dueDate)}`
                : diff === 0
                ? `Due today (${formatShortDate(loan.dueDate)})`
                : `Due in ${diff} ${diff === 1 ? 'day' : 'days'} (${formatShortDate(loan.dueDate)})`;

            return (
              <div
                key={loan.id}
                className={`p-4 sm:p-5 space-y-3 ${loan.reminderDismissed ? 'opacity-65' : ''}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
                      {loan.quantity > 1 ? `${loan.quantity}× ` : ''}
                      {loan.itemName}
                    </p>
                    <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-0.5">
                      {loan.borrowerName}
                      {loan.borrowerContact ? ` · ${loan.borrowerContact}` : ''}
                    </p>
                    <p className={`text-xs font-medium mt-1 tabular-nums ${accentClass}`}>
                      {dayNote}
                      {loan.reminderDismissed ? ' · Snoozed' : ''}
                    </p>
                  </div>

                  <button
                    onClick={() => void onToggleDismissed(loan.id, !loan.reminderDismissed)}
                    className="self-start inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg text-xs text-[#525866] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E2733] whitespace-nowrap cursor-pointer"
                  >
                    {loan.reminderDismissed ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </>
                    ) : (
                      <>
                        <BellOff className="w-3.5 h-3.5" />
                        Snooze
                      </>
                    )}
                  </button>
                </div>

                {/* Action row */}
                <div className="flex flex-wrap items-center gap-2">
                  {contact.type === 'sms' && (
                    <a
                      href={contact.href}
                      className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3.5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-xs font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Send SMS
                    </a>
                  )}
                  {contact.type === 'mailto' && (
                    <a
                      href={contact.href}
                      className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3.5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-xs font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Send Email
                    </a>
                  )}

                  <button
                    onClick={() => void handleShare(loan)}
                    className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
                      contact.type === 'none'
                        ? 'bg-[#134E4A] dark:bg-[#0F766E] text-white hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488]'
                        : 'border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A]'
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share reminder
                  </button>

                  <button
                    onClick={() => void handleCopy(loan)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 rounded-xl border border-[#E4E7EC] dark:border-[#242E3A] bg-white dark:bg-[#131920] text-xs font-medium text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap cursor-pointer"
                  >
                    {copiedId === loan.id ? (
                      <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === loan.id ? 'Copied' : 'Copy text'}
                  </button>

                  {hasDue && (
                    <button
                      onClick={() => downloadReturnICS(loan, workspaceName)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 rounded-xl border border-[#E4E7EC] dark:border-[#242E3A] bg-white dark:bg-[#131920] text-xs font-medium text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      Add to calendar
                    </button>
                  )}

                  {loan.status === 'lent' && (
                    <button
                      onClick={() => void onReturnLoan(loan)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
                      Mark returned
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-7">
      {/* Device Notification Opt-in Strip */}
      <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EEF2F1] dark:bg-[#1A2E2B] text-[#134E4A] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">Return-date alerts on this device</h2>
            <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-0.5 leading-relaxed">
              {notifPermission === 'granted'
                ? 'Browser notifications are enabled on this device. You can also export .ics reminders to your phone calendar.'
                : notifPermission === 'denied'
                ? 'Notifications are blocked in your browser settings. Use calendar export or SMS/Email reminders below.'
                : notifPermission === 'unsupported'
                ? 'Install this app or use Add to calendar to receive return alerts on your phone.'
                : 'Enable notifications to get a nudge on this phone or desktop when items are overdue or due today.'}
            </p>
          </div>
        </div>

        {notifPermission === 'default' && (
          <button
            onClick={() => void requestNotifications()}
            className="min-h-[44px] px-4 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Enable alerts
          </button>
        )}
      </div>

      {openLoans.length === 0 ? (
        <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-10 text-center">
          <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">No pending return reminders.</p>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            When you lend or book an item, its return reminders appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {renderGroup(
            'Overdue',
            'Past the scheduled return date — follow up with the borrower.',
            overdue,
            'text-[#B91C1C] dark:text-[#F87171]'
          )}
          {renderGroup(
            'Due today',
            'Items expected back by the end of today.',
            dueToday,
            'text-[#B45309] dark:text-[#FBBF24]'
          )}
          {renderGroup(
            'Due in the next 7 days',
            'Send an early nudge or save to your calendar.',
            dueSoon,
            'text-[#111827] dark:text-[#F3F4F6]'
          )}
          {renderGroup(
            'Upcoming bookings',
            'Reserved items awaiting pickup.',
            upcomingBookings,
            'text-[#1D4ED8] dark:text-[#60A5FA]'
          )}
          {renderGroup(
            'No return date set',
            'Open-ended loans — send a friendly check-in anytime.',
            openEnded,
            'text-[#525866] dark:text-[#9CA3AF]'
          )}
        </div>
      )}
    </div>
  );
};
