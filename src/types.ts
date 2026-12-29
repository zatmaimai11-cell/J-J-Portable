import type { Timestamp } from 'firebase/firestore';

export const CATEGORIES = [
  'Camera & AV',
  'Tools',
  'Camping & Outdoor',
  'Electronics',
  'Books & Media',
  'Kitchen',
  'Sports',
  'Other',
] as const;

export type ItemCategory = (typeof CATEGORIES)[number];

export const CONDITIONS = ['Excellent', 'Good', 'Fair', 'Needs Repair'] as const;
export type ItemCondition = (typeof CONDITIONS)[number];

export const CURRENCIES = [
  'INR', 'USD', 'EUR', 'GBP', 'JPY', 'MYR', 'SGD',
  'AUD', 'CAD', 'THB', 'IDR', 'PHP',
] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export type ThemeMode = 'light' | 'dark' | 'system';

export const PAYMENT_TYPES = ['rental', 'deposit', 'late_fee', 'refund', 'other'] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const PAYMENT_METHODS = ['Cash', 'Card', 'Bank Transfer', 'E-Wallet', 'Other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type LoanStatus = 'booked' | 'lent' | 'returned' | 'cancelled';
export type WorkspaceRole = 'owner' | 'member';

// Verbatim blueprint constraints
export const LIMITS = {
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 80,
  WORKSPACE_NAME_MIN: 1,
  WORKSPACE_NAME_MAX: 80,
  APP_NAME_MIN: 1,
  APP_NAME_MAX: 40,
  LOGO_DATA_URL_MAX: 100000,
  DEFAULT_LOAN_DAYS_MIN: 1,
  DEFAULT_LOAN_DAYS_MAX: 365,
  ITEM_NAME_MIN: 1,
  ITEM_NAME_MAX: 100,
  ASSET_CODE_MAX: 24,
  LOCATION_MAX: 80,
  NOTES_MAX: 500,
  IMAGE_URL_MAX: 300,
  BORROWER_NAME_MIN: 1,
  BORROWER_NAME_MAX: 80,
  BORROWER_CONTACT_MAX: 120,
  QTY_MIN: 1,
  QTY_MAX: 9999,
  AMOUNT_MAX: 999999,
  REMINDER_DAYS_MIN: 0,
  REMINDER_DAYS_MAX: 30,
  ID_MAX: 128,
} as const;

export const PATTERNS = {
  ID: /^[a-zA-Z0-9_-]+$/,
  INVITE_CODE: /^[A-Z0-9]{8}$/,
  DATE: /^\d{4}-\d{2}-\d{2}$/,
} as const;

export interface UserProfile {
  displayName: string;
  activeWorkspaceId: string;
  reminderLeadDays: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserWorkspaceRef {
  workspaceId: string;
  name: string;
  role: WorkspaceRole;
  joinedAt: Timestamp;
}

export interface Workspace {
  id: string;
  name: string;
  ownerId: string;
  inviteCode: string;
  appName?: string;
  logoDataUrl?: string;
  defaultLoanDays?: number;
  defaultReminderDays?: number;
  currency?: CurrencyCode;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface WorkspaceMember {
  id: string;
  userId: string;
  displayName: string;
  role: WorkspaceRole;
  inviteCode?: string;
  joinedAt: Timestamp;
}

export interface InventoryItem {
  id: string;
  name: string;
  assetCode: string;
  category: ItemCategory;
  location: string;
  condition: ItemCondition;
  quantityTotal: number;
  quantityAvailable: number;
  notes: string;
  imageUrl: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LoanRecord {
  id: string;
  itemId: string;
  itemName: string;
  quantity: number;
  borrowerName: string;
  borrowerContact: string;
  status: LoanStatus;
  startDate: string;
  dueDate: string;
  returnedDate: string;
  reminderDaysBefore: number;
  reminderDismissed: boolean;
  rentalFee?: number;
  depositAmount?: number;
  amountPaid?: number;
  notes: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PaymentRecord {
  id: string;
  loanId: string;
  itemName: string;
  payerName: string;
  amount: number;
  type: PaymentType;
  method: PaymentMethod;
  paidDate: string;
  notes: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type ActiveTab = 'overview' | 'inventory' | 'bookings' | 'reminders' | 'settings';
