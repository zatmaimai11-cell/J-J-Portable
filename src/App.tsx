import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import {
  Bell,
  Boxes,
  CalendarClock,
  LayoutGrid,
  Moon,
  Plus,
  Settings,
  Smartphone,
  Sun,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isTransientFirestoreError,
  OperationType,
  reconnectFirestore,
  syncNow,
} from './firebase';
import {
  type ActiveTab,
  type CurrencyCode,
  type InventoryItem,
  type LoanRecord,
  type PaymentRecord,
  type UserWorkspaceRef,
  type Workspace,
  type WorkspaceMember,
} from './types';
import {
  cancelLoanRecord,
  clearHistoryLoans,
  createInventoryItem,
  createLoanRecord,
  createPaymentRecord,
  createSharedWorkspace,
  deleteInventoryItem,
  deleteLoanRecord,
  deletePaymentRecord,
  ensureUserProfileAndWorkspace,
  handOverBookedLoan,
  joinWorkspaceByCode,
  loadSampleStarterKit,
  markLoanReturned,
  rotateWorkspaceInviteCode,
  switchActiveWorkspace,
  toggleLoanReminderDismissed,
  updateInventoryItem,
  updateLoanDetails,
  updatePaymentRecord,
  updateWorkspaceSettings,
  type ItemFormPayload,
  type LoanFormPayload,
  type PaymentFormPayload,
  type WorkspaceSettingsPayload,
} from './services/firestoreService';
import { buildReminderMessage, daysUntil } from './utils/dates';
import { LandingAuthView } from './components/LandingAuthView';
import { OverviewView } from './components/OverviewView';
import { InventoryView } from './components/InventoryView';
import { BookingsView } from './components/BookingsView';
import { RemindersView } from './components/RemindersView';
import { SettingsView } from './components/SettingsView';
import { ItemModal } from './components/ItemModal';
import { LoanModal } from './components/LoanModal';
import { PaymentModal } from './components/PaymentModal';
import { WorkspaceModal } from './components/WorkspaceModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useTheme } from './hooks/useTheme';

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', mobileLabel: 'Home', icon: LayoutGrid },
  { id: 'inventory', label: 'Inventory', mobileLabel: 'Items', icon: Boxes },
  { id: 'bookings', label: 'Records', mobileLabel: 'Records', icon: CalendarClock },
  { id: 'reminders', label: 'Reminders', mobileLabel: 'Alerts', icon: Bell },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
];

export default function App() {
  const { theme, setTheme } = useTheme();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<UserWorkspaceRef[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadingSamples, setLoadingSamples] = useState(false);

  // Modals
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<LoanRecord | null>(null);
  const [preselectedItemId, setPreselectedItemId] = useState<string | null>(null);
  const [loanDefaultStatus, setLoanDefaultStatus] = useState<'booked' | 'lent'>('lent');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<PaymentRecord | null>(null);
  const [preselectedLoanForPayment, setPreselectedLoanForPayment] = useState<LoanRecord | null>(null);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [initialJoinCode, setInitialJoinCode] = useState('');

  // Lightweight toast notification
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  };

  const pendingNewLoanShortcut = useRef(false);

  // Capture ?join=CODE and PWA shortcut params (?tab=..., ?action=new-loan)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let dirty = false;

    const code = params.get('join');
    if (code && /^[A-Za-z0-9]{8}$/.test(code)) {
      setInitialJoinCode(code.toUpperCase());
      params.delete('join');
      dirty = true;
    }

    const tab = params.get('tab');
    if (tab && ['overview', 'inventory', 'bookings', 'reminders', 'settings'].includes(tab)) {
      setActiveTab(tab as ActiveTab);
      params.delete('tab');
      dirty = true;
    }

    if (params.get('action') === 'new-loan') {
      pendingNewLoanShortcut.current = true;
      params.delete('action');
      dirty = true;
    }

    if (dirty) {
      const clean = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${clean ? `?${clean}` : ''}`);
    }
  }, []);

  // Complete Google Sign-In redirect flow on mobile Safari / Android WebViews
  useEffect(() => {
    void getRedirectResult(auth).catch((err) => {
      if (err && typeof err === 'object' && 'code' in err) {
        setAuthError('Could not complete Google sign-in. Please try again.');
      }
    });
  }, []);

  // Always-on mobile sync: immediately reconnect when waking app or regaining network
  useEffect(() => {
    const handleReconnect = () => {
      if (navigator.onLine) {
        void reconnectFirestore();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleReconnect();
      }
    };

    window.addEventListener('online', handleReconnect);
    window.addEventListener('pageshow', handleReconnect);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleReconnect);
      window.removeEventListener('pageshow', handleReconnect);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setActiveWorkspaceId(null);
        setActiveWorkspace(null);
        setWorkspaces([]);
        setMembers([]);
        setItems([]);
        setLoans([]);
        setPayments([]);
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  // Ensure profile + default workspace exist once authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setDataLoading(true);
    void ensureUserProfileAndWorkspace(user)
      .then((wsId) => {
        if (!cancelled) {
          setActiveWorkspaceId(wsId);
          if (initialJoinCode) {
            setWorkspaceModalOpen(true);
          } else if (pendingNewLoanShortcut.current) {
            pendingNewLoanShortcut.current = false;
            setEditingLoan(null);
            setPreselectedItemId(null);
            setLoanDefaultStatus('lent');
            setLoanModalOpen(true);
          }
        }
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setDataLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user, initialJoinCode]);

  // Listen to user's workspace list
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `users/${uid}/workspaces`;
    const q = query(collection(db, 'users', uid, 'workspaces'), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserWorkspaceRef);
        setWorkspaces(list);
      },
      (err) => {
        if (isTransientFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Listen to active workspace metadata, members, items, and loans
  useEffect(() => {
    if (!authReady || !uid || !activeWorkspaceId) return;
    setDataLoading(true);

    const wsPath = `workspaces/${activeWorkspaceId}`;
    const unsubWs = onSnapshot(
      doc(db, 'workspaces', activeWorkspaceId),
      (snap) => {
        if (snap.exists()) {
          setActiveWorkspace({ id: snap.id, ...(snap.data() as Omit<Workspace, 'id'>) });
        }
      },
      (err) => {
        if (isTransientFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.GET, wsPath);
      }
    );

    const membersPath = `workspaces/${activeWorkspaceId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, 'workspaces', activeWorkspaceId, 'members'), limit(50)),
      (snap) => {
        setMembers(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WorkspaceMember, 'id'>),
          }))
        );
      },
      (err) => {
        if (isTransientFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.LIST, membersPath);
      }
    );

    const itemsPath = `workspaces/${activeWorkspaceId}/items`;
    const unsubItems = onSnapshot(
      query(collection(db, 'workspaces', activeWorkspaceId, 'items'), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<InventoryItem, 'id'>),
        }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setItems(list);
        setDataLoading(false);
      },
      (err) => {
        setDataLoading(false);
        if (isTransientFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.LIST, itemsPath);
      }
    );

    const loansPath = `workspaces/${activeWorkspaceId}/loans`;
    const unsubLoans = onSnapshot(
      query(collection(db, 'workspaces', activeWorkspaceId, 'loans'), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LoanRecord, 'id'>),
        }));
        setLoans(list);
      },
      (err) => {
        if (isTransientFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.LIST, loansPath);
      }
    );

    const paymentsPath = `workspaces/${activeWorkspaceId}/payments`;
    const unsubPayments = onSnapshot(
      query(collection(db, 'workspaces', activeWorkspaceId, 'payments'), limit(300)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PaymentRecord, 'id'>),
        }));
        setPayments(list);
      },
      (err) => {
        if (isTransientFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.LIST, paymentsPath);
      }
    );

    return () => {
      unsubWs();
      unsubMembers();
      unsubItems();
      unsubLoans();
      unsubPayments();
    };
  }, [authReady, uid, activeWorkspaceId]);

  const brandName = activeWorkspace?.appName || 'Lendlog';
  const brandLogo = activeWorkspace?.logoDataUrl || '';
  const currency: CurrencyCode = activeWorkspace?.currency || 'INR';

  // Sync browser tab title & favicon with custom app branding
  useEffect(() => {
    document.title = `${brandName} — Inventory, Booking & Return Reminders`;
    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (iconLink) {
      iconLink.href = brandLogo || '/icon.svg';
    }
  }, [brandName, brandLogo]);

  const urgentReminderCount = useMemo(
    () =>
      loans.filter(
        (l) => l.status === 'lent' && !l.reminderDismissed && daysUntil(l.dueDate) <= 0
      ).length,
    [loans]
  );

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-browser'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch {
          setAuthError('Could not open Google sign-in on this device. Please try again.');
        }
      } else {
        const msg =
          code === 'auth/popup-closed-by-user'
            ? 'Sign-in window was closed. Please try again.'
            : 'Could not sign in with Google. Check your connection and try again.';
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSyncNow = async (): Promise<'synced' | 'offline'> => {
    const status = await syncNow();
    showToast(
      status === 'synced'
        ? 'All changes synced across devices.'
        : 'Saved on this device — will sync when online.'
    );
    return status;
  };

  const handleSignOut = async () => {
    setWorkspaceModalOpen(false);
    await signOut(auth);
  };

  const handleSaveItem = async (payload: ItemFormPayload, existing: InventoryItem | null) => {
    if (!activeWorkspaceId || !user) return;
    if (existing) {
      await updateInventoryItem(activeWorkspaceId, existing, payload);
      showToast('Item updated.');
    } else {
      await createInventoryItem(activeWorkspaceId, user.uid, payload);
      showToast('Item added to inventory.');
    }
  };

  const handleDeleteItem = async (item: InventoryItem) => {
    if (!activeWorkspaceId) return;
    await deleteInventoryItem(activeWorkspaceId, item.id);
    showToast('Item removed.');
  };

  const handleCreateLoan = async (item: InventoryItem, payload: LoanFormPayload) => {
    if (!activeWorkspaceId || !user) return;
    await createLoanRecord(activeWorkspaceId, user.uid, item, payload);
    showToast(payload.status === 'booked' ? 'Booking saved.' : 'Loan logged.');
  };

  const handleUpdateLoan = async (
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
  ) => {
    if (!activeWorkspaceId) return;
    await updateLoanDetails(activeWorkspaceId, loanId, updates);
    showToast('Loan details updated.');
  };

  const handleSavePayment = async (
    payload: PaymentFormPayload,
    linkedLoan: LoanRecord | undefined,
    existing: PaymentRecord | null
  ) => {
    if (!activeWorkspaceId || !user) return;
    if (existing) {
      const loan = existing.loanId ? loans.find((l) => l.id === existing.loanId) : undefined;
      await updatePaymentRecord(activeWorkspaceId, existing, payload, loan);
      showToast('Payment record updated.');
    } else {
      await createPaymentRecord(activeWorkspaceId, user.uid, payload, linkedLoan);
      showToast('Payment recorded.');
    }
  };

  const handleDeletePayment = async (payment: PaymentRecord) => {
    if (!activeWorkspaceId) return;
    const linkedLoan = payment.loanId ? loans.find((l) => l.id === payment.loanId) : undefined;
    await deletePaymentRecord(activeWorkspaceId, payment, linkedLoan);
    showToast('Payment record removed.');
  };

  const openRecordPaymentModal = (loan?: LoanRecord) => {
    setEditingPayment(null);
    setPreselectedLoanForPayment(loan || null);
    setPaymentModalOpen(true);
  };

  const openEditPaymentModal = (payment: PaymentRecord) => {
    setEditingPayment(payment);
    setPreselectedLoanForPayment(null);
    setPaymentModalOpen(true);
  };

  const handleHandOver = async (loan: LoanRecord) => {
    if (!activeWorkspaceId) return;
    await handOverBookedLoan(activeWorkspaceId, loan);
    showToast(`${loan.itemName} marked as lent.`);
  };

  const handleReturnLoan = async (loan: LoanRecord) => {
    if (!activeWorkspaceId) return;
    const item = items.find((i) => i.id === loan.itemId);
    await markLoanReturned(activeWorkspaceId, loan, item);
    showToast(`${loan.itemName} marked returned.`);
  };

  const handleCancelLoan = async (loan: LoanRecord) => {
    if (!activeWorkspaceId) return;
    const item = items.find((i) => i.id === loan.itemId);
    await cancelLoanRecord(activeWorkspaceId, loan, item);
    showToast('Booking cancelled and stock restored.');
  };

  const handleDeleteLoan = async (loan: LoanRecord) => {
    if (!activeWorkspaceId) return;
    const item = items.find((i) => i.id === loan.itemId);
    await deleteLoanRecord(activeWorkspaceId, loan, item);
    showToast(
      loan.status === 'returned' || loan.status === 'cancelled'
        ? 'Entry removed from history.'
        : 'Entry removed and stock restored.'
    );
  };

  const handleClearHistory = async (): Promise<number> => {
    if (!activeWorkspaceId) return 0;
    const count = await clearHistoryLoans(activeWorkspaceId, loans);
    showToast(`Cleared ${count} past ${count === 1 ? 'record' : 'records'}.`);
    return count;
  };

  const handleSaveSettings = async (payload: WorkspaceSettingsPayload) => {
    if (!activeWorkspace || !user) return;
    await updateWorkspaceSettings(activeWorkspace, user.uid, payload);
    showToast('Settings saved and synced.');
  };

  const handleToggleDismissed = async (loanId: string, dismissed: boolean) => {
    if (!activeWorkspaceId) return;
    await toggleLoanReminderDismissed(activeWorkspaceId, loanId, dismissed);
    showToast(dismissed ? 'Reminder snoozed.' : 'Reminder restored.');
  };

  const handleRemind = (loan: LoanRecord) => {
    const wsName = activeWorkspace?.name || 'Lendlog';
    const message = buildReminderMessage(loan, wsName);
    if (navigator.share) {
      void navigator
        .share({ title: `Return reminder: ${loan.itemName}`, text: message })
        .catch(() => {
          setActiveTab('reminders');
        });
    } else if (navigator.clipboard) {
      void navigator.clipboard
        .writeText(message)
        .then(() => {
          showToast('Reminder message copied.');
        })
        .catch(() => {
          setActiveTab('reminders');
        });
    } else {
      setActiveTab('reminders');
    }
  };

  const handleLoadSamples = async () => {
    if (!activeWorkspaceId || !user) return;
    setLoadingSamples(true);
    try {
      await loadSampleStarterKit(activeWorkspaceId, user.uid);
      showToast('Sample inventory loaded.');
    } finally {
      setLoadingSamples(false);
    }
  };

  const handleSwitchWorkspace = async (workspaceId: string) => {
    if (!user) return;
    await switchActiveWorkspace(user.uid, workspaceId);
    setActiveWorkspaceId(workspaceId);
    setWorkspaceModalOpen(false);
    showToast('Switched workspace.');
  };

  const handleCreateWorkspace = async (name: string) => {
    if (!user) return;
    const wsId = await createSharedWorkspace(user, name);
    setActiveWorkspaceId(wsId);
  };

  const handleJoinWorkspace = async (code: string) => {
    if (!user) return;
    const res = await joinWorkspaceByCode(user, code);
    setActiveWorkspaceId(res.workspaceId);
    setInitialJoinCode('');
  };

  const handleRotateCode = async () => {
    if (!activeWorkspace) return;
    await rotateWorkspaceInviteCode(activeWorkspace);
  };

  const openNewLoanModal = (itemId?: string, status: 'lent' | 'booked' = 'lent') => {
    setEditingLoan(null);
    setPreselectedItemId(itemId || null);
    setLoanDefaultStatus(status);
    setLoanModalOpen(true);
  };

  const openEditLoanModal = (loan: LoanRecord) => {
    setEditingLoan(loan);
    setPreselectedItemId(null);
    setLoanModalOpen(true);
  };

  const openNewItemModal = () => {
    setEditingItem(null);
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: InventoryItem) => {
    setEditingItem(item);
    setItemModalOpen(true);
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#F6F7F8] dark:bg-[#0B0F14] flex flex-col items-center justify-center gap-3">
        <img
          src="/icon.svg"
          alt="Lendlog logo"
          className="w-12 h-12 rounded-2xl object-contain"
        />
        <p className="text-sm text-[#525866] dark:text-[#9CA3AF]">Loading Lendlog...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LandingAuthView
          onSignIn={() => void handleSignIn()}
          signingIn={signingIn}
          authError={authError}
          theme={theme}
          onChangeTheme={setTheme}
        />
        <OfflineIndicator />
      </>
    );
  }

  const pageTitle =
    activeTab === 'overview'
      ? activeWorkspace?.name || 'Overview'
      : activeTab === 'inventory'
      ? 'Inventory'
      : activeTab === 'bookings'
      ? 'Lend & Payment Records'
      : activeTab === 'reminders'
      ? 'Return Reminders'
      : 'System Settings';

  const isDarkActive =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    <div className="min-h-dvh bg-[#F6F7F8] dark:bg-[#0B0F14] flex flex-col">
      {/* Desktop & Tablet Top Bar: Strict 3-Zone Contract */}
      <header className="hidden md:block sticky top-0 z-30 bg-white/95 dark:bg-[#131920]/95 backdrop-blur-md border-b border-[#E4E7EC] dark:border-[#242E3A] pt-safe">
        <div className="max-w-6xl mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Brand mark (single-line) */}
          <button
            onClick={() => setActiveTab('overview')}
            className="inline-flex items-center gap-2 lg:gap-2.5 font-display text-lg lg:text-xl font-bold tracking-tight text-[#111827] dark:text-[#F3F4F6] whitespace-nowrap min-w-0 shrink-0 cursor-pointer"
          >
            <img
              src={brandLogo || '/icon.svg'}
              alt={`${brandName} logo`}
              className="w-8 h-8 rounded-lg object-contain shrink-0"
            />
            <span className="truncate max-w-[120px] lg:max-w-[190px]">{brandName}</span>
          </button>

          {/* Zone 2: 5 Single-line nav links */}
          <nav className="flex items-center gap-4 lg:gap-6 shrink-0" aria-label="Primary navigation">
            {NAV_ITEMS.map((nav) => {
              const active = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  onClick={() => setActiveTab(nav.id)}
                  className={`relative h-16 inline-flex items-center gap-1 lg:gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#111827] dark:text-[#F3F4F6]'
                      : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                  }`}
                >
                  <span>{nav.label}</span>
                  {nav.id === 'reminders' && urgentReminderCount > 0 && (
                    <span className="text-xs font-semibold text-[#B91C1C] dark:text-[#F87171] tabular-nums">
                      ({urgentReminderCount})
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#134E4A] dark:bg-[#2DD4BF]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <button
            onClick={() => openNewLoanModal(undefined, 'lent')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 lg:px-4 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            New Loan
          </button>
        </div>
      </header>

      {/* Mobile Compact Sticky Top Bar (52px) */}
      <header className="md:hidden sticky top-0 z-30 bg-white/95 dark:bg-[#131920]/95 backdrop-blur-md border-b border-[#E4E7EC] dark:border-[#242E3A] pt-safe">
        <div className="px-4 h-[52px] flex items-center justify-between gap-3">
          <button
            onClick={() => setActiveTab('overview')}
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-[#111827] dark:text-[#F3F4F6] whitespace-nowrap flex-1 min-w-0 text-left cursor-pointer"
          >
            <img
              src={brandLogo || '/icon.svg'}
              alt={`${brandName} logo`}
              className="w-7 h-7 rounded-lg object-contain shrink-0"
            />
            <span className="truncate">{brandName}</span>
          </button>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme(isDarkActive ? 'light' : 'dark')}
              aria-label={isDarkActive ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[#E4E7EC] dark:border-[#242E3A] bg-white dark:bg-[#1A222D] text-[#374151] dark:text-[#CBD5E1] cursor-pointer"
            >
              {isDarkActive ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setWorkspaceModalOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#E4E7EC] dark:border-[#242E3A] bg-white dark:bg-[#1A222D] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#134E4A] dark:text-[#2DD4BF]" />
              Sync
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-8">
        {/* Workspace Toolbar below Header */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-[#F3F4F6]">
              {pageTitle}
            </h1>
            <p className="mt-1 text-sm text-[#525866] dark:text-[#9CA3AF] tabular-nums">
              {activeWorkspace ? `${activeWorkspace.name} · ` : ''}
              {items.length} {items.length === 1 ? 'item' : 'items'} ·{' '}
              {loans.filter((l) => l.status === 'lent').length} lent out
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <PWAInstallButton compact appName={brandName} />
            <button
              type="button"
              onClick={() => setTheme(isDarkActive ? 'light' : 'dark')}
              aria-label={isDarkActive ? 'Switch to light theme' : 'Switch to dark theme'}
              className="hidden md:inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#131920] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDarkActive ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {isDarkActive ? 'Light' : 'Dark'}
            </button>
            <button
              onClick={() => setWorkspaceModalOpen(true)}
              className="hidden md:inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#131920] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#134E4A] dark:text-[#2DD4BF]" />
              Sync Devices
            </button>
            <button
              onClick={() => openNewLoanModal(undefined, 'lent')}
              className="md:hidden inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Loan
            </button>
          </div>
        </div>

        {/* Active View */}
        {activeTab === 'overview' && (
          <OverviewView
            items={items}
            loans={loans}
            payments={payments}
            currency={currency}
            workspaceName={activeWorkspace?.name || brandName}
            loading={dataLoading}
            onNavigate={setActiveTab}
            onAddItem={openNewItemModal}
            onQuickLend={(itemId) => openNewLoanModal(itemId, 'lent')}
            onRecordPayment={openRecordPaymentModal}
            onLoadSamples={handleLoadSamples}
            onReturnLoan={handleReturnLoan}
            onHandOver={handleHandOver}
            onRemind={handleRemind}
            loadingSamples={loadingSamples}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryView
            items={items}
            loading={dataLoading}
            onAddItem={openNewItemModal}
            onEditItem={openEditItemModal}
            onLendItem={(itemId) => openNewLoanModal(itemId, 'lent')}
            onBookItem={(itemId) => openNewLoanModal(itemId, 'booked')}
          />
        )}

        {activeTab === 'bookings' && (
          <BookingsView
            items={items}
            loans={loans}
            payments={payments}
            currency={currency}
            appName={brandName}
            logoDataUrl={brandLogo}
            workspaceName={activeWorkspace?.name || brandName}
            loading={dataLoading}
            onNewLoan={(status) => openNewLoanModal(undefined, status)}
            onEditLoan={openEditLoanModal}
            onHandOver={handleHandOver}
            onReturnLoan={handleReturnLoan}
            onCancelLoan={handleCancelLoan}
            onDeleteLoan={handleDeleteLoan}
            onRemind={handleRemind}
            onRecordPayment={openRecordPaymentModal}
            onEditPayment={openEditPaymentModal}
            onDeletePayment={handleDeletePayment}
            onNotify={showToast}
          />
        )}

        {activeTab === 'reminders' && (
          <RemindersView
            loans={loans}
            workspaceName={activeWorkspace?.name || brandName}
            onReturnLoan={handleReturnLoan}
            onToggleDismissed={handleToggleDismissed}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            workspace={activeWorkspace}
            currentUserId={user.uid}
            userDisplayName={user.displayName || user.email || 'Account'}
            items={items}
            loans={loans}
            payments={payments}
            theme={theme}
            onChangeTheme={setTheme}
            onSaveSettings={handleSaveSettings}
            onEditItem={openEditItemModal}
            onDeleteItem={handleDeleteItem}
            onEditLoan={openEditLoanModal}
            onDeleteLoan={handleDeleteLoan}
            onEditPayment={openEditPaymentModal}
            onDeletePayment={handleDeletePayment}
            onClearHistory={handleClearHistory}
            onOpenSyncModal={() => setWorkspaceModalOpen(true)}
            onSyncNow={handleSyncNow}
            onSignOut={handleSignOut}
            onNotify={showToast}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E4E7EC] dark:border-[#242E3A] py-5 px-4 text-center pb-24 md:pb-6">
        <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
          Created and designed by{' '}
          <span className="font-medium text-[#374151] dark:text-[#E2E8F0]">Taso Tawmbing</span>
        </p>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (60px + safe area) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#131920]/95 backdrop-blur-md border-t border-[#E4E7EC] dark:border-[#242E3A] pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px]">
          {NAV_ITEMS.map((nav) => {
            const Icon = nav.icon;
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                onClick={() => setActiveTab(nav.id)}
                className={`relative flex flex-col items-center justify-center min-h-[48px] transition-colors cursor-pointer ${
                  active
                    ? 'text-[#134E4A] dark:text-[#2DD4BF]'
                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-1 leading-none whitespace-nowrap">
                  {nav.mobileLabel}
                  {nav.id === 'reminders' && urgentReminderCount > 0 ? ` (${urgentReminderCount})` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals / Mobile Bottom Sheets */}
      <ItemModal
        open={itemModalOpen}
        editingItem={editingItem}
        onClose={() => setItemModalOpen(false)}
        onSave={handleSaveItem}
        onDelete={handleDeleteItem}
      />

      <LoanModal
        open={loanModalOpen}
        items={items}
        currency={currency}
        preselectedItemId={preselectedItemId}
        editingLoan={editingLoan}
        defaultStatus={loanDefaultStatus}
        defaultLoanDays={activeWorkspace?.defaultLoanDays ?? 7}
        defaultReminderDays={activeWorkspace?.defaultReminderDays ?? 2}
        onClose={() => setLoanModalOpen(false)}
        onCreate={handleCreateLoan}
        onUpdate={handleUpdateLoan}
        onDelete={handleDeleteLoan}
      />

      <PaymentModal
        open={paymentModalOpen}
        currency={currency}
        loans={loans}
        preselectedLoan={preselectedLoanForPayment}
        editingPayment={editingPayment}
        onClose={() => setPaymentModalOpen(false)}
        onSave={handleSavePayment}
        onDelete={handleDeletePayment}
      />

      <WorkspaceModal
        open={workspaceModalOpen}
        onClose={() => setWorkspaceModalOpen(false)}
        activeWorkspace={activeWorkspace}
        workspaces={workspaces}
        members={members}
        currentUserId={user.uid}
        userDisplayName={user.displayName || user.email || 'Account'}
        initialJoinCode={initialJoinCode}
        onSwitchWorkspace={handleSwitchWorkspace}
        onCreateWorkspace={handleCreateWorkspace}
        onJoinWorkspace={handleJoinWorkspace}
        onRotateCode={handleRotateCode}
        onSyncNow={handleSyncNow}
        onSignOut={handleSignOut}
      />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 rounded-xl bg-[#111827] dark:bg-[#F3F4F6] text-white dark:text-[#0B0F14] px-4 py-2.5 text-sm font-medium shadow-lg"
        >
          {toast}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
