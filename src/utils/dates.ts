import type { LoanRecord } from '../types';

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function daysUntil(targetISO: string): number {
  if (!targetISO || !/^\d{4}-\d{2}-\d{2}$/.test(targetISO)) {
    return Number.POSITIVE_INFINITY;
  }
  const now = todayISO();
  const [ay, am, ad] = now.split('-').map(Number);
  const [by, bm, bd] = targetISO.split('-').map(Number);
  const a = new Date(ay, am - 1, ad).getTime();
  const b = new Date(by, bm - 1, bd).getTime();
  return Math.round((b - a) / 86400000);
}

export function formatShortDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const currentYear = new Date().getFullYear();
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(y !== currentYear ? { year: 'numeric' } : {}),
  });
}

export function getDueLabel(dueDate: string, status: LoanRecord['status']): {
  label: string;
  urgency: 'overdue' | 'today' | 'soon' | 'upcoming' | 'done';
} {
  if (status === 'returned') {
    return { label: 'Returned', urgency: 'done' };
  }
  if (status === 'cancelled') {
    return { label: 'Cancelled', urgency: 'done' };
  }
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return { label: 'No due date', urgency: 'upcoming' };
  }
  const diff = daysUntil(dueDate);
  if (diff < 0) {
    const abs = Math.abs(diff);
    return {
      label: abs === 1 ? 'Overdue by 1 day' : `Overdue by ${abs} days`,
      urgency: 'overdue',
    };
  }
  if (diff === 0) {
    return { label: 'Due today', urgency: 'today' };
  }
  if (diff === 1) {
    return { label: 'Due tomorrow', urgency: 'soon' };
  }
  if (diff <= 3) {
    return { label: `Due in ${diff} days`, urgency: 'soon' };
  }
  return { label: `Due in ${diff} days`, urgency: 'upcoming' };
}

export function buildReminderMessage(loan: LoanRecord, workspaceName: string): string {
  const hasDue = Boolean(loan.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(loan.dueDate));
  const diff = hasDue ? daysUntil(loan.dueDate) : Number.POSITIVE_INFINITY;
  const dateText = hasDue ? formatShortDate(loan.dueDate) : '';
  const qtyText = loan.quantity > 1 ? `${loan.quantity}x ` : '';
  if (loan.status === 'booked') {
    return hasDue
      ? `Hi ${loan.borrowerName}, reminder for your booking of ${qtyText}${loan.itemName} from ${workspaceName}, starting ${formatShortDate(loan.startDate)} and due back ${dateText}.`
      : `Hi ${loan.borrowerName}, reminder for your booking of ${qtyText}${loan.itemName} from ${workspaceName}, starting ${formatShortDate(loan.startDate)}.`;
  }
  if (!hasDue) {
    return `Hi ${loan.borrowerName}, friendly check-in about ${qtyText}${loan.itemName} (borrowed from ${workspaceName} on ${formatShortDate(loan.startDate)}). Let us know when you plan to return it.`;
  }
  if (diff < 0) {
    const abs = Math.abs(diff);
    return `Hi ${loan.borrowerName}, friendly reminder that ${qtyText}${loan.itemName} (borrowed from ${workspaceName}) was due back on ${dateText} (${abs} ${abs === 1 ? 'day' : 'days'} ago). Let us know when you can return it.`;
  }
  if (diff === 0) {
    return `Hi ${loan.borrowerName}, friendly reminder that ${qtyText}${loan.itemName} (borrowed from ${workspaceName}) is due back today (${dateText}).`;
  }
  return `Hi ${loan.borrowerName}, reminder that ${qtyText}${loan.itemName} (borrowed from ${workspaceName}) is due back on ${dateText}.`;
}

export function downloadReturnICS(loan: LoanRecord, workspaceName: string): void {
  if (!loan.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(loan.dueDate)) return;
  const compact = loan.dueDate.replace(/-/g, '');
  const nextCompact = addDaysISO(loan.dueDate, 1).replace(/-/g, '');
  const qtyText = loan.quantity > 1 ? `${loan.quantity}x ` : '';
  const summary = `Return: ${qtyText}${loan.itemName} (${loan.borrowerName})`;
  const description = `${workspaceName} — Return reminder for ${qtyText}${loan.itemName} borrowed by ${loan.borrowerName}.${loan.borrowerContact ? ` Contact: ${loan.borrowerContact}.` : ''}${loan.notes ? ` Notes: ${loan.notes}` : ''}`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Lendlog//Return Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:lendlog-${loan.id}@lendlog.app`,
    `DTSTART;VALUE=DATE:${compact}`,
    `DTEND;VALUE=DATE:${nextCompact}`,
    `SUMMARY:${summary.replace(/[\r\n,;]/g, ' ')}`,
    `DESCRIPTION:${description.replace(/[\r\n,;]/g, ' ')}`,
    'BEGIN:VALARM',
    `TRIGGER:-P${Math.max(1, loan.reminderDaysBefore || 1)}D`,
    'ACTION:DISPLAY',
    `DESCRIPTION:Reminder: ${summary.replace(/[\r\n,;]/g, ' ')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `return-${loan.itemName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
