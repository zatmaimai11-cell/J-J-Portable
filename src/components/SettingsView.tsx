import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FileDown,
  ImagePlus,
  LogOut,
  Monitor,
  Moon,
  Pencil,
  RefreshCw,
  Search,
  Smartphone,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  CURRENCIES,
  LIMITS,
  type CurrencyCode,
  type InventoryItem,
  type LoanRecord,
  type PaymentRecord,
  type ThemeMode,
  type Workspace,
} from '../types';
import type { WorkspaceSettingsPayload } from '../services/firestoreService';
import { CURRENCY_LABELS, formatMoney, PAYMENT_TYPE_LABELS } from '../utils/currency';
import { formatShortDate } from '../utils/dates';
import { processLogoFile } from '../utils/image';
import {
  exportCombinedReportPDF,
  exportLendingHistoryPDF,
  exportPaymentsPDF,
} from '../utils/pdfExport';
import { ItemThumbnail } from './ItemThumbnail';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  workspace: Workspace | null;
  currentUserId: string;
  userDisplayName: string;
  items: InventoryItem[];
  loans: LoanRecord[];
  payments: PaymentRecord[];
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  onSaveSettings: (payload: WorkspaceSettingsPayload) => Promise<void>;
  onEditItem: (item: InventoryItem) => void;
  onDeleteItem: (item: InventoryItem) => Promise<void>;
  onEditLoan: (loan: LoanRecord) => void;
  onDeleteLoan: (loan: LoanRecord) => Promise<void>;
  onEditPayment: (payment: PaymentRecord) => void;
  onDeletePayment: (payment: PaymentRecord) => Promise<void>;
  onClearHistory: () => Promise<number>;
  onOpenSyncModal: () => void;
  onSyncNow?: () => Promise<'synced' | 'offline'>;
  onSignOut: () => Promise<void>;
  onNotify?: (msg: string) => void;
}

const THEME_OPTIONS: {
  id: ThemeMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

export const SettingsView: React.FC<Props> = ({
  workspace,
  currentUserId,
  userDisplayName,
  items,
  loans,
  payments,
  theme,
  onChangeTheme,
  onSaveSettings,
  onEditItem,
  onDeleteItem,
  onEditLoan,
  onDeleteLoan,
  onEditPayment,
  onDeletePayment,
  onClearHistory,
  onOpenSyncModal,
  onSyncNow,
  onSignOut,
  onNotify,
}) => {
  const isOwner = workspace?.ownerId === currentUserId;
  const currency: CurrencyCode = workspace?.currency || 'INR';
  const [syncingNow, setSyncingNow] = useState(false);

  const [appName, setAppName] = useState(workspace?.appName || 'Lendlog');
  const [workspaceName, setWorkspaceName] = useState(workspace?.name || '');
  const [logoDataUrl, setLogoDataUrl] = useState(workspace?.logoDataUrl || '');
  const [defaultLoanDays, setDefaultLoanDays] = useState(String(workspace?.defaultLoanDays ?? 7));
  const [defaultReminderDays, setDefaultReminderDays] = useState(
    String(workspace?.defaultReminderDays ?? 2)
  );
  const [currencySetting, setCurrencySetting] = useState<CurrencyCode>(currency);
  const [savingSettings, setSavingSettings] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Entry manager state
  const [entryMode, setEntryMode] = useState<'items' | 'loans' | 'payments'>('items');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    if (!workspace) return;
    setAppName(workspace.appName || 'Lendlog');
    setWorkspaceName(workspace.name || '');
    setLogoDataUrl(workspace.logoDataUrl || '');
    setDefaultLoanDays(String(workspace.defaultLoanDays ?? 7));
    setDefaultReminderDays(String(workspace.defaultReminderDays ?? 2));
    setCurrencySetting(workspace.currency || 'INR');
    setSettingsError(null);
  }, [
    workspace?.id,
    workspace?.appName,
    workspace?.name,
    workspace?.logoDataUrl,
    workspace?.defaultLoanDays,
    workspace?.defaultReminderDays,
    workspace?.currency,
  ]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.assetCode.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const filteredLoans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...loans].sort((a, b) =>
      (b.dueDate || b.startDate).localeCompare(a.dueDate || a.startDate)
    );
    if (!q) return sorted;
    return sorted.filter(
      (l) =>
        l.itemName.toLowerCase().includes(q) ||
        l.borrowerName.toLowerCase().includes(q) ||
        l.status.toLowerCase().includes(q)
    );
  }, [loans, searchQuery]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...payments].sort((a, b) => b.paidDate.localeCompare(a.paidDate));
    if (!q) return sorted;
    return sorted.filter(
      (p) =>
        p.payerName.toLowerCase().includes(q) ||
        p.itemName.toLowerCase().includes(q) ||
        p.method.toLowerCase().includes(q)
    );
  }, [payments, searchQuery]);

  const historyCount = loans.filter((l) => l.status === 'returned' || l.status === 'cancelled').length;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoBusy(true);
    setSettingsError(null);
    try {
      const processed = await processLogoFile(file);
      setLogoDataUrl(processed);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Could not load logo.');
    } finally {
      setLogoBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const cleanAppName = appName.trim();
    const cleanWsName = workspaceName.trim();
    if (!cleanAppName) {
      setSettingsError('App name cannot be empty.');
      return;
    }
    if (!cleanWsName) {
      setSettingsError('Workspace name cannot be empty.');
      return;
    }

    setSavingSettings(true);
    setSettingsError(null);
    try {
      await onSaveSettings({
        appName: cleanAppName,
        name: cleanWsName,
        logoDataUrl,
        defaultLoanDays: parseInt(defaultLoanDays, 10) || 7,
        defaultReminderDays: parseInt(defaultReminderDays, 10) || 0,
        currency: currencySetting,
      });
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 2200);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleConfirmDeleteItem = async (item: InventoryItem) => {
    setRemovingId(item.id);
    try {
      await onDeleteItem(item);
      setConfirmDeleteId(null);
    } finally {
      setRemovingId(null);
    }
  };

  const handleConfirmDeleteLoan = async (loan: LoanRecord) => {
    setRemovingId(loan.id);
    try {
      await onDeleteLoan(loan);
      setConfirmDeleteId(null);
    } finally {
      setRemovingId(null);
    }
  };

  const handleConfirmDeletePayment = async (payment: PaymentRecord) => {
    setRemovingId(payment.id);
    try {
      await onDeletePayment(payment);
      setConfirmDeleteId(null);
    } finally {
      setRemovingId(null);
    }
  };

  const fieldClass =
    'w-full min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F1722] text-sm text-[#111827] dark:text-[#F3F4F6] disabled:bg-[#F9FAFB] dark:disabled:bg-[#0B0F14] disabled:text-[#6B7280] dark:disabled:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/20 focus:border-[#134E4A] dark:focus:border-[#2DD4BF]';

  return (
    <div className="space-y-8 max-w-4xl">
      {/* 0. Appearance / Theme */}
      <section className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">Appearance</h2>
          <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-0.5">
            Choose Light, Dark, or follow this device&apos;s theme automatically.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-[#ECEEF0] dark:bg-[#0B0F14] rounded-xl shrink-0">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeTheme(opt.id)}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#1E2733] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                    : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 1. App Branding & Lending Defaults */}
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-5 sm:p-6 space-y-6"
      >
        <div>
          <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">App branding & defaults</h2>
          <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-1">
            {isOwner
              ? 'Customize the app name, logo, and default loan rules. Changes sync automatically across every connected phone.'
              : 'Only the workspace owner can edit app branding and default rules.'}
          </p>
        </div>

        {/* Logo uploader */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-20 h-20 rounded-2xl border border-[#E4E7EC] dark:border-[#242E3A] bg-[#F6F7F8] dark:bg-[#0B0F14] flex items-center justify-center overflow-hidden shrink-0">
            <img
              src={logoDataUrl || '/icon.svg'}
              alt="App logo preview"
              className="w-full h-full object-contain p-1.5"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(e) => void handleLogoUpload(e)}
                disabled={!isOwner || logoBusy}
                className="hidden"
              />
              <button
                type="button"
                disabled={!isOwner || logoBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-sm font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
                {logoBusy ? 'Processing...' : logoDataUrl ? 'Change logo' : 'Import logo'}
              </button>
              {logoDataUrl && isOwner && (
                <button
                  type="button"
                  onClick={() => setLogoDataUrl('')}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3 rounded-xl text-sm font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  Remove
                </button>
              )}
            </div>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              Supports PNG, JPG, WebP, or SVG. Automatically resized for fast mobile sync.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              App name
            </label>
            <input
              type="text"
              required
              disabled={!isOwner}
              maxLength={LIMITS.APP_NAME_MAX}
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="e.g. Lendlog"
              className={fieldClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              Workspace label
            </label>
            <input
              type="text"
              required
              disabled={!isOwner}
              maxLength={LIMITS.WORKSPACE_NAME_MAX}
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              placeholder="e.g. Studio Equipment Room"
              className={fieldClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              Default loan duration
            </label>
            <select
              disabled={!isOwner}
              value={defaultLoanDays}
              onChange={(e) => setDefaultLoanDays(e.target.value)}
              className={`${fieldClass} px-3`}
            >
              <option value="1">1 day</option>
              <option value="3">3 days</option>
              <option value="5">5 days</option>
              <option value="7">7 days (1 week)</option>
              <option value="14">14 days (2 weeks)</option>
              <option value="30">30 days (1 month)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              Default reminder
            </label>
            <select
              disabled={!isOwner}
              value={defaultReminderDays}
              onChange={(e) => setDefaultReminderDays(e.target.value)}
              className={`${fieldClass} px-3`}
            >
              <option value="0">Same day</option>
              <option value="1">1 day before</option>
              <option value="2">2 days before</option>
              <option value="3">3 days before</option>
              <option value="7">1 week before</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              Currency
            </label>
            <select
              disabled={!isOwner}
              value={currencySetting}
              onChange={(e) => setCurrencySetting(e.target.value as CurrencyCode)}
              className={`${fieldClass} px-3`}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {CURRENCY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {settingsError && (
          <p className="text-sm text-[#B91C1C] dark:text-[#F87171]" role="alert">
            {settingsError}
          </p>
        )}

        {isOwner && (
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#F1F3F5] dark:border-[#242E3A]">
            {savedFlag && (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#15803D] dark:text-[#4ADE80]">
                <Check className="w-4 h-4" />
                Saved
              </span>
            )}
            <button
              type="submit"
              disabled={savingSettings || logoBusy}
              className="min-h-[44px] px-5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {savingSettings ? 'Saving...' : 'Save settings'}
            </button>
          </div>
        )}
      </form>

      {/* 2. Manage Entries (Edit or Remove) */}
      <section className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#EAECF0] dark:border-[#242E3A] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">Manage entries</h2>
              <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-0.5">
                Quickly edit or remove any inventory item, active loan, or past record.
              </p>
            </div>

            <div className="flex items-center p-1 bg-[#ECEEF0] dark:bg-[#0B0F14] rounded-xl self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setEntryMode('items');
                  setConfirmDeleteId(null);
                }}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
                  entryMode === 'items'
                    ? 'bg-white dark:bg-[#1E2733] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                    : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                Items ({items.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryMode('loans');
                  setConfirmDeleteId(null);
                }}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
                  entryMode === 'loans'
                    ? 'bg-white dark:bg-[#1E2733] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                    : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                Loans ({loans.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryMode('payments');
                  setConfirmDeleteId(null);
                }}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
                  entryMode === 'payments'
                    ? 'bg-white dark:bg-[#1E2733] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                    : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                Payments ({payments.length})
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#6B7280] dark:text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  entryMode === 'items'
                    ? 'Find an item...'
                    : entryMode === 'loans'
                    ? 'Find a borrower or item...'
                    : 'Find a payer or method...'
                }
                className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F1722] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/20 focus:border-[#134E4A] dark:focus:border-[#2DD4BF]"
              />
            </div>

            {entryMode === 'loans' && historyCount > 0 && (
              <div className="flex items-center gap-2">
                {confirmClearHistory ? (
                  <>
                    <button
                      type="button"
                      onClick={async () => {
                        await onClearHistory();
                        setConfirmClearHistory(false);
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#B91C1C] text-white text-xs font-medium hover:bg-[#991B1B] cursor-pointer"
                    >
                      Clear {historyCount} past
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(false)}
                      className="min-h-[38px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#334155] text-xs font-medium text-[#374151] dark:text-[#E2E8F0] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearHistory(true)}
                    className="min-h-[38px] px-3.5 rounded-xl border border-[#E4E7EC] dark:border-[#242E3A] text-xs font-medium text-[#525866] dark:text-[#9CA3AF] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-red-200 dark:hover:border-red-900/60 transition-colors cursor-pointer"
                  >
                    Clear returned history ({historyCount})
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="divide-y divide-[#EAECF0] dark:divide-[#242E3A]">
          {entryMode === 'items' ? (
            filteredItems.length === 0 ? (
              <p className="p-6 text-sm text-[#6B7280] dark:text-[#9CA3AF] text-center">No inventory items found.</p>
            ) : (
              filteredItems.map((item) => {
                const confirming = confirmDeleteId === item.id;
                return (
                  <div
                    key={item.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ItemThumbnail
                        src={item.imageUrl}
                        alt={item.name}
                        category={item.category}
                        className="w-10 h-10"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6] truncate">{item.name}</p>
                        <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate tabular-nums">
                          {item.assetCode ? `${item.assetCode} · ` : ''}
                          {item.category} · {item.quantityAvailable}/{item.quantityTotal} available
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            disabled={removingId === item.id}
                            onClick={() => void handleConfirmDeleteItem(item)}
                            className="min-h-[38px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-medium hover:bg-[#991B1B] cursor-pointer"
                          >
                            {removingId === item.id ? 'Removing...' : 'Confirm remove'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[38px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#334155] text-xs font-medium text-[#374151] dark:text-[#E2E8F0] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-[#E4E7EC] dark:border-[#242E3A] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : entryMode === 'loans' ? (
            filteredLoans.length === 0 ? (
              <p className="p-6 text-sm text-[#6B7280] dark:text-[#9CA3AF] text-center">No booking or loan records found.</p>
            ) : (
              filteredLoans.map((loan) => {
                const confirming = confirmDeleteId === loan.id;
                const isTerminal = loan.status === 'returned' || loan.status === 'cancelled';
                return (
                  <div
                    key={loan.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6] truncate">
                        {loan.quantity > 1 ? `${loan.quantity}× ` : ''}
                        {loan.itemName}
                      </p>
                      <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate tabular-nums">
                        {loan.borrowerName} · {loan.status.charAt(0).toUpperCase() + loan.status.slice(1)} ·{' '}
                        {loan.dueDate ? `Due ${formatShortDate(loan.dueDate)}` : 'No due date'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            disabled={removingId === loan.id}
                            onClick={() => void handleConfirmDeleteLoan(loan)}
                            className="min-h-[38px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-medium hover:bg-[#991B1B] cursor-pointer"
                          >
                            {removingId === loan.id
                              ? 'Removing...'
                              : isTerminal
                              ? 'Confirm remove'
                              : 'Remove & restock'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[38px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#334155] text-xs font-medium text-[#374151] dark:text-[#E2E8F0] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          {!isTerminal && (
                            <button
                              type="button"
                              onClick={() => onEditLoan(loan)}
                              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-[#E4E7EC] dark:border-[#242E3A] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(loan.id)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : filteredPayments.length === 0 ? (
            <p className="p-6 text-sm text-[#6B7280] dark:text-[#9CA3AF] text-center">No payment records found.</p>
          ) : (
            filteredPayments.map((payment) => {
              const confirming = confirmDeleteId === payment.id;
              return (
                <div
                  key={payment.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6] truncate tabular-nums">
                      {payment.payerName} ·{' '}
                      <span
                        className={
                          payment.type === 'refund'
                            ? 'text-[#B91C1C] dark:text-[#F87171]'
                            : 'text-[#15803D] dark:text-[#4ADE80]'
                        }
                      >
                        {payment.type === 'refund' ? '−' : '+'}
                        {formatMoney(payment.amount, currency)}
                      </span>
                    </p>
                    <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate tabular-nums">
                      {PAYMENT_TYPE_LABELS[payment.type]} · {payment.method} · {formatShortDate(payment.paidDate)}
                      {payment.itemName ? ` · ${payment.itemName}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          disabled={removingId === payment.id}
                          onClick={() => void handleConfirmDeletePayment(payment)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-medium hover:bg-[#991B1B] cursor-pointer"
                        >
                          {removingId === payment.id ? 'Removing...' : 'Confirm remove'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[38px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#334155] text-xs font-medium text-[#374151] dark:text-[#E2E8F0] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditPayment(payment)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-[#E4E7EC] dark:border-[#242E3A] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(payment.id)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 3. Export Reports (PDF) */}
      <section className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">Export reports (PDF)</h2>
          <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-0.5">
            Download a printable PDF summary of your lending history, payment amounts, or both combined.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loans.length === 0 && payments.length === 0}
            onClick={() => {
              exportCombinedReportPDF(loans, payments, {
                appName: workspace?.appName || 'Lendlog',
                workspaceName: workspace?.name || 'Lendlog',
                logoDataUrl: workspace?.logoDataUrl || '',
                currency,
                filterLabel: 'Complete History',
              });
              onNotify?.('Combined PDF report downloaded.');
            }}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            Full report PDF
          </button>
          <button
            type="button"
            disabled={loans.length === 0}
            onClick={() => {
              exportLendingHistoryPDF(loans, {
                appName: workspace?.appName || 'Lendlog',
                workspaceName: workspace?.name || 'Lendlog',
                logoDataUrl: workspace?.logoDataUrl || '',
                currency,
                filterLabel: 'All Lending Records',
              });
              onNotify?.('Lending history PDF downloaded.');
            }}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-sm font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <FileDown className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
            Lending history PDF
          </button>
          <button
            type="button"
            disabled={payments.length === 0}
            onClick={() => {
              exportPaymentsPDF(payments, loans, {
                appName: workspace?.appName || 'Lendlog',
                workspaceName: workspace?.name || 'Lendlog',
                logoDataUrl: workspace?.logoDataUrl || '',
                currency,
                filterLabel: 'All Payment Records',
              });
              onNotify?.('Payment records PDF downloaded.');
            }}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-sm font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <FileDown className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
            Amount records PDF
          </button>
        </div>
      </section>

      {/* 4. Connected Devices & Account */}
      <section className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">Devices & account</h2>
          <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-0.5">
            Signed in as {userDisplayName}
            {workspace?.inviteCode ? ` · Invite code: ${workspace.inviteCode}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PWAInstallButton appName={workspace?.appName || 'Lendlog'} />
          {onSyncNow && (
            <button
              type="button"
              disabled={syncingNow}
              onClick={async () => {
                setSyncingNow(true);
                try {
                  await onSyncNow();
                } finally {
                  setSyncingNow(false);
                }
              }}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-sm font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF] ${syncingNow ? 'animate-spin' : ''}`}
              />
              {syncingNow ? 'Syncing...' : 'Sync now'}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSyncModal}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-sm font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
            Sync devices
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-sm font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
};
