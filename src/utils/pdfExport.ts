import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CurrencyCode, LoanRecord, PaymentRecord } from '../types';
import { getLoanBalance, getLoanTotalDue, PAYMENT_TYPE_LABELS } from './currency';
import { formatShortDate, todayISO } from './dates';

export interface PDFExportOptions {
  appName: string;
  workspaceName: string;
  logoDataUrl?: string;
  currency: CurrencyCode;
  filterLabel?: string;
}

const BRAND_RGB: [number, number, number] = [19, 78, 74]; // #134E4A
const INK_RGB: [number, number, number] = [17, 24, 39]; // #111827
const MUTED_RGB: [number, number, number] = [82, 88, 102]; // #525866
const BORDER_RGB: [number, number, number] = [228, 231, 236]; // #E4E7EC
const STRIPE_RGB: [number, number, number] = [246, 247, 248]; // #F6F7F8

function formatMoneyPDF(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const maxFrac = currency === 'JPY' || currency === 'IDR' ? 0 : 2;
  const formatted = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: maxFrac,
    maximumFractionDigits: maxFrac,
  }).format(safe);

  // Use ASCII/WinAnsi-safe prefixes so jsPDF default Helvetica never renders broken glyphs
  if (currency === 'INR') return `Rs. ${formatted}`;
  if (currency === 'USD') return `$${formatted}`;
  if (currency === 'GBP') return `£${formatted}`;
  return `${currency} ${formatted}`;
}

function safeSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'lendlog'
  );
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const meta = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return typeof meta.lastAutoTable?.finalY === 'number' ? meta.lastAutoTable.finalY : fallback;
}

function drawHeader(doc: jsPDF, title: string, opts: PDFExportOptions): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  let textStartX = margin;

  // Slim top brand accent strip
  doc.setFillColor(...BRAND_RGB);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Optional imported logo
  if (opts.logoDataUrl && opts.logoDataUrl.startsWith('data:image/')) {
    try {
      const format = opts.logoDataUrl.includes('image/jpeg')
        ? 'JPEG'
        : opts.logoDataUrl.includes('image/webp')
        ? 'WEBP'
        : 'PNG';
      doc.addImage(opts.logoDataUrl, format, margin, 11, 13, 13);
      textStartX = margin + 17;
    } catch {
      // Skip logo if PDF renderer rejects format
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...INK_RGB);
  doc.text(title, textStartX, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED_RGB);
  const subParts = [opts.appName || 'Lendlog'];
  if (opts.workspaceName && opts.workspaceName !== opts.appName) {
    subParts.push(opts.workspaceName);
  }
  if (opts.filterLabel) {
    subParts.push(opts.filterLabel);
  }
  doc.text(subParts.join('  |  '), textStartX, 22.5);

  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.setFontSize(8.5);
  doc.text(`Generated ${generatedAt}`, pageWidth - margin, 17, { align: 'right' });
  doc.text(`Currency: ${opts.currency}`, pageWidth - margin, 22.5, { align: 'right' });

  doc.setDrawColor(...BORDER_RGB);
  doc.setLineWidth(0.4);
  doc.line(margin, 28, pageWidth - margin, 28);

  return 34;
}

function drawSummaryRow(
  doc: jsPDF,
  startY: number,
  cards: { label: string; value: string }[]
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const gap = 3;
  const boxW = (pageWidth - margin * 2 - gap * (cards.length - 1)) / cards.length;
  const boxH = 16;

  cards.forEach((card, i) => {
    const x = margin + i * (boxW + gap);
    doc.setFillColor(...STRIPE_RGB);
    doc.setDrawColor(...BORDER_RGB);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, startY, boxW, boxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED_RGB);
    doc.text(card.label, x + 3.5, startY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...INK_RGB);
    doc.text(card.value, x + 3.5, startY + 12);
  });

  return startY + boxH + 8;
}

function applyFooters(doc: jsPDF): void {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(...BORDER_RGB);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED_RGB);
    doc.text('Created and designed by Taso Tawmbing', margin, pageHeight - 8);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }
}

function addLoansTable(doc: jsPDF, loans: LoanRecord[], startY: number, currency: CurrencyCode): number {
  const sorted = [...loans].sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));

  const body = sorted.map((loan) => {
    const total = getLoanTotalDue(loan);
    const paid = loan.amountPaid ?? 0;
    const balance = getLoanBalance(loan);
    const payState =
      total === 0 && paid === 0
        ? '-'
        : balance === 0
        ? 'Paid'
        : paid > 0
        ? `Due ${formatMoneyPDF(balance, currency)}`
        : 'Due';

    const statusLabel = loan.status.charAt(0).toUpperCase() + loan.status.slice(1);
    const returnedText = loan.returnedDate ? formatShortDate(loan.returnedDate) : '-';

    return [
      `${loan.quantity > 1 ? `${loan.quantity}x ` : ''}${loan.itemName}`,
      loan.borrowerName + (loan.borrowerContact ? `\n${loan.borrowerContact}` : ''),
      statusLabel,
      formatShortDate(loan.startDate),
      loan.dueDate ? formatShortDate(loan.dueDate) : 'No due date',
      returnedText,
      total > 0 ? formatMoneyPDF(total, currency) : '-',
      paid > 0 ? formatMoneyPDF(paid, currency) : '-',
      payState,
      loan.notes || '-',
    ];
  });

  autoTable(doc, {
    startY,
    head: [['Item', 'Borrower', 'Status', 'Start', 'Due Date', 'Returned', 'Fee', 'Paid', 'Payment', 'Notes']],
    body: body.length > 0 ? body : [['No lending records found.', '', '', '', '', '', '', '', '', '']],
    theme: 'striped',
    margin: { left: 14, right: 14, bottom: 18 },
    styles: {
      fontSize: 7.5,
      cellPadding: 2.5,
      textColor: INK_RGB,
      overflow: 'linebreak',
      lineColor: BORDER_RGB,
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: BRAND_RGB,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    alternateRowStyles: {
      fillColor: STRIPE_RGB,
    },
    columnStyles: {
      0: { cellWidth: 34 },
      1: { cellWidth: 34 },
      2: { cellWidth: 16 },
      3: { cellWidth: 18 },
      4: { cellWidth: 20 },
      5: { cellWidth: 18 },
      6: { halign: 'right', cellWidth: 22 },
      7: { halign: 'right', cellWidth: 22 },
      8: { cellWidth: 24 },
      9: { cellWidth: 'auto' },
    },
  });

  return getLastTableY(doc, startY + 12);
}

function addPaymentsTable(doc: jsPDF, payments: PaymentRecord[], startY: number, currency: CurrencyCode): number {
  const sorted = [...payments].sort((a, b) => (b.paidDate || '').localeCompare(a.paidDate || ''));

  const body = sorted.map((p) => {
    const signed = p.type === 'refund' ? `-${formatMoneyPDF(p.amount, currency)}` : formatMoneyPDF(p.amount, currency);
    return [
      formatShortDate(p.paidDate),
      p.payerName,
      p.itemName || 'Standalone payment',
      PAYMENT_TYPE_LABELS[p.type],
      p.method,
      signed,
      p.notes || '-',
    ];
  });

  autoTable(doc, {
    startY,
    head: [['Date', 'Payer', 'Item / Description', 'Type', 'Method', 'Amount', 'Notes']],
    body: body.length > 0 ? body : [['No payment records found.', '', '', '', '', '', '']],
    theme: 'striped',
    margin: { left: 14, right: 14, bottom: 18 },
    styles: {
      fontSize: 8,
      cellPadding: 2.8,
      textColor: INK_RGB,
      overflow: 'linebreak',
      lineColor: BORDER_RGB,
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: BRAND_RGB,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: STRIPE_RGB,
    },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 32 },
      2: { cellWidth: 42 },
      3: { cellWidth: 24 },
      4: { cellWidth: 26 },
      5: { halign: 'right', cellWidth: 28 },
      6: { cellWidth: 'auto' },
    },
  });

  return getLastTableY(doc, startY + 12);
}

export function exportLendingHistoryPDF(loans: LoanRecord[], opts: PDFExportOptions): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, 'Lending History Report', opts);

  const activeCount = loans.filter((l) => l.status === 'lent' || l.status === 'booked').length;
  const returnedCount = loans.filter((l) => l.status === 'returned').length;
  const totalFee = loans
    .filter((l) => l.status !== 'cancelled')
    .reduce((sum, l) => sum + getLoanTotalDue(l), 0);
  const totalDue = loans
    .filter((l) => l.status !== 'cancelled')
    .reduce((sum, l) => sum + getLoanBalance(l), 0);

  y = drawSummaryRow(doc, y, [
    { label: 'Total Records', value: String(loans.length) },
    { label: 'Active / Booked', value: String(activeCount) },
    { label: 'Returned', value: String(returnedCount) },
    { label: 'Total Billed', value: formatMoneyPDF(totalFee, opts.currency) },
    { label: 'Balance Due', value: formatMoneyPDF(totalDue, opts.currency) },
  ]);

  addLoansTable(doc, loans, y, opts.currency);
  applyFooters(doc);

  doc.save(`${safeSlug(opts.appName)}-lending-history-${todayISO()}.pdf`);
}

export function exportPaymentsPDF(
  payments: PaymentRecord[],
  loans: LoanRecord[],
  opts: PDFExportOptions
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, 'Payment & Amount Records', opts);

  let collected = 0;
  let refunds = 0;
  for (const p of payments) {
    if (p.type === 'refund') refunds += p.amount;
    else collected += p.amount;
  }
  const balanceDue = loans
    .filter((l) => l.status !== 'cancelled')
    .reduce((sum, l) => sum + getLoanBalance(l), 0);

  y = drawSummaryRow(doc, y, [
    { label: 'Entries', value: String(payments.length) },
    { label: 'Total Received', value: formatMoneyPDF(collected, opts.currency) },
    { label: 'Refunds Issued', value: formatMoneyPDF(refunds, opts.currency) },
    { label: 'Net Collected', value: formatMoneyPDF(Math.max(0, collected - refunds), opts.currency) },
    { label: 'Balance Due', value: formatMoneyPDF(balanceDue, opts.currency) },
  ]);

  addPaymentsTable(doc, payments, y, opts.currency);
  applyFooters(doc);

  doc.save(`${safeSlug(opts.appName)}-payment-records-${todayISO()}.pdf`);
}

export function exportCombinedReportPDF(
  loans: LoanRecord[],
  payments: PaymentRecord[],
  opts: PDFExportOptions
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, 'Lending & Amount Statement', opts);

  let collected = 0;
  let refunds = 0;
  for (const p of payments) {
    if (p.type === 'refund') refunds += p.amount;
    else collected += p.amount;
  }
  const netCollected = Math.max(0, collected - refunds);
  const balanceDue = loans
    .filter((l) => l.status !== 'cancelled')
    .reduce((sum, l) => sum + getLoanBalance(l), 0);
  const activeCount = loans.filter((l) => l.status === 'lent' || l.status === 'booked').length;

  y = drawSummaryRow(doc, y, [
    { label: 'Lending Records', value: String(loans.length) },
    { label: 'Active / Booked', value: String(activeCount) },
    { label: 'Payment Entries', value: String(payments.length) },
    { label: 'Net Collected', value: formatMoneyPDF(netCollected, opts.currency) },
    { label: 'Balance Due', value: formatMoneyPDF(balanceDue, opts.currency) },
  ]);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...INK_RGB);
  doc.text('1. Lending History', 14, y + 1);
  y = addLoansTable(doc, loans, y + 4, opts.currency);

  const pageHeight = doc.internal.pageSize.getHeight();
  if (y + 38 > pageHeight - 16) {
    doc.addPage();
    y = 18;
  } else {
    y += 10;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...INK_RGB);
  doc.text('2. Payment & Amount Records', 14, y);
  addPaymentsTable(doc, payments, y + 3, opts.currency);

  applyFooters(doc);

  doc.save(`${safeSlug(opts.appName)}-full-report-${todayISO()}.pdf`);
}
