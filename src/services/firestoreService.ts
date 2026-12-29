import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
  deleteDoc,
  writeBatch,
  type FieldValue,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  LIMITS,
  type CurrencyCode,
  type InventoryItem,
  type ItemCategory,
  type ItemCondition,
  type LoanRecord,
  type LoanStatus,
  type PaymentMethod,
  type PaymentRecord,
  type PaymentType,
  type Workspace,
} from '../types';
import { roundMoney } from '../utils/currency';
import { addDaysISO, todayISO } from '../utils/dates';
import {
  clampInt,
  generateId,
  generateInviteCode,
  isValidInviteCode,
  sanitizeString,
} from '../utils/validation';

export interface ItemFormPayload {
  name: string;
  assetCode: string;
  category: ItemCategory;
  location: string;
  condition: ItemCondition;
  quantityTotal: number;
  quantityAvailable: number;
  notes: string;
  imageUrl: string;
}

export interface LoanFormPayload {
  itemId: string;
  itemName: string;
  quantity: number;
  borrowerName: string;
  borrowerContact: string;
  status: 'booked' | 'lent';
  startDate: string;
  dueDate: string;
  reminderDaysBefore: number;
  rentalFee: number;
  depositAmount: number;
  amountPaidNow: number;
  paymentMethod: PaymentMethod;
  notes: string;
}

export interface PaymentFormPayload {
  loanId: string;
  itemName: string;
  payerName: string;
  amount: number;
  type: PaymentType;
  method: PaymentMethod;
  paidDate: string;
  notes: string;
}

function getUserDisplayName(user: User): string {
  const base = user.displayName || user.email?.split('@')[0] || 'Member';
  return sanitizeString(base, LIMITS.DISPLAY_NAME_MAX) || 'Member';
}

export async function ensureUserProfileAndWorkspace(user: User): Promise<string> {
  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      if (typeof data.activeWorkspaceId === 'string' && data.activeWorkspaceId.length > 0) {
        return data.activeWorkspaceId;
      }
    }

    const wsId = generateId('ws');
    const inviteCode = generateInviteCode();
    const displayName = getUserDisplayName(user);
    const wsName = sanitizeString(`${displayName.split(' ')[0]}'s Inventory`, LIMITS.WORKSPACE_NAME_MAX);
    const now = serverTimestamp();

    const batch = writeBatch(db);
    if (!snap.exists()) {
      batch.set(userRef, {
        displayName,
        activeWorkspaceId: wsId,
        reminderLeadDays: 2,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      batch.update(userRef, {
        activeWorkspaceId: wsId,
        updatedAt: now,
      });
    }

    batch.set(doc(db, 'workspaces', wsId), {
      name: wsName,
      ownerId: user.uid,
      inviteCode,
      currency: 'INR',
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'workspaces', wsId, 'members', user.uid), {
      userId: user.uid,
      displayName,
      role: 'owner',
      joinedAt: now,
    });

    batch.set(doc(db, 'workspaceInvites', inviteCode), {
      workspaceId: wsId,
      workspaceName: wsName,
      ownerId: user.uid,
      active: true,
      createdAt: now,
    });

    batch.set(doc(db, 'users', user.uid, 'workspaces', wsId), {
      workspaceId: wsId,
      name: wsName,
      role: 'owner',
      joinedAt: now,
    });

    await batch.commit();
    return wsId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function createSharedWorkspace(user: User, rawName: string): Promise<string> {
  const name = sanitizeString(rawName, LIMITS.WORKSPACE_NAME_MAX);
  if (!name) throw new Error('Workspace name is required.');
  const wsId = generateId('ws');
  const inviteCode = generateInviteCode();
  const displayName = getUserDisplayName(user);
  const now = serverTimestamp();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', wsId), {
      name,
      ownerId: user.uid,
      inviteCode,
      currency: 'INR',
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'workspaces', wsId, 'members', user.uid), {
      userId: user.uid,
      displayName,
      role: 'owner',
      joinedAt: now,
    });
    batch.set(doc(db, 'workspaceInvites', inviteCode), {
      workspaceId: wsId,
      workspaceName: name,
      ownerId: user.uid,
      active: true,
      createdAt: now,
    });
    batch.set(doc(db, 'users', user.uid, 'workspaces', wsId), {
      workspaceId: wsId,
      name,
      role: 'owner',
      joinedAt: now,
    });
    batch.update(doc(db, 'users', user.uid), {
      activeWorkspaceId: wsId,
      updatedAt: now,
    });
    await batch.commit();
    return wsId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${wsId}`);
  }
}

export async function joinWorkspaceByCode(user: User, rawCode: string): Promise<{ workspaceId: string; name: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!isValidInviteCode(code)) {
    throw new Error('Enter a valid 8-character invite code.');
  }

  let inviteData: { workspaceId: string; workspaceName: string; active: boolean } | null = null;
  try {
    const inviteSnap = await getDoc(doc(db, 'workspaceInvites', code));
    if (!inviteSnap.exists()) {
      throw new Error('Invite code not found. Double-check and try again.');
    }
    const data = inviteSnap.data();
    if (!data.active) {
      throw new Error('This invite code has been deactivated.');
    }
    inviteData = {
      workspaceId: String(data.workspaceId),
      workspaceName: String(data.workspaceName),
      active: Boolean(data.active),
    };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Invite code') || error.message.includes('deactivated'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `workspaceInvites/${code}`);
  }

  const { workspaceId, workspaceName } = inviteData!;
  const displayName = getUserDisplayName(user);
  const now = serverTimestamp();

  try {
    const memberRef = doc(db, 'workspaces', workspaceId, 'members', user.uid);
    const existingMember = await getDoc(memberRef);
    const batch = writeBatch(db);
    if (!existingMember.exists()) {
      batch.set(memberRef, {
        userId: user.uid,
        displayName,
        role: 'member',
        inviteCode: code,
        joinedAt: now,
      });
      batch.set(doc(db, 'users', user.uid, 'workspaces', workspaceId), {
        workspaceId,
        name: sanitizeString(workspaceName, LIMITS.WORKSPACE_NAME_MAX),
        role: 'member',
        joinedAt: now,
      });
    }
    batch.update(doc(db, 'users', user.uid), {
      activeWorkspaceId: workspaceId,
      updatedAt: now,
    });
    await batch.commit();
    return { workspaceId, name: workspaceName };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/members/${user.uid}`);
  }
}

export async function switchActiveWorkspace(userId: string, workspaceId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', userId), {
      activeWorkspaceId: workspaceId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function rotateWorkspaceInviteCode(workspace: Workspace): Promise<string> {
  const newCode = generateInviteCode();
  const now = serverTimestamp();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspace.id), {
      inviteCode: newCode,
      updatedAt: now,
    });
    if (workspace.inviteCode && isValidInviteCode(workspace.inviteCode)) {
      batch.update(doc(db, 'workspaceInvites', workspace.inviteCode), {
        active: false,
      });
    }
    batch.set(doc(db, 'workspaceInvites', newCode), {
      workspaceId: workspace.id,
      workspaceName: workspace.name,
      ownerId: workspace.ownerId,
      active: true,
      createdAt: now,
    });
    await batch.commit();
    return newCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspace.id}`);
  }
}

export async function renameWorkspace(workspace: Workspace, rawName: string, userId: string): Promise<void> {
  const name = sanitizeString(rawName, LIMITS.WORKSPACE_NAME_MAX);
  if (!name) throw new Error('Workspace name is required.');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspace.id), {
      name,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', userId, 'workspaces', workspace.id), {
      name,
    });
    if (workspace.inviteCode && isValidInviteCode(workspace.inviteCode)) {
      batch.update(doc(db, 'workspaceInvites', workspace.inviteCode), {
        workspaceName: name,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspace.id}`);
  }
}

export async function createInventoryItem(
  workspaceId: string,
  userId: string,
  payload: ItemFormPayload
): Promise<string> {
  const itemId = generateId('item');
  const qtyTotal = clampInt(payload.quantityTotal, LIMITS.QTY_MIN, LIMITS.QTY_MAX);
  const qtyAvail = clampInt(payload.quantityAvailable, 0, qtyTotal);
  const now = serverTimestamp();

  const docData: Record<string, string | number | FieldValue> = {
    name: sanitizeString(payload.name, LIMITS.ITEM_NAME_MAX),
    assetCode: sanitizeString(payload.assetCode.toUpperCase(), LIMITS.ASSET_CODE_MAX),
    category: payload.category,
    location: sanitizeString(payload.location, LIMITS.LOCATION_MAX),
    condition: payload.condition,
    quantityTotal: qtyTotal,
    quantityAvailable: qtyAvail,
    notes: sanitizeString(payload.notes, LIMITS.NOTES_MAX),
    imageUrl: sanitizeString(payload.imageUrl, LIMITS.IMAGE_URL_MAX),
    createdBy: userId,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'items', itemId), docData);
    await batch.commit();
    return itemId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${workspaceId}/items/${itemId}`);
  }
}

export async function updateInventoryItem(
  workspaceId: string,
  item: InventoryItem,
  payload: ItemFormPayload
): Promise<void> {
  const qtyTotal = clampInt(payload.quantityTotal, LIMITS.QTY_MIN, LIMITS.QTY_MAX);
  const qtyAvail = clampInt(payload.quantityAvailable, 0, qtyTotal);

  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'items', item.id), {
      name: sanitizeString(payload.name, LIMITS.ITEM_NAME_MAX),
      assetCode: sanitizeString(payload.assetCode.toUpperCase(), LIMITS.ASSET_CODE_MAX),
      category: payload.category,
      location: sanitizeString(payload.location, LIMITS.LOCATION_MAX),
      condition: payload.condition,
      quantityTotal: qtyTotal,
      quantityAvailable: qtyAvail,
      notes: sanitizeString(payload.notes, LIMITS.NOTES_MAX),
      imageUrl: sanitizeString(payload.imageUrl, LIMITS.IMAGE_URL_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/items/${item.id}`);
  }
}

export async function deleteInventoryItem(workspaceId: string, itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workspaces/${workspaceId}/items/${itemId}`);
  }
}

export async function createLoanRecord(
  workspaceId: string,
  userId: string,
  item: InventoryItem,
  payload: LoanFormPayload
): Promise<string> {
  const loanId = generateId('loan');
  const qty = clampInt(payload.quantity, LIMITS.QTY_MIN, LIMITS.QTY_MAX);
  const nextAvailable = clampInt(item.quantityAvailable - qty, 0, item.quantityTotal);
  const rentalFee = roundMoney(payload.rentalFee);
  const depositAmount = roundMoney(payload.depositAmount);
  const amountPaidNow = roundMoney(payload.amountPaidNow);
  const now = serverTimestamp();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'loans', loanId), {
      itemId: item.id,
      itemName: sanitizeString(payload.itemName || item.name, LIMITS.ITEM_NAME_MAX),
      quantity: qty,
      borrowerName: sanitizeString(payload.borrowerName, LIMITS.BORROWER_NAME_MAX),
      borrowerContact: sanitizeString(payload.borrowerContact, LIMITS.BORROWER_CONTACT_MAX),
      status: payload.status,
      startDate: payload.startDate,
      dueDate: payload.dueDate,
      returnedDate: '',
      reminderDaysBefore: clampInt(payload.reminderDaysBefore, LIMITS.REMINDER_DAYS_MIN, LIMITS.REMINDER_DAYS_MAX),
      reminderDismissed: false,
      rentalFee,
      depositAmount,
      amountPaid: amountPaidNow,
      notes: sanitizeString(payload.notes, LIMITS.NOTES_MAX),
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    });

    if (amountPaidNow > 0) {
      const paymentId = generateId('pay');
      batch.set(doc(db, 'workspaces', workspaceId, 'payments', paymentId), {
        loanId,
        itemName: sanitizeString(payload.itemName || item.name, LIMITS.ITEM_NAME_MAX),
        payerName: sanitizeString(payload.borrowerName, LIMITS.BORROWER_NAME_MAX),
        amount: amountPaidNow,
        type: 'rental',
        method: payload.paymentMethod,
        paidDate: payload.startDate,
        notes: 'Paid when loan was recorded',
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      });
    }

    batch.update(doc(db, 'workspaces', workspaceId, 'items', item.id), {
      quantityAvailable: nextAvailable,
      updatedAt: now,
    });

    await batch.commit();
    return loanId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${workspaceId}/loans/${loanId}`);
  }
}

export async function handOverBookedLoan(workspaceId: string, loan: LoanRecord): Promise<void> {
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'loans', loan.id), {
      status: 'lent' as LoanStatus,
      startDate: todayISO(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/loans/${loan.id}`);
  }
}

export async function markLoanReturned(
  workspaceId: string,
  loan: LoanRecord,
  item?: InventoryItem
): Promise<void> {
  const now = serverTimestamp();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'loans', loan.id), {
      status: 'returned' as LoanStatus,
      returnedDate: todayISO(),
      updatedAt: now,
    });
    if (item) {
      const nextAvailable = clampInt(item.quantityAvailable + loan.quantity, 0, item.quantityTotal);
      batch.update(doc(db, 'workspaces', workspaceId, 'items', item.id), {
        quantityAvailable: nextAvailable,
        updatedAt: now,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/loans/${loan.id}`);
  }
}

export async function cancelLoanRecord(
  workspaceId: string,
  loan: LoanRecord,
  item?: InventoryItem
): Promise<void> {
  const now = serverTimestamp();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'loans', loan.id), {
      status: 'cancelled' as LoanStatus,
      updatedAt: now,
    });
    if (item) {
      const nextAvailable = clampInt(item.quantityAvailable + loan.quantity, 0, item.quantityTotal);
      batch.update(doc(db, 'workspaces', workspaceId, 'items', item.id), {
        quantityAvailable: nextAvailable,
        updatedAt: now,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/loans/${loan.id}`);
  }
}

export async function updateLoanDetails(
  workspaceId: string,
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
): Promise<void> {
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'loans', loanId), {
      startDate: updates.startDate,
      dueDate: updates.dueDate,
      borrowerName: sanitizeString(updates.borrowerName, LIMITS.BORROWER_NAME_MAX),
      borrowerContact: sanitizeString(updates.borrowerContact, LIMITS.BORROWER_CONTACT_MAX),
      reminderDaysBefore: clampInt(updates.reminderDaysBefore, LIMITS.REMINDER_DAYS_MIN, LIMITS.REMINDER_DAYS_MAX),
      reminderDismissed: updates.reminderDismissed,
      rentalFee: roundMoney(updates.rentalFee),
      depositAmount: roundMoney(updates.depositAmount),
      notes: sanitizeString(updates.notes, LIMITS.NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/loans/${loanId}`);
  }
}

export async function createPaymentRecord(
  workspaceId: string,
  userId: string,
  payload: PaymentFormPayload,
  linkedLoan?: LoanRecord
): Promise<string> {
  const paymentId = generateId('pay');
  const amount = roundMoney(payload.amount);
  if (amount <= 0) throw new Error('Payment amount must be greater than 0.');
  const now = serverTimestamp();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'payments', paymentId), {
      loanId: linkedLoan ? linkedLoan.id : '',
      itemName: sanitizeString(linkedLoan ? linkedLoan.itemName : payload.itemName, LIMITS.ITEM_NAME_MAX),
      payerName: sanitizeString(payload.payerName, LIMITS.BORROWER_NAME_MAX),
      amount,
      type: payload.type,
      method: payload.method,
      paidDate: payload.paidDate,
      notes: sanitizeString(payload.notes, LIMITS.NOTES_MAX),
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    });

    if (linkedLoan && linkedLoan.status !== 'cancelled') {
      const currentPaid = linkedLoan.amountPaid ?? 0;
      const delta = payload.type === 'refund' ? -amount : amount;
      const nextPaid = roundMoney(Math.max(0, currentPaid + delta));
      batch.update(doc(db, 'workspaces', workspaceId, 'loans', linkedLoan.id), {
        amountPaid: nextPaid,
        updatedAt: now,
      });
    }

    await batch.commit();
    return paymentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${workspaceId}/payments/${paymentId}`);
  }
}

export async function updatePaymentRecord(
  workspaceId: string,
  existingPayment: PaymentRecord,
  payload: PaymentFormPayload,
  linkedLoan?: LoanRecord
): Promise<void> {
  const amount = roundMoney(payload.amount);
  if (amount <= 0) throw new Error('Payment amount must be greater than 0.');
  const now = serverTimestamp();

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'payments', existingPayment.id), {
      itemName: sanitizeString(payload.itemName, LIMITS.ITEM_NAME_MAX),
      payerName: sanitizeString(payload.payerName, LIMITS.BORROWER_NAME_MAX),
      amount,
      type: payload.type,
      method: payload.method,
      paidDate: payload.paidDate,
      notes: sanitizeString(payload.notes, LIMITS.NOTES_MAX),
      updatedAt: now,
    });

    if (linkedLoan && linkedLoan.status !== 'cancelled') {
      const oldSigned = existingPayment.type === 'refund' ? -existingPayment.amount : existingPayment.amount;
      const newSigned = payload.type === 'refund' ? -amount : amount;
      const nextPaid = roundMoney(Math.max(0, (linkedLoan.amountPaid ?? 0) - oldSigned + newSigned));
      batch.update(doc(db, 'workspaces', workspaceId, 'loans', linkedLoan.id), {
        amountPaid: nextPaid,
        updatedAt: now,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/payments/${existingPayment.id}`);
  }
}

export async function deletePaymentRecord(
  workspaceId: string,
  payment: PaymentRecord,
  linkedLoan?: LoanRecord
): Promise<void> {
  const now = serverTimestamp();
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'payments', payment.id));
    if (linkedLoan && linkedLoan.status !== 'cancelled') {
      const oldSigned = payment.type === 'refund' ? -payment.amount : payment.amount;
      const nextPaid = roundMoney(Math.max(0, (linkedLoan.amountPaid ?? 0) - oldSigned));
      batch.update(doc(db, 'workspaces', workspaceId, 'loans', linkedLoan.id), {
        amountPaid: nextPaid,
        updatedAt: now,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workspaces/${workspaceId}/payments/${payment.id}`);
  }
}

export interface WorkspaceSettingsPayload {
  name: string;
  appName: string;
  logoDataUrl: string;
  defaultLoanDays: number;
  defaultReminderDays: number;
  currency: CurrencyCode;
}

export async function updateWorkspaceSettings(
  workspace: Workspace,
  userId: string,
  payload: WorkspaceSettingsPayload
): Promise<void> {
  const name = sanitizeString(payload.name, LIMITS.WORKSPACE_NAME_MAX);
  const appName = sanitizeString(payload.appName, LIMITS.APP_NAME_MAX);
  if (!name) throw new Error('Workspace name is required.');
  if (!appName) throw new Error('App name is required.');
  if (payload.logoDataUrl.length > LIMITS.LOGO_DATA_URL_MAX) {
    throw new Error('Logo image is too large. Please pick a simpler image.');
  }

  const defaultLoanDays = clampInt(
    payload.defaultLoanDays,
    LIMITS.DEFAULT_LOAN_DAYS_MIN,
    LIMITS.DEFAULT_LOAN_DAYS_MAX
  );
  const defaultReminderDays = clampInt(
    payload.defaultReminderDays,
    LIMITS.REMINDER_DAYS_MIN,
    LIMITS.REMINDER_DAYS_MAX
  );

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspace.id), {
      name,
      appName,
      logoDataUrl: payload.logoDataUrl,
      defaultLoanDays,
      defaultReminderDays,
      currency: payload.currency,
      updatedAt: serverTimestamp(),
    });
    if (name !== workspace.name) {
      batch.update(doc(db, 'users', userId, 'workspaces', workspace.id), {
        name,
      });
      if (workspace.inviteCode && isValidInviteCode(workspace.inviteCode)) {
        batch.update(doc(db, 'workspaceInvites', workspace.inviteCode), {
          workspaceName: name,
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspace.id}`);
  }
}

export async function deleteLoanRecord(
  workspaceId: string,
  loan: LoanRecord,
  item?: InventoryItem
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'loans', loan.id));
    if (item && (loan.status === 'booked' || loan.status === 'lent')) {
      const nextAvailable = clampInt(item.quantityAvailable + loan.quantity, 0, item.quantityTotal);
      batch.update(doc(db, 'workspaces', workspaceId, 'items', item.id), {
        quantityAvailable: nextAvailable,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workspaces/${workspaceId}/loans/${loan.id}`);
  }
}

export async function clearHistoryLoans(workspaceId: string, loans: LoanRecord[]): Promise<number> {
  const history = loans.filter((l) => l.status === 'returned' || l.status === 'cancelled');
  if (history.length === 0) return 0;
  try {
    const batch = writeBatch(db);
    for (const loan of history.slice(0, 400)) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'loans', loan.id));
    }
    await batch.commit();
    return Math.min(history.length, 400);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workspaces/${workspaceId}/loans`);
  }
}

export async function toggleLoanReminderDismissed(
  workspaceId: string,
  loanId: string,
  dismissed: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'loans', loanId), {
      reminderDismissed: dismissed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/loans/${loanId}`);
  }
}

// Explicit user-triggered starter kit: 6 items + 4 loans = 10 docs total
export async function loadSampleStarterKit(workspaceId: string, userId: string): Promise<void> {
  const now = serverTimestamp();
  const today = todayISO();

  const camId = generateId('item');
  const drillId = generateId('item');
  const tentId = generateId('item');
  const projId = generateId('item');
  const micId = generateId('item');
  const standId = generateId('item');

  const items = [
    {
      id: camId,
      name: 'Mirrorless Camera Kit',
      assetCode: 'CAM-01',
      category: 'Camera & AV' as ItemCategory,
      location: 'Shelf A2',
      condition: 'Excellent' as ItemCondition,
      quantityTotal: 2,
      quantityAvailable: 1,
      notes: 'Includes 35mm lens, two batteries, and hard pouch.',
      imageUrl: '/src/assets/images/item_camera_kit_1798527671275.jpg',
    },
    {
      id: drillId,
      name: 'Cordless Drill & Bit Set',
      assetCode: 'TL-04',
      category: 'Tools' as ItemCategory,
      location: 'Garage Rack B',
      condition: 'Good' as ItemCondition,
      quantityTotal: 2,
      quantityAvailable: 1,
      notes: '20V battery pack and steel driver bits included.',
      imageUrl: '/src/assets/images/item_power_drill_1798527671654.jpg',
    },
    {
      id: tentId,
      name: '2-Person Tent & Lantern',
      assetCode: 'CMP-02',
      category: 'Camping & Outdoor' as ItemCategory,
      location: 'Storage Bin 3',
      condition: 'Good' as ItemCondition,
      quantityTotal: 3,
      quantityAvailable: 2,
      notes: 'Check rainfly stakes and USB lantern charge before checkout.',
      imageUrl: '/src/assets/images/item_camping_tent_1798527671286.jpg',
    },
    {
      id: projId,
      name: 'Portable HD Projector',
      assetCode: 'AV-07',
      category: 'Electronics' as ItemCategory,
      location: 'Cabinet C1',
      condition: 'Excellent' as ItemCondition,
      quantityTotal: 1,
      quantityAvailable: 0,
      notes: 'HDMI + USB-C adapters packed inside carrying sleeve.',
      imageUrl: '/src/assets/images/item_projector_1798527671095.jpg',
    },
    {
      id: micId,
      name: 'Wireless Lavalier Mic Pair',
      assetCode: 'AV-11',
      category: 'Camera & AV' as ItemCategory,
      location: 'Shelf A3',
      condition: 'Excellent' as ItemCondition,
      quantityTotal: 2,
      quantityAvailable: 2,
      notes: 'USB-C charging case and windscreens included.',
      imageUrl: '',
    },
    {
      id: standId,
      name: 'Folding Utility Ladder',
      assetCode: 'TL-09',
      category: 'Tools' as ItemCategory,
      location: 'Garage Wall',
      condition: 'Fair' as ItemCondition,
      quantityTotal: 2,
      quantityAvailable: 2,
      notes: 'Rated 150 kg. Keep rubber feet clean.',
      imageUrl: '',
    },
  ];

  const loans = [
    {
      id: generateId('loan'),
      itemId: drillId,
      itemName: 'Cordless Drill & Bit Set',
      quantity: 1,
      borrowerName: 'Marcus Chen',
      borrowerContact: '+1 555 214 8832',
      status: 'lent' as LoanStatus,
      startDate: addDaysISO(today, -6),
      dueDate: addDaysISO(today, -2),
      returnedDate: '',
      reminderDaysBefore: 2,
      reminderDismissed: false,
      notes: 'For studio shelving install.',
    },
    {
      id: generateId('loan'),
      itemId: camId,
      itemName: 'Mirrorless Camera Kit',
      quantity: 1,
      borrowerName: 'Priya Patel',
      borrowerContact: 'priya.patel@example.com',
      status: 'lent' as LoanStatus,
      startDate: addDaysISO(today, -3),
      dueDate: today,
      returnedDate: '',
      reminderDaysBefore: 1,
      reminderDismissed: false,
      notes: 'Event photography — return before evening.',
    },
    {
      id: generateId('loan'),
      itemId: projId,
      itemName: 'Portable HD Projector',
      quantity: 1,
      borrowerName: 'David Morales',
      borrowerContact: '+1 555 883 1904',
      status: 'lent' as LoanStatus,
      startDate: addDaysISO(today, -1),
      dueDate: addDaysISO(today, 2),
      returnedDate: '',
      reminderDaysBefore: 2,
      reminderDismissed: false,
      notes: 'Neighborhood movie night.',
    },
    {
      id: generateId('loan'),
      itemId: tentId,
      itemName: '2-Person Tent & Lantern',
      quantity: 1,
      borrowerName: 'Hannah Brooks',
      borrowerContact: 'hannah.b@example.com',
      status: 'booked' as LoanStatus,
      startDate: addDaysISO(today, 3),
      dueDate: addDaysISO(today, 6),
      returnedDate: '',
      reminderDaysBefore: 2,
      reminderDismissed: false,
      notes: 'Weekend ridge hike pickup on Friday.',
    },
  ];

  try {
    const batch = writeBatch(db);
    for (const item of items) {
      batch.set(doc(db, 'workspaces', workspaceId, 'items', item.id), {
        name: item.name,
        assetCode: item.assetCode,
        category: item.category,
        location: item.location,
        condition: item.condition,
        quantityTotal: item.quantityTotal,
        quantityAvailable: item.quantityAvailable,
        notes: item.notes,
        imageUrl: item.imageUrl,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      });
    }
    for (const loan of loans) {
      batch.set(doc(db, 'workspaces', workspaceId, 'loans', loan.id), {
        itemId: loan.itemId,
        itemName: loan.itemName,
        quantity: loan.quantity,
        borrowerName: loan.borrowerName,
        borrowerContact: loan.borrowerContact,
        status: loan.status,
        startDate: loan.startDate,
        dueDate: loan.dueDate,
        returnedDate: loan.returnedDate,
        reminderDaysBefore: loan.reminderDaysBefore,
        reminderDismissed: loan.reminderDismissed,
        notes: loan.notes,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}`);
  }
}
