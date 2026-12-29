import { LIMITS, PATTERNS } from '../types';

export function generateInviteCode(): string {
  // Exclude ambiguous characters (0, O, 1, I)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

export function generateId(prefix = 'id'): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function isValidInviteCode(code: string): boolean {
  return PATTERNS.INVITE_CODE.test(code.trim().toUpperCase());
}

export function isValidDateInput(dateStr: string): boolean {
  return PATTERNS.DATE.test(dateStr);
}

export function validateItemInput(input: {
  name: string;
  quantityTotal: number;
  quantityAvailable: number;
}): string | null {
  const name = input.name.trim();
  if (name.length < LIMITS.ITEM_NAME_MIN) return 'Item name is required.';
  if (name.length > LIMITS.ITEM_NAME_MAX) return `Item name must be under ${LIMITS.ITEM_NAME_MAX} characters.`;
  if (!Number.isInteger(input.quantityTotal) || input.quantityTotal < LIMITS.QTY_MIN || input.quantityTotal > LIMITS.QTY_MAX) {
    return `Total quantity must be between ${LIMITS.QTY_MIN} and ${LIMITS.QTY_MAX}.`;
  }
  if (!Number.isInteger(input.quantityAvailable) || input.quantityAvailable < 0 || input.quantityAvailable > input.quantityTotal) {
    return 'Available quantity cannot be negative or exceed total quantity.';
  }
  return null;
}

export function validateLoanInput(input: {
  itemId: string;
  borrowerName: string;
  quantity: number;
  maxAvailable: number;
  startDate: string;
  dueDate: string;
  isNew: boolean;
}): string | null {
  if (!input.itemId || !PATTERNS.ID.test(input.itemId)) return 'Select a valid item.';
  const borrower = input.borrowerName.trim();
  if (borrower.length < LIMITS.BORROWER_NAME_MIN) return 'Borrower name is required.';
  if (borrower.length > LIMITS.BORROWER_NAME_MAX) return `Borrower name must be under ${LIMITS.BORROWER_NAME_MAX} characters.`;
  if (!Number.isInteger(input.quantity) || input.quantity < LIMITS.QTY_MIN || input.quantity > LIMITS.QTY_MAX) {
    return 'Quantity must be at least 1.';
  }
  if (input.isNew && input.quantity > input.maxAvailable) {
    return `Only ${input.maxAvailable} unit${input.maxAvailable === 1 ? '' : 's'} currently available.`;
  }
  if (!isValidDateInput(input.startDate)) {
    return 'Select a valid start date.';
  }
  if (input.dueDate) {
    if (!isValidDateInput(input.dueDate)) {
      return 'Select a valid return date or leave it blank.';
    }
    if (input.dueDate < input.startDate) {
      return 'Return date must be on or after the start date.';
    }
  }
  return null;
}

export function getContactHref(contact: string, message: string): {
  type: 'sms' | 'mailto' | 'none';
  href: string;
} {
  const trimmed = contact.trim();
  if (!trimmed) return { type: 'none', href: '' };
  if (trimmed.includes('@') && trimmed.includes('.')) {
    return {
      type: 'mailto',
      href: `mailto:${encodeURIComponent(trimmed)}?subject=${encodeURIComponent('Return reminder')}&body=${encodeURIComponent(message)}`,
    };
  }
  const phone = trimmed.replace(/[^+\d]/g, '');
  if (phone.length >= 6) {
    return {
      type: 'sms',
      href: `sms:${phone}?body=${encodeURIComponent(message)}`,
    };
  }
  return { type: 'none', href: '' };
}
